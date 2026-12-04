# Mobile app (apps/mobile)

Capacitor shell for iPhone and Android. It does not bundle `apps/remote`: the start page (`www/`) asks for the
server address once, stores it and loads the hosted phone app. Read [README.md](README.md) first.

- iOS: `.ipa`, unsigned, installed with SideStore ([docs/ios](../../docs/ios)). Android: signed `.apk`, updated with Obtainium ([docs/android](../../docs/android)).
- `.github/workflows/ios.yml` and `android.yml` build in CI. You cannot build here, so say what was not tested.
- The web view user agent contains `ThuisbiosApp`. The web app uses it to detect the native app.
- After a change here the owner must reinstall the app from the release. Mention this in the PR.
- Never commit keystores or signing secrets.
- Tests: `npm test -w apps/mobile`.
