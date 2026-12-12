# Voice OS

ASL-first real-time translation overlay (Vite + React + JavaScript + Tailwind v4 + Three.js).

- **Corporate Edition:** any meeting platform (Zoom, Microsoft Teams, Google Meet, Slack Huddles via a shared browser tab, or a live boardroom mic) → transcript → ASL gloss (Time-Topic-Comment) + tone tag → 3D signing avatar + fingerspelling fallback, plus a live **Extracted Action Items** sidebar.
- **Education & Kids Edition:** young kids or classroom lessons → signing avatar, illustrated story/lesson scene, **Classroom Vocabulary Spotlight** with a word wall, webcam "sign it back" practice.



## Setup

```bash
npm ci
npm run dev
npm run build
```

Use Chrome or Edge. Typed input and demos work with the local gloss engine. Mic captions use the browser's Web Speech API.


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
