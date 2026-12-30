"""Prevent pre-checkout trust regressions and unsafe database-service ordering."""
import contextlib
from email.message import Message
import hashlib
import http.client
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import io
import os
import ssl
import subprocess
import sys
import urllib.error

import yaml

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('sync_ci_trust', Path(__file__).with_name('sync_ci_trust.py'))
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)
EXPECTED = yaml.safe_load('steps:\n' + sync.LOADER)['steps'][0]
SCRIPT = EXPECTED['run'].split("python3 -I - <<'PY'\n", 1)[1].rsplit('\nPY', 1)[0]


HELPER_FIXTURE = b"print('verified fixture')\n"


def http_error(code, reason='Backend.max_conn reached', retry_after=None):
    headers = Message()
    if retry_after is not None:
        headers['Retry-After'] = retry_after
    return urllib.error.HTTPError('https://example.invalid', code, reason, headers, io.BytesIO(b'::error::remote body'))


def validate(workflow):
    if workflow.get('env', {}).get('NODE_OPTIONS') != '--use-openssl-ca':
        raise ValueError('workflow must select exclusive Node trust')
    for job in workflow['jobs'].values():
        if 'uses' in job:
            continue
        if job.get('services') or job.get('container'):
            raise ValueError('pre-step service/container requires independent trust review')
        forbidden = {'NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_SYSTEM_CA',
                     'NODE_TLS_REJECT_UNAUTHORIZED', 'GIT_SSL_NO_VERIFY',
                     'SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_CA_BUNDLE', 'GIT_SSL_CAINFO',
                     'GIT_SSL_CAPATH', 'REQUESTS_CA_BUNDLE', 'PIP_CERT', 'AWS_CA_BUNDLE',
                     'CLOUDSDK_CORE_CUSTOM_CA_CERTS_FILE', 'CARGO_HTTP_CAINFO', 'RUSTUP_USE_CURL'}
        if forbidden.intersection(job.get('env', {})):
            raise ValueError('job overrides workflow trust')
        if job['steps'][0] != EXPECTED:
            raise ValueError('first step must be the pinned loader without conditions')
        for step in job['steps']:
            if forbidden.intersection(step.get('env', {})):
                raise ValueError('step overrides workflow trust')


