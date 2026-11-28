# Voice OS

ASL-first real-time translation overlay (Vite + React + TypeScript + Tailwind v4 + Three.js).

- **Corporate Edition:** any meeting platform (Zoom, Microsoft Teams, Google Meet, Slack Huddles via a shared browser tab, or a live boardroom mic) → transcript → ASL gloss (Time-Topic-Comment) + tone tag → 3D signing avatar + fingerspelling fallback, plus a live **Extracted Action Items** sidebar.
- **Education & Kids Edition:** young kids or classroom lessons → signing avatar, illustrated story/lesson scene, **Classroom Vocabulary Spotlight** with a word wall, webcam "sign it back" practice.

## Setup

```bash
npm install
cp .env.example .env.local   # optional: add keys, app runs fully on mocks without them
npm run dev
npm run build                # tsc -b && vite build
```

Use Chrome or Edge. Mic captions use the Web Speech API. Meeting tab capture works for browser versions of Zoom / Teams / Meet / Slack and needs "Share tab audio" ticked in the share dialog.

## Who owns what

Each person edits only their own files. `src/types/voiceOs.ts` is the shared contract, so post in chat before changing it.

| Person | Files |
|---|---|
| 1 · Audio + AI | `src/services/speechStream.ts`, `src/services/aslGlossEngine.ts`, `src/components/ui/AudioSourcePicker.tsx` |
| 2 · Avatar | `src/components/avatar/AslAvatarCanvas.tsx`, `src/components/avatar/FingerspellCard.tsx`, `src/data/aslSignLibrary.ts` |
| 3 · Corporate Edition | `src/components/corporate/CorporateWorkspace.tsx`, `SpeakerToneBadge.tsx`, `ActionItemsCard.tsx`, `src/services/actionItemExtractor.ts`, `src/data/meetingPlatforms.ts` |
| 4 · Education & Kids Edition | `src/components/education/EducationKidsStage.tsx`, `VocabularySpotlight.tsx`, `PracticeMirror.tsx`, `src/data/vocabularyGlossary.ts` |
| 5 · Shell + demo | `src/components/ui/EditionSwitcher.tsx`, `src/services/demoCache.ts`, `src/App.tsx` |

The avatar is passed into the Corporate and Education layouts as a `signerViewport` slot, so Persons 3 and 4 never edit avatar code.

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
