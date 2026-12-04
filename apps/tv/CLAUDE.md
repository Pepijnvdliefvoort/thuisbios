# TV app (apps/tv)

Samsung Tizen 4.0 page (2018 UE49NU7100), Chromium 56. It shows a connect code/QR and a screensaver,
and plays what the phone sends.

- Compile to ES2017 or lower with polyfills. No `?.`, `??` or class fields at runtime. Verify with `npm run check:dist -w apps/tv`.
- Avoid `backdrop-filter`, heavy blur and big shadows. Animate only `transform` and `opacity`.
- Lazy-load rows and request images at the exact size needed.
- Remote keys are registered via `tizen.tvinputdevice` (`src/tizen/api.ts`). In practice the TV sends no keydown:
  the remote acts as a mouse pointer, and fullscreen needs a real OK press.
- Playback: HTML5 video first with the Jellyfin device profile. No AV1, no DTS/TrueHD. Image subtitles (PGS) force a burn-in transcode. AVPlay only if needed.
- The TV reports to Jellyfin every 60 s (heartbeat) so the phone can hide TVs that went silent for 3 minutes.
- Checks: `npm run typecheck -w apps/tv`, `npm test -w apps/tv`, `npm run build -w apps/tv`, `npm run check:dist -w apps/tv`.
