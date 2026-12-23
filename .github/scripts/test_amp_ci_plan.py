import errno
import json
import os
from pathlib import Path
import re
import subprocess

import pytest
import yaml

from amp_ci_plan import (COMPLETENESS_TEST, MIN_SHARD_SECONDS, RATCHET_TEST, RELEASE_REASON, ROOT, SHARDS, WEIGHTS,
                         browser_entries, browser_inputs, file_weights, github_outputs, plan, release_inputs, split,
                         test_catalog as catalog)


def test_single_database_regression_does_not_rebuild_or_sweep_unrelated_suites():
    result = plan(['amp/tests/trial-exhaustion.integration.ts'])
    assert result['database'] == ['tests/trial-exhaustion.integration.ts']
    assert result['typecheck']
    for key in ('core', 'build', 'browser', 'browser_scripts', 'content', 'native'):
        assert not result[key], key


def test_unit_entrypoint_and_browser_entrypoint_are_independent():
    result = plan(['amp/tests/frontier.test.ts', 'amp/scripts/verify-multiselect-ui.ts'])
    assert result['core'] == ['tests/frontier.test.ts']
    assert result['browser_scripts'] == ['scripts/verify-multiselect-ui.ts']
    assert result['typecheck']
    assert not any(result[key] for key in ('database', 'build', 'browser', 'content'))


@pytest.mark.parametrize('path', ['amp/scripts/verify-no-flash-ui.ts', 'amp/scripts/no-flash-judge.ts'])
def test_the_no_flash_guard_runs_only_as_its_sharded_matrix(path):
    result = plan([path])
    assert result['browser'] and not result['browser_scripts'], result
    assert result['typecheck']


@pytest.mark.parametrize('path', ['amp/docs/deployment.md', 'amp/README.md', 'amp/AGENTS.md'])
def test_documentation_does_not_start_expensive_jobs(path):
    result = plan([path])
    assert not any(value for key, value in result.items()
                   if key not in ('reasons', 'mode', 'affected', 'shards', 'shard_ids'))
    assert result['shards'] == {'core': [[]], 'database': [[]]}


def test_ui_screens_keep_unit_build_browser_coverage_without_database_or_inventory():
    result = plan(['amp/src/web/app/LegacyApp.tsx'])
    assert result['core'] == catalog(ROOT)['core']
    assert all(result[key] for key in ('build', 'typecheck', 'colors', 'browser'))
    assert not result['database'] and not result['content']
    # Shared print styles and figures retain inventory coverage.
    for path in ('amp/src/web/ui/tokens.css', 'amp/src/web/Figure.tsx'):
        assert plan([path])['content']


@pytest.mark.parametrize('path', [
    'amp/src/server/app.ts', 'amp/src/account/routes.ts', 'amp/src/billing/routes.ts',
    'amp/src/parent-consent/routes.ts', 'amp/src/privacy/routes.ts', 'amp/src/family/routes.ts',
    'amp/src/math/engine.ts', 'amp/src/learning/frontier.ts',
])
def test_shared_runtime_and_protected_areas_keep_all_database_checks(path):
    result = plan([path])
    assert result['database'] == catalog(ROOT)['database']
    assert result['core'] == catalog(ROOT)['core']
    assert result['build'] and result['browser']


@pytest.mark.parametrize('path', [
    'amp/tests/fixtures/model.json', 'amp/tests/removed.integration.ts',
    'amp/tests/shared-helper.ts', 'amp/migrations/9999.sql',
    'amp/scripts/verify-ui-viewports.ts', 'amp/scripts/run-ci-tests.mjs',
    'amp/scripts/print_review_batches.py', 'amp/package-lock.json',
    'amp/tsconfig.json', 'amp/new-area/file.ts', '.github/scripts/amp_ci_plan.py',
    '"amp/quoted\\npath.ts"',
])
def test_unknown_or_shared_inputs_force_broad_fresh_validation(path):
    result = plan([path])
    assert result['core'] == catalog(ROOT)['core']
    assert result['database'] == catalog(ROOT)['database']
    assert all(result[key] for key in ('build', 'browser', 'content', 'content_force'))


def test_union_is_monotonic_order_independent_and_cannot_hide_a_runtime_change():
    paths = ['amp/docs/guide.md', 'amp/tests/frontier.test.ts', 'amp/src/server/app.ts',
             'amp/scripts/verify-multiselect-ui.ts']
    result = plan(paths)
    assert result == plan(paths[::-1] + paths)
    assert result['database'] == catalog(ROOT)['database']
    assert result['browser'] and not result['browser_scripts']


def test_manual_or_missing_base_is_exhaustive_even_without_changed_files():
    result = plan([], full=True)
    assert result['core'] == catalog(ROOT)['core']
    assert result['database'] == catalog(ROOT)['database']
    assert all(result[key] for key in ('build', 'browser', 'content', 'content_force', 'native'))


def test_fast_feature_checks_defer_broad_regression_but_run_changed_tests():
    paths = ['amp/src/learning/frontier.ts', 'amp/tests/frontier.test.ts']
    quick = plan(paths, quick=True)
    main = plan(paths)
    assert quick['mode'] == 'quick' and main['mode'] == 'affected'
    assert 'tests/frontier.test.ts' in quick['core']
    assert 'tests/contracts.test.ts' in quick['core']
    assert len(quick['core']) < len(main['core'])
    assert not quick['database'] and main['database']
    assert quick['build'] and quick['typecheck']
    full = plan(paths, full=True, quick=True)
    assert full['mode'] == 'full' and full['database'] == catalog(ROOT)['database']


@pytest.mark.parametrize('path,expected', [
    ('amp/src/billing/routes.ts', 'tests/stripe.integration.ts'),
    ('amp/src/parent-consent/routes.ts', 'tests/parent-consent.integration.ts'),
    ('amp/src/privacy/routes.ts', 'tests/retention.integration.ts'),
    ('amp/src/family/routes.ts', 'tests/family.integration.ts'),
    ('amp/src/server/app.ts', 'tests/database.integration.ts'),
    ('amp/migrations/9999.sql', 'tests/database.integration.ts'),
])
def test_fast_checks_retain_focused_database_coverage_for_sensitive_paths(path, expected):
    result = plan([path], quick=True)
    assert expected in result['database']
    assert len(result['database']) < len(catalog(ROOT)['database'])


def test_unrelated_changes_do_not_enable_amp_even_in_quick_mode():
    result = plan(['corpan/corpan-app/src/App.tsx'], quick=True)
    assert not result['affected'] and not result['core'] and not result['database']


