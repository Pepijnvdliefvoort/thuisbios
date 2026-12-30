<h1 align="center">
  <img alt="Thuisbios" src="docs/images/banner.png" width="100%">
</h1>

<p align="center">
  <a href="https://github.com/Pepijnvdliefvoort/thuisbios/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Pepijnvdliefvoort/thuisbios/ci.yml?branch=develop&label=CI"></a>
  <a href="https://github.com/Pepijnvdliefvoort/thuisbios/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Pepijnvdliefvoort/thuisbios?sort=semver"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Pepijnvdliefvoort/thuisbios"></a>
  <a href="https://www.conventionalcommits.org"><img alt="Conventional Commits" src="https://img.shields.io/badge/Conventional%20Commits-1.0.0-fe5196?logo=conventionalcommits&logoColor=white"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white"></a>
  <a href="https://preactjs.com"><img alt="Preact" src="https://img.shields.io/badge/Preact-673AB8?logo=preact&logoColor=white"></a>
  <a href="https://vite.dev"><img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white"></a>
  <a href="https://jellyfin.org"><img alt="Jellyfin" src="https://img.shields.io/badge/Jellyfin-00A4DC?logo=jellyfin&logoColor=white"></a>
  <a href="https://developer.samsung.com/smarttv"><img alt="Samsung Tizen 4.0" src="https://img.shields.io/badge/Samsung%20Tizen%204.0-1428A0?logo=samsung&logoColor=white"></a>
</p>

<p align="center"><strong>Your own movies and shows, on your TV and phone. Self-hosted on Jellyfin.</strong></p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#setup">Setup</a> ·
  <a href="#development">Development</a> ·
  <a href="#contributing">Contributing</a>
</p>

