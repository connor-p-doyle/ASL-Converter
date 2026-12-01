"""Regression checks for paid endpoints using only in-process requests."""

import asyncio
import os
import unittest
from contextlib import asynccontextmanager
from importlib import import_module, reload
from unittest.mock import AsyncMock, Mock, patch

import httpx

ORIGIN = {"Origin": "http://localhost:5173"}
GLOSS = {"transcript": "Good morning", "mode": "education"}
AUDIO = {"file": ("clip.webm", b"mock browser recording", "audio/webm")}
GLOSS_RESULT = {"content": [{"type": "text", "text": '{"glossTokens":["GOOD-MORNING"]}'}]}


@asynccontextmanager
async def api_client(*, peer="127.0.0.1", root_path="", settings=None):
    fake_env = {name: value for name, value in os.environ.items() if not name.startswith("TRACK1_")}
    fake_env.update({"TRACK1_LLM_API_KEY": "dummy-gloss-key", "TRACK1_STT_API_KEY": "dummy-stt-key"})
    fake_env.update(settings or {})
    with patch.dict(os.environ, fake_env, clear=True):
        app = reload(import_module("backend.main")).app
        provider = Mock()
        provider.post = AsyncMock(side_effect=lambda url, **_: httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json=GLOSS_RESULT if url == "https://api.anthropic.com/v1/messages?beta=true" else {"text": "mock"},
        ))
        app.state.provider_client = provider
        transport = httpx.ASGITransport(app=app, client=(peer, 43210), root_path=root_path)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://127.0.0.1:8000", trust_env=False,
        ) as client:
            yield client, provider