# The api image builds the arcade's games, so a game fix is a release. The
# poll releases only a commit whose `amp` check succeeded: on 2026-12-23 three
# merged game fixes (arcade/ only) had `amp` skipped, were never green, and
# waited for the next change to amp/.
@pytest.mark.parametrize('path', [
    'arcade/games/fernpatience/src/main.ts', 'arcade/README.md', 'dynawalla/games/horde/src/index.ts',
])
def test_a_release_input_outside_amp_makes_amp_report_and_selects_no_amp_check(path):
    for quick in (False, True):
        result = plan([path], quick=quick)
        assert result['affected'] and result['reasons'] == [RELEASE_REASON]
        assert not any(result[name] for name in (
            'core', 'database', 'build', 'typecheck', 'colors', 'browser', 'browser_scripts', 'content', 'native'))
        assert github_outputs(result)['amp'] == 'true'
        assert github_outputs(result)['amp_core'] == github_outputs(result)['amp_build'] == 'false'


def test_the_release_inputs_are_one_file_read_the_way_the_poll_reads_it(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/example.test.ts').write_text('')
    (tmp_path / 'amp/tests/example.integration.ts').write_text('')
    assert release_inputs(tmp_path) == () and not plan(['games/a.ts'], root=tmp_path)['affected']
    (tmp_path / 'amp/release-inputs.txt').write_text('# Why.\namp\n\ngames  # beside the app\n')
    assert release_inputs(tmp_path) == ('amp', 'games')
    assert plan(['games/a.ts'], root=tmp_path)['affected']
    # A directory is matched whole, and only a listed one.
    assert not plan(['gamesmanship/a.ts', 'arcade/a.ts', 'games'], root=tmp_path)['affected']
    # The list in this repository: the build context first, then the arcade's.
    assert release_inputs(ROOT)[0] == 'amp' and {'arcade', 'dynawalla'} <= set(release_inputs(ROOT))


def test_a_game_change_beside_an_amp_change_keeps_the_amp_plan():
    alone = plan(['amp/src/math/engine.ts'], quick=True)
    both = plan(['amp/src/math/engine.ts', 'arcade/games/fernpatience/src/main.ts'], quick=True)
    assert both['core'] == alone['core'] and both['database'] == alone['database']
    assert set(both['reasons']) == set(alone['reasons']) | {RELEASE_REASON}


@pytest.mark.parametrize('path', [
    'amp/src/math/engine.ts', 'amp/src/families/new-family.ts',
    'amp/src/content/area-volume-worksheets.ts', 'amp/src/content/lessons.ts',
    'amp/scripts/trend_line_fit_math_oracle.py', 'amp/tests/frontier.test.ts',
    'amp/tests/trial-exhaustion.integration.ts', 'amp/AGENTS.md',
])
def test_every_amp_quick_plan_checks_problem_type_completeness(path):
    assert COMPLETENESS_TEST in plan([path], quick=True)['core']


def test_quick_plan_fails_closed_if_completeness_test_is_removed(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/example.test.ts').write_text('')
    (tmp_path / 'amp/tests/example.integration.ts').write_text('')
    with pytest.raises(ValueError, match='required quick-check test is missing'):
        plan(['amp/tests/problem-type-complete.test.ts'], root=tmp_path, quick=True)


def test_new_test_is_discovered_and_a_reused_entrypoint_is_not_isolated(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/scripts').mkdir()
    (tmp_path / 'amp/src').mkdir()
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/new.test.ts').write_text('')
    (tmp_path / 'amp/tests/account.integration.ts').write_text('')
    result = plan(['amp/tests/new.test.ts'], root=tmp_path)
    assert result['core'] == ['tests/new.test.ts'] and not result['database']
    (tmp_path / 'amp/tests/consumer.test.ts').write_text('import "./new.test";')
    result = plan(['amp/tests/new.test.ts'], root=tmp_path)
    assert len(result['core']) == 2 and result['database']
    assert result['content_force']


def test_core_catalog_matches_the_existing_runner_and_discovers_every_integration():
    expected = json.loads(subprocess.check_output(
        ['node', 'amp/scripts/test-suite.mjs', 'core', '--list'], cwd=ROOT))
    assert catalog(ROOT)['core'] == ['tests/' + name for name in expected]
    assert len(catalog(ROOT)['database']) == len(list((ROOT / 'amp/tests').glob('*.integration.ts')))


def test_github_output_is_complete_and_uses_encoded_data_not_shell_commands():
    output = subprocess.check_output(
        ['python3', '.github/scripts/amp_ci_plan.py', '--github'], cwd=ROOT,
        input='amp/tests/trial-exhaustion.integration.ts\n', text=True)
    values = dict(line.split('=', 1) for line in output.splitlines())
    assert values['amp'] == values['amp_database'] == values['amp_build'] == 'true'
    assert values['amp_core'] == values['amp_browser'] == values['amp_content'] == 'false'
    assert json.loads(values['amp_plan'])['database'] == ['tests/trial-exhaustion.integration.ts']


def test_workflow_wiring_keeps_parallel_lanes_behind_existing_required_statuses():
    ci = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())['jobs']
    assert set(ci['amp']['needs']) == {'changes', 'amp-core', 'amp-database', 'amp-build'}
    assert 'always()' in ci['amp']['if'] and 'always()' in ci['ci-gate']['if']
    assert 'amp' in ci['ci-gate']['needs']
    assert ci['amp']['name'] == "${{ (github.event_name == 'pull_request' || github.event_name == 'merge_group') && 'amp-quick' || 'amp' }}"
    # The deployment selector requires the main/manual name, never amp-quick.
    release = (ROOT / 'amp/scripts/release-status.sh').read_text()
    assert 'required=\'["amp", "ci-gate"]\'' in release
    for lane in ('amp-core', 'amp-database', 'amp-build'):
        assert ci[lane]['needs'] == 'changes'
    assert not any(step.get('id') == 'ci-postgres' for step in ci['amp-core']['steps'])
    assert not any(step.get('id') == 'ci-postgres' for step in ci['amp-build']['steps'])
    detection = next(s['run'] for s in ci['changes']['steps'] if s.get('id') == 'filter')
    assert 'amp_full=true' in detection and 'git diff --no-renames' in detection
    assert 'amp_ci_plan.py' in detection
    deep = yaml.safe_load((ROOT / '.github/workflows/amp-deep-checks.yml').read_text())['jobs']
    detection = next(s['run'] for s in deep['changes']['steps'] if s.get('id') == 'paths')
    assert 'amp_ci_plan.py --full --github' in detection
    assert 'git diff --no-renames' in detection
    browser = deep['amp-browser']
    assert browser['strategy']['fail-fast'] is False
    assert browser['strategy']['matrix']['lane'] == '${{ fromJSON(needs.changes.outputs.amp_plan).browser && fromJSON(\'["ui-1a", "ui-1b", "ui-1c", "ui-2a", "ui-2b", "ui-2c", "ui-2d", "family-a", "family-b1", "family-b2", "family-b3", "family-b4", "family-b5", "family-b6", "family-b7", "rewards", "no-flash-family-390", "no-flash-family-1280", "no-flash-second-parent-390", "no-flash-second-parent-1280", "no-flash-adult-390", "no-flash-adult-1280", "no-flash-tutor-390", "no-flash-tutor-1280", "no-flash-teacher-390", "no-flash-teacher-1280", "no-flash-school-390", "no-flash-school-1280", "no-flash-student-390", "no-flash-student-1280", "contrast-light-390", "contrast-light-1280", "contrast-dark-390", "contrast-dark-1280"]\') || fromJSON(\'["selected"]\') }}'
    commands = {step['run']: step for step in browser['steps'] if 'run' in step}
    for command, lane in [('npm run test:ui:1a', 'ui-1a'), ('npm run test:ui:1b', 'ui-1b'),
                          ('npm run test:ui:1c', 'ui-1c'),
                          ('npm run test:ui:2a', 'ui-2a'), ('npm run test:ui:2b', 'ui-2b'),
                          ('npm run test:ui:2c', 'ui-2c'), ('npm run test:ui:2d', 'ui-2d'),
                          ('npm run test:family-ui:a', 'family-a'), ('npm run test:family-ui:b1', 'family-b1'),
                          ('npm run test:family-ui:b2', 'family-b2'), ('npm run test:family-ui:b3', 'family-b3'),
                          ('npm run test:family-ui:b4', 'family-b4'), ('npm run test:family-ui:b5', 'family-b5'),
                          ('npm run test:family-ui:b6', 'family-b6'), ('npm run test:family-ui:b7', 'family-b7'),
                          ('npm run test:rewards-ui', 'rewards'),
                          ('node scripts/run-ci-tests.mjs browser', 'selected')]:
        assert commands[command]['if'] == f"matrix.lane == '{lane}'"
    no_flash = next(step for step in browser['steps'] if 'test:no-flash-ui' in step.get('run', ''))
    assert no_flash['if'] == "startsWith(matrix.lane, 'no-flash-')"
    # One lane per person group and width: every person the script knows is in
    # exactly one lane's case, and no lane runs more than one width.
    lanes = re.findall(r'"(no-flash-[a-z-]+-\d+)"', browser['strategy']['matrix']['lane'])
    assert len(lanes) == 14 and len(set(lanes)) == 14
    assert {lane.rsplit('-', 1)[1] for lane in lanes} == {'390', '1280'}
    people = sorted(re.findall(r'--people "\$people"|people=([\w,-]+)', no_flash['run']))
    assert sorted(','.join(p for p in people if p).split(',')) == sorted(
        'family second-parent adult-3wk tutor teacher-class school student signed-out'.split())
    # The native session's Rust half runs in its own lane with a cached
    # build; no browser lane installs Rust.
    assert not any('rust' in str(step.get('uses', '')) for step in browser['steps'])
    assert not any(step.get('run') == 'npm run test:native-session' for step in browser['steps'])
    native = deep['amp-native-session']
    assert native['if'] == "needs.changes.outputs.native == 'true'"
    assert any(str(step.get('uses', '')).startswith('Swatinem/rust-cache') for step in native['steps'])
    assert sum(step.get('run') == 'npm run test:native-session' for step in native['steps']) == 1
    assert 'amp-native-session' in deep['report']['needs']
    contrast_report = next(step for step in browser['steps'] if step.get('name') == 'Preserve the contrast sweep report')
    assert contrast_report['if'] == "always() && (startsWith(matrix.lane, 'contrast-') || matrix.lane == 'selected')"
    assert contrast_report['with']['name'] == 'amp-contrast-${{ matrix.lane }}-${{ github.run_attempt }}'
    contrast = next(step for step in browser['steps'] if step.get('if') == "startsWith(matrix.lane, 'contrast-')")
    assert contrast['env'] == {'AMP_CONTRAST_LANE': '${{ matrix.lane }}'}
    assert contrast['run'].strip() == 'pair="${AMP_CONTRAST_LANE#contrast-}"\nnpm run test:contrast -- "--only=${pair/-/:}"'
    # Exercise the actual shell mapping: all four pairs occur exactly once.
    matrix = json.loads(re.findall(r"fromJSON\('([^']+)'\)", browser['strategy']['matrix']['lane'])[0])
    pairs = []
    for lane in matrix:
        if not lane.startswith('contrast-'):
            continue
        script = contrast['run'].replace('npm run test:contrast -- ', 'printf "%s\\n" ')
        pair = subprocess.check_output(['bash', '-eu', '-c', script], env={**os.environ, 'AMP_CONTRAST_LANE': lane}, text=True).strip()
        pairs.append(pair)
    assert pairs == ['--only=light:390', '--only=light:1280', '--only=dark:390', '--only=dark:1280']
    assert 'amp-browser' in deep['report']['needs']



def test_ui_groups_preserve_the_full_ordered_suite_without_duplicates():
    scripts = json.loads((ROOT / 'amp/package.json').read_text())['scripts']

    def expand(name, active=()):
        assert name not in active, f"Recursive npm alias: {name}"
        commands = []
        for command in scripts[name].split(' && '):
            match = re.fullmatch(r'npm run ([\w:-]+)', command)
            commands.extend(expand(match[1], (*active, name)) if match else [command])
        return commands

    # test:ui keeps its independent full chain. Any missing, reordered or
    # duplicated command in any hosted group fails this comparison.
    full = expand('test:ui')
    first, second = expand('test:ui:1'), expand('test:ui:2')
    assert first and second
    first_parts = [expand(f'test:ui:1{part}') for part in 'abc']
    assert all(first_parts) and sum(first_parts, []) == first
    assert first + second == full
    second_parts = [expand(f'test:ui:2{part}') for part in 'abcd']
    assert all(second_parts) and sum(second_parts, []) == second
    assert sum(first_parts + second_parts, []) == full
    # The family chain runs as two lanes that together are the whole chain.
    family_a, family_b = expand('test:family-ui:a'), expand('test:family-ui:b')
    assert family_a and family_b and family_a + family_b == expand('test:family-ui')
    family_parts = [expand(f'test:family-ui:b{n}') for n in (1, 2, 3, 4, 5, 6, 7)]
    assert all(family_parts) and sum(family_parts, []) == family_b
    assert not set(family_a) & set(family_b)
    # A live session's checks (a family's, a class's, a student's requests,
    # an adult's time) each stay in a lane: out of every lane, two went stale
    # with nobody told. Colorful's moments (test:celebration-ui) join
    # family-b6 once its timing budget is measured on a runner; see the
    # lanes' note in amp-deep-checks.yml.
    for name in ('family-live', 'adult-time', 'live-cockpit-screen', 'live-cockpit',
                 'student-signals', 'session-report'):
        assert family_b.count(f'tsx scripts/verify-{name}-ui.ts') == 1, name
    assert len(set(full)) == len(full)
    assert not set(first) & set(second)
    assert any('verify-ui.ts' in command for command in first)
    assert all('verify-ui.ts' not in command for command in second)
    assert any('verify-structured-work-ui.ts' in command for command in first)
    assert any('verify-consent-ui.ts' in command for command in second)
    # Every direct verifier remains discoverable for targeted main runs.
    entries = browser_entries(ROOT)
    for command in full:
        for entry in re.findall(r'\btsx (scripts/verify-[\w-]+\.ts)\b', command):
            assert 'amp/' + entry in entries


def test_pending_main_runtime_validation_cannot_be_displaced_by_a_later_doc_commit():
    ci = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())
    # GitHub replaces pending runs sharing a group even with cancellation off.
    # Distinct main SHAs must have distinct groups; PR refs keep their group.
    assert ci['concurrency']['group'] == "ci-${{ github.ref }}${{ github.ref == 'refs/heads/main' && format('-{0}', github.sha) || '' }}"
    assert ci['concurrency']['cancel-in-progress'] == "${{ github.ref != 'refs/heads/main' }}"
    runtime = plan(['amp/src/learning/frontier.ts'])
    later_doc = plan(['amp/docs/deployment.md'])
    assert runtime['core'] and runtime['database']
    assert not later_doc['core'] and not later_doc['database']


def test_template_sweep_partitions_cover_full_and_selected_browser_runs():
    jobs = yaml.safe_load((ROOT / '.github/workflows/amp-deep-checks.yml').read_text())['jobs']
    broad, sweep, coverage = (jobs[name] for name in ('amp-browser', 'amp-ui-sweep', 'amp-ui-coverage'))
    assert broad['env']['AMP_UI_SKIP_TEMPLATE_SWEEP'] == '1'
    assert 'AMP_UI_SHARD_INDEX' not in broad['env']
    assert sweep['strategy'] == {'fail-fast': False, 'matrix': {'shard': list(range(8))}}
    assert sweep['env']['AMP_UI_SHARD_COUNT'] == 8
    assert sweep['env']['AMP_UI_SHARD_INDEX'] == '${{ matrix.shard }}'
    assert 'AMP_UI_SKIP_TEMPLATE_SWEEP' not in sweep['env']
    assert sweep['timeout-minutes'] == 60 and broad['timeout-minutes'] == 75
    assert sweep['if'] == "${{ needs.changes.outputs.browser == 'true' && (fromJSON(needs.changes.outputs.amp_plan).browser || contains(fromJSON(needs.changes.outputs.amp_plan).browser_scripts, 'scripts/verify-ui.ts')) }}"
    assert plan(['amp/scripts/verify-ui.ts'])['browser_scripts'] == ['scripts/verify-ui.ts']
    upload = next(step for step in sweep['steps'] if step.get('uses') == 'actions/upload-artifact@v4')
    assert upload['with']['if-no-files-found'] == 'error'
    assert upload['with']['name'] == 'amp-ui-sweep-${{ matrix.shard }}'
    assert upload['with']['overwrite'] is True
    assert upload['with']['path'] == 'amp/artifacts/ui-sweep/shard-${{ matrix.shard }}.json'
    failure_upload = next(step for step in sweep['steps'] if step.get('name') == 'Preserve synthetic UI failure')
    assert failure_upload['if'] == '${{ failure() }}'
    assert failure_upload['with']['name'] == 'amp-ui-failure-${{ matrix.shard }}-${{ github.run_attempt }}'
    assert failure_upload['with']['path'] == 'amp/artifacts/ui-failure/'
    assert failure_upload['with']['if-no-files-found'] == 'ignore'
    assert not failure_upload['with']['name'].startswith('amp-ui-sweep-')
    assert coverage['needs'] == 'amp-ui-sweep'
    assert coverage['if'] == "${{ needs.amp-ui-sweep.result == 'success' }}"
    download = next(step for step in coverage['steps'] if step.get('uses') == 'actions/download-artifact@v4')
    assert download['with']['pattern'] == 'amp-ui-sweep-*'
    assert 'run-id' not in download['with']
    assert '--shards 8' in coverage['steps'][-1]['run']
    assert {'amp-ui-sweep', 'amp-ui-coverage'} <= set(jobs['report']['needs'])
    for path in ('.github/scripts/verify_amp_ui_sweep.py', '.github/scripts/test_amp_ui_sweep.py'):
        assert plan([path])['browser'], path


@pytest.mark.parametrize('selected,outcome,passes', [
    (True, 'success', True), (True, 'failure', False),
    (True, 'cancelled', False), (True, 'skipped', False),
    (False, 'skipped', True), (False, 'failure', False),
])
@pytest.mark.parametrize('lane', ['amp-core', 'amp-database', 'amp-build'])
def test_aggregate_rejects_failures_cancellations_and_accidentally_skipped_jobs(tmp_path, lane, selected, outcome, passes):
    workflow = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())
    script = workflow['jobs']['amp']['steps'][-1]['run']
    selection = dict(core=[], database=[], build=False, typecheck=False)
    if selected:
        selection[{'amp-core': 'core', 'amp-database': 'database', 'amp-build': 'build'}[lane]] = True
    needs = {name: {'result': 'skipped'} for name in ('amp-core', 'amp-database', 'amp-build')}
    needs[lane]['result'] = outcome
    needs['changes'] = {'result': 'success', 'outputs': {'amp_plan': json.dumps(selection)}}
    result = subprocess.run(['bash', '-e', '-c', script], capture_output=True,
                            env={**os.environ, 'AMP_NEEDS': json.dumps(needs),
                                 'GITHUB_STEP_SUMMARY': str(tmp_path / 'summary')})
    assert (result.returncode == 0) == passes, result.stderr


