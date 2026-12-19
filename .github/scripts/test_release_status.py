"""amp/scripts/release-status.sh against canned GitHub and health responses.

A stub `gh` answers `gh api <path>` from a dictionary and a stub `curl` answers
the health endpoints, so nothing calls the network.
"""
import json
import os
from pathlib import Path
import subprocess

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / 'amp/scripts/release-status.sh'
# encorpora#2952: bb5c417f1 (touches amp/) and b68d85f51 (does not) landed in
# one push on 2026-12-18; CI ran only on b68d85f51. c4edc5283 is the AMP commit
# before them.
AMP = 'bb5c417f187993af5bb0006fd8678dce943d34ec'
HEAD_OF_PUSH = 'b68d85f51ed434349579f3ae3ce983898610c063'
OLDER = 'c4edc52830ef503d693f98cfceb4bd16e98fa10e'
PROD = 'https://prod.test'
STAGE = 'https://stage.test'


def commit(sha, subject):
    return {'sha': sha, 'commit': {'message': subject}}


def ci(suite, status='completed'):
    return {'workflow_runs': [{'name': 'CI', 'check_suite_id': suite, 'status': status}]}


def checks(*runs):
    return {'check_runs': [{'name': name, 'conclusion': result if result in ('success', 'failure', 'skipped') else None,
                            'status': 'completed' if result in ('success', 'failure', 'skipped') else result,
                            'completed_at': at} for name, result, at in runs]}


def responses(head_run, older_run=None):
    green = checks(('amp', 'success', '2026-12-18T06:20:40Z'), ('ci-gate', 'success', '2026-12-18T06:20:55Z'))
    return {
        'repos/corpora-inc/encorpora/commits?sha=main&path=amp&per_page=100': [
            commit(AMP, 'feat(amp): aln-pilot (#2948)'), commit(OLDER, 'fix(amp): the class header (#2932)')],
        'repos/corpora-inc/encorpora/commits?sha=main&per_page=100': [
            commit(HEAD_OF_PUSH, 'feat(uni): pm (#2949)'), commit(AMP, 'feat(amp): aln-pilot (#2948)'),
            commit(OLDER, 'fix(amp): the class header (#2932)')],
        f'repos/corpora-inc/encorpora/compare/{AMP}...main?per_page=10': {'commits': [{'sha': HEAD_OF_PUSH}]},
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={AMP}&event=push&per_page=20': {'workflow_runs': []},
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={HEAD_OF_PUSH}&event=push&per_page=20': ci(2),
        f'repos/corpora-inc/encorpora/commits/{AMP}/pulls': [{'number': 2948, 'merged_at': '2026-12-18T23:02:52Z'}],
        f'repos/corpora-inc/encorpora/commits/{HEAD_OF_PUSH}/pulls': [{'number': 2949, 'merged_at': '2026-12-18T23:02:52Z'}],
        # The queue's run reports `amp-quick`, never `amp`.
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={AMP}&per_page=20': ci(1),
        'repos/corpora-inc/encorpora/check-suites/1/check-runs?filter=latest&per_page=100': checks(
            ('amp-quick', 'success', '2026-12-18T22:57:52Z'), ('ci-gate', 'success', '2026-12-18T23:02:38Z')),
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={HEAD_OF_PUSH}&per_page=20': ci(2, head_run[0]),
        'repos/corpora-inc/encorpora/check-suites/2/check-runs?filter=latest&per_page=100': head_run[1],
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={OLDER}&per_page=20': ci(3),
        'repos/corpora-inc/encorpora/check-suites/3/check-runs?filter=latest&per_page=100': older_run or green,
    }


GREEN_HEAD = ('completed', checks(('amp', 'success', '2026-12-18T23:34:11Z'), ('ci-gate', 'success', '2026-12-18T23:34:49Z')))


def run(tmp_path, api, live, *args):
    bin_dir = tmp_path / 'bin'
    bin_dir.mkdir(exist_ok=True)
    (tmp_path / 'api.json').write_text(json.dumps(api))
    (tmp_path / 'health.json').write_text(json.dumps(live))
    stub = '#!/usr/bin/env python3\nimport json, sys\n'
    (bin_dir / 'gh').write_text(stub + (
        "if sys.argv[1:3] == ['auth', 'status']: sys.exit(0)\n"
        f"api = json.load(open({str(tmp_path / 'api.json')!r}))\n"
        "if sys.argv[1] != 'api' or sys.argv[2] not in api: sys.exit('no fixture: ' + ' '.join(sys.argv[1:]))\n"
        "print(json.dumps(api[sys.argv[2]]))\n"))
    (bin_dir / 'curl').write_text(stub + (
        f"live = json.load(open({str(tmp_path / 'health.json')!r}))\n"
        "url = sys.argv[-1]\n"
        "if url not in live: sys.exit(22)\n"
        "print(json.dumps(live[url]))\n"))
    for name in ('gh', 'curl'):
        (bin_dir / name).chmod(0o755)
    env = {**os.environ, 'PATH': f"{bin_dir}:{os.environ['PATH']}", 'AMP_PROD_URL': PROD, 'AMP_STAGE_URL': STAGE}
    return subprocess.run(['bash', str(SCRIPT), *args], env=env, capture_output=True, text=True, check=True).stdout


