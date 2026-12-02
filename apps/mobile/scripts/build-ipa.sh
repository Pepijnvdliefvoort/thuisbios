#!/usr/bin/env bash
# Builds the unsigned Thuisbios.ipa on a macOS runner (needs Xcode and Node 24+, run `npm ci` first).
# SideStore / AltStore re-sign it on the phone with a free Apple ID.
set -euo pipefail

cd "$(dirname "$0")/.."

VERSION="$(node -p "require('./package.json').version")"
BUILD_NUMBER="${BUILD_NUMBER:-${GITHUB_RUN_NUMBER:-1}}"

# Copies www/ and capacitor.config.json into the Xcode project and refreshes the SPM package.
npx cap sync ios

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
