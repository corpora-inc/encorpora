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
# A game fix: it changes arcade/ only, and the api image builds the games.
GAME = '7cc870192f0e3a1d5b9c4e6f8a0b2d4c6e8f0a1b'
# Its push run: CI ran the arcade's jobs and `ci-gate`, and no `amp` (GitHub
# names a skipped `amp` job by its unevaluated expression, so none is listed).
GAME_PASSED = [('ci-gate', 'success', '2026-12-23T20:58:00Z')]
GAME_FAILED = [('ci-gate', 'failure', '2026-12-23T20:58:00Z')]
PROD = 'https://prod.test'
STAGE = 'https://stage.test'


def commit(sha, subject, date=None):
    return {'sha': sha, 'commit': {'message': subject, 'committer': {'date': date}}}


def ci(suite, status='completed', event='push'):
    return {'workflow_runs': [{'name': 'CI', 'check_suite_id': suite, 'status': status, 'event': event}]}


def checks(*runs):
    return {'check_runs': [{'name': name, 'conclusion': result if result in ('success', 'failure', 'skipped') else None,
                            'status': 'completed' if result in ('success', 'failure', 'skipped') else result,
                            'completed_at': at} for name, result, at in runs]}


def responses(head_run, older_run=None):
    green = checks(('amp', 'success', '2026-12-18T06:20:40Z'), ('ci-gate', 'success', '2026-12-18T06:20:55Z'))
    return {
        'repos/corpora-inc/encorpora/commits?sha=main&path=amp&per_page=100': [
            commit(AMP, 'feat(amp): aln-pilot (#2948)'), commit(OLDER, 'fix(amp): the class header (#2932)')],
        # The other directories the images are built from (amp/release-inputs.txt).
        'repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100': [],
        'repos/corpora-inc/encorpora/commits?sha=main&path=dynawalla&per_page=100': [],
        'repos/corpora-inc/encorpora/commits?sha=main&per_page=100': [
            commit(HEAD_OF_PUSH, 'feat(uni): pm (#2949)'), commit(AMP, 'feat(amp): aln-pilot (#2948)'),
            commit(OLDER, 'fix(amp): the class header (#2932)')],
        f'repos/corpora-inc/encorpora/compare/{AMP}...main?per_page=10': {'commits': [{'sha': HEAD_OF_PUSH}]},
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={AMP}&event=push&per_page=20': {'workflow_runs': []},
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={HEAD_OF_PUSH}&event=push&per_page=20': ci(2),
        f'repos/corpora-inc/encorpora/commits/{AMP}/pulls': [{'number': 2948, 'merged_at': '2026-12-18T23:02:52Z'}],
        f'repos/corpora-inc/encorpora/commits/{HEAD_OF_PUSH}/pulls': [{'number': 2949, 'merged_at': '2026-12-18T23:02:52Z'}],
        # The queue's run reports `amp-quick`, never `amp`.
        f'repos/corpora-inc/encorpora/actions/runs?head_sha={AMP}&per_page=20': ci(1, event='merge_group'),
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
    assert status['green'] == {'commit': AMP, 'verdict': 'green (via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees)',
                               'at': '2026-12-18T23:34:49Z'}
    assert status['prod'] == {'url': PROD, 'commit': OLDER, 'built': '2026-12-18T06:44:46Z',
                              'reachable': True, 'behind_green': 1}
    assert status['stage']['reachable'] is False and status['stage']['behind_green'] is None
    text = run(tmp_path, responses(GREEN_HEAD), LIVE)
    assert 'main head     bb5c417f1879  green (via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees) · feat(amp): aln-pilot (#2948)' in text
    assert 'newest green  bb5c417f1879  (via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees) · feat(amp): aln-pilot (#2948)' in text
    assert 'prod is 1 release commits behind main and 1 behind green.' in text
    assert 'stage is unreachable.' in text


@pytest.mark.parametrize('head_run, verdict', [
    (('in_progress', checks(('amp', 'in_progress', None))), 'pending: CI running or queued, via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees'),
    (('completed', checks(('amp', 'failure', '2026-12-18T23:30:00Z'), ('ci-gate', 'failure', '2026-12-18T23:31:00Z'))),
     'red: amp failure, ci-gate failure, via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees'),
    # The head's run passed and ran no `amp`: skipped, never green.
    (('completed', checks(('ci-gate', 'success', '2026-12-18T23:31:00Z'))),
     'skipped: CI ran no amp check; the rest passed, via b68d85f51ed4, same amp/ arcade/ dynawalla/ trees'),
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


def game_on_top(run_of_game):
    """main: a game fix (arcade/ only) pushed alone after the AMP commit OLDER."""
    api = responses(GREEN_HEAD)
    api['repos/corpora-inc/encorpora/commits?sha=main&path=amp&per_page=100'] = [commit(OLDER, 'fix(amp): the class header (#2932)')]
    api['repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100'] = [commit(GAME, 'Fernpatience: the hint (#3179)')]
    api['repos/corpora-inc/encorpora/commits?sha=main&per_page=100'] = [
        commit(GAME, 'Fernpatience: the hint (#3179)'), commit(OLDER, 'fix(amp): the class header (#2932)')]
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={GAME}&per_page=20'] = ci(5)
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={GAME}&event=push&per_page=20'] = ci(5)
    api['repos/corpora-inc/encorpora/check-suites/5/check-runs?filter=latest&per_page=100'] = run_of_game
    return api


def test_a_commit_that_changes_only_the_arcade_is_a_release(tmp_path):
    # 2026-12-23: three game fixes sat on main behind production, because only
    # commits touching amp/ counted. The images are built from arcade/ too.
    api = game_on_top(checks(*GAME_PASSED))
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME
    assert status['green'] == {'commit': GAME, 'verdict': f'green (amp passed in {OLDER[:12]})', 'at': '2026-12-23T20:58:00Z'}
    assert status['prod']['behind_green'] == 1
    text = run(tmp_path, api, LIVE)
    assert 'commits touching amp/ arcade/ dynawalla/' in text
    assert f'main head     7cc870192f0e  green (amp passed in {OLDER[:12]}) · Fernpatience: the hint (#3179)' in text
    assert 'prod is 1 release commits behind main and 1 behind green.' in text


def test_a_red_game_on_top_of_a_green_amp_commit_is_not_the_newest_green(tmp_path):
    api = game_on_top(checks(*GAME_FAILED))
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME and status['head_verdict'] == 'red: ci-gate failure'
    assert status['green']['commit'] == OLDER and status['prod']['behind_green'] == 0


def test_a_green_game_on_top_of_a_red_amp_commit_is_held(tmp_path):
    # CI ran no AMP check for the game commit: its run says nothing about the
    # app under it. The poll passes over it, so it is not the newest green.
    older_amp = 'b' * 40
    red = checks(('amp', 'failure', '2026-12-23T20:40:00Z'), ('ci-gate', 'failure', '2026-12-23T20:41:00Z'))
    green = checks(('amp', 'success', '2026-12-02T00:20:00Z'), ('ci-gate', 'success', '2026-12-02T00:30:00Z'))
    api = game_on_top(checks(*GAME_PASSED))
    api['repos/corpora-inc/encorpora/check-suites/3/check-runs?filter=latest&per_page=100'] = red
    api['repos/corpora-inc/encorpora/commits?sha=main&path=amp&per_page=100'] += [commit(older_amp, 'older amp', '2026-12-01T00:00:00Z')]
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={older_amp}&per_page=20'] = ci(7)
    api['repos/corpora-inc/encorpora/check-suites/7/check-runs?filter=latest&per_page=100'] = green
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME
    assert status['head_verdict'] == f'held: amp failed in {OLDER[:12]}'
    assert status['green']['commit'] == older_amp


def test_a_game_over_a_red_game_is_green_when_amp_last_passed(tmp_path):
    # A red game's run failed in the game's own job and ran no `amp`: it says
    # nothing about the app. The game that fixes it is not held by it.
    red_game = 'd' * 40
    api = game_on_top(checks(*GAME_PASSED))
    api['repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100'] += [commit(red_game, 'Foldfox: a slow press')]
    api['repos/corpora-inc/encorpora/commits?sha=main&per_page=100'] = [
        commit(GAME, 'Fernpatience: the hint (#3179)'), commit(red_game, 'Foldfox: a slow press'),
        commit(OLDER, 'fix(amp): the class header (#2932)')]
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={red_game}&per_page=20'] = ci(9)
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={red_game}&event=push&per_page=20'] = ci(9)
    api['repos/corpora-inc/encorpora/check-suites/9/check-runs?filter=latest&per_page=100'] = checks(*GAME_FAILED)
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME and status['head_verdict'] == f'green (amp passed in {OLDER[:12]})'
    # The red game's run was cancelled before any verdict: it proves nothing.
    api['repos/corpora-inc/encorpora/check-suites/9/check-runs?filter=latest&per_page=100'] = checks()
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['head_verdict'] == f'held: no finished CI run for {red_game[:12]}'
    assert status['green']['commit'] == OLDER


def test_a_game_over_an_amp_commit_whose_run_is_still_going_is_held(tmp_path):
    # `amp` passed and the run's other jobs are still going: its verdict is to come.
    api = game_on_top(checks(*GAME_PASSED))
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={OLDER}&per_page=20'] = ci(3, status='in_progress')
    api['repos/corpora-inc/encorpora/check-suites/3/check-runs?filter=latest&per_page=100'] = checks(
        ('amp', 'success', '2026-12-23T20:40:00Z'), ('ci-gate', 'queued', None))
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME and status['head_verdict'] == f'held: CI is running for {OLDER[:12]}'


def test_a_game_over_a_red_kit_commit_is_held(tmp_path):
    # CI runs `amp` for a change to the arcade kit, which is outside amp/. Red
    # there holds the next game, though the amp/ commit under both is green.
    kit = 'e' * 40
    api = game_on_top(checks(*GAME_PASSED))
    api['repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100'] += [commit(kit, 'Arcade kit: the bar')]
    api['repos/corpora-inc/encorpora/commits?sha=main&per_page=100'] = [
        commit(GAME, 'Fernpatience: the hint (#3179)'), commit(kit, 'Arcade kit: the bar'),
        commit(OLDER, 'fix(amp): the class header (#2932)')]
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={kit}&per_page=20'] = ci(9)
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={kit}&event=push&per_page=20'] = ci(9)
    api['repos/corpora-inc/encorpora/check-suites/9/check-runs?filter=latest&per_page=100'] = checks(
        ('amp', 'failure', '2026-12-23T20:40:00Z'), ('ci-gate', 'failure', '2026-12-23T20:41:00Z'))
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME and status['head_verdict'] == f'held: amp failed in {kit[:12]}'
    assert status['green']['commit'] == OLDER


def test_a_game_over_an_amp_commit_ci_ran_no_amp_for_is_held(tmp_path):
    # A film lesson changes amp/ and nothing AMP's checks cover: CI passes and
    # runs no `amp`. It is no release. CI checked nothing for a change to the
    # app, so the game after it waits for a run that checks the app.
    film, older_amp = 'f' * 40, 'b' * 40
    green_amp = checks(('amp', 'success', '2026-12-23T20:50:00Z'), ('ci-gate', 'success', '2026-12-23T20:58:00Z'))
    api = game_on_top(checks(*GAME_PASSED))
    api['repos/corpora-inc/encorpora/commits?sha=main&path=amp&per_page=100'] = [
        commit(film, 'Film: a lesson'), commit(older_amp, 'older amp')]
    api['repos/corpora-inc/encorpora/commits?sha=main&per_page=100'] = [
        commit(GAME, 'Fernpatience: the hint (#3179)'), commit(film, 'Film: a lesson'), commit(older_amp, 'older amp')]
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={film}&per_page=20'] = ci(8)
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={film}&event=push&per_page=20'] = ci(8)
    api['repos/corpora-inc/encorpora/check-suites/8/check-runs?filter=latest&per_page=100'] = checks(
        ('ci-gate', 'success', '2026-12-23T20:31:00Z'))
    api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={older_amp}&per_page=20'] = ci(7)
    api['repos/corpora-inc/encorpora/check-suites/7/check-runs?filter=latest&per_page=100'] = green_amp
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME
    assert status['head_verdict'] == f'held: amp/ changed in {film[:12]}, and CI ran no amp check for it'
    assert status['green']['commit'] == older_amp
    # The film itself, at the head of main, is skipped: no release.
    api['repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100'] = []
    api['repos/corpora-inc/encorpora/commits?sha=main&per_page=100'] = [commit(film, 'Film: a lesson'), commit(older_amp, 'older amp')]
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == film and status['head_verdict'] == 'skipped: CI ran no amp check; the rest passed'
    assert status['green']['commit'] == older_amp


def test_the_queues_run_is_never_a_skipped_push(tmp_path):
    # Every main commit has the queue's run: `amp-quick` and `ci-gate`, no
    # `amp`. Only a push run that ran no `amp` is skipped; AMP here is inside
    # a push, and the head's run is still going.
    api = responses(('in_progress', checks(('amp', 'in_progress', None))))
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['head_verdict'].startswith('pending: CI running or queued, via b68d85f51ed4')


def test_a_game_at_the_head_of_a_push_that_changed_amp_is_green_by_its_own_run(tmp_path):
    # One push: AMP (amp/), then a game. CI ran once, on the game, over both
    # changes, so the game is not held. AMP alone is another arcade tree, which
    # no run tested: it is not green.
    api = responses(GREEN_HEAD)
    api['repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100'] = [commit(HEAD_OF_PUSH, 'Plumrow: the fix (#2949)')]
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == HEAD_OF_PUSH and status['head_verdict'] == 'green'
    assert status['green']['commit'] == HEAD_OF_PUSH


def test_release_commits_are_ordered_by_main_then_by_date(tmp_path):
    # The API lists one directory at a time. main's own list orders the merged
    # list; a commit older than main's newest 100 is placed by its date.
    old_game, older_amp = 'a' * 40, 'b' * 40
    red = checks(('amp', 'success', '2026-12-23T20:50:00Z'), ('ci-gate', 'failure', '2026-12-23T20:58:00Z'))
    green = checks(('amp', 'success', '2026-12-02T00:20:00Z'), ('ci-gate', 'success', '2026-12-02T00:30:00Z'))
    api = game_on_top(red)
    api['repos/corpora-inc/encorpora/check-suites/3/check-runs?filter=latest&per_page=100'] = red
    api['repos/corpora-inc/encorpora/commits?sha=main&path=amp&per_page=100'] += [commit(older_amp, 'older amp', '2026-12-01T00:00:00Z')]
    api['repos/corpora-inc/encorpora/commits?sha=main&path=arcade&per_page=100'] += [commit(old_game, 'old game', '2026-12-02T00:00:00Z')]
    for sha, suite in ((old_game, 6), (older_amp, 7)):
        api[f'repos/corpora-inc/encorpora/actions/runs?head_sha={sha}&per_page=20'] = ci(suite)
        api[f'repos/corpora-inc/encorpora/check-suites/{suite}/check-runs?filter=latest&per_page=100'] = green
    status = json.loads(run(tmp_path, api, LIVE, '--json'))
    assert status['main_head'] == GAME and status['green']['commit'] == old_game
    assert status['prod']['behind_green'] == -1
