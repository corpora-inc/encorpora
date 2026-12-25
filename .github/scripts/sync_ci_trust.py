#!/usr/bin/env python3
"""Maintain the identical pre-checkout trust loader in every runnable CI job."""
from pathlib import Path
import sys

HELPER_COMMIT = '59f3d9b76e41c4f1be33b8eb1772dfab0e340395'
HELPER_SHA256 = '7fc90e9a0a7187722e56fbe11c57db523416fcf75c67ee4c2bca661c2514103f'
LOADER = '''      - name: Initialize verified client trust
        id: ci-trust
        shell: bash
        working-directory: ${{ runner.temp }}
        run: |
          python3 -I - <<'PY'
          import hashlib, http.client, os, pathlib, random, re, subprocess, sys, tempfile, time, urllib.error, urllib.request
          url = 'https://raw.githubusercontent.com/corpora-inc/encorpora/COMMIT/.github/scripts/ci_trust.py'
          class RejectRedirect(urllib.request.HTTPRedirectHandler):
              def redirect_request(self, *unused):
                  raise SystemExit('Unexpected CI trust helper redirect')
          opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), RejectRedirect())
          # Retry only a 5xx, a timeout or a dropped connection (.github/scripts/CI_TRUST.md).
          transient = (TimeoutError, ConnectionResetError, ConnectionAbortedError, BrokenPipeError)
          started = time.monotonic()
          for attempt, delay in enumerate((5, 15, 30, 60, 60, None), 1):
              try:
                  with opener.open(url, timeout=30) as response:
                      if response.url != url:
                          raise SystemExit('Unexpected CI trust helper redirect')
                      source = response.read(50001)
                  break
              except (OSError, ValueError, http.client.HTTPException) as error:
                  status = error.code if isinstance(error, urllib.error.HTTPError) else None
                  cause = error.reason if type(error) is urllib.error.URLError else error
                  name = type(cause).__name__ if status is None else f'HTTP {int(status)}'
                  print(f'CI trust helper download attempt {attempt} failed: {name}'[:200], file=sys.stderr, flush=True)
                  retry = isinstance(cause, transient) if status is None else 500 <= status <= 599
                  asked = (error.headers.get('Retry-After') or '').strip() if status and error.headers else ''
                  asked = min(int(asked), 60) if re.fullmatch('[0-9]{1,9}', asked) else 0
                  pause = None if delay is None else max(delay, asked) + random.random()
                  if not retry or pause is None or time.monotonic() - started + pause > 190:
                      raise SystemExit('CI trust helper download failed') from None
              time.sleep(pause)
          if hashlib.sha256(source).hexdigest() != 'SHA256':
              raise SystemExit('CI trust helper checksum mismatch')
          descriptor, name = tempfile.mkstemp(prefix='corpora-ci-bootstrap-', suffix='.py', dir=os.environ['RUNNER_TEMP'])
          try:
              with os.fdopen(descriptor, 'wb') as output:
                  output.write(source)
              subprocess.run([sys.executable, '-I', name, '--source-commit', 'COMMIT'], check=True)
          finally:
              pathlib.Path(name).unlink()
          PY
'''.replace('COMMIT', HELPER_COMMIT).replace('SHA256', HELPER_SHA256)


def synchronize(text):
    """Insert/update generated loaders while preserving all other YAML text."""
    import re
    # The block ends immediately before the following step, comment, or job.
    pattern = r'^      - name: Initialize verified client trust\n.*?^          PY\n'
    text = re.sub(pattern, '', text, flags=re.M | re.S)
    return text.replace('    steps:\n', '    steps:\n' + LOADER)


def main():
    workflows = Path(__file__).resolve().parents[1] / 'workflows'
    mismatches = []
    for path in sorted((*workflows.glob('*.yml'), *workflows.glob('*.yaml'))):
        original = path.read_text()
        expected = synchronize(original)
        if original != expected:
            mismatches.append(path.name)
            if '--write' in sys.argv:
                path.write_text(expected)
    if mismatches and '--write' not in sys.argv:
        raise SystemExit('Run python3 .github/scripts/sync_ci_trust.py --write: ' + ', '.join(mismatches))


if __name__ == '__main__':
    main()
