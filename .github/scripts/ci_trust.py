#!/usr/bin/env python3
"""Select checksum-verified CI roots and refresh an idle Ubuntu Docker daemon.

Run before checkout with workflow-level NODE_OPTIONS=--use-openssl-ca. This
protects subsequent clients; it cannot protect the runner's initial downloads.
"""
import argparse
import hashlib
import http.client
import json
import os
from pathlib import Path
import random
import re
import shutil
import shlex
import ssl
import stat
import subprocess
import sys
import tempfile
import time
import types
import urllib.error
import urllib.request

CA_URL = ('https://raw.githubusercontent.com/corpora-inc/encorpora/'
          '33231bb934b125f4386b7ab00a112259e5eb29f6/'
          'corpan/infra/terraform/tls-trust/ca-certificates.pem')
# The same file at the same commit from GitHub's API. Used only when CA_URL is
# unavailable, and held to the same CA_SHA256.
CA_SECOND_URL = ('https://api.github.com/repos/corpora-inc/encorpora/contents/'
                 'corpan/infra/terraform/tls-trust/ca-certificates.pem'
                 '?ref=33231bb934b125f4386b7ab00a112259e5eb29f6')
CA_SHA256 = '796f1389bfea13c0ed78f663b765baaff54a508e5483786bd6ece73c5e3e3cbe'
WINDOWS_ASSETS = {'windows_trust_inventory.py': ('82afa68fa562894d041de9b92e94ae7152838ca85f1fa6ab291b37b899d7cc51', 20000), 'windows_trust_repair.py': ('fb286be0facd0c752bf9910cdcd2ef739e022dc6e7fa4cd6b1e152ca635ed8c5', 40000), 'windows-trust-public-certificates.json': ('38b76c3e74dc30c2feb31bcd81f194b8cc03d49f2e25a06b8769b34c9d37bb8e', 40000)}
BLOCKED = {
    '7dd78d5f4f13459a83dff9abbba62edbaf6f2d102bf257fd712f4d9f2746ed8d',
    'f2edaaff3d9b701fb4d14c9f285f8c0bad90fc3bcc1fa07d47f4718edaba34a5',
    'd7a7a0fb5d7e2731d771e9484ebcdef71d5f0c3e0a2948782bc83ee0ea699ef4',
    '86a1ecba089c4a8d3bbe2734c612ba341d813e043cf9e8a862cd5c57a36bbe6b',
}
HOSTS = [f'{kind}-{variant}-{prefix}emudhra.we-have-a-problem.com'
         for kind in ('dv', 'ov', 'ev') for variant in ('g3b', 'g3c')
         for prefix in ('', 'aaa-')]
