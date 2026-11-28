#!/usr/bin/env bash
# A development build for a connected iPad or iPhone, installed and launched with devicectl:
#   APPLE_DEVELOPMENT_TEAM=<team> MAINT_IOS_DEVICE=<device id> maint/app/scripts/build-ios.sh
# Automatic development signing for inc.corpora.maint; no team, identity or device is written
# into the repository. The generated Xcode project (src-tauri/gen/apple) is not committed.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${APPLE_DEVELOPMENT_TEAM:?set APPLE_DEVELOPMENT_TEAM (the development team id)}"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/.cache/harvest/target-maint-ios}"
scripts/bundle-packs.sh
[ -f src-tauri/icons/icon.icns ] || npx tauri icon public/icon.svg -o src-tauri/icons >/dev/null
[ -d src-tauri/gen/apple ] || npx tauri ios init --ci
nice -n 20 npx tauri ios build --debug --export-method debugging
APP_PATH="$(find src-tauri/gen/apple/build -name '*.app' -path '*iphoneos*' -maxdepth 6 | head -1)"
IPA="$(find src-tauri/gen/apple/build -name '*.ipa' -maxdepth 4 | head -1)"
echo "app: ${APP_PATH:-none}  ipa: ${IPA:-none}"
if [ -n "${MAINT_IOS_DEVICE:-}" ]; then
  xcrun devicectl device install app --device "$MAINT_IOS_DEVICE" "${IPA:-$APP_PATH}"
  xcrun devicectl device process launch --device "$MAINT_IOS_DEVICE" --terminate-existing inc.corpora.maint
fi
