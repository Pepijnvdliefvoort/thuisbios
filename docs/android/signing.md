# Android signing key (maintainer)

Every `Thuisbios.apk` on a release must be signed with the **same key**. Android only installs an update
(by hand or through Obtainium) when its signature matches the installed app. If the key is ever lost or
replaced, everyone has to uninstall the app and install it again.

The key is created **once** and lives only in a GitHub secret plus your own backup. It never goes in the
repository (`*.jks` and `*.keystore` are git-ignored).

## 1. Create the key (once, on Windows)

1. Install a JDK, in PowerShell:

   ```powershell
   winget install Microsoft.OpenJDK.21
   ```

   Open a new PowerShell window afterwards so `keytool` is found.

2. Create the keystore in a folder outside the repository:

   ```powershell
   keytool -genkeypair -v -keystore thuisbios-release.jks -alias thuisbios -keyalg RSA -keysize 4096 -validity 36500
   ```

   It asks for a keystore password, a key password (press Enter to reuse the keystore password) and some
   name fields (anything is fine). Remember the alias `thuisbios`.

3. Turn the file into one line of text and copy it:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("thuisbios-release.jks")) | Set-Clipboard
   ```

## 2. Add the repository secrets

On GitHub: **Settings > Secrets and variables > Actions > New repository secret**. Add four secrets:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | the text from step 3 (paste from the clipboard) |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `thuisbios` |
| `ANDROID_KEY_PASSWORD` | the key password (the same as the keystore password if you pressed Enter) |

## 3. Back it up, forever

Keep a copy of `thuisbios-release.jks` **and** both passwords in a password manager or on two separate
drives. GitHub secrets cannot be read back, so this backup is the only way to get the key again.

## How it is used

- `.github/workflows/android.yml` decodes `ANDROID_KEYSTORE_BASE64` to a temporary file and passes the
  other three secrets to Gradle (`apps/mobile/android/app/build.gradle`, signing config `release`).
- On a release the workflow **fails** when the secrets are missing, so an unsigned or debug `.apk` never
  reaches a release. Pull requests never get the signing key; they only build a debug `.apk` as a check,
  without keeping it.
- To build a signed `.apk` locally, set `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`, then run `bash apps/mobile/scripts/build-apk.sh`.

## Versions

`versionName` is the version in `apps/mobile/package.json` (release-please bumps it). `versionCode` is
`major * 10000 + minor * 100 + patch` (1.10.4 becomes 11004). Android refuses an update whose
`versionCode` is not higher, so keep minor and patch below 100 and never release a lower version.
