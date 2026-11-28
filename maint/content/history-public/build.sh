#!/usr/bin/env bash
# Build the public maintenance history pack from the downloaded Service Difficulty Report files, sign it,
# verify it with harvest-core and install it into a packs root ready for `harvest serve`.
#
#   maint/content/history-public/build.sh SOURCES_DIR [DEST]     (DEST default: ~/.cache/harvest/packs/maint-history)
#
# SOURCES_DIR holds SDR-2020.csv ... SDR-2026.csv as downloaded (corpus.yaml records their URLs, sizes and
# SHA-256; a file that differs is refused). The signing key is DEST/../maint-dev/dev-key.pem when present
# (the development key of maint/content/dev-packs.sh), else HARVEST_SIGNING_KEY_FILE; development only.
# Writes DEST/build/maint-history/ (the signed pack), DEST/build/maint-history.registry.json (the fleet's
# harvest-assets/1 registry), DEST/build.json, DEST/pack.pub and DEST/root/ (installed).
set -euo pipefail
src="${1:?usage: build.sh SOURCES_DIR [DEST]}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
dest="${2:-$HOME/.cache/harvest/packs/maint-history}"
harvest="${HARVEST_BIN:-harvest}"
py="${HARVEST_PYTHON:-python3}"
bake="${HARVEST_BAKE:-harvest-bake}"
mkdir -p "$dest/build"
dest="$(cd "$dest" && pwd)"
if [ -z "${HARVEST_SIGNING_KEY_FILE:-}" ] && [ -f "$dest/../maint-dev/dev-key.pem" ]; then
  export HARVEST_SIGNING_KEY_FILE="$dest/../maint-dev/dev-key.pem"
fi
[ -n "${HARVEST_SIGNING_KEY_FILE:-}${HARVEST_SIGNING_KEY:-}" ] || { echo "build.sh: no signing key" >&2; exit 1; }
"$bake" pubkey > "$dest/pack.pub"
"$py" -m harvest_pipeline.maint.history build "$here/corpus.yaml" --sources "$src" \
  --pack-out "$dest/build/maint-history" --harvest "$harvest" --pubkey "$dest/pack.pub" > "$dest/build.json"
"$harvest" verify "$dest/build/maint-history" --pubkey "$dest/pack.pub"
if [ -d "$dest/root" ]; then
  (command -v trash >/dev/null && trash "$dest/root") || mv "$dest/root" "$dest/root.old.$(date +%s)"
fi
mkdir -p "$dest/root"
"$harvest" install "$dest/root" "$dest/build/maint-history" --pubkey "$dest/pack.pub"
echo "packs root: $dest/root   public key: $dest/pack.pub   registry: $dest/build/maint-history.registry.json"
echo "serve: $harvest serve $dest/root --pubkey $dest/pack.pub --records $dest/records.db"