@pytest.mark.parametrize('path', [
    'amp/src/schools/authz.ts',
    'amp/src/server/account-access.ts',
])
def test_schools_keep_database_authorization_checks_in_feature_prs(path):
    result = plan([path], quick=True)
    assert 'tests/schools.integration.ts' in result['database']
    assert len(result['database']) < len(catalog(ROOT)['database'])


def test_access_gifts_keep_database_authorization_checks_in_feature_prs():
    result = plan(['amp/src/access-grants/repository.ts'], quick=True)
    assert 'tests/access-grants.integration.ts' in result['database']


@pytest.mark.parametrize('quick', [True, False])
def test_math_oracle_runs_the_tests_that_use_it_without_database_build_or_mobile(quick):
    result = plan(['amp/scripts/point_plot_math_oracle.py'], quick=quick)
    assert 'tests/sat.test.ts' in result['core']  # runs independent-math-review.py
    assert len(result['core']) < len(catalog(ROOT)['core'])
    assert result['content'] and not result['content_force']
    assert not any(result[key] for key in ('database', 'build', 'typecheck', 'browser', 'native'))


def test_oracle_consumers_are_followed_through_python_imports(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/scripts').mkdir()
    (tmp_path / 'amp/src').mkdir()
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/account.integration.ts').write_text('')
    (tmp_path / 'amp/scripts/base_math_oracle.py').write_text('')
    (tmp_path / 'amp/scripts/independent-math-review.py').write_text('from base_math_oracle import x\n')
    (tmp_path / 'amp/tests/review.test.ts').write_text("run('scripts/independent-math-review.py')")
    (tmp_path / 'amp/tests/other.test.ts').write_text('')
    (tmp_path / 'amp' / COMPLETENESS_TEST).write_text('')
    result = plan(['amp/scripts/base_math_oracle.py'], root=tmp_path, quick=True)
    assert result['core'] == [COMPLETENESS_TEST, 'tests/review.test.ts'] and not result['database']
    # An oracle that runtime code depends on is no longer an isolated input.
    (tmp_path / 'amp/src/server.ts').write_text("spawn('scripts/base_math_oracle.py')")
    result = plan(['amp/scripts/base_math_oracle.py'], root=tmp_path, quick=True)
    assert result['content_force'] and result['native']


@pytest.mark.parametrize('quick', [True, False])
def test_oracle_consumers_include_glob_discovery_and_transitive_helpers(tmp_path, quick):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/scripts').mkdir()
    (tmp_path / 'amp/src').mkdir()
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/account.integration.ts').write_text('')
    (tmp_path / 'amp/tests/review.test.ts').write_text("run('scripts/independent-math-review.py')")
    (tmp_path / 'amp/tests/other.test.ts').write_text('')
    (tmp_path / 'amp' / COMPLETENESS_TEST).write_text('')
    (tmp_path / 'amp/scripts/shared_oracle.py').write_text('')
    (tmp_path / 'amp/scripts/new_math_oracle.py').write_text('from shared_oracle import solve\n')
    (tmp_path / 'amp/scripts/unrelated_oracle.py').write_text('')
    (tmp_path / 'amp/scripts/independent-math-review.py').write_text(
        "for path in directory.glob('*_math_oracle.py'):\n"
        "    importlib.import_module(path.stem)\n")
    for path in ('new_math_oracle.py', 'shared_oracle.py'):
        result = plan(['amp/scripts/' + path], root=tmp_path, quick=quick)
        assert result['core'] == ([COMPLETENESS_TEST] if quick else []) + ['tests/review.test.ts']
        assert result['content'] and not result['content_force']
        assert not any(result[key] for key in ('database', 'build', 'typecheck', 'browser', 'native'))
    assert plan(['amp/scripts/unrelated_oracle.py'], root=tmp_path, quick=quick)['core'] == ([COMPLETENESS_TEST] if quick else [])
    # A runtime consumer of the dynamic dispatcher must still force broad checks.
    (tmp_path / 'amp/src/server.ts').write_text("spawn('scripts/independent-math-review.py')")
    result = plan(['amp/scripts/new_math_oracle.py'], root=tmp_path, quick=quick)
    assert result['content_force'] and result['native']


@pytest.mark.parametrize('quick', [True, False])
def test_a_helper_tests_import_selects_its_tests_not_a_broad_run(tmp_path, quick):
    for folder in ('amp/tests/helpers', 'amp/scripts', 'amp/src'):
        (tmp_path / folder).mkdir(parents=True)
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/account.integration.ts').write_text('')
    (tmp_path / 'amp/tests/other.test.ts').write_text('')
    (tmp_path / 'amp' / COMPLETENESS_TEST).write_text('')
    (tmp_path / 'amp/scripts/parts_math_oracle.py').write_text('')
    (tmp_path / 'amp/tests/parts-helpers.ts').write_text("run('scripts/parts_math_oracle.py')")
    (tmp_path / 'amp/tests/helpers/outer.ts').write_text("import { x } from '../parts-helpers'")
    (tmp_path / 'amp/tests/one.test.ts').write_text("import { x } from './parts-helpers.js'")
    (tmp_path / 'amp/tests/two.test.ts').write_text("import { y } from './helpers/outer.js'")
    result = plan(['amp/scripts/parts_math_oracle.py'], root=tmp_path, quick=quick)
    assert result['core'] == ['tests/one.test.ts'] + ([COMPLETENESS_TEST] if quick else []) + ['tests/two.test.ts']
    assert not any(result[key] for key in ('database', 'build', 'typecheck', 'browser', 'native'))
    # Runtime code that reaches the helper still forces the broad checks.
    (tmp_path / 'amp/src/server.ts').write_text("import { x } from '../tests/parts-helpers'")
    result = plan(['amp/scripts/parts_math_oracle.py'], root=tmp_path, quick=quick)
    assert result['content_force'] and result['native']


def test_content_pr_quick_checks_skip_database_and_mobile():
    result = plan(['amp/src/content/lessons.ts', 'amp/src/math/engine.ts',
                   'amp/scripts/independent-math-review.py', 'amp/tests/sat.test.ts'], quick=True)
    assert result['build'] and 'tests/sat.test.ts' in result['core']
    assert not result['database'] and not result['native']


def test_policy_change_runs_full_validation_even_for_pull_requests():
    result = plan(['.github/workflows/ci.yml'], quick=True)
    assert result['mode'] == 'full'
    assert result['database'] == catalog(ROOT)['database']
    assert result['core'] == catalog(ROOT)['core']


def test_browser_lanes_verify_configured_font_before_journeys():
    from pathlib import Path
    import yaml
    workflow = Path(__file__).resolve().parents[1] / 'workflows/amp-deep-checks.yml'
    jobs = yaml.safe_load(workflow.read_text())['jobs']
    for name in ('amp-browser', 'amp-ui-sweep'):
        job = jobs[name]
        assert job['env']['AMP_EXPECT_UI_FONT'] == 'Roboto'
        steps = job['steps']
        install = next(i for i, step in enumerate(steps) if 'apt-get install -y poppler-utils fonts-roboto' in step.get('run', ''))
        verify = next(i for i, step in enumerate(steps) if step.get('run') == 'node scripts/verify-ci-fonts.mjs')
        journeys = [i for i, step in enumerate(steps) if 'test:ui:' in step.get('run', '') or 'node --import tsx scripts/verify-ui.ts' in step.get('run', '')]
        assert journeys and install < verify < min(journeys)
        assert 'if' not in steps[verify]
        assert not steps[verify].get('continue-on-error')


def test_publishing_lesson_films_builds_the_app_and_checks_its_budget_without_runtime_suites():
    # The manifest is bundled into the app's code (a chunk of its own, loaded
    # where films are listed): a publish changes what browsers download, so
    # it runs the build, whose last step is the bundle budget. The film's own
    # lesson file is the film kit's alone.
    for quick in (True, False):
        result = plan(['amp/src/content/films/manifest.json', 'amp/film/lessons/x--sx.json'], quick=quick)
        assert 'tests/lesson-films.test.ts' in result['core']
        assert result['typecheck'] and result['build']
        assert not result['database']
        for key in ('colors', 'browser', 'browser_scripts', 'content', 'native'):
            assert not result[key], key
        lessons_only = plan(['amp/film/lessons/x--sx.json'], quick=quick)
        assert not lessons_only['build'] and not lessons_only['affected']
    assert (ROOT / 'amp/src/content/films/manifest.json').is_file()
    assert (ROOT / 'amp/tests/lesson-films.test.ts').is_file()
    package = json.loads((ROOT / 'amp/package.json').read_text())['scripts']
    assert 'check-bundle-budget.ts' in package['build:public-pathways']
    assert 'npm run build:public-pathways' in package['build']


def test_a_file_outside_src_that_the_app_bundles_runs_the_build():
    # The film player is the film kit's, but the app bundles it (the film
    # screen imports it): a change to it, or to anything it imports, is a
    # change to the app's code and to its budget.
    bundled = browser_inputs(ROOT)
    assert 'amp/film/player.ts' in bundled and 'amp/film/stage.ts' in bundled
    assert 'amp/src/content/films/manifest.json' in bundled
    assert not any(path.startswith('amp/film/line/') or '/__tests__/' in path or '.test.' in path for path in bundled)
    for quick in (True, False):
        result = plan(['amp/film/player.ts'], quick=quick)
        assert result['build'] and result['typecheck'], quick
        assert not result['database'] and not result['content']


def test_browser_inputs_follow_relative_imports_from_the_web_app(tmp_path):
    for folder in ('amp/src/web/screens', 'amp/src/content/films', 'amp/kit', 'amp/tests', 'amp/scripts'):
        (tmp_path / folder).mkdir(parents=True)
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/src/web/screens/Screen.tsx').write_text(
        'import { a } from "../../../kit/a";\nconst later = () => import("../../content/data");\n')
    (tmp_path / 'amp/src/content/data.ts').write_text('import list from "./films/list.json";\nexport { list };\n')
    (tmp_path / 'amp/src/content/films/list.json').write_text('{}')
    (tmp_path / 'amp/kit/a.ts').write_text('export * from "./b";\n')
    (tmp_path / 'amp/kit/b.ts').write_text('export const b = 1;\n')
    (tmp_path / 'amp/kit/tool.ts').write_text('import "./b";\n')
    (tmp_path / 'amp/src/web/screens/Screen.test.tsx').write_text('import "../../../kit/tool";\n')
    bundled = browser_inputs(tmp_path)
    assert {'amp/kit/a.ts', 'amp/kit/b.ts', 'amp/src/content/data.ts', 'amp/src/content/films/list.json'} <= bundled
    assert 'amp/kit/tool.ts' not in bundled