class PaidRouteSecurityTests(unittest.IsolatedAsyncioTestCase):
    async def test_local_access_requires_loopback_host_and_origin(self):
        async with api_client() as (client, provider):
            for headers in (
                {},
                {"Origin": "https://other.invalid"},
                {**ORIGIN, "Host": "other.invalid"},
                {**ORIGIN, "X-Forwarded-For": "127.0.0.1"},
            ):
                response = await client.post("/api/gloss", headers=headers, json=GLOSS)
                self.assertEqual(response.status_code, 403)
            provider.post.assert_not_awaited()

            response = await client.post("/api/gloss", headers=ORIGIN, json=GLOSS)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["glossTokens"], ["GOOD-MORNING"])
            self.assertEqual(response.headers["Cache-Control"], "no-store")
            self.assertEqual(response.headers["Access-Control-Allow-Origin"], ORIGIN["Origin"])

        async with api_client(peer="192.0.2.10", root_path="/gateway") as (client, provider):
            async def unread_body():
                self.fail("Denied requests must never read the request body")
                yield b""

            response = await client.post("/gateway/api/transcribe", headers={
                **ORIGIN, "Content-Type": "multipart/form-data; boundary=test",
            }, content=unread_body())
            self.assertEqual(response.status_code, 403)
            provider.post.assert_not_awaited()

    async def test_gateway_requires_token_and_checks_browser_origin(self):
        token = "test-token-" * 4
        origin = "https://app.example.invalid"
        async with api_client(settings={
            "TRACK1_API_TOKEN": token, "TRACK1_ALLOWED_ORIGINS": origin,
        }) as (client, provider):
            response = await client.post("/api/gloss", headers={"Origin": origin}, json=GLOSS)
            self.assertEqual(response.status_code, 401)
            response = await client.post("/api/gloss", headers={**ORIGIN, "X-Track1-Token": token}, json=GLOSS)
            self.assertEqual(response.status_code, 403)
            provider.post.assert_not_awaited()

            response = await client.post("/api/gloss", headers={"Origin": origin, "X-Track1-Token": token}, json=GLOSS)
            self.assertEqual(response.status_code, 200)
            self.assertEqual((await client.get("/openapi.json")).status_code, 404)

    async def test_limits_json_stream_and_multipart_counts(self):
        async with api_client() as (client, provider):
            async def chunks():
                yield b" " * 350_000
                yield b" " * 350_000

            response = await client.post("/api/gloss", headers={
                **ORIGIN, "Content-Type": "application/json",
            }, content=chunks())
            self.assertEqual(response.status_code, 413)

            response = await client.post("/api/transcribe", headers={**ORIGIN, "Content-Length": "26000000"}, files=AUDIO)
            self.assertEqual(response.status_code, 413)

            response = await client.post("/api/transcribe", headers=ORIGIN, files=list(AUDIO.items()) * 2)
            self.assertEqual(response.status_code, 400)
            provider.post.assert_not_awaited()

            response = await client.post("/api/transcribe", headers=ORIGIN, files=AUDIO)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {"text": "mock"})

    async def test_slow_request_body_releases_slot(self):
        async with api_client(settings={"TRACK1_MAX_IN_FLIGHT": "1"}) as (client, provider):
            async def slow_body():
                await asyncio.sleep(1)
                yield b"{}"

            with patch("backend.security.REQUEST_BODY_SECONDS", 0.01):
                response = await client.post("/api/gloss", headers={
                    **ORIGIN, "Content-Type": "application/json",
                }, content=slow_body())
            self.assertEqual(response.status_code, 408)
            provider.post.assert_not_awaited()
            self.assertEqual((await client.post("/api/gloss", headers=ORIGIN, json=GLOSS)).status_code, 200)

    async def test_daily_and_minute_quotas_are_shared_across_routes(self):
        for setting in ("TRACK1_MAX_REQUESTS_PER_DAY", "TRACK1_MAX_REQUESTS_PER_MINUTE"):
            with self.subTest(setting=setting):
                async with api_client(settings={setting: "1"}) as (client, provider):
                    self.assertEqual((await client.post("/api/gloss", headers=ORIGIN, json=GLOSS)).status_code, 200)
                    response = await client.post("/api/transcribe", headers=ORIGIN, files=AUDIO)
                    self.assertEqual(response.status_code, 429)
                    self.assertGreater(int(response.headers["Retry-After"]), 0)
                    provider.post.assert_awaited_once()

    async def test_concurrency_limit_releases_slot_after_request(self):
        async with api_client(settings={"TRACK1_MAX_IN_FLIGHT": "1"}) as (client, provider):
            entered = asyncio.Event()
            release = asyncio.Event()
            default_response = provider.post.side_effect

            async def delayed_provider(url, **kwargs):
                entered.set()
                await release.wait()
                return default_response(url, **kwargs)

            provider.post.side_effect = delayed_provider
            pending = asyncio.create_task(client.post("/api/gloss", headers=ORIGIN, json=GLOSS))
            try:
                await asyncio.wait_for(entered.wait(), timeout=2)
                response = await asyncio.wait_for(
                    client.post("/api/gloss", headers=ORIGIN, json=GLOSS), timeout=2
                )
                self.assertEqual(response.status_code, 429)
            finally:
                release.set()
                self.assertEqual((await pending).status_code, 200)
            self.assertEqual((await client.post("/api/gloss", headers=ORIGIN, json=GLOSS)).status_code, 200)

    async def test_external_stt_requires_https_allowlist_and_separate_key(self):
        custom_host = "transcriber.example.invalid"
        for url, allowed_hosts, key, status in (
            (f"http://{custom_host}/transcribe", custom_host, "dummy-custom-key", 503),
            (f"https://{custom_host}/transcribe", "another.example.invalid", "dummy-custom-key", 503),
            (f"https://{custom_host}/transcribe", custom_host, "dummy-stt-key", 503),
            (f"https://{custom_host}/transcribe", custom_host, "dummy-custom-key", 200),
        ):
            with self.subTest(url=url, allowed_hosts=allowed_hosts):
                async with api_client(settings={
                    "TRACK1_STT_API_URL": url, "TRACK1_STT_ALLOWED_HOSTS": allowed_hosts,
                    "TRACK1_STT_CUSTOM_API_KEY": key,
                }) as (client, provider):
                    response = await client.post("/api/transcribe", headers=ORIGIN, files=AUDIO)
                    self.assertEqual(response.status_code, status)
                    if status == 200:
                        self.assertEqual(provider.post.call_args.kwargs["headers"], {
                            "Authorization": "Bearer dummy-custom-key",
                        })
                    else:
                        provider.post.assert_not_awaited()