Thuisbios ("home cinema") is a personal streaming service for my own media at home.
[Jellyfin](https://jellyfin.org) is the backend, with two custom clients on its API: a phone and
desktop app (PWA) where you browse, search and play, and a Samsung Tizen TV page that connects with a
Quick Connect code or QR, shows a screensaver and plays what the phone sends. Plan: [docs/plan.md](docs/plan.md).

## Screenshots

All screenshots use a mocked Jellyfin server with placeholder titles and artwork.

### Phone app

<table>
  <tr>
    <td align="center"><img src="docs/images/phone-home.png" alt="Home" width="250"><br><sub>Home</sub></td>
    <td align="center"><img src="docs/images/phone-details.png" alt="Series details" width="250"><br><sub>Series details</sub></td>
    <td align="center"><img src="docs/images/phone-now-playing.png" alt="Now Playing on the TV" width="250"><br><sub>Now Playing on the TV</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/phone-search.png" alt="Search" width="250"><br><sub>Search</sub></td>
    <td align="center"><img src="docs/images/phone-library.png" alt="Library" width="250"><br><sub>Library</sub></td>
    <td align="center"><img src="docs/images/phone-connect.png" alt="Connect a TV" width="250"><br><sub>Connect a TV</sub></td>
  </tr>
</table>

### TV

<table>
  <tr>
    <td align="center"><img src="docs/images/tv-connect.png" alt="Connect with a code or QR" width="100%"><br><sub>Connect with a code or QR</sub></td>
    <td align="center"><img src="docs/images/tv-screensaver.png" alt="Screensaver while idle" width="100%"><br><sub>Screensaver while idle</sub></td>
  </tr>
</table>

Regenerate them with `node scripts/screenshots/capture.mjs`, see [scripts/screenshots/README.md](scripts/screenshots/README.md).

## Features

Phone and desktop app (`apps/remote`):

- Home (with genre and "Because you watched" rows), search, library with sort and filter, collections, "More like this" and trailers.
  On desktop, Home opens with a full-width hero spotlight that shows picture previews of the other titles,
  and Resume watching cards show how much time is left.
  Posters and thumbnails show a blurred colour preview while the real image loads.
- Five dark themes (Night blue by default, Starlight, Violet, Ocean and Graphite), each with its own look: type, cards, buttons, navigation and menus. Picked in the account menu and remembered per device.
- Details with cast and crew, seasons and episodes, watched marks, and title requests (with a notice on Home when a requested title arrives).
- The details page of a film or episode shows its quality (resolution, HDR / Dolby Vision, 5.1 / Atmos), so you can see it without starting playback; episode lists show each episode's resolution.
- My list: save movies and series for later from Details; they show as a row on Home (stored as Jellyfin favorites). The TV details page has the same button.
- Own player: resume, audio tracks, subtitles with timing (the chosen audio language and subtitle track are remembered per series, or per film), quality (on Auto, a 4K film that the server has to convert plays at 1080p), skip intro, next episode, scrub previews, chapter markers and list.
- Portrait playback on the phone: a rotate button in the player switches between landscape and portrait. In portrait the video sits at the top with the title, a short description and all controls below it.
- Films with several versions (for example 4K and 1080p) play the 1080p one on a phone and the best one on a computer, switchable in the quality menu.
- Lock-screen and notification controls when playing on the phone: play/pause, 10 s skip, previous/next episode, title and artwork.
- Live updates: finishing an episode or adding a film on the server shows up in Home, Details and the library without pulling to refresh.
- Offline downloads that play without a network and sync progress back.
- Watch together: start a group from Details and others join from Home. Play, pause, seek and next episode apply to everyone.
  It uses Jellyfin's SyncPlay, so the Jellyfin apps can join too. An admin may need to allow it for a user
  (Dashboard > Users > SyncPlay access).
- A Jellyfin library named "Prive" or "Private" stays hidden by default; holding the account avatar shows or hides it on that device (there is no visible switch). A ring fills around the avatar while you hold, the phone gives a short tap when it switches (the iPhone and Android app, and Android browsers), and a glow along the left, right and bottom screen edges shows while the private library is on.
- Play on the TV, Now Playing remote (transport, tracks, subtitle timing, chapters) and TV volume.
- iPhone app (`apps/mobile`): the same app in a small native shell, installed for free with SideStore. It adds
  picture-in-picture: a button in the player floats the video while you browse or use other apps.
- Android app (`apps/mobile`): the same shell for Android, installed once from the release and kept up to date
  with Obtainium. It floats the video too (Android 8 or newer): when you leave the app while a video plays, or
  with the PiP button. Closing the floating window pauses the video. It also has lock-screen and notification
  controls (play, pause, seek, previous and next episode) and keeps playing with the screen off.
- In the iPhone and Android app the player turns the real screen to landscape (both sides), and a vertical swipe on
  the left side of the video changes the screen brightness (put back when you leave the player or the app). The
  Home Screen web app cannot lock the orientation on iOS, so it keeps turning the picture with the phone held upright.

TV page (`apps/tv`, Tizen 4.0):

- Connects with a Quick Connect code and QR, shows a screensaver, and plays on command of the phone.
- Full-screen HTML5 player with subtitles (the chosen track is remembered per series, or per film), skip intro, next episode and chapter markers.

## Roadmap

Ideas planned for later, not built yet:

- **Who's watching?** profile picker: when the app opens you get profile tiles. Each profile is its own Jellyfin account with its own watch progress, Continue watching, My list and access to the private library. Switch with one tap without a password, with an optional PIN per profile.

## How it works

```text
 Phone app ─────HTTP(S) + WebSocket──▶ Jellyfin (Linux home server) ◀──HTTP + WebSocket── TV app
 (PWA)                              VAAPI transcoding (AMD iGPU)                    (Samsung Tizen 4.0)
      │                                                                                    ▲
      └──── same-origin relay in the app's server (Docker, same machine) ──▶ Samsung TV remote API (volume) ┘
```

Jellyfin handles users, library, metadata, progress, search, images, transcoding and the sessions
(remote control) API; the phone sends commands to the TV session through it. The Thuisbios app (TV page
and phone app, one Docker image) runs next to Jellyfin, including the relay for TV volume and title requests.

## Setup

1. Run Jellyfin and the app on a Linux home server: [docs/server/linux-docker.md](docs/server/linux-docker.md).
   Releases publish the image to GHCR and a systemd timer keeps the server up to date.
2. Away from home: [docs/remote/tailscale.md](docs/remote/tailscale.md).
3. Optional, skip intro: [docs/server/intro-skipper.md](docs/server/intro-skipper.md). Scrub previews: [docs/server/trickplay.md](docs/server/trickplay.md).
4. Phone app, TV pairing and title requests: [docs/remote/setup.md](docs/remote/setup.md).
5. TV page (the TV's built-in browser): [docs/tv/dev-setup.md](docs/tv/dev-setup.md).
6. Optional, iPhone app with picture-in-picture (free, from a Windows PC): [docs/ios/install.md](docs/ios/install.md).
   Each release attaches `Thuisbios.ipa`, built unsigned on a GitHub macOS runner.
7. Optional, Android app (install once, update with Obtainium): [docs/android/install.md](docs/android/install.md).
   Each release attaches a signed `Thuisbios.apk`; the owner sets up the signing key once:
   [docs/android/signing.md](docs/android/signing.md).

Tip, several versions of a film: keep the files in one folder and name them `Title (Year) - 4K.mp4` and
`Title (Year) - 1080p.mp4`. Jellyfin then shows one film with both versions.

Older alternative on a Windows PC: [docs/server/windows-setup.md](docs/server/windows-setup.md).

## Development

```bash
npm ci
npm run dev -w apps/remote        # phone app at http://localhost:5174
npm run dev -w apps/tv            # TV page at http://localhost:5173
npm test                          # unit tests of all workspaces
npm run typecheck                 # tsc --noEmit in all workspaces
npm run build                     # production builds
node scripts/screenshots/capture.mjs   # regenerate the screenshots
```

```text
apps/tv/       Samsung Tizen 4.0 TV page (Preact + TypeScript + Vite)
apps/remote/   phone and desktop PWA, plus the relay (TV volume, title requests)
apps/mobile/   iPhone and Android app: Capacitor shell that opens the hosted phone app (built in CI as .ipa and .apk)
docs/          plan and setup guides (server, remote, tv), images
scripts/       repo tooling, mock Jellyfin and screenshots
server/        Windows helper scripts (Pester tests), Linux compose file and update timer
Dockerfile     one image with the TV page and phone app
.claude/       Claude Code setup: agents, skills and hooks
```

### Working with Claude Code

[CLAUDE.md](CLAUDE.md) holds the rules for AI sessions. The `.claude/` folder has the `implementer` and
`reviewer` agents, skills for features, releases and screenshots, and hooks (git identity, no AI attribution).

## Contributing

Branch off `develop` (`feat/...`, `fix/...`, `docs/...`), use
[Conventional Commits](https://www.conventionalcommits.org) and open a PR into `develop`; PRs are
squashed. `main` holds releases only, cut by [release-please](https://github.com/googleapis/release-please)
(tag `vX.Y.Z`). See [CONTRIBUTING.md](CONTRIBUTING.md).

CI (`.github/workflows/ci.yml`) checks commit and branch names (commitlint also rejects AI attribution trailers), Markdown, version consistency, and
typecheck, test and build of the changed parts, and tests the PR-description cleaner script. `ios.yml` and `android.yml` build the mobile apps: on PRs that touch `apps/mobile` only a quick unsigned test build that keeps nothing, on a release the `.ipa` and the signed `.apk`; `release-please.yml` handles releases, pushes the Docker image to GHCR and attaches `Thuisbios.ipa` and `Thuisbios.apk`. `clean-pr-body.yml` removes automatically added tool attribution lines from PR descriptions.

## License

Thuisbios is released under the [MIT License](LICENSE). It talks to Jellyfin only over its HTTP API and does not include Jellyfin code. Use it only with media you own or have the rights to.