def _web_tree(tmp_path, kit_source):
    for folder in ('amp/src/web', 'amp/kit'):
        (tmp_path / folder).mkdir(parents=True)
    (tmp_path / 'amp/src/web/App.tsx').write_text('import { count } from "../../kit/count";\n')
    (tmp_path / 'amp/kit/count.ts').write_text(kit_source)
    return tmp_path


def test_browser_inputs_read_only_real_imports_not_the_word_from_in_code_text(tmp_path):
    # The film source that once read as an import spanning many lines, then
    # every way the word `from` or `import` turns up in code that imports nothing.
    film = (Path(__file__).parent / 'fixtures/film-things-count.ts').read_text()
    text = film + (
        '// copied from "./secret" and from \'./secret\'\n'
        '/* import "./secret"; export * from "./secret" */\n'
        'const said = "pick one from \'./secret\'";\n'
        "const note = 'from \"./secret\"';\n"
        'const line = `from "./secret"`;\n'
        'const tpl = `import("./secret") ${said} from "./secret"`;\n'
        'const call = load(from "./secret");\n'
        'import {\n  real,\n  type Other,\n} from "./real";\n'
        "export { more } from './more.js';\n"
        'import data from "./data.json" with { type: "json" };\n'
        'import "./side";\n'
        'const later = () => import(\n  "./later?url"\n);\n'
    )
    root = _web_tree(tmp_path, text)
    for name in ('secret', 'real', 'more', 'side', 'later'):
        (root / f'amp/kit/{name}.ts').write_text('export const x = 1;\n')
    (root / 'amp/kit/data.json').write_text('{}')
    bundled = browser_inputs(root)
    assert {'amp/kit/count.ts', 'amp/kit/real.ts', 'amp/kit/more.ts', 'amp/kit/side.ts', 'amp/kit/later.ts', 'amp/kit/data.json'} <= bundled
    assert 'amp/kit/secret.ts' not in bundled


