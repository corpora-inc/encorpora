"""Every job declares its own timeout.

Without `timeout-minutes` a hung job holds its pull request, the merge queue
or a release for GitHub's default of six hours. That happened to
`amp-database` four times in one week (three main pushes cancelled at 360
minutes, PR #2559 after 41). Size each value from the job's recent durations
(about 2-3x its p95, with room for npm/pip retries), not one blanket number.
"""

import importlib.util
from pathlib import Path

import yaml

WORKFLOWS = Path(__file__).resolve().parents[1] / 'workflows'


def test_every_job_declares_a_bounded_timeout():
    missing = []
    for path in sorted(WORKFLOWS.glob('*.y*ml')):
        jobs = yaml.safe_load(path.read_text())['jobs']
        for name, job in jobs.items():
            # A reusable-workflow call takes its timeouts from the jobs it runs.
            if 'uses' in job:
                continue
            timeout = job.get('timeout-minutes')
            if not isinstance(timeout, int) or not 1 <= timeout < 360:
                missing.append(f'{path.name}: {name} ({timeout!r})')
    assert not missing, 'jobs without a timeout under 360 minutes:\n' + '\n'.join(missing)


def test_every_job_outlasts_a_trust_bootstrap_that_retries_everything():
    """The loader and the helper's CA download can each use both
    addresses' retry windows plus a last 30 second attempt at each, and the Docker probes' own retries
    about 9 minutes more, before the job's own work starts."""
    spec = importlib.util.spec_from_file_location('ci_trust', Path(__file__).with_name('ci_trust.py'))
    trust = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(trust)
    needed = 2 * (trust.DOWNLOAD_RETRY_WINDOW + trust.SECOND_RETRY_WINDOW + 60) / 60 + 9
    short = [f'{path.name}: {name} ({job["timeout-minutes"]})'
             for path in sorted(WORKFLOWS.glob('*.y*ml'))
             for name, job in yaml.safe_load(path.read_text())['jobs'].items()
             if 'uses' not in job and job['timeout-minutes'] < needed]
    assert not short, f'jobs that need a timeout of at least {needed:.1f} minutes:\n' + '\n'.join(short)
