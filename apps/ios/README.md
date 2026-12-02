# Thuisbios iOS app

A thin [Capacitor](https://capacitorjs.com) shell around the hosted phone app (`apps/remote`). It exists
for one reason: picture-in-picture. iOS Home Screen web apps refuse it, while a `WKWebView` inside a native
app allows it when the user taps the PiP button. The shell also tries to start PiP automatically when
you leave the app while a video plays (best effort; iOS may refuse without a tap).

The app does not bundle `apps/remote`. On launch the start page (`www/`) asks for the address of your
Thuisbios server once (for example `https://server.tailnet.ts.net` or `http://192.168.x.x:4174`), stores it
and then navigates the web view to it, so the app updates together with the server and the same-origin relay
keeps working. Open `index.html?change` to show the address form again.

The web view user agent carries the marker `ThuisbiosApp`, which the web app uses to detect the native app.

## Layout

- `capacitor.config.json`: app id `nl.thuisbios.app`, user agent marker, `allowNavigation: ["*"]`
  (Capacitor matches hosts by pattern and `*` is the only pattern that allows every host, needed for
  Tailscale names and LAN IPs).
- `www/`: the start page (plain ES modules, no build step) and its URL-normalising helper.
- `ios/`: the Xcode project (Swift Package Manager, no CocoaPods). `ios/App/App/CapacitorView.swift` holds the
  view controller that enables inline playback and PiP; `AppDelegate.swift` sets the playback audio category.
  `cap sync` regenerates `ios/App/App/public`, `capacitor.config.json` and `config.xml`; these are git-ignored.
- `scripts/make-icon.mjs`: renders the 1024 px app icon from the brand icon (`npm run icons -w apps/ios`).
- `scripts/build-ipa.sh`: unsigned `.ipa` build for CI.

## Build

CI (`.github/workflows/ios.yml`) builds on a macOS runner with `bash apps/ios/scripts/build-ipa.sh`, which runs
`cap sync ios`, `xcodebuild` without code signing and zips the result to `apps/ios/build/Thuisbios.ipa`.
The `.ipa` is unsigned: install it with SideStore or AltStore, which sign it with a free Apple ID.
The Capacitor CLI needs Node 24 or newer.

Locally on a Mac: `npm ci`, then `npm run sync -w apps/ios` and open `apps/ios/ios/App/App.xcodeproj` in Xcode.

Tests: `npm test -w apps/ios`.