def test_browser_inputs_treat_a_path_the_filesystem_rejects_as_no_file(tmp_path, monkeypatch, capsys):
    # A candidate the filesystem cannot even stat (on Linux, ENAMETOOLONG
    # raises from Path.is_file before Python 3.14) is not a file; the plan goes on.
    long = 'a' * 300
    root = _web_tree(tmp_path, f'import "./{long}";\nimport "./b";\n')
    (root / 'amp/kit/b.ts').write_text('export const b = 1;\n')
    is_file = Path.is_file

    def stat_or_raise(path):
        if long in path.name:
            raise OSError(errno.ENAMETOOLONG, 'File name too long', str(path))
        return is_file(path)

    monkeypatch.setattr(Path, 'is_file', stat_or_raise)
    bundled = browser_inputs(root)
    assert {'amp/kit/count.ts', 'amp/kit/b.ts'} <= bundled
    assert 'File name too long' in capsys.readouterr().err


@pytest.mark.parametrize('path', ['amp/src/web/features/family/Today.tsx', 'amp/src/web/lib/api.ts'])
def test_every_web_change_runs_the_architecture_ratchet(path):
    for quick in (True, False):
        assert RATCHET_TEST in plan([path], quick=quick)['core']
    assert (ROOT / 'amp' / RATCHET_TEST).is_file()


