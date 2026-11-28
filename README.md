# Voice OS

ASL-first real-time translation overlay (Vite + React + TypeScript + Tailwind v4 + Three.js).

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
- `src/services/speechStream.ts`
- `src/services/aslGlossEngine.ts`
- `src/components/ui/AudioSourcePicker.tsx`
- `.env.local` (copied from `.env.example`; never committed)

**Track 2 — 3D Avatar & Sign Library**
- `src/components/avatar/AslAvatarCanvas.tsx`
- `src/components/avatar/FingerspellCard.tsx`
- `src/data/aslSignLibrary.ts` (the ASL sign dictionary)

**Track 3 — Corporate Edition**
- `src/components/corporate/` (`CorporateWorkspace.tsx`, `SpeakerToneBadge.tsx`, `ActionItemsCard.tsx`)
- `src/services/actionItemExtractor.ts`
- `src/data/meetingPlatforms.ts`

**Track 4 — Education & Kids Edition**
- `src/components/education/` (`EducationKidsStage.tsx`, `VocabularySpotlight.tsx`, `PracticeMirror.tsx`)
- `src/data/vocabularyGlossary.ts`

**Track 5 — Integration & Demo Lead**
- `src/App.tsx`
- `src/types/voiceOs.ts`
- `src/services/demoCache.ts`
- `src/components/ui/EditionSwitcher.tsx`

The avatar is passed into the Corporate and Education layouts as a `signerViewport` slot, so Tracks 3 and 4 never edit avatar code. `src/types/voiceOs.ts` is the shared contract every track depends on: ask Track 5 before changing it.

## Setup

```bash
npm install
cp .env.example .env.local   # optional: add keys, app runs fully on mocks without them
npm run dev
npm run build                # tsc -b && vite build
```

Use Chrome or Edge. Mic captions use the Web Speech API. Meeting tab capture works for browser versions of Zoom / Teams / Meet / Slack and needs "Share tab audio" ticked in the share dialog.

## Data flow

```
speechStream (final phrase) ─▶ App.translate()
   ├─ demoCache.findCachedResult()   instant, offline
   └─ aslGlossEngine.convertToGloss() Claude JSON → falls back to mockGloss()
        ▼                              (Corporate) actionItemExtractor → actionItems
VoiceOsState { aslGlossTokens, facialCue, emotionTag, kidVisualPrompt, … }
        ▼
AslAvatarCanvas ─ onTokenChange ─▶ gloss-track highlight, FingerspellCard, word cards, Vocabulary Spotlight
```

## Notes

- `VITE_*` keys are bundled into the browser build. Use throwaway hackathon keys only.
- The gloss engine uses `claude-opus-5-5` at `low` effort with server-side refusal fallback. For lower live-caption latency, set `GLOSS_MODEL` in `aslGlossEngine.ts` to `claude-haiku-5-5`.
- Sign keyframes are simplified approximations. Check them with Deaf ASL users.
