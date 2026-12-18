# Thuisbios mobile app (iOS and Android)

A thin [Capacitor](https://capacitorjs.com) shell around the hosted phone app (`apps/remote`), for iPhone
and Android. On iOS it exists for picture-in-picture: Home Screen web apps refuse it, while a `WKWebView`
inside a native app allows it when the user taps the PiP button. On Android it gives a full-screen app
that updates through Obtainium. It also has PiP: the native `ThuisbiosPlayer` plugin and `MainActivity` float
the whole app window while a video plays and you leave the app, or when you tap the PiP button. The web page
then shows only the video, and closing the floating window pauses playback.

The app does not bundle `apps/remote`. On launch the start page (`www/`) asks for the address of your
Thuisbios server once (for example `https://server.tailnet.ts.net` or `http://192.168.x.x:4174`), stores it
and then navigates the web view to it, so the app updates together with the server and the same-origin relay
keeps working. Open `index.html?change` to show the address form again.

Offline start: when the server does not answer, the start page opens it anyway, because the hosted app's service
worker can serve the app shell and the downloads. It stores `thuisbios.offlineTry` first. If the load fails,
`server.errorPath` (`index.html`) brings the web view back to the start page, which sees a mark younger than 10 s
and shows the error view instead of looping. Android supports service workers as is. On iOS the CI build adds
`WKAppBoundDomains` (and `ios.limitsNavigationsToAppBoundDomains`) from the `APP_BOUND_DOMAINS` secret in
`scripts/build-ipa.sh`; without the secret the iOS app still needs the server to start
([docs/ios/install.md](../../docs/ios/install.md)).

The web view user agent carries the marker `ThuisbiosApp` (set per platform in `capacitor.config.json`), which
the web app uses to detect the native app.

## Layout

- `capacitor.config.json`: app id `nl.thuisbios.app`, user agent marker, `allowNavigation: ["*"]`
  (Capacitor matches hosts by pattern and `*` is the only pattern that allows every host, needed for
  Tailscale names and LAN IPs). Android also allows mixed content (the start page is `https://localhost`
  and may fetch a plain `http://` server) and cleartext traffic, and sets the SystemBars style to light icons.
- `www/`: the start page (plain ES modules, no build step) and its URL-normalising helper.
- `ios/`: the Xcode project (Swift Package Manager, no CocoaPods). `ios/App/App/CapacitorView.swift` holds the
  view controller that enables inline playback and PiP; `AppDelegate.swift` sets the playback audio category.
  `cap sync` regenerates `ios/App/App/public`, `capacitor.config.json` and `config.xml`; these are git-ignored.
- `android/`: the Gradle project. `MainActivity.java` turns off the media gesture requirement (autoplay of the next
  episode) and shows fullscreen video (Capacitor's default client cancels fullscreen requests). `app/build.gradle`
  derives `versionName` from `package.json` and `versionCode` as `major * 10000 + minor * 100 + patch`, and signs
  the release build from the `ANDROID_KEYSTORE_*` environment variables. `cap sync` regenerates
  `app/src/main/assets/*`, `res/xml/config.xml` and `capacitor-cordova-android-plugins`; these are git-ignored.
- Android bridge for the server page: Capacitor injects its bridge only into the app's own origin, so the start page
  calls `ThuisbiosPlayer.trustServer({ url })` before opening the server. The app saves the origin and registers
  Capacitor's bridge script for it (`MainActivity.injectBridgeInto`, also on every start), so the plugins work there.
- `ThuisbiosPlayer` plugin (our own, no extra dependency): lets the player turn the real screen and change the
  screen brightness. iOS: `ThuisbiosPlayerPlugin` in `ios/App/App/CapacitorView.swift`, registered in
  `ThuisbiosViewController.capacitorDidLoad`. Android: `ThuisbiosPlayerPlugin.java`, registered in `MainActivity`
  before `super.onCreate`. The web app calls it through `window.Capacitor.Plugins.ThuisbiosPlayer`
  (`apps/remote/src/nativePlayer.ts`) and falls back to its old behaviour when a shell lacks it. Methods:
  `lockOrientation({ orientation })` (iOS: both landscape sides or portrait, by limiting the bridge view controller's
  orientations and asking the window scene to turn; Android: sensor landscape or portrait), `unlockOrientation()`,
  `getBrightness()`, `setBrightness({ value })` and `restoreBrightness()`. On iOS the brightness is system-wide, so
  the plugin puts the original back when the app resigns active and applies the player's value again when it becomes
  active; on Android the window brightness only applies while the app is shown.
- `ThuisbiosMedia` plugin (Android only, our own, adds `androidx.media`): Android's web view has no Media Session API,
  so the web app (`apps/remote/src/nativeMedia.ts`, used by `mediaSession.ts`) sends the title, artwork, position and
  play state to `ThuisbiosMediaPlugin.java`. `MediaPlaybackService.java` shows the lock-screen and notification
  controls and keeps playback running with the screen off (foreground service, Wi-Fi and wake lock while playing).
  Presses come back as the `mediaAction` event. Methods: `isAvailable()`, `update({ ... })` and `clear()`.
- `scripts/make-icon.mjs`: renders the 1024 px iOS app icon from the brand icon (`npm run icons -w apps/mobile`).
  `scripts/make-android-icons.mjs` renders the Android launcher icons (mipmap) the same way.
- `scripts/build-ipa.sh`: unsigned `.ipa` build for CI. `scripts/build-apk.sh`: `.apk` build for CI.

## Build

### iOS

CI (`.github/workflows/ios.yml`) builds on a macOS runner with `bash apps/mobile/scripts/build-ipa.sh`, which runs
`cap sync ios`, `xcodebuild` without code signing and zips the result to `apps/mobile/build/Thuisbios.ipa`.
The `.ipa` is unsigned: install it with SideStore or AltStore, which sign it with a free Apple ID
([docs/ios/install.md](../../docs/ios/install.md)). On pull requests CI only checks that the app builds and keeps no
`.ipa`; the `.ipa` is kept for runs by hand and attached to releases.

Locally on a Mac: `npm ci`, then `npm run sync -w apps/mobile` and open `apps/mobile/ios/App/App.xcodeproj` in Xcode.

### Android

CI (`.github/workflows/android.yml`) builds on Ubuntu with JDK 21 and `bash apps/mobile/scripts/build-apk.sh`, which
runs `cap sync android` and Gradle, and copies the result to `apps/mobile/build/Thuisbios.apk`. With the keystore
environment variables set it builds a signed release; without them a debug build.
Pull requests never get the signing key: they always build a debug `.apk` and keep no artifact. Releases always need
the signing secrets ([docs/android/signing.md](../../docs/android/signing.md)); users install and update with
Obtainium ([docs/android/install.md](../../docs/android/install.md)).

Locally: JDK 21 and the Android SDK (platform 37), `npm ci`, then `bash apps/mobile/scripts/build-apk.sh`.

The Capacitor CLI needs Node 24 or newer.

Tests: `npm test -w apps/mobile`.