VALID_CONTROL = 'registry.k8s.io/pause:3.10'
# A pull gets three attempts, 5 s then 15 s apart. The incident timeout sits above
# Docker's own 15 s registry limit so its diagnostic arrives before the kill. The
# shared budget stops a degraded network retrying through all twelve hosts.
PULL_BACKOFF_SECONDS = (5, 15)
INCIDENT_PULL_TIMEOUT = 20
INCIDENT_RETRY_BUDGET = 6
CONTROL_PULL_TIMEOUT = 30
# The host's 503s come in spells, so six attempts are spread over about three
# minutes. No attempt starts after the window: test_workflow_timeouts.py keeps
# every job's limit above two full retries.
DOWNLOAD_BACKOFF_SECONDS = (5, 15, 30, 60, 60)
DOWNLOAD_RETRY_WINDOW = 190
SECOND_BACKOFF_SECONDS = (5, 15)
SECOND_RETRY_WINDOW = 30
# Go's form for a request that failed before any HTTP response: Get "url": cause
TRANSPORT_FAILURE = re.compile(r'\b(?:get|head) "https://[^"]+": ')
# Positive evidence that a registry answered over HTTP (lowercased daemon
# text): an error code from a response body, or an HTTP status. Only these
# prove a finished, trusted handshake for the valid control; a local failure
# (context canceled, no space, containerd socket) never does.
HTTP_ANSWER = re.compile(
    r'^error response from daemon: (?:'
    r'(?:toomanyrequests|unauthorized|denied|unknown|manifest unknown|name unknown|unsupported):'
    r'|received unexpected http status: [45]\d\d\b'
    r'|pull access denied for '
    r'|manifest for \S+ not found'
    r'|no matching manifest for '
    r'|unsupported manifest media type'
    r'|(?:get|head) "https://[^"]+": (?:toomanyrequests|unauthorized|denied):'
    r'|.*\bunexpected status (?:from (?:head|get) request to|code) https://\S+: [45]\d\d\b'
    r')')


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class RejectRedirect(urllib.request.HTTPRedirectHandler):
    """Refuse before following, so another address can never cause a retry."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        fp.close()
        raise RuntimeError('unexpected trust asset redirect')


def transient_download_failure(error):
    """True only for a 5xx status, a timeout or a dropped connection.

    Everything else is final: 4xx, DNS, and every TLS or certificate failure
    (ssl.SSLError is none of the types below, even when urllib wraps it).
    http.client.IncompleteRead is final too: it can stand for a certificate
    failure, because SSLCertVerificationError is a ValueError and the chunk
    parser turns any ValueError into it.
    """
    if isinstance(error, urllib.error.HTTPError):
        return 500 <= error.code <= 599
    cause = error.reason if isinstance(error, urllib.error.URLError) else error
    return isinstance(cause, (TimeoutError, ConnectionResetError, ConnectionAbortedError,
                              BrokenPipeError))


def requested_wait(error):
    """Seconds from a 5xx response's Retry-After, capped at the longest wait.

    Only the plain seconds form counts. The value can lengthen a wait, never
    shorten one, add an attempt or extend the window.
    """
    headers = error.headers if isinstance(error, urllib.error.HTTPError) else None
    value = (headers.get('Retry-After') or '').strip() if headers else ''
    return min(int(value), max(DOWNLOAD_BACKOFF_SECONDS)) if re.fullmatch('[0-9]{1,9}', value) else 0


def fetch(opener, request, limit, redirect_message, waits, window):
    """Read at most limit bytes from one address; None once its tries run out.

    Only a transient failure is retried or leads to None. Every other failure
    raises, so it can reach neither another try nor another address.
    """
    started = time.monotonic()
    for attempt, delay in enumerate((*waits, None), 1):
        try:
            with opener.open(request, timeout=30) as response:
                require(response.url == request.full_url, redirect_message)
                return response.read(limit)
        except (OSError, ValueError, http.client.HTTPException) as error:
            # Name the failure by status or type. The reason phrase and body are
            # remote text, and a header error can quote the token.
            cause = error.reason if type(error) is urllib.error.URLError else error
            name = f'HTTP {error.code}' if isinstance(error, urllib.error.HTTPError) else type(cause).__name__
            print(log_line(f'CI trust download attempt {attempt} failed: {name} ({request.host})'),
                  file=sys.stderr, flush=True)
            if not transient_download_failure(error):
                # Unchained: these exceptions can quote remote text in a traceback.
                raise RuntimeError(f'CI trust download failed: {name}') from None
            pause = None if delay is None else max(delay, requested_wait(error)) + random.random()
        if pause is None or time.monotonic() - started + pause > window:
            return None
        time.sleep(pause)


def api_request(url):
    """A raw-contents request, with the job's token to escape the anonymous limit.

    The token travels only in this header, to api.github.com. Redirects are
    refused, and the header is one urllib never copies to a redirected request.
    """
    require(url.startswith('https://api.github.com/'), 'unexpected API address')
    request = urllib.request.Request(url, headers={'Accept': 'application/vnd.github.raw+json'})
    token = os.environ.get('GITHUB_TOKEN', '')
    if re.fullmatch(r'[A-Za-z0-9_.-]+', token):
        request.add_unredirected_header('Authorization', 'Bearer ' + token)
    return request


def download(opener, url, limit, redirect_message, second_url=None):
    """Bytes from the pinned address, or from the second when it is unavailable.

    The caller verifies whatever arrives against one digest. Bytes from either
    address end the download, so a mismatch is always final.
    """
    data = fetch(opener, urllib.request.Request(url), limit, redirect_message,
                 DOWNLOAD_BACKOFF_SECONDS, DOWNLOAD_RETRY_WINDOW)
    if data is None and second_url:
        data = fetch(opener, api_request(second_url), limit, redirect_message,
                     SECOND_BACKOFF_SECONDS, SECOND_RETRY_WINDOW)
    require(data is not None, 'CI trust download failed: no address answered')
    return data


def fingerprints(data):
    certificates = re.findall(rb'-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----', data, re.S)
    require(bool(certificates), 'unclassified certificate file')
    return {hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem.decode('ascii'))).hexdigest()
            for pem in certificates}


def verify_ca(data):
    require(hashlib.sha256(data).hexdigest() == CA_SHA256, 'CA checksum mismatch')
    hashes = fingerprints(data)
    require(len(hashes) >= 50 and not hashes & BLOCKED, 'CA content rejected')
    require(b'PRIVATE KEY' not in data, 'CA file contains key material')


def selected_environment(bundle, empty):
    return {name: str(bundle if not name.endswith(('DIR', 'CAPATH')) else empty)
            for name in ('SSL_CERT_FILE', 'SSL_CERT_DIR', 'CURL_CA_BUNDLE',
                         'GIT_SSL_CAINFO', 'GIT_SSL_CAPATH', 'REQUESTS_CA_BUNDLE',
                         'PIP_CERT', 'AWS_CA_BUNDLE', 'CLOUDSDK_CORE_CUSTOM_CA_CERTS_FILE',
                         'CARGO_HTTP_CAINFO')}


def protected(path):
    for value in (path, *path.parents):
        item = value.lstat()
        require(not value.is_symlink() and item.st_uid == 0 and not item.st_mode & 0o022,
                'unprotected host trust path')


def harden_distribution_sources(share, sources, allow_hardening):
    """Remove write access from a bounded, root-owned distribution CA tree.

    Some hosted Ubuntu images make these public sources world-writable. Check
    every object before changing permissions; never follow links or touch the
    other children of /usr/share. Containers must arrive with protected sources.
    """
    require(sources.parent == share, 'unexpected distribution source location')
    protected(share.parent)
    pending, records = [sources], []
    item = share.lstat()
    require(stat.S_ISDIR(item.st_mode) and item.st_uid == 0,
            'untrusted distribution source directory')
    records.append((share, item))
    while pending:
        path = pending.pop()
        item = path.lstat()
        require(item.st_uid == 0 and (stat.S_ISDIR(item.st_mode) or stat.S_ISREG(item.st_mode)),
                'unknown distribution source owner or type')
        require(not stat.S_ISREG(item.st_mode) or item.st_nlink == 1,
                'hard-linked distribution source requires review')
        records.append((path, item))
        require(len(records) <= 4096, 'distribution source tree exceeds review bound')
        if stat.S_ISDIR(item.st_mode):
            pending.extend(path.iterdir())
    require(allow_hardening or not any(item.st_mode & 0o022 for _, item in records),
            'container distribution sources require protected permissions')
    changed = 0
    for path, expected in sorted(records, key=lambda record: len(record[0].parts)):
        protected(path.parent)
        flags = os.O_RDONLY | os.O_NOFOLLOW
        if stat.S_ISDIR(expected.st_mode):
            flags |= os.O_DIRECTORY
        descriptor = os.open(path, flags)
        try:
            current = os.fstat(descriptor)
            require((current.st_dev, current.st_ino, current.st_uid, current.st_mode, current.st_nlink) ==
                    (expected.st_dev, expected.st_ino, expected.st_uid, expected.st_mode, expected.st_nlink),
                    'distribution source changed during hardening')
            mode = stat.S_IMODE(current.st_mode)
            if mode & 0o022:
                os.fchmod(descriptor, mode & ~0o022)
                changed += 1
            after = os.fstat(descriptor)
            visible = path.lstat()
            require(after.st_uid == 0 and not after.st_mode & 0o022 and
                    (not stat.S_ISREG(after.st_mode) or after.st_nlink == 1) and
                    (visible.st_dev, visible.st_ino, visible.st_mode) ==
                    (after.st_dev, after.st_ino, after.st_mode),
                    'distribution source hardening not retained')
        finally:
            os.close(descriptor)
    return {'source_objects_checked': len(records), 'source_permissions_hardened': changed}


def run(arguments, timeout=60, **kwargs):
    return subprocess.run(arguments, capture_output=True, text=True, timeout=timeout, check=True,
                          env={'PATH': '/usr/sbin:/usr/bin:/sbin:/bin', 'LANG': 'C'}, **kwargs)


def host_plan(configuration, sources, local):
    original = configuration.read_text()
    lines, changed = [], 0
    for line in original.splitlines(keepends=True):
        name = line.strip()
        if name and not name.startswith(('#', '!')):
            relative = Path(name)
            require(not relative.is_absolute() and '..' not in relative.parts, 'unknown CA configuration path')
            source = sources / relative
            if fingerprints(source.read_bytes()) & BLOCKED:
                line = '!' + line
                changed += 1
        lines.append(line)
    quarantined = []
    for file in local.rglob('*.crt'):
        hashes = fingerprints(file.read_bytes())
        if hashes & BLOCKED:
            require(not hashes - BLOCKED, 'mixed custom CA bundle requires review')
            quarantined.append(file)
    return original, ''.join(lines), changed, quarantined


def store_fingerprints(directory):
    hashes = set()
    for file in directory.iterdir():
        if file.is_file():
            data = file.read_bytes()
            if b'-----BEGIN CERTIFICATE-----' in data:
                hashes |= fingerprints(data)
    require(len(hashes) >= 50, 'Linux CA store unexpectedly narrow')
    return hashes


def container_context():
    marker = Path('/.dockerenv')
    return marker.is_file() and not marker.is_symlink()


def repair_linux_store():
    require(sys.platform == 'linux' and os.geteuid() == 0 and os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted', 'isolated GitHub-hosted Ubuntu root action required')
    configuration = Path('/etc/ca-certificates.conf')
    sources, local = Path('/usr/share/ca-certificates'), Path('/usr/local/share/ca-certificates')
    permissions = harden_distribution_sources(sources.parent, sources, not container_context())
    for path in (configuration, sources, local):
        protected(path)
    current_roots = store_fingerprints(Path('/etc/ssl/certs'))
    original, patched, disabled, quarantine = host_plan(configuration, sources, local)
    for file in quarantine:
        protected(file)
    backup = Path('/var/lib/corpora-ci-trust')
    backup.mkdir(mode=0o700, exist_ok=True)
    protected(backup)
    saved = backup / ('configuration-' + hashlib.sha256(original.encode()).hexdigest())
    if not saved.exists():
        with saved.open('x') as stream:
            os.chmod(saved, 0o600)
            stream.write(original)
    else:
        protected(saved)
        require(saved.read_text() == original, 'host backup collision')
    for file in quarantine:
        destination = backup / (hashlib.sha256(file.read_bytes()).hexdigest() + '.crt')
        require(not destination.exists(), 'quarantine destination exists')
        file.rename(destination)
    if patched != original:
        # Configuration is a root-owned regular file in a protected directory.
        configuration.write_text(patched)
    # Preserve an already clean image's exact published bundle and hashed layout.
    # Disable source roots regardless, so a later package hook cannot restore them.
    regenerated = bool(current_roots & BLOCKED)
    if regenerated:
        run(['/usr/sbin/update-ca-certificates', '--fresh'])
    require(not store_fingerprints(Path('/etc/ssl/certs')) & BLOCKED, 'affected Linux anchors remain')
    return {'disabled_distribution_roots': disabled, 'quarantined_local_roots': len(quarantine),
            'regenerated': regenerated, **permissions}



def log_line(text):
    """Keep untrusted command output on one bounded line of the public log."""
    # Docker echoes registry response bodies. Dropping line breaks and '##[' stops
    # a remote host issuing a workflow command; '::' only works at a line start.
    return re.sub(r'''[^\w .,:;/'"()=@%+<>-]+''', ' ', text, flags=re.ASCII).strip()[:200]


def command_output(error):
    output = error.stderr or error.stdout or ''
    # TimeoutExpired keeps raw bytes even in text mode.
    return log_line(output.decode('utf-8', 'replace') if isinstance(output, bytes) else output)


def report_pull_failure(target, attempt, error):
    # Stdout stays reserved for the single JSON result.
    print(json.dumps({'docker_pull': target, 'attempt': attempt, 'error': type(error).__name__,
                      'stderr': command_output(error)}), file=sys.stderr, flush=True)


def require_incident_rejections(args):
    """Require an explicit certificate rejection from Docker for every host.

    Exit 0 and HTTP-level answers fail at once. Only a failure that reached no
    verdict is retried, and a host passes only on an explicit rejection.
    """
    retries = INCIDENT_RETRY_BUDGET
    for host in HOSTS:
        for attempt, delay in enumerate((*PULL_BACKOFF_SECONDS, None), 1):
            try:
                run(args + ['pull', host + '/corpora-ca-check:unused'], timeout=INCIDENT_PULL_TIMEOUT)
            except subprocess.TimeoutExpired as error:
                failure, retryable = error, True
            except subprocess.CalledProcessError as error:
                diagnostic = (error.stderr or '').strip().lower()
                # Go 1.26.10 / 1.27.3 also reject distrusted intermediate keys
                # after chain construction. Accept only the bare rejection;
                # policy/usage failures append details and are inconclusive.
                if ('certificate signed by unknown authority' in diagnostic or
                        diagnostic.endswith('tls: failed to verify certificate: '
                                            'x509: no valid chains built')):
                    break
                # A daemon error without Go's transport form is an HTTP-level answer,
                # 5xx included, or an unknown failure. An answer means TLS finished and
                # the daemon trusted that chain. These hosts are DNS round robin, so a
                # retry could reach another backend and erase the evidence.
                failure, retryable = error, ('error response from daemon:' not in diagnostic or
                                             TRANSPORT_FAILURE.search(diagnostic))
            else:
                raise RuntimeError('Docker accepted an incident test endpoint')
            report_pull_failure(host, attempt, failure)
            require(retryable and delay is not None and retries > 0,
                    'Docker incident path is accepted or inconclusive')
            retries -= 1
            time.sleep(delay)


def pull_valid_control(args):
    """Require a trusted TLS session with a public registry: a pull, or an
    HTTP status answer from it (HTTP_ANSWER). A 429 quota, 5xx or
    unauthorized response needs a finished handshake with a trusted chain, so
    a registry's anonymous rate limit cannot fail the job. Anything else
    (transport, certificate, or local daemon failures) is retried within the
    bound, then fatal."""
    for attempt, delay in enumerate((*PULL_BACKOFF_SECONDS, None), 1):
        try:
            run(args + ['pull', VALID_CONTROL], timeout=CONTROL_PULL_TIMEOUT)
            return 'pulled'
        except subprocess.CalledProcessError as error:
            diagnostic = (error.stderr or '').strip().lower()
            if (HTTP_ANSWER.search(diagnostic)
                    and not any(word in diagnostic for word in ('x509', 'certificate', 'tls:'))):
                report_pull_failure(VALID_CONTROL, attempt, error)
                return 'http answer'
            report_pull_failure(VALID_CONTROL, attempt, error)
            if delay is None:
                raise
            time.sleep(delay)
        except subprocess.TimeoutExpired as error:
            report_pull_failure(VALID_CONTROL, attempt, error)
            if delay is None:
                raise
            time.sleep(delay)


def refresh_docker():
    docker = shutil.which('docker')
    if not docker:
        return {'available': False}
    # An ordinary user can inspect this hosted daemon; no credentialed config is used.
    with tempfile.TemporaryDirectory(prefix='corpora-docker-') as directory:
        args = [docker, '--config', directory]
        require(not run(args + ['ps', '-aq']).stdout.strip(),
                'start job services after trust bootstrap; preserve existing containers')
        run(['sudo', '-n', '/bin/systemctl', 'restart', 'docker'])
        require(not run(args + ['ps', '-aq']).stdout.strip(), 'unexpected containers after daemon refresh')
        require_incident_rejections(args)
        control = pull_valid_control(args)
    return {'available': True, 'incident_certificate_rejections': len(HOSTS), 'valid_control': True,
            'valid_control_result': control}


def repair_windows_store(source_commit, root, bundle, empty):
    """Load only same-commit assets whose independent digests match this helper."""
    require(isinstance(source_commit, str) and re.fullmatch(r'[0-9a-f]{40}', source_commit),
            'Windows bootstrap requires an immutable --source-commit')
    context = ssl.create_default_context(cafile=str(bundle))
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}),
                                        urllib.request.HTTPSHandler(context=context),
                                        RejectRedirect())
    payloads = {}
    for name, (digest, limit) in WINDOWS_ASSETS.items():
        url = ('https://raw.githubusercontent.com/corpora-inc/encorpora/' + source_commit +
               '/.github/scripts/' + name)
        data = download(opener, url, limit + 1, 'unexpected Windows trust asset redirect')
        require(len(data) <= limit and hashlib.sha256(data).hexdigest() == digest,
                'Windows trust asset checksum or size mismatch')
        payloads[name] = data
    # Verify every asset before any import or native operation. Execute exactly
    # the verified bytes, rather than reopening a potentially replaced file.
    for name, data in payloads.items():
        path = root / name
        with path.open('xb') as output:
            output.write(data)
        path.chmod(0o600)
    modules = {}
    for name in ('windows_trust_inventory.py', 'windows_trust_repair.py'):
        module = types.ModuleType('_corpora_' + name[:-3])
        module.__file__ = str(root / name)
        module.__source_sha256__ = WINDOWS_ASSETS[name][0]
        exec(compile(payloads[name], module.__file__, 'exec'), module.__dict__)
        modules[name] = module
    return modules['windows_trust_repair.py'].repair(
        modules['windows_trust_inventory.py'],
        payloads['windows-trust-public-certificates.json'], bundle, empty)


def bootstrap(clients_only=False, source_commit=None):
    require(os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted', 'GitHub-hosted Actions execution required')
    require(not any(os.environ.get(name) for name in ('NODE_EXTRA_CA_CERTS', 'NODE_USE_SYSTEM_CA', 'NODE_TLS_REJECT_UNAUTHORIZED', 'GIT_SSL_NO_VERIFY')), 'custom Node/Git trust or bypass setting requires review')
    options = shlex.split(os.environ.get('NODE_OPTIONS', ''))
    require(options.count('--use-openssl-ca') == 1 and not any(flag.split('=', 1)[0] in ('--use-bundled-ca', '--use-system-ca') for flag in options),
            'workflow must select Node OpenSSL trust before actions')
    if sys.platform == 'win32':
        require(not clients_only, 'Windows job-container mode is unsupported')
        require(isinstance(source_commit, str) and re.fullmatch(r'[0-9a-f]{40}', source_commit),
                'Windows bootstrap requires an immutable --source-commit')
    parent = Path(os.environ['RUNNER_TEMP'])
    require(parent.is_dir() and '\n' not in str(parent) and '\r' not in str(parent), 'invalid runner temporary path')
    root = parent / 'corpora-ci-trust-v1'
    root.mkdir(mode=0o700)  # Existing/symlinked state is refused before download or activation.
    root.chmod(0o700)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), RejectRedirect())
    data = download(opener, CA_URL, 300001, 'unexpected CA redirect', CA_SECOND_URL)
    verify_ca(data)  # No bundle activation or environment output before the digest check.
    bundle, empty = root / 'ca-certificates.pem', root / 'empty'
    bundle.write_bytes(data)
    bundle.chmod(0o600)
    empty.mkdir(mode=0o700)
    environment = selected_environment(bundle, empty)
    environment['RUSTUP_USE_CURL'] = '1'
    host = None
    container_store = None
    docker = {'available': False}
    windows = None
    if sys.platform == 'linux':
        if clients_only:
            require(container_context() and os.geteuid() == 0, 'Linux job-container root context required')
            container_store = repair_linux_store()
        else:
            require(not container_context(), 'job containers must select --clients-only mode')
            source = str(Path(__file__).resolve())
            result = run(['sudo', '-n', '/usr/bin/env', 'GITHUB_ACTIONS=true', 'RUNNER_ENVIRONMENT=github-hosted', sys.executable, '-I', source, '--repair-linux-store'])
            host = json.loads(result.stdout)
            docker = refresh_docker()
    elif sys.platform == 'win32':
        windows = repair_windows_store(source_commit, root, bundle, empty)
    with Path(os.environ['GITHUB_ENV']).open('a') as stream:
        for name, value in environment.items():
            stream.write(name + '=' + value + '\n')
    return {'ca_sha256': CA_SHA256, 'selected_bundle': str(bundle), 'host': host, 'container_store': container_store, 'docker': docker, 'windows': windows,
            'scope': 'job clients only; host/bootstrap unverified' if clients_only else 'subsequent job clients; initial runner downloads unverified'}


def failure_report(error):
    report = {'ok': False, 'error': str(error) if isinstance(error, RuntimeError) else type(error).__name__}
    # Windows inventories stay internal, so only Linux commands add their output.
    if sys.platform == 'linux' and isinstance(error, (subprocess.CalledProcessError, subprocess.TimeoutExpired)):
        report.update(command=log_line(' '.join(map(str, error.cmd))), output=command_output(error))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--repair-linux-store', action='store_true')
    mode.add_argument('--clients-only', action='store_true', help='repair Linux job-container trust as container root; never refresh the host daemon')
    parser.add_argument('--source-commit', help='full immutable helper commit used for verified Windows sibling assets')
    options = parser.parse_args()
    try:
        print(json.dumps(repair_linux_store() if options.repair_linux_store else bootstrap(options.clients_only, options.source_commit), sort_keys=True))
    except (RuntimeError, OSError, ValueError, subprocess.SubprocessError) as error:
        print(json.dumps(failure_report(error)))
        raise SystemExit(1)
