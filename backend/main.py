import json
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from hmac import compare_digest
from typing import Annotated, Literal

import httpx
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, StringConstraints

from .security import PaidRequestGuard, allowed_origins, gateway_token

logger = logging.getLogger(__name__)
GLOSS_MODEL = "claude-opus-5-5"
CLAUDE_URL = "https://api.anthropic.com/v1/messages?beta=true"
DEFAULT_STT_URL = "https://api.openai.com/v1/audio/transcriptions"
DEFAULT_STT_MODEL = "whisper-1"
MAX_AUDIO_BYTES = 25_000_000
# JSON may use 12 bytes to encode a non-BMP Unicode character as escapes.
MAX_GLOSS_BODY_BYTES = 650_000
MAX_UPLOAD_BODY_BYTES = MAX_AUDIO_BYTES + 65_536
AUDIO_EXTENSIONS = {
    "audio/flac": "flac",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/m4a": "m4a",
    "audio/mp4": "mp4",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/webm": "webm",
    "audio/x-m4a": "m4a",
    "audio/x-wav": "wav",
}
API_TOKEN = gateway_token()
ALLOWED_ORIGINS = allowed_origins(gateway=bool(API_TOKEN))

SYSTEM_PROMPT = """You convert spoken English into ASL gloss for a live signing avatar used by Deaf and hard-of-hearing people.

Rules:
- Output ASL grammar, not English word order: Time first, then Topic, then Comment (e.g. "Tomorrow we need to finish the project" → TOMORROW PROJECT FINISH NEED).
- Drop filler words, articles (a, an, the), and "be" verbs (is, are, am, was, were).
- WH-question words (WHAT, WHERE, WHO, WHY, HOW, WHEN) go at the end.
- Gloss tokens are UPPERCASE. Join multi-word concepts with hyphens (THANK-YOU, NEXT-WEEK). Use base forms (LOVE, not LOVES).
- Pronouns: I/me → ME, my → MY, you → YOU.
- facialCue: "eyebrows_up" for yes/no questions, "eyebrows_furrowed" for WH-questions or urgency, otherwise "neutral".
- emotionTag: "QUESTION" for any question, "URGENT" for emergencies, deadlines or strong alarm, otherwise "CALM".
- kidVisualPrompt: one short, cheerful picture-book scene description of the sentence (used to illustrate it for children and classroom lessons). In corporate mode keep it to a few neutral words."""

FACIAL_CUES = ("neutral", "eyebrows_up", "eyebrows_furrowed")
EMOTION_TAGS = ("CALM", "QUESTION", "URGENT")
GLOSS_SCHEMA = {
    "type": "object",
    "properties": {
        "glossTokens": {"type": "array", "items": {"type": "string"}},
        "facialCue": {"type": "string", "enum": FACIAL_CUES},
        "emotionTag": {"type": "string", "enum": EMOTION_TAGS},
        "kidVisualPrompt": {"type": "string"},
    },
    "required": ["glossTokens", "facialCue", "emotionTag", "kidVisualPrompt"],
    "additionalProperties": False,
}


class GlossRequest(BaseModel):
    transcript: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50_000)
    ]
    mode: Literal["corporate", "education"]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(follow_redirects=False, trust_env=False) as client:
        app.state.provider_client = client
        yield


app = FastAPI(
    lifespan=lifespan,
    redirect_slashes=False,
    openapi_url=None if API_TOKEN else "/openapi.json",
    telemetry={"tracing": False, "metrics": False, "logs": False, "auto_configure": False},
)
app.add_middleware(PaidRequestGuard, origins=ALLOWED_ORIGINS, token=API_TOKEN)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
    expose_headers=["Retry-After"],
)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, _error: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": "Invalid request."})


def read_gloss(message: object) -> dict[str, object]:
    if not isinstance(message, dict) or message.get("stop_reason") == "refusal":
        raise ValueError("No gloss in Claude response")
    blocks = message.get("content")
    if not isinstance(blocks, list):
        raise ValueError("No content in Claude response")
    raw_text = "".join(
        block["text"]
        for block in blocks
        if isinstance(block, dict)
        and block.get("type") == "text"
        and isinstance(block.get("text"), str)
    )
    result = json.loads(raw_text)
    if not isinstance(result, dict) or not isinstance(result.get("glossTokens"), list):
        raise ValueError("Invalid gloss from Claude")
    facial_cue = result.get("facialCue")
    emotion_tag = result.get("emotionTag")
    visual_prompt = result.get("kidVisualPrompt")
    return {
        "glossTokens": [
            token.strip().upper()
            for token in result["glossTokens"]
            if isinstance(token, str) and token.strip()
        ],
        "facialCue": facial_cue if facial_cue in FACIAL_CUES else "neutral",
        "emotionTag": emotion_tag if emotion_tag in EMOTION_TAGS else "CALM",
        "kidVisualPrompt": visual_prompt if isinstance(visual_prompt, str) else "",
        "engine": "llm",
    }