def test_lowering_the_architecture_baseline_runs_only_the_ratchet():
    for quick in (True, False):
        result = plan(['amp/tests/architecture-ratchet.baseline.json'], quick=quick)
        assert RATCHET_TEST in result['core']
        assert set(result['core']) <= {RATCHET_TEST, COMPLETENESS_TEST}
        assert not result['database']
        for key in ('build', 'colors', 'browser', 'browser_scripts', 'content', 'native'):
            assert not result[key], key
    assert (ROOT / 'amp/tests/architecture-ratchet.baseline.json').is_file()


@pytest.mark.parametrize('path', ['amp/migrations/0999-new.sql', 'amp/migrations/0158-film-flags.sql'])
def test_a_migration_change_checks_migration_numbers_in_quick_mode(path):
    # Two PRs that each take the next number pass alone; the queue entry that
    # holds both must run the test that reads the whole directory.
    assert 'tests/migration-names.test.ts' in plan([path], quick=True)['core']
    assert 'tests/migration-names.test.ts' not in plan(['amp/src/server/app.ts'], quick=True)['core']


GRANT_READERS = 'tests/adult-grant-readers.test.ts'
PAGE_LAYOUT = 'tests/page-layout.test.ts'


@pytest.mark.parametrize('paths,guard', [
    # #2741: the PR and queue ran 5 core files; main's full core failed the
    # grant-reader inventory on a composed query in a changed source file.
    (['amp/docs/signup-conversions.md', 'amp/src/advertising/google-account-conversions.ts',
      'amp/src/advertising/milestone-job.ts', 'amp/src/advertising/milestone-measurement.ts',
      'amp/tests/google-milestones.integration.ts', 'amp/tests/google-milestones.test.ts'], GRANT_READERS),
    # #2720: a new stylesheet passed the PR and queue, then failed the page
    # width guard on main.
    (['amp/src/web/reimbursement.css', 'amp/src/web/ReceiptDetails.tsx',
      'amp/src/billing/evidence/routes.ts', 'amp/migrations/0171-payment-student-name.sql'], PAGE_LAYOUT),
])
def test_quick_plans_of_the_prs_that_broke_main_run_the_guard_that_caught_them(paths, guard):
    quick = plan(paths, quick=True)
    assert guard in quick['core'], quick['core']
    assert guard in plan(paths)['core']


