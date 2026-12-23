#!/usr/bin/env bash
# The public arcade on this machine, with every game on its shelf
# (docs/public-arcade.md, "Trying every game").
#
#   scripts/arcade-preview.sh start     # build what is committed here, and serve it
#   scripts/arcade-preview.sh refresh   # the same, after a commit
#   scripts/arcade-preview.sh restart   # serve the last build again
#   scripts/arcade-preview.sh stop
#   scripts/arcade-preview.sh status
#
# It builds a copy of HEAD, never the working tree: a half-made edit is not
# shown, and nothing here is written to. A build that fails leaves the last
# one up. Settings, in the environment or as KEY=value in $RUN/preview.env:
#   AMP_ARCADE_PREVIEW_RUN     where the copy, the builds and the logs go
#                              (the environment only)
#   AMP_ARCADE_PREVIEW_PORT    4500
#   AMP_ARCADE_PREVIEW_UNDER   a command to run the installs and build under;
#                              empty in the environment, none
#   AMP_PUBLIC_ARCADE_SHELF, AMP_PUBLIC_ARCADE_FREE_SECONDS
#                              scripts/lib/arcade-preview-copy.ts
set -euo pipefail
cd "$(dirname "$0")/../.."
REPO="$PWD"
RUN="${AMP_ARCADE_PREVIEW_RUN:-$HOME/.local/state/corpora/arcade-aplus/preview}"
mkdir -p "$RUN/deps"
RUN="$(cd "$RUN" && pwd -P)"
# What the caller says wins over the file.
if [ -f "$RUN/preview.env" ]; then
  while IFS='=' read -r key value; do
    case "$key" in '' | '#'*) continue ;; esac
    [ -n "${!key+set}" ] || export "$key=$value"
  done <"$RUN/preview.env"
fi
PORT="${AMP_ARCADE_PREVIEW_PORT:-4500}"
UNDER="${AMP_ARCADE_PREVIEW_UNDER:-}"
SRC="$RUN/src"

ours() { # the recorded process, only while it is this server
  [ -f "$RUN/server.pid" ] || return 1
  ps -o command= -p "$(cat "$RUN/server.pid")" 2>/dev/null | grep -q "arcade-preview.ts serve"
}
stop() {
  ours || return 0
  local pid; pid="$(cat "$RUN/server.pid")"
  kill "$pid"
  for _ in $(seq 1 50); do kill -0 "$pid" 2>/dev/null || return 0; sleep 0.1; done
  echo "Process $pid did not stop"; return 1
}
serve() {
  stop
  if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then echo "Port $PORT is taken by another process"; return 1; fi
  cd "$SRC/amp"
  nohup node --import tsx scripts/arcade-preview.ts serve --run "$RUN" --port "$PORT" \
    >"$RUN/server.log" 2>&1 </dev/null &
  echo $! >"$RUN/server.pid"
  cd "$REPO"
  for _ in $(seq 1 120); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/games" 2>/dev/null; then cat "$RUN/server.log"; return 0; fi
    ours || break
    sleep 0.5
  done
  echo "The server did not start:"; cat "$RUN/server.log"; return 1
}
# The copy: a clone that borrows this repository's objects, with only the
# files the arcade needs, put back to the commit before each build.
copy() {
  [ -d "$SRC/.git" ] || {
    git clone --quiet --shared --no-checkout "$REPO" "$SRC"
    git -C "$SRC" config lfs.storage "$(cd "$(git rev-parse --git-common-dir)" && pwd)/lfs"
  }
  # dynawalla: code the games import, as the image build has it.
  git -C "$SRC" sparse-checkout set --cone arcade dynawalla amp/src amp/scripts amp/docker amp/public
  git -C "$SRC" checkout --quiet --force --detach "$1"
}
# Installs once for each different set of dependencies, and links it: the
# games all have the same few.
deps() {
  local dir="$1" key at
  key="$(node -e '
    const lock = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    delete lock.name; delete lock.version;
    if (lock.packages?.[""]) { delete lock.packages[""].name; delete lock.packages[""].version; }
    console.log(require("crypto").createHash("sha256").update(JSON.stringify(lock)).digest("hex").slice(0, 16));
  ' "$dir/package-lock.json")"
  at="$RUN/deps/$key"
  if [ ! -f "$at/installed" ]; then
    mkdir -p "$at"
    cp "$dir/package.json" "$dir/package-lock.json" "$at/"
    (cd "$at" && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --ignore-scripts --no-audit --no-fund)
    touch "$at/installed"
  fi
  ln -sfn "$at/node_modules" "$dir/node_modules"
}
build() {
  local commit; commit="$(git rev-parse HEAD)"
  copy "$commit"
  deps "$SRC/amp"
  for lock in "$SRC"/arcade/games/*/package-lock.json; do deps "$(dirname "$lock")"; done
  deps "$SRC/arcade"
  (cd "$SRC/amp" && node --import tsx scripts/arcade-preview.ts build --run "$RUN" --commit "$commit")
}
one_at_a_time() {
  if [ -f "$RUN/refresh.pid" ] && ps -o command= -p "$(cat "$RUN/refresh.pid")" 2>/dev/null | grep -q arcade-preview.sh; then
    echo "Another start or refresh is running"; exit 1
  fi
  echo $$ >"$RUN/refresh.pid"
}
case "${1:-}" in
  start | refresh) one_at_a_time; $UNDER "$REPO/amp/scripts/arcade-preview.sh" build 2>&1 | tee "$RUN/build.log"; serve ;;
  build) build ;; # start and refresh, without the server
  restart) one_at_a_time; serve ;;
  stop) stop ;;
  status)
    if ours; then cat "$RUN/server.log"; else echo "Not running"; exit 1; fi ;;
  *) sed -n '2,22p' "$0"; exit 2 ;;
esac