class WorkflowTrust(unittest.TestCase):
    def test_all_runnable_jobs_bootstrap_before_actions_and_services(self):
        paths = sorted((* (ROOT / '.github/workflows').glob('*.yml'),
                        * (ROOT / '.github/workflows').glob('*.yaml')))
        self.assertTrue(paths)
        jobs = 0
        for path in paths:
            with self.subTest(workflow=path.name):
                workflow = yaml.safe_load(path.read_text())
                validate(workflow)
                jobs += sum('uses' not in job for job in workflow['jobs'].values())
                self.assertEqual(sync.synchronize(path.read_text()), path.read_text())
        self.assertGreater(jobs, 0)

    def test_missing_conditional_tampered_and_inherited_directory_bootstrap_fail(self):
        import copy
        fixture = {'env': {'NODE_OPTIONS': '--use-openssl-ca'},
                   'jobs': {'test': {'steps': [EXPECTED], 'defaults': {'run': {'working-directory': 'not-checked-out'}}}}}
        validate(fixture)
        for mutation in ('missing', 'condition', 'checksum', 'directory', 'services', 'node'):
            with self.subTest(mutation=mutation):
                value = copy.deepcopy(fixture)
                job = value['jobs']['test']
                if mutation == 'missing': job['steps'] = [{'uses': 'actions/checkout@v4'}]
                if mutation == 'condition': job['steps'][0]['if'] = 'false'
                if mutation == 'checksum': job['steps'][0]['run'] = SCRIPT.replace(sync.HELPER_SHA256, '0' * 64)
                if mutation == 'directory': del job['steps'][0]['working-directory']
                if mutation == 'services': job['services'] = {'postgres': {'image': 'postgres:17-alpine'}}
                if mutation == 'node': job['env'] = {'NODE_OPTIONS': '--use-bundled-ca'}
                with self.assertRaises(ValueError): validate(value)

    def test_later_empty_null_or_custom_trust_settings_cannot_clear_bootstrap(self):
        for scope in ('job', 'step'):
            for name in ('NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_SYSTEM_CA',
                         'NODE_TLS_REJECT_UNAUTHORIZED', 'GIT_SSL_NO_VERIFY',
                         'SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_CA_BUNDLE', 'GIT_SSL_CAINFO',
                         'GIT_SSL_CAPATH', 'REQUESTS_CA_BUNDLE', 'PIP_CERT', 'AWS_CA_BUNDLE',
                         'CLOUDSDK_CORE_CUSTOM_CA_CERTS_FILE', 'CARGO_HTTP_CAINFO', 'RUSTUP_USE_CURL'):
                for value in ('', None, 'custom-setting'):
                    with self.subTest(scope=scope, name=name, value=value):
                        job = {'steps': [EXPECTED, {'uses': 'actions/checkout@v4'}]}
                        target = job if scope == 'job' else job['steps'][1]
                        target['env'] = {name: value}
                        with self.assertRaises(ValueError):
                            validate({'env': {'NODE_OPTIONS': '--use-openssl-ca'}, 'jobs': {'test': job}})

    def test_changes_to_any_protected_workflow_route_to_existing_ci_scripts_gate(self):
        import shlex
        ci = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())
        body = next(step['run'] for step in ci['jobs']['changes']['steps'] if step.get('id') == 'filter')
        line = next(line.strip() for line in body.splitlines() if line.strip().startswith('set_output ci_scripts '))
        pattern = shlex.split(line)[2]
        paths = [str(path.relative_to(ROOT)) for path in (ROOT / '.github/workflows').glob('*.yml')]
        for name in paths + ['.github/workflows/future.yaml', '.github/scripts/test_workflow_trust.py']:
            with self.subTest(path=name):
                result = subprocess.run(['grep', '-Eq', pattern], input=name + '\n', text=True)
                self.assertEqual(result.returncode, 0)
        result = subprocess.run(['grep', '-Eq', pattern], input='amp/src/ordinary.ts\n', text=True)
        self.assertEqual(result.returncode, 1)

    def test_loader_rejects_altered_bytes_before_execution(self):
        class Response(io.BytesIO):
            url = 'https://raw.githubusercontent.com/corpora-inc/encorpora/' + sync.HELPER_COMMIT + '/.github/scripts/ci_trust.py'
        with patch('urllib.request.build_opener') as opener, patch('subprocess.run') as run:
            opener.return_value.open.return_value = Response(b'forged script')
            with self.assertRaises(SystemExit): exec(compile(SCRIPT, '<loader>', 'exec'), {})
            run.assert_not_called()

    def test_loader_executes_only_verified_real_temporary_file(self):
        # Consumer pins track a published revision independently of new helper
        # source changes. Exercise execution with a checksum-bound fixture.
        helper = b"print('verified fixture')\n"
        script = SCRIPT.replace(sync.HELPER_SHA256, hashlib.sha256(helper).hexdigest())
        class Response(io.BytesIO):
            url = 'https://raw.githubusercontent.com/corpora-inc/encorpora/' + sync.HELPER_COMMIT + '/.github/scripts/ci_trust.py'
        def execute(args, **kwargs):
            self.assertEqual(args[:2], [sys.executable, '-I'])
            file = Path(args[2])
            self.assertEqual(file.read_bytes(), helper)
            self.assertEqual(file.stat().st_mode & 0o777, 0o600)
            self.assertTrue(kwargs['check'])
            return subprocess.CompletedProcess(args, 0)
        with tempfile.TemporaryDirectory() as temporary, patch.dict(os.environ, {'RUNNER_TEMP': temporary}), \
             patch('urllib.request.build_opener') as opener, patch('subprocess.run', side_effect=execute) as run:
            opener.return_value.open.return_value = Response(helper)
            exec(compile(script, '<loader>', 'exec'), {})
            run.assert_called_once()
            self.assertFalse(list(Path(temporary).iterdir()))

    def run_loader(self, *outcomes, elapsed=0):
        """Run the generated loader; each outcome is raised, or served as bytes."""
        url = 'https://raw.githubusercontent.com/corpora-inc/encorpora/' + sync.HELPER_COMMIT + '/.github/scripts/ci_trust.py'
        script = SCRIPT.replace(sync.HELPER_SHA256, hashlib.sha256(HELPER_FIXTURE).hexdigest())
        remaining, self.requests, self.sleeps, clock = list(outcomes), [], [], [0.0]
        self.sent = []
        def open_(request, timeout):
            self.requests.append((request.full_url, timeout))
            self.sent.append(request)
            clock[0] += elapsed
            outcome = remaining.pop(0)
            if isinstance(outcome, BaseException):
                raise outcome
            response = outcome if hasattr(outcome, 'read') else io.BytesIO(outcome)
            response.url = getattr(response, 'url', request.full_url)
            return response
        def sleep(seconds):
            self.sleeps.append(seconds)
            clock[0] += seconds
        self.url, self.log = url, io.StringIO()
        self.second = ('https://api.github.com/repos/corpora-inc/encorpora/contents/.github/scripts/ci_trust.py?ref='
                       + sync.HELPER_COMMIT)
        with tempfile.TemporaryDirectory() as temporary, patch.dict(os.environ, {'RUNNER_TEMP': temporary, 'GITHUB_TOKEN': 'ghs_unused'}), \
             patch('urllib.request.build_opener') as opener, patch('subprocess.run') as self.executed, \
             patch('time.sleep', sleep), patch('time.monotonic', lambda: clock[0]), \
             contextlib.redirect_stderr(self.log):
            opener.return_value.open.side_effect = open_
            exec(compile(script, '<loader>', 'exec'), {})

    def test_loader_retries_a_503_then_executes_the_verified_helper(self):
        self.run_loader(http_error(503), HELPER_FIXTURE)
        self.assertEqual(self.requests, [(self.url, 30)] * 2)
        self.executed.assert_called_once()
        self.assertEqual(self.log.getvalue(), 'CI trust helper download attempt 1 failed: HTTP 503 (raw.githubusercontent.com)\n')

    def test_loader_fails_when_both_addresses_are_unavailable(self):
        with self.assertRaisesRegex(SystemExit, 'download failed'):
            self.run_loader(*[http_error(503) for _ in range(9)], HELPER_FIXTURE)
        self.assertEqual([url for url, _ in self.requests], [self.url] * 6 + [self.second] * 3)
        self.assertEqual(len(self.sleeps), 7)
        self.assertTrue(120 <= sum(self.sleeps[:5]) <= 180)
        for slept, delay in zip(self.sleeps, (5, 15, 30, 60, 60, 5, 15)):
            self.assertTrue(delay <= slept < delay + 1)
        self.executed.assert_not_called()

    def test_loader_second_address_serves_the_same_verified_helper(self):
        self.run_loader(*[http_error(503) for _ in range(6)], HELPER_FIXTURE)
        self.assertEqual(self.requests[-1], (self.second, 30))
        self.executed.assert_called_once()

    def test_loader_wrong_bytes_from_the_second_address_are_final(self):
        with self.assertRaisesRegex(SystemExit, 'checksum mismatch'):
            self.run_loader(*[http_error(503) for _ in range(6)], b'forged', HELPER_FIXTURE)
        self.assertEqual(len(self.requests), 7)
        self.executed.assert_not_called()

    def test_loader_empty_or_wrong_bytes_from_the_first_address_never_reach_the_second(self):
        for body in (b'', b'forged'):
            with self.subTest(body=body):
                with self.assertRaisesRegex(SystemExit, 'checksum mismatch'):
                    self.run_loader(body, HELPER_FIXTURE)
                self.assertEqual(self.requests, [(self.url, 30)])
                self.executed.assert_not_called()

    def test_loader_final_failures_never_reach_or_leave_the_second_address(self):
        redirected = io.BytesIO(HELPER_FIXTURE)
        redirected.url = 'https://example.invalid/ci_trust.py'
        for failure in (http_error(404), http_error(403), http_error(429), ssl.SSLCertVerificationError(1, 'x'), redirected):
            for before in (0, 6):
                with self.subTest(failure=repr(failure), before=before):
                    with self.assertRaises(SystemExit):
                        self.run_loader(*[http_error(503) for _ in range(before)], failure, HELPER_FIXTURE)
                    self.assertEqual(len(self.requests), before + 1)
                    self.executed.assert_not_called()

    def test_loader_never_sends_a_credential(self):
        self.assertNotIn('env', EXPECTED)
        self.assertNotIn('TOKEN', SCRIPT)
        self.run_loader(*[http_error(503) for _ in range(8)], HELPER_FIXTURE)
        self.assertEqual({request.host for request in self.sent}, {'raw.githubusercontent.com', 'api.github.com'})
        for request in self.sent:
            self.assertLessEqual({*request.headers, *request.unredirected_hdrs}, {'Accept'})

    def test_loader_passes_on_the_sixth_attempt(self):
        self.run_loader(*[http_error(503) for _ in range(5)], HELPER_FIXTURE)
        self.assertEqual(self.requests, [(self.url, 30)] * 6)
        self.executed.assert_called_once()

    def test_loader_retry_after_only_lengthens_a_wait_within_the_window(self):
        for value, low in (('20', 20), ('86400', 60), ('1', 5), ('-9', 5), ('9' * 5000, 5), ('\u0663\u0660', 5),
                           ('Fri, 25 Dec 2026 12:00:00 GMT', 5), ('', 5)):
            with self.subTest(value=value[:40]):
                self.run_loader(http_error(503, retry_after=value), HELPER_FIXTURE)
                self.assertTrue(low <= self.sleeps[0] < low + 1, self.sleeps)
        with self.assertRaisesRegex(SystemExit, 'download failed'):
            self.run_loader(*[http_error(503, retry_after='60') for _ in range(9)])
        self.assertEqual([url for url, _ in self.requests], [self.url] * 4 + [self.second])
        with self.assertRaisesRegex(SystemExit, 'download failed'):
            self.run_loader(http_error(429, retry_after='1'), HELPER_FIXTURE)
        self.assertEqual(self.sleeps, [])

    def test_loader_and_helper_share_one_schedule(self):
        specification = importlib.util.spec_from_file_location('ci_trust', Path(__file__).with_name('ci_trust.py'))
        helper = importlib.util.module_from_spec(specification)
        specification.loader.exec_module(helper)
        waits = ', '.join(map(str, helper.DOWNLOAD_BACKOFF_SECONDS))
        self.assertIn(f'fetch(first, ({waits}), {helper.DOWNLOAD_RETRY_WINDOW})', SCRIPT)
        waits = ', '.join(map(str, helper.SECOND_BACKOFF_SECONDS))
        self.assertIn(f'fetch(second, ({waits}), {helper.SECOND_RETRY_WINDOW})', SCRIPT)
        self.assertIn(f'min(int(asked), {max(helper.DOWNLOAD_BACKOFF_SECONDS)})', SCRIPT)

    def test_loader_retries_timeouts_and_dropped_connections(self):
        class Dropped(io.BytesIO):
            def read(self, size=-1):
                raise ConnectionResetError
        for failure in (urllib.error.URLError(TimeoutError()), TimeoutError(), ConnectionResetError(),
                        urllib.error.URLError(ConnectionResetError()), http.client.RemoteDisconnected('closed'),
                        ConnectionAbortedError(), BrokenPipeError(), Dropped(), http_error(500), http_error(599)):
            with self.subTest(failure=repr(failure)):
                self.run_loader(failure, HELPER_FIXTURE)
                self.assertEqual(len(self.requests), 2)
                self.executed.assert_called_once()

    def test_loader_never_retries_a_final_failure(self):
        certificate = ssl.SSLCertVerificationError(1, 'certificate verify failed')
        for failure in (http_error(404), http_error(400), http_error(403), http_error(429), http_error(302),
                        http_error(600), certificate, urllib.error.URLError(certificate),
                        urllib.error.URLError(ssl.SSLError(1, 'handshake failure')),
                        urllib.error.URLError(ssl.SSLEOFError(8, 'EOF occurred')),
                        urllib.error.URLError(OSError('name resolution')), urllib.error.URLError('text'),
                        http.client.BadStatusLine('garbage'), http.client.IncompleteRead(b'')):
            with self.subTest(failure=repr(failure)):
                with self.assertRaisesRegex(SystemExit, 'download failed'):
                    self.run_loader(failure, HELPER_FIXTURE)
                self.assertEqual(len(self.requests), 1)
                self.assertEqual(self.sleeps, [])
                self.executed.assert_not_called()

    def test_loader_checksum_mismatch_and_redirect_are_final(self):
        redirected = io.BytesIO(HELPER_FIXTURE)
        redirected.url = 'https://example.invalid/ci_trust.py'
        for outcomes, message in (((b'forged',), 'checksum mismatch'), ((http_error(503), b'forged'), 'checksum mismatch'),
                                  ((redirected,), 'redirect')):
            with self.subTest(message=message, outcomes=len(outcomes)):
                with self.assertRaisesRegex(SystemExit, message):
                    self.run_loader(*outcomes, HELPER_FIXTURE)
                self.assertEqual(len(self.requests), len(outcomes))
                self.executed.assert_not_called()

    def test_loader_opener_refuses_a_redirect_that_would_end_in_a_503(self):
        import urllib.request
        from urllib.response import addinfourl
        requests = []
        class Redirecting(urllib.request.HTTPSHandler):
            def https_open(inner, request):
                requests.append(request.full_url)
                headers = Message()
                headers['Location'] = 'http://example.invalid/'
                response = addinfourl(io.BytesIO(b''), headers, request.full_url, 302)
                response.msg = 'Found'
                return response
        class Unavailable(urllib.request.HTTPHandler):
            def http_open(inner, request):
                requests.append(request.full_url)
                raise http_error(503)
        with patch('urllib.request.HTTPSHandler', Redirecting), patch('urllib.request.HTTPHandler', Unavailable), \
             patch('subprocess.run') as run, patch('time.sleep') as sleep:
            with self.assertRaisesRegex(SystemExit, 'redirect'):
                exec(compile(SCRIPT, '<loader>', 'exec'), {})
        self.assertEqual(len(requests), 1)
        sleep.assert_not_called()
        run.assert_not_called()

    def test_loader_malformed_redirect_is_final_and_leaks_nothing(self):
        import urllib.request
        from urllib.response import addinfourl
        requests = []
        class Redirecting(urllib.request.HTTPSHandler):
            def https_open(inner, request):
                requests.append(request.full_url)
                headers = Message()
                headers['Location'] = 'https://[REMOTE]/'  # urllib fails to parse this before redirect_request
                response = addinfourl(io.BytesIO(b''), headers, request.full_url, 302)
                response.msg = 'Found'
                return response
        log = io.StringIO()
        with patch('urllib.request.HTTPSHandler', Redirecting), patch('subprocess.run') as run, \
             patch('time.sleep') as sleep, contextlib.redirect_stderr(log):
            with self.assertRaisesRegex(SystemExit, '^CI trust helper download failed$'):
                exec(compile(SCRIPT, '<loader>', 'exec'), {})
        self.assertEqual(log.getvalue(), 'CI trust helper download attempt 1 failed: ValueError (raw.githubusercontent.com)\n')
        self.assertEqual(len(requests), 1)
        sleep.assert_not_called()
        run.assert_not_called()

    def test_loader_slow_timeouts_stop_at_the_retry_window(self):
        with self.assertRaisesRegex(SystemExit, 'download failed'):
            self.run_loader(*[TimeoutError() for _ in range(9)], elapsed=30)
        self.assertEqual([url for url, _ in self.requests], [self.url] * 4 + [self.second])

    def test_loader_log_never_carries_remote_text(self):
        hostile = 'x\n::error::y\r##[command]z' + 'a' * 400
        with self.assertRaises(SystemExit) as caught:
            self.run_loader(http_error(404, hostile))
        self.assertEqual(str(caught.exception), 'CI trust helper download failed')
        self.assertEqual(self.log.getvalue(), 'CI trust helper download attempt 1 failed: HTTP 404 (raw.githubusercontent.com)\n')

    def test_postgres_runs_after_bootstrap_with_owned_cleanup_and_original_database(self):
        for name, identifier in (('ci.yml', 'amp-database'), ('amp-deep-checks.yml', 'amp-browser'),
                                 ('amp-deep-checks.yml', 'amp-ui-sweep')):
            job = yaml.safe_load((ROOT / '.github/workflows' / name).read_text())['jobs'][identifier]
            self.assertNotIn('services', job)
            start, stop = job['steps'][1], job['steps'][-1]
            self.assertEqual(start['id'], 'ci-postgres')
            self.assertEqual(start['working-directory'], '${{ runner.temp }}')
            for value in ('postgres:17-alpine@sha256:', '--health-cmd', 'pg_isready -U amp',
                          'POSTGRES_USER=amp', 'POSTGRES_PASSWORD=amp', 'POSTGRES_DB=amp_test',
                          '--publish 127.0.0.1:5432:5432', '>> "$GITHUB_OUTPUT"', 'for attempt in {1..20}'):
                self.assertIn(value, start['run'])
            self.assertEqual(stop['if'], "${{ always() && steps.ci-postgres.outputs.container_id != '' }}")
            self.assertEqual(stop['env']['CI_POSTGRES_CONTAINER_ID'], '${{ steps.ci-postgres.outputs.container_id }}')
            self.assertIn('^[0-9a-f]{64}$', stop['run'])
            self.assertIn('docker rm --force --volumes "$CI_POSTGRES_CONTAINER_ID"', stop['run'])
            self.assertEqual(job['env']['AMP_TEST_DATABASE_URL'], 'postgres://amp:amp@127.0.0.1:5432/amp_test')


if __name__ == '__main__':
    unittest.main()