@app.post("/api/gloss", max_body_size=MAX_GLOSS_BODY_BYTES)
async def generate_gloss(payload: GlossRequest, request: Request) -> dict[str, object]:
    key = os.getenv("TRACK1_LLM_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "Gloss provider is not configured.")

    client: httpx.AsyncClient = request.app.state.provider_client
    try:
        response = await client.post(
            CLAUDE_URL,
            headers={
                "x-api-key": key,
                "anthropic-version": "2023-06-01",
                "anthropic-beta": "server-side-fallback-2026-07-01",
            },
            json={
                "model": GLOSS_MODEL,
                "max_tokens": 4000,
                "fallbacks": "default",
                "output_config": {
                    "effort": "low",
                    "format": {"type": "json_schema", "schema": GLOSS_SCHEMA},
                },
                "system": SYSTEM_PROMPT,
                "messages": [
                    {
                        "role": "user",
                        "content": f"Mode: {payload.mode}\nTranscript: {payload.transcript}",
                    }
                ],
            },
            timeout=15.0,
        )
        response.raise_for_status()
        return read_gloss(response.json())
    except (httpx.HTTPError, ValueError) as error:
        logger.warning("Gloss provider failed (%s)", type(error).__name__)
        raise HTTPException(502, "Gloss generation failed.") from None


def stt_provider() -> tuple[httpx.URL, str]:
    raw_endpoint = os.getenv("TRACK1_STT_API_URL", "").strip() or DEFAULT_STT_URL
    try:
        endpoint = httpx.URL(raw_endpoint)
    except (httpx.InvalidURL, ValueError):
        raise HTTPException(503, "Transcription provider is not configured.") from None

    if (
        endpoint.scheme != "https"
        or not endpoint.host
        or endpoint.port not in (None, 443)
        or endpoint.userinfo
        or any(char in raw_endpoint for char in "\\@?#")
    ):
        raise HTTPException(503, "Transcription provider is not configured.")

    openai_key = os.getenv("TRACK1_STT_API_KEY", "").strip()
    if endpoint.host == "api.openai.com":
        key = openai_key
    else:
        allowed_hosts = {
            host.strip().lower()
            for host in os.getenv("TRACK1_STT_ALLOWED_HOSTS", "").split(",")
        }
        key = os.getenv("TRACK1_STT_CUSTOM_API_KEY", "").strip()
        if endpoint.host not in allowed_hosts or compare_digest(key.encode(), openai_key.encode()):
            raise HTTPException(503, "Transcription provider is not configured.")
    if not key:
        raise HTTPException(503, "Transcription provider is not configured.")
    return endpoint, key


@app.post(
    "/api/transcribe",
    max_body_size=MAX_UPLOAD_BODY_BYTES,
    form_limits={"max_files": 1, "max_fields": 0},
)
async def transcribe_audio(request: Request, file: Annotated[UploadFile, File()]) -> dict[str, str]:
    endpoint, key = stt_provider()
    mime_type = (file.content_type or "").partition(";")[0].strip().lower()
    extension = AUDIO_EXTENSIONS.get(mime_type)
    if extension is None:
        raise HTTPException(415, "Unsupported audio format.")

    audio = await file.read(MAX_AUDIO_BYTES + 1)
    if not audio:
        raise HTTPException(400, "Audio file is empty.")
    if len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Audio file exceeds 25 MB.")

    model = os.getenv("TRACK1_STT_MODEL", "").strip() or DEFAULT_STT_MODEL
    client: httpx.AsyncClient = request.app.state.provider_client
    try:
        response = await client.post(
            endpoint,
            headers={"Authorization": f"Bearer {key}"},
            data={"model": model},
            files={"file": (f"chunk.{extension}", audio, mime_type)},
            timeout=25.0,
        )
        response.raise_for_status()
        result = response.json()
        transcript = result.get("text", "") if isinstance(result, dict) else None
        if not isinstance(transcript, str):
            raise ValueError("Invalid transcription response")
        return {"text": transcript.strip()}
    except (httpx.HTTPError, httpx.InvalidURL, ValueError) as error:
        logger.warning("Transcription provider failed (%s)", type(error).__name__)
        raise HTTPException(502, "Speech-to-text failed.") from None
