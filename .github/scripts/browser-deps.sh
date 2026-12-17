#!/usr/bin/env bash
# Install the system libraries browsers need: browser-deps.sh chromium [firefox webkit]
# Run it where Playwright is installed.
#
# The runner image lists Microsoft's package server, and that server now and then
# answers 403, which fails the whole apt update. Browsers need nothing from it, so
# it is dropped first. Anything else that fails is tried three times.
set -euo pipefail
sudo find /etc/apt/sources.list.d -type f \
  -exec grep -q 'packages\.microsoft\.com' {} \; -print -delete
for attempt in 1 2 3; do
  if npx playwright install-deps "$@"; then exit 0; fi
  echo "Browser libraries: attempt $attempt of 3 failed" >&2
  if [ "$attempt" -lt 3 ]; then sleep $((attempt * 15)); fi
done
exit 1
