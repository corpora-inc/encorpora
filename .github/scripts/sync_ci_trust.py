#!/usr/bin/env python3
"""Maintain the identical pre-checkout trust loader in every runnable CI job."""
from pathlib import Path
import sys

HELPER_COMMIT = 'c7d51459fb1d39e164fe896956dad61d05933a45'
HELPER_SHA256 = '2476b23feb84409c24523996800844ae44d7b51ae80396000a9a86eb6e0e2ed0'
LOADER = '''      - name: Initialize verified client trust
        id: ci-trust
        shell: bash
        working-directory: ${{ runner.temp }}
        run: |
          python3 -I - <<'PY'
          import hashlib, http.client, os, pathlib, random, re, subprocess, sys, tempfile, time, urllib.error, urllib.request
          # The same file at the same commit: the API is asked only when the first address
          # is unavailable, and with no credential, since the trust store is not repaired yet.
          # One digest judges both (.github/scripts/CI_TRUST.md).
          first = urllib.request.Request('https://raw.githubusercontent.com/corpora-inc/encorpora/COMMIT/.github/scripts/ci_trust.py')
          second = urllib.request.Request('https://api.github.com/repos/corpora-inc/encorpora/contents/.github/scripts/ci_trust.py?ref=COMMIT',
                                          headers={'Accept': 'application/vnd.github.raw+json'})
          class RejectRedirect(urllib.request.HTTPRedirectHandler):
              def redirect_request(self, *unused):
                  raise SystemExit('Unexpected CI trust helper redirect')
          opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), RejectRedirect())
          # Retry only a 5xx, a timeout or a dropped connection. Anything else ends the job.
          transient = (TimeoutError, ConnectionResetError, ConnectionAbortedError, BrokenPipeError)
          def fetch(request, waits, window):
              started = time.monotonic()
              for attempt, delay in enumerate((*waits, None), 1):
                  try:
                      with opener.open(request, timeout=30) as response:
                          if response.url != request.full_url:
                              raise SystemExit('Unexpected CI trust helper redirect')
                          return response.read(50001)
                  except (OSError, ValueError, http.client.HTTPException) as error:
                      status = error.code if isinstance(error, urllib.error.HTTPError) else None
                      cause = error.reason if type(error) is urllib.error.URLError else error
                      name = type(cause).__name__ if status is None else f'HTTP {int(status)}'
                      print(f'CI trust helper download attempt {attempt} failed: {name} ({request.host})'[:200], file=sys.stderr, flush=True)
                      if not (isinstance(cause, transient) if status is None else 500 <= status <= 599):
                          raise SystemExit('CI trust helper download failed') from None
                      asked = (error.headers.get('Retry-After') or '').strip() if status and error.headers else ''
                      asked = min(int(asked), 60) if re.fullmatch('[0-9]{1,9}', asked) else 0
                      pause = None if delay is None else max(delay, asked) + random.random()
                  if pause is None or time.monotonic() - started + pause > window:
                      return None
                  time.sleep(pause)
          source = fetch(first, (5, 15, 30, 60, 60), 190)
          if source is None:
              source = fetch(second, (5, 15), 30)
          if source is None:
              raise SystemExit('CI trust helper download failed')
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
