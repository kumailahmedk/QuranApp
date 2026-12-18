#!/usr/bin/env bash
# Builds an unsigned QuranMajeed.ipa for sideloading (Sideloadly / AltStore).
# The person installing it signs it with their own Apple ID, so no Apple Developer account is needed here.
#
#   npm run ios:ipa
#
# Output: ~/Downloads/QuranApp 2/QuranMajeed.ipa
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

if [ ! -d ios ]; then
  echo "No ios folder yet. Creating it (npx expo prebuild -p ios)…"
  npx expo prebuild -p ios
fi

cd ios
rm -rf build/ipa Payload
xcodebuild \
  -workspace QuranMajeed.xcworkspace \
  -scheme QuranMajeed \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build/ipa \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  build | grep -E "error:|BUILD (SUCCEEDED|FAILED)|\*\*" || true

APP="build/ipa/Build/Products/Release-iphoneos/QuranMajeed.app"
[ -d "$APP" ] || { echo "Build failed: $APP not found. See the errors above."; exit 1; }

mkdir -p Payload
cp -R "$APP" Payload/
rm -f "$ROOT/QuranMajeed.ipa"
zip -qry "$ROOT/QuranMajeed.ipa" Payload
rm -rf Payload

echo
echo "Done: $ROOT/QuranMajeed.ipa ($(du -h "$ROOT/QuranMajeed.ipa" | cut -f1))"
echo "Send this file to the person who will install it with Sideloadly."
