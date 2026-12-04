---
name: screenshots
description: Use to make screenshots of a UI change for the owner (before and after), or to regenerate the README images.
---

# Screenshots

1. Start the mock Jellyfin: `node scripts/screenshots/mock-jellyfin.mjs` (port 8097). Add `MOCK_PRIVATE=1` for the private library.
2. Start the dev servers: `npm run dev -w apps/remote` (5174) and, for the TV page, `npm run dev -w apps/tv` (5173).
3. Take screenshots with Playwright, which is preinstalled in cloud sessions. Phone size for the phone app, 1920x1080 for the TV.
4. Never use real titles in public images. Only the mock's placeholder content.

Where they go:

- For the owner: `/mnt/project-files/screenshots/<topic>/`, with `before` and `after` images.
- README images: only through `node scripts/screenshots/capture.mjs` (see `scripts/screenshots/README.md`). Fonts differ
  per machine, so regenerate only when the README images really need to change.
