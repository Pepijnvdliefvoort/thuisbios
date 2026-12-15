# Phone and desktop app (apps/remote)

The main app, shown to users as "Thuisbios" (never "remote" in UI text). Preact + TypeScript + Vite.

## Structure

- `src/jellyfin/`: API client and pure logic, with tests.
- `src/components/`, `src/screens/`: UI.
- `src/offline/`: downloads that play without a network.
- `src/syncplay/`: watch together.
- `relay/`: server-side relay (TV volume, title requests).
- `sw/`: service worker.

## Testing

- vitest, colocated `*.test.ts`. Run `npm test -w apps/remote`.
- Put logic in separate pure modules so it can be tested. Keep components thin.
- Try UI changes against the mock Jellyfin (`node scripts/screenshots/mock-jellyfin.mjs`, then `npm run dev -w apps/remote`).

## Layout and platforms

- Desktop layout is gated on `(min-width:900px) and (hover:hover) and (pointer:fine)`. Phones and tablets get the phone layout.
- iOS glass look: `html.ios-glass` (`iosGlass.ts`). Native app: `html.native-app` (`nativeApp.ts`, `isNativeApp()`).
- iOS home-screen app: the system blurs the top ~40pt. Keep UI below it (`--top-clear`), never size above `innerHeight`, no gradients at the top edge.
- Picture-in-picture only in the native app. iOS rejects it in the web app. On Android the plugin floats the whole window and `html.native-pip` shows only the video.
- Real landscape and the brightness swipe only in the native app (`nativePlayer.ts`, plugin `ThuisbiosPlayer`). The home-screen web app keeps the CSS turn (`.player-stage.rotated`).

## Lessons

- The Player shares ONE `<video>` element (`playerVideo.ts`) so the iOS gesture unlock carries to the autoplayed next episode. Never remount a video per episode.
- Preact runs effect cleanups after DOM refs are null. Capture the element first.
- Never add non-passive touch/wheel listeners on `document`.
- Never allow Jellyfin video stream copy (remux) for native HLS (Safari/iPhone) or when drawing our own subtitles.
- The mock Jellyfin NextUp hides in-progress episodes, real Jellyfin does not.
