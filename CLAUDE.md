# Instructions for AI sessions

Thuisbios is a personal streaming service on top of Jellyfin, for the owner's own media at home.
Read [README.md](README.md) first. [docs/plan.md](docs/plan.md) is the original plan, kept for history only.

## Architecture

- Backend: Jellyfin. All clients talk to its HTTP API.
- `apps/remote`: the phone and desktop PWA "Thuisbios". This is the MAIN app. It also holds the relay
  (TV volume, title requests). Never call it "remote" in UI text.
- `apps/tv`: Samsung Tizen 4.0 TV page. It only shows a connect code/QR and a screensaver, and plays what the phone sends.
- `apps/mobile`: Capacitor shell that loads the hosted phone app. iPhone: `.ipa`, unsigned, installed with SideStore.
  Android: `.apk`, signed.
- `server/`: Linux compose file and update timer. Legacy Windows PowerShell scripts with Pester tests.
- `scripts/screenshots`: mock Jellyfin (port 8097) and Playwright capture.
- Production: one Docker image on a Linux home server next to Jellyfin. A systemd timer pulls new release images.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Dev servers | `npm run dev -w apps/remote` (5174), `npm run dev -w apps/tv` (5173) |
| Test, typecheck, build | `npm test`, `npm run typecheck`, `npm run build` (all workspaces, or add `-w apps/<app>`) |
| TV output is ES2017 | `npm run check:dist -w apps/tv` |
| Versions consistent | `node scripts/check-versions.mjs` |
| Markdown lint | `npx markdownlint-cli2` |
| Script and hook tests | `node --test .github/scripts/*.test.mjs .claude/hooks/*.test.mjs` |
| Mock Jellyfin | `node scripts/screenshots/mock-jellyfin.mjs` (`MOCK_PRIVATE=1`, `MOCK_LOG=1`) |
| Screenshots | `node scripts/screenshots/capture.mjs` |

Only run the checks for the app you changed.

## Working model

- Opus plans, reviews, does git and PR admin, and talks to the owner.
- Implementation goes to the `implementer` subagent ([.claude/agents/implementer.md](.claude/agents/implementer.md)).
- Before the PR, the `reviewer` subagent does a read-only check of the diff.
- Keep tasks small: one concern per branch and PR. Do not build what the owner did not ask for.
- Skills: `new-feature` (checklist for a change), `thuisbios-release`, `screenshots`.

## Git workflow

- Conventional Commits for every commit (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `refactor:`, `perf:`, `test:`).
- Create feature branches off `develop`: `feat/...`, `fix/...`, `chore/...`, `docs/...`, `ci/...`, `refactor/...`, `perf/...`, `test/...`.
- Never push to an automatically assigned `claude/*` branch. CI rejects PRs from other branch names.
- Open PRs into `develop`. The PR title must also be a Conventional Commit. Use `.github/pull_request_template.md`.
- Every PR body states the merge method near the top:
  - `Merge with: Squash and merge` for feat/fix/chore/docs/ci PRs, Dependabot PRs and the release-please PR.
  - `Merge with: Create a merge commit` only for the develop to main release PR and the main to develop sync PR.
- Assign the owner to the PR. Requesting review fails, so only assign. Never post GitHub comments or reviews.
- `main` is stable releases only, updated by a release PR from `develop` and tagged `vX.Y.Z`. Never commit to `main`.
- Never merge PRs. The owner approves and merges every PR.
- Git identity: author AND committer must be `Pepijnvdliefvoort <25536220+Pepijnvdliefvoort@users.noreply.github.com>`.
  The SessionStart hook sets it (and `commit.gpgsign false`). Before pushing, check with
  `git log --format='%an %ae | %cn %ce'`.
- No AI attribution anywhere: commits, PR bodies, comments, files. No Co-Authored-By, session trailers or
  "generated with" lines. A hook and commitlint block attribution trailers, and
  `.github/workflows/clean-pr-body.yml` strips footers that tools add to PR bodies.

## Releases

Use the `thuisbios-release` skill. Before every release PR, check that README matches what is included.

## Every change

- Check that README.md is still accurate (features, setup links, layout, CI summary) and update it in the same PR.
- Keep versions consistent and run markdownlint for docs changes.
- CI must be green before asking for review.
- Public screenshots (README, docs) come only from the mock Jellyfin, never real titles.

## Security

- Never commit secrets, `.env` files, API keys, Jellyfin tokens, Android keystores (`*.jks`, `*.keystore`) or Tizen certificates (`*.p12`, `.sign`, `author*.xml`, `*.wgt`).
- Never commit test media.

## Hard-won lessons

- apps/remote: the Player shares ONE `<video>` element (`playerVideo.ts`) so the iOS gesture unlock carries to the autoplayed next episode. Never remount a video per episode.
- Preact runs effect cleanups after DOM refs are null. Capture the element first.
- Never add non-passive touch/wheel listeners on `document` in apps/remote.
- iOS home-screen app: the system blurs the top ~40pt, so keep UI below it (`--top-clear`), never size above `innerHeight`, no gradients at the top edge.
- Desktop layout is gated on `(min-width:900px) and (hover:hover) and (pointer:fine)`.
- Never allow Jellyfin video stream copy (remux) for native HLS (Safari/iPhone) or when drawing our own subtitles (drift and stutter).
- Picture-in-picture works only in the native app (apps/mobile). iOS rejects it in the web app.
- The mock Jellyfin NextUp hides in-progress episodes, real Jellyfin does not.
- When a PR changes apps/mobile, the owner must reinstall the app from the release. Web-only changes need nothing.

## Per-app rules

Loaded automatically when working in the folder: [apps/tv/CLAUDE.md](apps/tv/CLAUDE.md),
[apps/remote/CLAUDE.md](apps/remote/CLAUDE.md), [apps/mobile/CLAUDE.md](apps/mobile/CLAUDE.md).
