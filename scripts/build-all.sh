#!/usr/bin/env bash
# One command for every app file:
#
#   npm run build:all              Android APK + AAB, and iPhone IPA
#   npm run build:all -- --android Android only
#   npm run build:all -- --ios     iPhone only
#
# Output: builds/<version>-<build>/QuranMajeed-<version>-<build>.apk / .aab / .ipa
#
# iPhone IPA:
#   - Default: unsigned IPA for sideloading (Sideloadly / AltStore). No Apple Developer account needed.
#   - App Store: set your Team ID first, e.g.  APPLE_TEAM_ID=AB12CD34EF npm run build:all
#     (needs a paid Apple Developer account, signed in under Xcode > Settings > Accounts).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
APP_NAME="QuranMajeed"

DO_ANDROID=1; DO_IOS=1
for a in "$@"; do
  case "$a" in
    --android) DO_IOS=0 ;;
    --ios) DO_ANDROID=0 ;;
    *) echo "Unknown option: $a"; exit 1 ;;
  esac
done
if [ "$(uname)" != "Darwin" ] && [ "$DO_IOS" = 1 ]; then
  echo "iPhone builds need a Mac with Xcode; building Android only."; DO_IOS=0
fi

step() { printf '\n\033[1;32m==> %s\033[0m\n' "$1"; }
fail() { printf '\n\033[1;31mStopped: %s\033[0m\n' "$1"; exit 1; }

# ---------------------------------------------------------------- checks
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)' \
  || fail "Node 22.13 or newer is needed (you have $(node -v)). Run: nvm use"
[ -d node_modules ] || { step "Installing packages"; npm install; }

# ---------------------------------------------------------------- version numbers
# Every store upload needs a higher build number, so it goes up by one on each run.
step "Raising the build number"
read -r VERSION BUILD < <(node -e '
  const fs = require("fs");
  const a = JSON.parse(fs.readFileSync("app.json", "utf8"));
  const e = a.expo;
  const n = Math.max(Number(e.android?.versionCode ?? 0), Number(e.ios?.buildNumber ?? 0)) + 1;
  e.android = { ...e.android, versionCode: n };
  e.ios = { ...e.ios, buildNumber: String(n) };
  fs.writeFileSync("app.json", JSON.stringify(a, null, 2) + "\n");
  console.log(e.version, n);
')
OUT="$ROOT/builds/$VERSION-$BUILD"
mkdir -p "$OUT"
echo "Version $VERSION, build $BUILD -> $OUT"

# ---------------------------------------------------------------- Android
if [ "$DO_ANDROID" = 1 ]; then
  # Java and the Android SDK from Android Studio, if the shell does not have them yet.
  if [ -z "${JAVA_HOME:-}" ] && [ -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]; then
    export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  fi
  if [ -z "${ANDROID_HOME:-}" ] && [ -d "$HOME/Library/Android/sdk" ]; then
    export ANDROID_HOME="$HOME/Library/Android/sdk"
  fi
  KEYTOOL="keytool"
  [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/keytool" ] && KEYTOOL="$JAVA_HOME/bin/keytool"

  # Upload key for Google Play: made once, then reused for every build.
  if [ ! -f android-keys/keystore.properties ]; then
    step "Creating your Android upload key (first time only)"
    command -v "$KEYTOOL" >/dev/null 2>&1 || fail "keytool not found. Install Android Studio, or set JAVA_HOME."
    mkdir -p android-keys
    PASS="$(openssl rand -hex 16)"
    "$KEYTOOL" -genkeypair -storetype PKCS12 -keystore android-keys/upload.keystore -alias upload \
      -keyalg RSA -keysize 2048 -validity 10000 -storepass "$PASS" -keypass "$PASS" \
      -dname "CN=Quran Majeed, O=Kumail Ahmed, C=PK" >/dev/null
    printf 'storeFile=upload.keystore\nstorePassword=%s\nkeyAlias=upload\nkeyPassword=%s\n' "$PASS" "$PASS" > android-keys/keystore.properties
    chmod 600 android-keys/keystore.properties
    echo "Saved in android-keys/. BACK THIS FOLDER UP: Google Play needs this same key for every future update."
  fi

  step "Preparing the Android project"
  npx expo prebuild -p android --clean --no-install >/dev/null
  grep -q "quran-app: release signing" android/app/build.gradle || fail "release signing was not added to android/app/build.gradle"

  step "Building APK and AAB (this takes a few minutes)"
  (cd android && ./gradlew --quiet assembleRelease bundleRelease) || fail "Android build failed. See the errors above."
  cp android/app/build/outputs/apk/release/app-release.apk "$OUT/$APP_NAME-$VERSION-$BUILD.apk"
  cp android/app/build/outputs/bundle/release/app-release.aab "$OUT/$APP_NAME-$VERSION-$BUILD.aab"
fi

# ---------------------------------------------------------------- iPhone
if [ "$DO_IOS" = 1 ]; then
  command -v xcodebuild >/dev/null 2>&1 || fail "Xcode is not installed."
  step "Preparing the iPhone project"
  npx expo prebuild -p ios >/dev/null
  cd ios
  rm -rf build/ipa build/archive build/export Payload

  if [ -n "${APPLE_TEAM_ID:-}" ]; then
    step "Building a signed IPA for the App Store (team $APPLE_TEAM_ID)"
    xcodebuild -workspace "$APP_NAME.xcworkspace" -scheme "$APP_NAME" -configuration Release \
      -destination 'generic/platform=iOS' -archivePath build/archive/$APP_NAME.xcarchive \
      DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic -allowProvisioningUpdates \
      archive | grep -E "error:|ARCHIVE (SUCCEEDED|FAILED)" || true
    [ -d "build/archive/$APP_NAME.xcarchive" ] || fail "iPhone archive failed. See the errors above."
    cat > build/ExportOptions.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
</dict></plist>
PLIST
    xcodebuild -exportArchive -archivePath build/archive/$APP_NAME.xcarchive -exportPath build/export \
      -exportOptionsPlist build/ExportOptions.plist -allowProvisioningUpdates | grep -E "error:|EXPORT (SUCCEEDED|FAILED)" || true
    IPA="$(ls build/export/*.ipa 2>/dev/null | head -1)"
    [ -n "$IPA" ] || fail "IPA export failed. See the errors above."
    cp "$IPA" "$OUT/$APP_NAME-$VERSION-$BUILD.ipa"
  else
    step "Building an unsigned IPA for sideloading"
    xcodebuild -workspace "$APP_NAME.xcworkspace" -scheme "$APP_NAME" -configuration Release \
      -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath build/ipa \
      CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
      build | grep -E "error:|BUILD (SUCCEEDED|FAILED)" || true
    APP="build/ipa/Build/Products/Release-iphoneos/$APP_NAME.app"
    [ -d "$APP" ] || fail "iPhone build failed. See the errors above."
    mkdir -p Payload && cp -R "$APP" Payload/
    zip -qry "$OUT/$APP_NAME-$VERSION-$BUILD.ipa" Payload && rm -rf Payload
  fi
  cd "$ROOT"
fi

step "Done"
ls -lh "$OUT" | awk 'NR>1 {print "  " $5 "  " $9}'
echo
echo "APK: install directly on Android phones."
echo "AAB: upload to Google Play Console."
[ -z "${APPLE_TEAM_ID:-}" ] && [ "$DO_IOS" = 1 ] && echo "IPA: unsigned; install with Sideloadly or AltStore. For the App Store, run again with APPLE_TEAM_ID set."
open "$OUT" 2>/dev/null || true
