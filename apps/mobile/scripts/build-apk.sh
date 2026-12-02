#!/usr/bin/env bash
# Builds Thuisbios.apk (needs JDK 21, the Android SDK and Node 24+, run `npm ci` first).
# - ANDROID_KEYSTORE_FILE set (with ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD):
#   signed release APK. The same key must sign every release, or Android refuses the update.
# - otherwise: debug APK (signed with the debug key), so pull requests and forks without secrets still build.
# Output: build/Thuisbios.apk. Secrets are only read by Gradle, never printed.
set -euo pipefail

cd "$(dirname "$0")/.."

# Copies www/ and capacitor.config.json into the Android project.
npx cap sync android

if [ -n "${ANDROID_KEYSTORE_FILE:-}" ]; then
  [ -f "$ANDROID_KEYSTORE_FILE" ] || { echo "ANDROID_KEYSTORE_FILE does not point to a file" >&2; exit 1; }
  for v in ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
    [ -n "${!v:-}" ] || { echo "$v is not set" >&2; exit 1; }
  done
  TASK=assembleRelease
  APK=android/app/build/outputs/apk/release/app-release.apk
  echo "Building a signed release APK"
else
  TASK=assembleDebug
  APK=android/app/build/outputs/apk/debug/app-debug.apk
  echo "No keystore: building a debug APK (not for releases)"
fi

(cd android && ./gradlew --no-daemon "$TASK")

[ -f "$APK" ] || { echo "Missing $APK" >&2; exit 1; }
mkdir -p build
cp "$APK" build/Thuisbios.apk

echo "Built $(pwd)/build/Thuisbios.apk ($TASK)"
