#!/usr/bin/env bash
# Builds the unsigned Thuisbios.ipa on a macOS runner (needs Xcode and Node 24+, run `npm ci` first).
# SideStore / AltStore re-sign it on the phone with a free Apple ID.
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION="$(node -p "require('./package.json').version")"
BUILD_NUMBER="${BUILD_NUMBER:-${GITHUB_RUN_NUMBER:-1}}"

# Copies www/ and capacitor.config.json into the Xcode project and refreshes the SPM package.
npx cap sync ios

# Optional: app-bound domains let WKWebView run the service worker of the hosted app, so the app opens offline.
# APP_BOUND_DOMAINS is a comma separated list of host names. It is injected here so the address is not committed.
# The Info.plist is changed for this build only and restored on exit.
PLIST="ios/App/App/Info.plist"
if [ -n "${APP_BOUND_DOMAINS:-}" ]; then
  DOMAINS=(localhost youtube.com youtube-nocookie.com)
  IFS=',' read -ra GIVEN <<< "$APP_BOUND_DOMAINS"
  for d in "${GIVEN[@]}"; do
    d="$(echo "$d" | tr -d '[:space:]')"
    [ -n "$d" ] && DOMAINS+=("$d")
  done
  if [ "${#DOMAINS[@]}" -gt 10 ]; then
    echo "APP_BOUND_DOMAINS: ${#DOMAINS[@]} domains in total (including localhost and the YouTube ones), iOS allows 10." >&2
    exit 1
  fi
  cp "$PLIST" "$PLIST.orig"
  trap 'mv -f "$PLIST.orig" "$PLIST"' EXIT
  /usr/libexec/PlistBuddy -c "Delete :WKAppBoundDomains" "$PLIST" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :WKAppBoundDomains array" "$PLIST"
  for d in "${DOMAINS[@]}"; do
    /usr/libexec/PlistBuddy -c "Add :WKAppBoundDomains: string $d" "$PLIST"
  done
  CONFIG="ios/App/App/capacitor.config.json"
  node -e "const f=process.argv[1],fs=require('fs'),c=JSON.parse(fs.readFileSync(f,'utf8'));(c.ios??={}).limitsNavigationsToAppBoundDomains=true;fs.writeFileSync(f,JSON.stringify(c,null,2)+'\\n')" "$CONFIG"
  echo "App-bound domains: ${DOMAINS[*]}"
fi

xcodebuild \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  MARKETING_VERSION="$VERSION" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  build

APP="build/Build/Products/Release-iphoneos/App.app"
[ -d "$APP" ] || { echo "Missing $APP" >&2; exit 1; }

rm -rf build/ipa build/Thuisbios.ipa
mkdir -p build/ipa/Payload
cp -R "$APP" build/ipa/Payload/App.app
(cd build/ipa && zip -qry ../Thuisbios.ipa Payload)
rm -rf build/ipa

echo "Built $(pwd)/build/Thuisbios.ipa (version $VERSION, build $BUILD_NUMBER)"
