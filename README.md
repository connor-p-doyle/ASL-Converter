# Voice OS

ASL-first real-time translation overlay (Vite + React + JavaScript + Tailwind v4 + Three.js).

- **Corporate Edition:** any meeting platform (Zoom, Microsoft Teams, Google Meet, Slack Huddles via a shared browser tab, or a live boardroom mic) → transcript → ASL gloss (Time-Topic-Comment) + tone tag → 3D signing avatar + fingerspelling fallback, plus a live **Extracted Action Items** sidebar.
- **Education & Kids Edition:** young kids or classroom lessons → signing avatar, illustrated story/lesson scene, **Classroom Vocabulary Spotlight** with a word wall, webcam "sign it back" practice.

## Teammate Quickstart

Copy and paste these into your terminal. Replace `your-name` with your own name, e.g. `git checkout -b priya`.

```bash
git clone https://github.com/connor-p-doyle/ASL-Converter.git
cd ASL-Converter
npm install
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
- `.env.local` (copied from `.env.example`; never committed)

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
npm install
npm run dev
npm run build
```

Use Chrome or Edge. Typed input and demos work with the local gloss engine. Mic captions use the browser's Web Speech API.

### Track 1 Python service

Run the Python API to enable Claude gloss, meeting-tab transcription, or both. From the repository root, copy `.env.example` to `.env.local` and set `VITE_TRACK1_API_URL=http://127.0.0.1:8000`.

- For Claude gloss, set `TRACK1_LLM_API_KEY` and `VITE_TRACK1_LLM_ENABLED=true`.
- For meeting-tab transcription, set `TRACK1_STT_API_KEY` and `VITE_TRACK1_STT_ENABLED=true`. Choose **Share tab audio** in the browser's share dialog. The service defaults to `whisper-1` and accepts `TRACK1_STT_MODEL` and `TRACK1_STT_API_URL` overrides for compatible providers.
- If you used the previous setup, replace the `VITE_` prefix on `VITE_LLM_API_KEY`, `VITE_STT_API_KEY`, and `VITE_STT_API_URL` with `TRACK1_`.

Keep provider API keys in the Python environment or the Git-ignored `.env.local`. The public browser settings are `VITE_TRACK1_API_URL`, `VITE_TRACK1_LLM_ENABLED`, `VITE_TRACK1_STT_ENABLED`, and `VITE_EDU_OPENVERSE`.

Create and activate a virtual environment before installing the Python dependencies. In PowerShell, use `.venv\Scripts\python.exe` in place of `python` for the last two commands.

```sh
python -m venv .venv
source .venv/bin/activate   # macOS/Linux
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Run `npm run dev` in a second terminal and restart Vite after editing `.env.local`. The API accepts the default local Vite origins on ports 5173 and 4173. For a custom frontend origin, set `TRACK1_ALLOWED_ORIGINS` to a comma-separated list of frontend origins.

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