@pytest.mark.parametrize('path', [
    'amp/src/advertising/google-account-conversions.ts', 'amp/src/server/app.ts',
    'amp/src/web/features/account/Receipts.tsx', 'amp/src/math/engine.ts',
    'amp/migrations/0999-new.sql', 'amp/scripts/signup-measurement.ts',
    'amp/tests/fixtures/grant-readers.json', 'amp/tests/helpers/grant-reader-audit.ts',
])
def test_a_quick_plan_runs_the_grant_reader_inventory_for_anything_it_scans(path):
    assert GRANT_READERS in plan([path], quick=True)['core']


@pytest.mark.parametrize('path', ['amp/src/web/reimbursement.css', 'amp/src/web/features/practice/practice.css'])
def test_a_quick_plan_runs_the_stylesheet_guards_for_any_web_stylesheet(path):
    core = plan([path], quick=True)['core']
    for guard in (PAGE_LAYOUT, 'tests/button-hover.test.ts', 'tests/danger-surface-token.test.ts'):
        assert guard in core, guard


@pytest.mark.parametrize('path', ['amp/src/web/app/Page.tsx', 'amp/src/web/ReceiptDetails.tsx'])
def test_a_quick_plan_runs_the_page_layout_guard_for_web_components(path):
    # page-layout also reads every web .ts/.tsx (in-page Back, Page frames).
    assert PAGE_LAYOUT in plan([path], quick=True)['core']


def test_guards_skip_files_they_never_read():
    # The grant-reader scan reads code and SQL, not Python oracles or docs.
    assert GRANT_READERS not in plan(['amp/scripts/point_plot_math_oracle.py'], quick=True)['core']
    assert 'tests/button-hover.test.ts' not in plan(['amp/src/web/app/Page.tsx'], quick=True)['core']


@pytest.mark.parametrize('path', [
    'amp/docs/deployment.md', 'amp/tests/frontier.test.ts',
    'amp/tests/trial-exhaustion.integration.ts', 'corpan/corpan-app/src/App.tsx',
])
def test_source_guards_stay_out_of_quick_plans_that_change_no_scanned_source(path):
    core = plan([path], quick=True)['core']
    assert GRANT_READERS not in core and PAGE_LAYOUT not in core


def test_source_guards_keep_the_quick_plan_small():
    quick = plan(['amp/src/web/reimbursement.css', 'amp/src/server/app.ts',
                  'amp/migrations/0999-new.sql'], quick=True)
    assert len(quick['core']) <= 15, quick['core']
    assert len(quick['core']) < len(catalog(ROOT)['core']) // 10