def health(sha):
    return {'commit': sha, 'builtAt': '2026-12-18T06:44:46Z'}


LIVE = {f'{PROD}/api/v1/health': health(OLDER)}


def test_a_commit_inside_a_push_is_green_by_the_push_heads_run(tmp_path):
    status = json.loads(run(tmp_path, responses(GREEN_HEAD), LIVE, '--json'))
    assert status['main_head'] == AMP
    assert status['green'] == {'commit': AMP, 'verdict': 'green (via b68d85f51ed4, same amp/ tree)',
                               'at': '2026-12-18T23:34:49Z'}
    assert status['prod'] == {'url': PROD, 'commit': OLDER, 'built': '2026-12-18T06:44:46Z',
                              'reachable': True, 'behind_green': 1}
    assert status['stage']['reachable'] is False and status['stage']['behind_green'] is None
    text = run(tmp_path, responses(GREEN_HEAD), LIVE)
    assert 'main head     bb5c417f1879  green (via b68d85f51ed4, same amp/ tree) · feat(amp): aln-pilot (#2948)' in text
    assert 'newest green  bb5c417f1879  (via b68d85f51ed4, same amp/ tree) · feat(amp): aln-pilot (#2948)' in text
    assert 'prod is 1 amp commits behind main and 1 behind green.' in text
    assert 'stage is unreachable.' in text


@pytest.mark.parametrize('head_run, verdict', [
    (('in_progress', checks(('amp', 'in_progress', None))), 'pending: CI running or queued, via b68d85f51ed4, same amp/ tree'),
    (('completed', checks(('amp', 'failure', '2026-12-18T23:30:00Z'), ('ci-gate', 'failure', '2026-12-18T23:31:00Z'))),
     'red: amp failure, ci-gate failure, via b68d85f51ed4, same amp/ tree'),
    # A later push that did not touch amp/ skips `amp`: no result, no verdict.
    (('completed', checks(('amp', 'skipped', None), ('ci-gate', 'success', '2026-12-18T23:31:00Z'))),
     'not run: cancelled, skipped or superseded'),
])
def test_the_push_heads_other_verdicts(tmp_path, head_run, verdict):
    status = json.loads(run(tmp_path, responses(head_run), LIVE, '--json'))
    assert status['head_verdict'] == verdict
    assert status['green']['commit'] == OLDER and status['green']['verdict'] == 'green'
    assert status['prod']['behind_green'] == 0


def test_a_red_commit_keeps_its_own_verdict(tmp_path):
    api = responses(GREEN_HEAD)
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={AMP}&per_page=20'] = ci(4)
    api['repos/corpora-inc/encorpora/check-suites/4/check-runs?filter=latest&per_page=100'] = checks(
        ('amp', 'failure', '2026-12-18T23:30:00Z'), ('ci-gate', 'failure', '2026-12-18T23:31:00Z'))
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['head_verdict'] == 'red: amp failure, ci-gate failure'
    assert status['green']['commit'] == OLDER


def test_a_later_push_never_judges_a_commit(tmp_path):
    # Its CI chose tests by its own changes, not the commit's.
    api = responses(GREEN_HEAD)
    api[f'repos/corpora-inc/encorpora/commits/{HEAD_OF_PUSH}/pulls'] = [{'number': 2949, 'merged_at': '2026-12-18T23:29:17Z'}]
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['head_verdict'] == 'not run: cancelled, skipped or superseded'
    assert status['green']['commit'] == OLDER


def test_the_head_of_a_push_is_never_judged_by_another(tmp_path):
    # Its own run, cancelled, is its verdict.
    api = responses(GREEN_HEAD)
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={AMP}&event=push&per_page=20'] = ci(1)
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['head_verdict'] == 'not run: cancelled, skipped or superseded'
    assert status['green']['commit'] == OLDER


def test_production_on_a_main_commit_outside_amp_is_placed_by_its_tree(tmp_path):
    # A manual deploy of main's head (b68d85f51) runs bb5c417f1's amp/ tree.
    status = json.loads(run(tmp_path, responses(GREEN_HEAD), {f'{PROD}/api/v1/health': health(HEAD_OF_PUSH)}, '--json'))
    assert status['prod']['behind_green'] == 0
