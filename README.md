# Voice OS

ASL-first real-time translation overlay (Vite + React + JavaScript + Tailwind v4 + Three.js).

- **Corporate Edition:** any meeting platform (Zoom, Microsoft Teams, Google Meet, Slack Huddles via a shared browser tab, or a live boardroom mic) → transcript → ASL gloss (Time-Topic-Comment) + tone tag → 3D signing avatar + fingerspelling fallback, plus a live **Extracted Action Items** sidebar.
- **Education & Kids Edition:** young kids or classroom lessons → signing avatar, illustrated story/lesson scene, **Classroom Vocabulary Spotlight** with a word wall, webcam "sign it back" practice.

## Teammate Quickstart

Use a supported Node.js LTS release, version 22 or newer. [Node.js releases](https://nodejs.org/en/about/previous-releases)

Copy and paste these into your terminal. Replace `your-name` with your own name, e.g. `git checkout -b priya`.

```bash
git clone https://github.com/connor-p-doyle/ASL-Converter.git
cd ASL-Converter
npm ci
git checkout -b your-name
npm run dev
```

Then open the local URL that `npm run dev` prints (usually http://localhost:5173) in Chrome or Edge.

## Team File Ownership (Do Not Edit Outside Your Assigned Files)

**Track 1 — Audio & AI Engine**
- `src/services/speechStream.js`
- `src/services/aslGlossEngine.js`
- `src/components/ui/AudioSourcePicker.jsx`
- `backend/` (Python API for Claude gloss and meeting-tab transcription)
- `.env.local` for public frontend settings (copied from `.env.example`)

**Track 2 — 3D Avatar & Sign Library**
- `src/components/avatar/AslAvatarCanvas.jsx`
- `src/components/avatar/FingerspellCard.jsx`
- `src/data/aslSignLibrary.js` (the ASL sign dictionary)

**Track 3 — Corporate Edition**
- `src/components/corporate/` (`CorporateWorkspace.jsx`, `SpeakerToneBadge.jsx`, `ActionItemsCard.jsx`)
- `src/services/actionItemExtractor.js`
- `src/data/meetingPlatforms.js`

**Track 4 — Education & Kids Edition**
- `src/components/education/` (`EducationKidsStage.jsx`, `VocabularySpotlight.jsx`, `PracticeMirror.jsx`)
- `src/data/vocabularyGlossary.js`

**Track 5 — Integration & Demo Lead**
- `src/App.jsx`
- `src/types/voiceOs.js`
- `src/services/demoCache.js`
- `src/components/ui/EditionSwitcher.jsx`

The avatar is passed into the Corporate and Education layouts as a `signerViewport` slot, so Tracks 3 and 4 never edit avatar code. `src/types/voiceOs.js` defines the app's initial state. Ask Track 5 before changing it.

## Setup

```bash
npm ci
npm run dev
npm run build
```

Use Chrome or Edge. Typed input and demos work with the local gloss engine. Mic captions use the browser's Web Speech API.

### Track 1 Python service

Typed input and demos work with the local gloss engine. To enable Claude gloss or meeting-tab transcription, copy `.env.example` to `.env.local` for the public frontend settings and restart Vite. Use literal values in the frontend environment file. Use `VITE_TRACK1_API_URL=http://127.0.0.1:8000` for local development.

- For Claude gloss, set `VITE_TRACK1_LLM_ENABLED=true` in the frontend and provide `TRACK1_LLM_API_KEY` to the Python process. This sends transcripts to Anthropic.
- For meeting-tab transcription, set `VITE_TRACK1_STT_ENABLED=true` in the frontend and provide `TRACK1_STT_API_KEY` to Python. Choose **Share tab audio** in the browser dialog. This sends audio clips to the transcription provider.
- Browser microphone recognition can use a cloud speech service independently of Track 1. The consent prompt offers on-device speech when the browser supports it. That choice requires an installed language pack. Sign practice runs locally with the bundled MediaPipe runtime and verified model.

Set credentials in the backend terminal's process environment or a deployment secret store. Keep `.env.local` for public settings, especially when the checkout is synced through OneDrive. The backend reads its settings from the process environment. Remove any stored server credentials from older frontend environment files before starting Vite.

Use Python 3.11 or newer. Create a virtual environment and install the exact versions in `backend/requirements.txt`. In PowerShell, use `.venv\Scripts\python.exe` in place of `python` after creating the environment.

```sh
python -m venv .venv
source .venv/bin/activate   # macOS/Linux
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers
```

Run `npm run dev` in a second terminal. Local access requires a loopback client and an allowed local browser origin. The defaults cover localhost, 127.0.0.1, and IPv6 loopback on ports 5173 and 4173. Use `localhost` as the API hostname when connecting to a separate IPv6 loopback backend. Keep this local mode off public ports and tunnels.

The service defaults to OpenAI `whisper-1`. For a compatible transcription provider, set `TRACK1_STT_API_URL` to its HTTPS endpoint on port 443, set its exact hostname in `TRACK1_STT_ALLOWED_HOSTS`, and provide a dedicated `TRACK1_STT_CUSTOM_API_KEY`. The URL must omit credentials, a query, and a fragment. `TRACK1_STT_MODEL` can override the model.

### Network deployment

Serve the app over HTTPS behind a gateway that authenticates each user before forwarding the paid API routes. Serve the API on the same origin and build with `VITE_TRACK1_API_URL=/`. The gateway must strip incoming `X-Track1-Token` values and inject its own after authentication. Configure the same random `TRACK1_API_TOKEN` of 32 to 256 printable, non-space ASCII characters in Python and the gateway's secret store. Set `TRACK1_ALLOWED_ORIGINS` to the exact HTTPS frontend origin. Restrict the upstream port to the gateway. If the gateway uses login cookies, require the exact frontend Origin on browser POST requests as part of its CSRF protection.

Set per-user request and spending limits at the gateway or provider. The backend has process-local caps across both routes. `TRACK1_MAX_REQUESTS_PER_MINUTE`, `TRACK1_MAX_REQUESTS_PER_DAY`, and `TRACK1_MAX_IN_FLIGHT` override their defaults of 120, 3600, and 8. Apply gateway limits across all workers.

The production HTML includes a resource Content Security Policy. Set these response headers on the HTTPS host to enforce framing, browser permissions, and transport policy.

```text
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Permissions-Policy: camera=(self), microphone=(self), display-capture=(self), on-device-speech-recognition=(self)
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=31536000
```

## Data flow

```
speechStream (final phrase) ─▶ App.translate()
   ├─ demoCache.findCachedResult()   instant, offline
   └─ aslGlossEngine.convertToGloss() → Python API → Claude JSON, with local mockGloss() fallback
        ▼                              (Corporate) actionItemExtractor → actionItems
App state { aslGlossTokens, facialCue, emotionTag, kidVisualPrompt, … }
        ▼
AslAvatarCanvas ─ onTokenChange ─▶ gloss-track highlight, FingerspellCard, word cards, Vocabulary Spotlight
```

## Notes

- The gloss engine uses `claude-opus-5-5` at `low` effort with server-side refusal fallback. `GLOSS_MODEL` in `src/services/aslGlossEngine.js` supplies the frontend label and should match the Python service's model.
- Sign keyframes are simplified approximations. Check them with Deaf ASL users.
