"""Pre-parser access and request budgets for the paid Track 1 routes."""

import asyncio
import os
import re
import time
from hmac import compare_digest
from ipaddress import ip_address
from math import ceil
from urllib.parse import urlsplit

from starlette.datastructures import Headers, MutableHeaders
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

PAID_CONTENT_TYPES = {
    "/api/gloss": "application/json",
    "/api/transcribe": "multipart/form-data",
}
LOOPBACK_NAMES = {"localhost", "127.0.0.1", "::1"}
LOCAL_ORIGINS = tuple(
    f"http://{host}:{port}"
    for host in ("localhost", "127.0.0.1", "[::1]")
    for port in (5173, 4173)
)
LOOPBACK_HOST_HEADER = re.compile(
    r"(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?", re.I
)
REQUEST_BODY_SECONDS = 30


def gateway_token() -> str:
    token = os.getenv("TRACK1_API_TOKEN", "")
    if token and not re.fullmatch(r"[\x21-\x7e]{32,256}", token):
        raise ValueError("TRACK1_API_TOKEN must contain 32 to 256 non-space ASCII characters.")
    return token


def allowed_origins(*, gateway: bool) -> tuple[str, ...]:
    raw = os.getenv("TRACK1_ALLOWED_ORIGINS")
    if raw is None:
        return LOCAL_ORIGINS

    origins = tuple(value.strip() for value in raw.split(",") if value.strip())
    invalid_origin = "TRACK1_ALLOWED_ORIGINS must list exact loopback HTTP origins or gateway HTTPS origins."
    for origin in origins:
        try:
            url = urlsplit(origin)
            valid_port = url.port is None or url.port > 0
        except ValueError:
            raise ValueError(invalid_origin) from None
        if not (
            valid_port
            and re.fullmatch(r"[\x21-\x7e]+", origin)
            and not any(char in origin for char in "*\\?#")
            and url.hostname
            and url.username is None
            and not url.path
            and (
                (url.scheme == "http" and url.hostname in LOOPBACK_NAMES)
                or (gateway and url.scheme == "https")
            )
        ):
            raise ValueError(invalid_origin)
    return origins


def positive_setting(name: str, default: int) -> int:
    try:
        value = int(os.getenv(name, str(default)))
        if value > 0:
            return value
    except ValueError:
        pass
    raise ValueError(f"{name} must be a positive integer.")


class RequestBudget:
    """Bounded, worker-local counters shared by both paid routes."""

    def __init__(self) -> None:
        self.per_minute = positive_setting("TRACK1_MAX_REQUESTS_PER_MINUTE", 120)
        self.per_day = positive_setting("TRACK1_MAX_REQUESTS_PER_DAY", 3600)
        self.concurrency = positive_setting("TRACK1_MAX_IN_FLIGHT", 8)
        self.active = 0
        self.minute_used = self.day_used = 0
        self.minute_reset = self.day_reset = 0.0

    def admit(self) -> int | None:
        now = time.monotonic()
        if now >= self.minute_reset:
            self.minute_used = 0
            self.minute_reset = now + 60
        if now >= self.day_reset:
            self.day_used = 0
            self.day_reset = now + 86_400

        if self.day_used >= self.per_day:
            return max(1, ceil(self.day_reset - now))
        if self.minute_used >= self.per_minute:
            return max(1, ceil(self.minute_reset - now))
        if self.active >= self.concurrency:
            return 1

        self.minute_used += 1
        self.day_used += 1
        self.active += 1
        return None


def local_request(scope: Scope, headers: Headers) -> bool:
    client = scope.get("client")
    try:
        loopback = bool(client and ip_address(client[0]).is_loopback)
    except ValueError:
        return False
    host = headers.getlist("host")
    names = (name.lower() for name, _ in scope["headers"])
    return bool(
        loopback
        and scope["scheme"] == "http"
        and len(host) == 1
        and LOOPBACK_HOST_HEADER.fullmatch(host[0])
        and not any(
            name == b"forwarded" or name == b"x-real-ip" or name.startswith(b"x-forwarded-")
            for name in names
        )
    )


class PaidRequestGuard:
    def __init__(self, app: ASGIApp, *, origins: tuple[str, ...], token: str) -> None:
        self.app = app
        self.origins = frozenset(origins)
        self.token = token.encode("ascii")
        self.budget = RequestBudget()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return

        path = scope["path"]
        root_path = scope.get("root_path", "").rstrip("/")
        if root_path and path.startswith(root_path + "/"):
            path = path[len(root_path):]
        required_type = PAID_CONTENT_TYPES.get(path)
        if required_type is None:
            await self.app(scope, receive, send)
            return

        async def send_private(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Cache-Control"] = "no-store"
                headers["X-Content-Type-Options"] = "nosniff"
            await send(message)

        async def reject(status: int, detail: str, retry_after: int | None = None) -> None:
            response_headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
            response = JSONResponse({"detail": detail}, status_code=status, headers=response_headers)
            await response(scope, receive, send_private)

        headers = Headers(scope=scope)
        origin = headers.getlist("origin")
        if len(origin) > 1 or (origin and origin[0] not in self.origins):
            await reject(403, "Origin is not allowed.")
            return

        if self.token:
            supplied = headers.getlist("x-track1-token")
            if len(supplied) != 1 or not compare_digest(supplied[0].encode("latin-1"), self.token):
                await reject(401, "Authentication required.")
                return
        elif not origin or not local_request(scope, headers):
            await reject(403, "Local access required.")
            return

        content_types = headers.getlist("content-type")
        if len(content_types) != 1 or content_types[0].partition(";")[0].strip().lower() != required_type:
            await reject(415, "Unsupported request format.")
            return

        retry_after = self.budget.admit()
        if retry_after is not None:
            await reject(429, "Request limit reached.", retry_after)
            return

        loop = asyncio.get_running_loop()
        deadline = loop.time() + REQUEST_BODY_SECONDS

        async def receive_with_deadline() -> Message:
            try:
                async with asyncio.timeout_at(deadline):
                    return await receive()
            except TimeoutError:
                raise HTTPException(408, "Request body timed out.") from None

        try:
            await self.app(scope, receive_with_deadline, send_private)
        finally:
            self.budget.active -= 1