def test_quick_plan_fails_closed_if_a_source_guard_is_removed(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/problem-type-complete.test.ts').write_text('')
    (tmp_path / 'amp/tests/example.integration.ts').write_text('')
    with pytest.raises(ValueError, match='required quick-check test is missing'):
        plan(['amp/src/advertising/permission.ts'], root=tmp_path, quick=True)


@pytest.mark.parametrize('path,guard', [
    # Every email composer needs a preview: the scan covers src and scripts.
    ('amp/src/foo/welcome-mail.ts', 'tests/email.test.ts'),
    ('amp/scripts/followup-previews.ts', 'tests/email.test.ts'),
    # Fixture auth stubs must export what src/web/auth.ts exports.
    ('amp/src/web/auth.ts', 'tests/auth-stubs.test.ts'),
    ('amp/scripts/fixture-server.ts', 'tests/auth-stubs.test.ts'),
    # The newest migration's event CHECK must match the event vocabulary.
    ('amp/migrations/0999-new.sql', 'tests/funnel-events.test.ts'),
    ('amp/src/analytics/events.ts', 'tests/funnel-events.test.ts'),
    # The committed family index lists exactly the descriptor files.
    ('amp/src/families/new-family.ts', 'tests/family-index.test.ts'),
])
def test_a_quick_plan_runs_each_directory_scanning_guard_for_what_it_scans(path, guard):
    assert guard in plan([path], quick=True)['core']


def test_a_missing_guard_is_named(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    (tmp_path / 'amp/package.json').write_text('{"scripts":{}}')
    (tmp_path / 'amp/tests/problem-type-complete.test.ts').write_text('')
    (tmp_path / 'amp/tests/example.integration.ts').write_text('')
    with pytest.raises(ValueError, match='tests/adult-grant-readers.test.ts'):
        plan(['amp/src/advertising/permission.ts'], root=tmp_path, quick=True)


@pytest.mark.parametrize('lane', ['core', 'database'])
@pytest.mark.parametrize('most', [1, 2, 3, 4, 6])
def test_split_puts_every_file_in_exactly_one_shard_and_is_stable(lane, most):
    weights = file_weights(ROOT)
    files = catalog(ROOT)[lane]
    shards = split(files, weights[lane], weights['default'][lane], most)
    flat = [name for shard in shards for name in shard]
    assert sorted(flat) == sorted(files) and len(flat) == len(set(flat))
    assert len(shards) == most and all(shards)
    # The same set of files, in any order, splits the same way.
    assert split(list(reversed(files)), weights[lane], weights['default'][lane], most) == shards
    assert split(files + files[:3], weights[lane], weights['default'][lane], most) == shards


def test_split_never_makes_an_empty_shard():
    assert split([], {}, 10, 3) == [[]]
    # Fewer files than shards: one shard each, none empty.
    assert split(['tests/a.test.ts', 'tests/b.test.ts'], {}, 400, 3) == [['tests/a.test.ts'], ['tests/b.test.ts']]
    # A small selection is not worth a second runner.
    assert split([f'tests/{n}.test.ts' for n in range(20)], {}, 6, 3) == [sorted(f'tests/{n}.test.ts' for n in range(20))]
    assert len(split([f'tests/{n}.test.ts' for n in range(20)], {}, MIN_SHARD_SECONDS / 5, 3)) == 3


def test_split_balances_cost_and_weighs_an_unlisted_file_as_the_default():
    files = ['tests/slow.test.ts', 'tests/new.test.ts'] + [f'tests/{n}.test.ts' for n in range(9)]
    shards = split(files, {'tests/slow.test.ts': 1000}, 100, 2)
    # The slow file is first in its shard and alone in it; the rest share the other.
    assert shards[0] == ['tests/slow.test.ts']
    assert sorted(shards[1]) == sorted(files[1:])


@pytest.mark.parametrize('paths,modes', [
    (['.github/workflows/ci.yml'], ('quick', 'affected', 'full')),
    (['amp/src/math/engine.ts'], ('quick', 'affected', 'full')),
    (['amp/src/web/app/LegacyApp.tsx'], ('quick', 'affected')),
    (['amp/src/billing/routes.ts', 'amp/tests/frontier.test.ts'], ('quick', 'affected')),
    (['amp/tests/trial-exhaustion.integration.ts'], ('quick', 'affected')),
    (['amp/docs/deployment.md'], ('quick', 'affected')),
])
def test_every_plan_shards_its_whole_selection(paths, modes):
    # pull_request and merge_group plan quick, push affected, workflow_dispatch full.
    for mode in modes:
        result = plan(paths, quick=mode == 'quick', full=mode == 'full')
        for lane in ('core', 'database'):
            shards = result['shards'][lane]
            flat = [name for shard in shards for name in shard]
            assert sorted(flat) == result[lane] and len(flat) == len(set(flat)), (paths, mode, lane)
            assert 1 <= len(shards) <= SHARDS[lane]
            assert all(shards) or not result[lane]
            assert result['shard_ids'][lane] == [f'{n}/{len(shards)}' for n in range(1, len(shards) + 1)]
    full = plan(paths, full=True)
    assert all(len(full['shards'][lane]) == SHARDS[lane] for lane in SHARDS)


def test_weights_table_is_valid_and_each_file_limit_ends_before_its_job_does():
    weights = json.loads((ROOT / WEIGHTS).read_text())
    assert weights['limit']['multiple'] >= 2 and weights['limit']['floor_seconds'] >= 60
    jobs = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())['jobs']
    for lane in ('core', 'database'):
        assert weights['default'][lane] > 0
        assert all(name.startswith('tests/') and seconds > 0 for name, seconds in weights[lane].items())
        slowest = max([weights['default'][lane], *weights[lane].values()])
        limit = max(weights['limit']['floor_seconds'], weights['limit']['multiple'] * slowest)
        # Room for setup before the file starts: the file's own limit names it.
        assert limit + 5 * 60 <= jobs[f'amp-{lane}']['timeout-minutes'] * 60, lane
    assert file_weights(ROOT) == weights


@pytest.mark.parametrize('lane', ['core', 'database'])
def test_lanes_run_one_job_per_planned_shard(lane):
    job = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())['jobs'][f'amp-{lane}']
    assert job['name'] == f'amp-{lane} ${{{{ matrix.shard }}}}'
    assert job['strategy']['fail-fast'] is False
    assert job['strategy']['matrix'] == {
        'shard': f'${{{{ fromJSON(needs.changes.outputs.amp_plan).shard_ids.{lane} }}}}'}
    step = next(s for s in job['steps'] if 'run-ci-tests.mjs' in s.get('run', ''))
    assert step['run'] == f'node scripts/run-ci-tests.mjs {lane} --shard "$AMP_CI_SHARD"'
    assert step['env'] == {'AMP_CI_SHARD': '${{ matrix.shard }}'}


def test_a_file_longer_than_a_shared_shard_runs_alone():
    files = ['tests/calibration.test.ts'] + [f'tests/{n:03}.test.ts' for n in range(300)]
    shards = split(files, {'tests/calibration.test.ts': 900}, 6, 3)
    # Shared shards hold 900 s each, about 300 s with three at a time: the
    # 900 s file would only be slowed by company.
    assert shards[0] == ['tests/calibration.test.ts']
    assert [len(shard) for shard in shards[1:]] == [150, 150]
    # A file no longer than a shared shard keeps company.
    assert len(split(files, {'tests/calibration.test.ts': 200}, 6, 3)[0]) > 1
    # The last shard is never given away: every other file still has one.
    assert split(['tests/a.test.ts', 'tests/b.test.ts'], {'tests/a.test.ts': 900}, 600, 2) == [
        ['tests/a.test.ts'], ['tests/b.test.ts']]


@pytest.mark.parametrize('path', ['arcade/kit/src/host.ts', 'arcade/kit/src/manifest.ts', 'arcade/kit/bin/shelf.ts'])
def test_an_arcade_kit_change_runs_amps_checks(path):
    """AMP carries a copy of the kit's host side: a kit change is AMP runtime code."""
    for quick in (False, True):
        result = plan([path], quick=quick)
        assert result['affected'] and result['typecheck'] and result['build'], result
        assert 'tests/no-dynawalla.test.ts' in result['core'], result
        assert 'tests/rewards-shelf.test.ts' in result['core'], result
        assert 'tests/rewards-games.integration.ts' in result['database'], result
    assert plan([path]) == plan(['amp/src/arcade-kit/' + path.removeprefix('arcade/kit/')])


def test_the_rest_of_the_arcade_runs_no_amp_check():
    """It is built into the api image, so `amp` reports and the poll can
    release it (RELEASE_REASON). It selects nothing of AMP's to run."""
    for path in ('arcade/games/flip-canyon/src/main.ts', 'arcade/devhost/src/server.ts', 'arcade/README.md'):
        for quick in (False, True):
            result = plan([path], quick=quick)
            assert result['reasons'] == [RELEASE_REASON], path
            assert not any(result[name] for name in ('core', 'database', 'build', 'typecheck', 'browser', 'content')), path
