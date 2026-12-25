"""End-to-end selection: run ci.yml's real `changes` step against real commits.

Each case builds a throwaway repository, points the step's git at it, and
checks which jobs the produced outputs would run.
"""
import os
from pathlib import Path
import re
import subprocess

import pytest
import yaml

from amp_ci_plan import github_outputs, plan

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())
CHANGES = WORKFLOW['jobs']['changes']
SCRIPT = next(step['run'] for step in CHANGES['steps'] if step.get('id') == 'filter')
# Every area but `universe`: it reads every source file for the paths it imports, so nearly every
# change turns it on. It has a test of its own.
AREAS = set(re.findall(r'^\s*set_output (\w+) ', SCRIPT, re.M)) - {'universe'}
# Areas that are not AMP and must stay off for an AMP-only change. (`amp_house` is AMP's: the house
# interface rules over its screens, which show what the content is.)
OTHER = AREAS - {'amp_native', 'amp_film', 'amp_house', 'corpora_site'}

# The shape of a typical AMP content PR (#1618 and its neighbours), using
# files that exist so the planner can follow their consumers.
CONTENT_PR = [
    'amp/scripts/point_plot_math_oracle.py', 'amp/scripts/independent-math-review.py',
    'amp/src/content/lessons.ts', 'amp/src/content/facet-mappings.ts',
    'amp/src/content/problem-methods.ts', 'amp/src/content/problem-principles.ts',
    'amp/src/content/connections.ts', 'amp/src/curriculum/sat-coverage.ts',
    'amp/src/math/engine.ts', 'amp/src/math/point-plot-practice.ts',
    'amp/tests/sat.test.ts',
]


class Repo:
    def __init__(self, path):
        self.path = path
        path.mkdir(parents=True)
        self.git('init', '-q', '-b', 'main')
        self.commit(['README.md'])

    def git(self, *args):
        return subprocess.run(
            ['git', '-c', 'user.name=ci', '-c', 'user.email=ci@example.invalid',
             '-c', 'commit.gpgsign=false', *args],
            cwd=self.path, check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, paths):
        for name in paths:
            file = self.path / name
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(file.read_text() + 'x\n' if file.exists() else 'x\n')
        self.git('add', '-A')
        self.git('commit', '-q', '-m', 'change')
        return self.git('rev-parse', 'HEAD')

    def select(self, tmp_path, event, base, head):
        output = tmp_path / 'github-output'
        output.write_text('')
        env = {**os.environ, 'GIT_DIR': str(self.path / '.git'), 'GIT_WORK_TREE': str(self.path),
               'BASE_SHA': base, 'HEAD_SHA': head, 'EVENT_NAME': event,
               'GITHUB_OUTPUT': str(output)}
        # cwd is the real checkout so the step runs the real planner and catalog.
        result = subprocess.run(['bash', '-e', '-c', SCRIPT], cwd=ROOT, env=env,
                                capture_output=True, text=True)
        assert result.returncode == 0, result.stdout + result.stderr
        names = [line.split('=', 1)[0] for line in output.read_text().splitlines()]
        assert len(names) == len(set(names)), 'an output name was written twice'
        values = dict(line.split('=', 1) for line in output.read_text().splitlines())
        for declared in CHANGES['outputs']:
            assert declared in values, declared
        return {name: value for name, value in values.items() if name != 'amp_plan'}


@pytest.fixture
def repo(tmp_path):
    return Repo(tmp_path / 'repo')


def on(values):
    return {name for name, value in values.items() if value == 'true'} - {'universe'}


@pytest.mark.parametrize('path, runs', [
    ('tools/universe/src/check.rs', True), ('amp/src/math/engine.ts', True),
    ('corpan/plugins/tauri-plugin-tts/Cargo.toml', True), ('corpan/dja/README.md', True),
    ('amp/film/lessons/rectangle-area.json', False), ('docs/youtube-publishing.md', False),
])
def test_the_workspace_rules_run_for_what_they_read(tmp_path, repo, path, runs):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit([path])
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert (values['universe'] == 'true') is runs


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_amp_content_change_runs_amp_and_its_film_and_site_consumers(tmp_path, repo, event):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(CONTENT_PR)
    values = repo.select(tmp_path, event, base, head)
    assert values['native'] == 'false'
    assert values['amp_native'] == 'false'
    assert not on(values) & OTHER
    assert {'amp', 'amp_core', 'amp_build', 'amp_film', 'corpora_site'} <= on(values)
    if event != 'push':
        assert values['amp_database'] == 'false'


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_film_only_change_runs_only_film_unit_tests(tmp_path, repo, event):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['amp/film/make.ts', 'amp/film/lessons/rectangle-area.json'])
    values = repo.select(tmp_path, event, base, head)
    assert on(values) == {'amp_film'}


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_a_film_file_the_app_bundles_also_runs_the_build_and_its_budget(tmp_path, repo, event):
    # The film player and what it draws with are in the web app's bundle.
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['amp/film/cast.ts'])
    values = repo.select(tmp_path, event, base, head)
    # At most the planner's smoke tests besides; no database, browser or content work.
    assert {'amp', 'amp_build', 'amp_film'} <= on(values) <= {'amp', 'amp_core', 'amp_build', 'amp_film'}


def test_oracle_only_change_runs_its_consumer_tests_without_build_or_database(tmp_path, repo):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['amp/scripts/point_plot_math_oracle.py'])
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert on(values) == {'amp', 'amp_core', 'amp_content'}


@pytest.mark.parametrize('path', [
    'corpan/plugins/tauri-plugin-tts/src/lib.rs',
    'corpan/corpan-app/src-tauri/Cargo.lock',
    'dynawalla/dynawalla-app/src-tauri/tauri.conf.json',
    'amp/mobile/session-core/src/lib.rs',
    'aha/aha-app/rust-toolchain.toml',
    'native/README.md',
    'corpan/dja/release.sqlite3',  # embedded by corpan-app's db.rs
    'dynawalla/games/new-game/pack.json',  # read by the packs:: Rust tests
])
@pytest.mark.parametrize('event', ['pull_request', 'merge_group'])
def test_native_change_runs_the_native_job(tmp_path, repo, event, path):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit([path])
    values = repo.select(tmp_path, event, base, head)
    assert values['native'] == 'true'
    if not path.startswith(('amp/', 'corpan/dja/')):
        assert values['amp'] == values['amp_core'] == values['amp_database'] == 'false'


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_an_arcade_change_runs_only_the_arcade_job(tmp_path, repo, event):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['arcade/games/hello/game.json', 'arcade/devhost/src/main.ts', 'arcade/README.md'])
    values = repo.select(tmp_path, event, base, head)
    assert on(values) == {'arcade', 'arcade_check'}


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_a_shared_interface_change_runs_only_its_own_job(tmp_path, repo, event):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['ui/parts/src/Sheet.tsx', 'ui/parts/demo/screens.json', 'ui/README.md'])
    values = repo.select(tmp_path, event, base, head)
    assert on(values) == {'ui'}


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_a_change_to_the_interface_check_also_judges_the_products_screens(tmp_path, repo, event):
    # A rule that changes can newly fail a product's screens: AMP's and the site's are judged with it.
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['ui/check/src/rules.ts', 'ui/check/fixtures/fine.html'])
    values = repo.select(tmp_path, event, base, head)
    assert on(values) == {'ui', 'amp_house', 'corpora_site'}


def test_amps_copy_of_the_parts_is_held_to_the_parts(tmp_path, repo):
    # AMP builds from amp/ alone, so it keeps a copy of ui/parts/src. The parts' own
    # test holds the copy to them: a hand's change to the copy runs it.
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['amp/src/house-ui/Dialog.tsx'])
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert values['ui'] == 'true'
    assert values['amp_house'] == 'true'


@pytest.mark.parametrize('path, judged', [
    ('amp/src/web/features/family/Today.tsx', True),
    ('amp/src/web/ui/Dialog.module.css', True),
    ('amp/src/public-arcade/schedule.ts', True),
    # The arcade's pages are the server's, and so is every answer the app draws.
    ('amp/src/library/shell.tsx', True),
    ('amp/src/library/library.css', True),
    ('amp/src/server/app.ts', True),
    ('amp/public/favicon.svg', True),
    ('amp/scripts/house-screens.ts', True),
    ('amp/scripts/ci-fonts.conf', True),
    ('arcade/kit/src/host.ts', True),
    ('arcade/parts/src/index.ts', True),
    ('arcade/games/flip-canyon/src/main.ts', True),
    # What no screen the check opens is made from.
    ('amp/docs/rewards.md', False),
    ('amp/tests/money.test.ts', False),
    ('amp/scripts/verify-ui.ts', False),
    ('arcade/games/tidebloom/src/main.ts', False),
    ('ui/parts/src/Sheet.tsx', False),
    # A film, which no judged screen plays, and the pack SDK under the arcade's kit: the jobs
    # that own them run on them.
    ('amp/film/cast.ts', False),
    ('dynawalla/packs/sdk/src/index.ts', False),
])
def test_what_a_screen_draws_runs_the_house_interface_rules(tmp_path, repo, path, judged):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit([path])
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert values['amp_house'] == ('true' if judged else 'false')


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_a_change_to_one_game_accepts_that_game_and_a_shared_one_accepts_all(tmp_path, repo, event):
    base = repo.git('rev-parse', 'HEAD')
    game = repo.commit(['arcade/games/plumrow/src/main.ts'])
    values = repo.select(tmp_path, event, base, game)
    assert on(values) == {'arcade'}  # a game alone: the check's own suite stays out of the gate
    assert values['arcade_games'] == '["plumrow"]'
    words = repo.commit(['arcade/README.md', 'arcade/games/hello/src/game.ts'])
    assert repo.select(tmp_path, event, game, words)['arcade_games'] == '[]'
    shared = repo.commit(['arcade/check/src/check.ts'])
    every = repo.select(tmp_path, event, words, shared)['arcade_games']
    assert '"plumrow"' in every and '"deepswarm"' in every and 'hello' not in every


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_an_arcade_kit_change_runs_amps_checks(tmp_path, repo, event):
    # AMP builds from a generated copy of the kit's host side
    # (amp/src/arcade-kit): a kit change is AMP's change too.
    base = repo.git('rev-parse', 'HEAD')
    kit = repo.commit(['arcade/kit/src/host.ts'])
    copy = repo.commit(['amp/src/arcade-kit/host.ts'])
    from_kit = on(repo.select(tmp_path, event, base, kit))
    from_copy = on(repo.select(tmp_path, event, kit, copy))
    # AMP's checks run, the build and the database tests among them, and
    # nothing a change to the copy itself would not run. (The films read
    # AMP's code and not the kit's, so a kit change alone leaves them; a
    # real kit change brings its copy along, which the vendor test holds.)
    assert {'arcade', 'amp', 'amp_core', 'amp_build', 'amp_database'} <= from_kit
    assert from_kit - {'arcade'} <= from_copy


@pytest.mark.parametrize('path', ['dynawalla/packs/sdk/src/port.ts', 'dynawalla/packs/sdk/package.json'])
def test_a_pack_sdk_change_runs_the_arcade_kit_that_compiles_it(tmp_path, repo, path):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit([path])
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert on(values) == {'arcade', 'arcade_check', 'dynawalla_packs'}


@pytest.mark.parametrize('path', [
    'dynawalla/games/horde/src/game/game.ts',
    'dynawalla/packs/shared/game-chrome/insets.ts',
    'dynawalla/packs/shared/game-audio/index.ts',
    'dynawalla/packs/shared/game-pacing/index.ts',
    'dynawalla/packs/shared/a-module-added-later/index.ts',
])
def test_a_change_to_what_deepswarm_builds_runs_its_acceptance_check(tmp_path, repo, path):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit([path])
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert values['arcade'] == 'true'


def test_pull_request_behind_main_is_compared_from_its_fork_point(tmp_path, repo):
    fork = repo.git('rev-parse', 'HEAD')
    repo.git('checkout', '-q', '-b', 'feature')
    head = repo.commit(['amp/docs/guide.md'])
    repo.git('checkout', '-q', 'main')
    main_tip = repo.commit(['corpan/plugins/tauri-plugin-tts/src/lib.rs', 'corpan/dja/app.py'])
    values = repo.select(tmp_path, 'pull_request', main_tip, head)
    # Every AMP PR, including documentation changes, runs completeness in core.
    assert on(values) == {'amp', 'amp_core'}, 'main\'s own changes leaked into the PR selection'
    assert fork != main_tip


def test_pull_request_that_merged_main_is_compared_with_main_not_its_first_base(tmp_path, repo):
    # GitHub keeps the base it recorded for an older pull request. Once the
    # branch merges main, everything main changed since sits between the two.
    recorded = repo.git('rev-parse', 'HEAD')
    repo.git('checkout', '-q', '-b', 'feature')
    repo.commit(['web/scripts/amp-ads/render.mjs'])
    repo.git('checkout', '-q', 'main')
    repo.commit(['corpan/corpan-app/src/main.tsx', '.github/workflows/ci.yml'])
    repo.git('checkout', '-q', 'feature')
    repo.git('merge', '-q', '--no-edit', 'main')
    head = repo.git('rev-parse', 'HEAD')
    # What actions/checkout checks out: the head merged into main's tip.
    repo.git('checkout', '-q', 'main')
    repo.commit(['dynawalla/engine/src/index.ts'])
    repo.git('merge', '-q', '--no-ff', '--no-edit', head)
    values = repo.select(tmp_path, 'pull_request', recorded, head)
    assert on(values) == {'amp_ads', 'web'}


def test_merge_group_entry_is_compared_with_the_entry_ahead_of_it(tmp_path, repo):
    repo.commit(['corpan/plugins/tauri-plugin-tts/src/lib.rs'])  # the entry ahead
    ahead = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['amp/src/content/lessons.ts'])
    values = repo.select(tmp_path, 'merge_group', ahead, head)
    assert values['native'] == 'false' and values['amp'] == 'true'


@pytest.mark.parametrize('event', ['pull_request', 'merge_group'])
def test_workflow_change_runs_every_job(tmp_path, repo, event):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit(['.github/workflows/ci.yml'])
    values = repo.select(tmp_path, event, base, head)
    # `shared_ts` has no job and deliberately ignores workflow edits.
    assert on(values) >= (AREAS - {'shared_ts'}) | {'amp_core', 'amp_database', 'amp_build'}


WORKFLOW_TEXT = (ROOT / '.github/workflows/ci.yml').read_text()


def edit_job(text, job, old, new):
    """`text` with `old` replaced by `new` inside one job's block only."""
    start = text.index(f'\n  {job}:\n')
    end = re.compile(r'^  [A-Za-z0-9_-]+:\s*$', re.M).search(text, start + 2 + len(job) + 2)
    end = end.start() if end else len(text)
    block = text[start:end]
    assert block.count(old) == 1, (job, old)
    return text[:start] + block.replace(old, new) + text[end:]


def commit_workflow(repo, text):
    path = repo.path / '.github/workflows/ci.yml'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    repo.git('add', '-A')
    repo.git('commit', '-q', '-m', 'workflow')
    return repo.git('rev-parse', 'HEAD')


@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_editing_one_job_runs_that_job_and_the_workflow_tests(tmp_path, repo, event):
    base = commit_workflow(repo, WORKFLOW_TEXT)
    head = commit_workflow(repo, edit_job(WORKFLOW_TEXT, 'dja', 'runs-on: ubuntu-24.04',
                                          'runs-on: ubuntu-24.04\n    env:\n      PROBE: "1"'))
    values = repo.select(tmp_path, event, base, head)
    assert on(values) == {'dja', 'ci_scripts'}


def test_a_job_selects_every_area_it_reads(tmp_path, repo):
    base = commit_workflow(repo, WORKFLOW_TEXT)
    # web-io reads `web` in its `if:` and `amp_ads` in two steps.
    head = commit_workflow(repo, edit_job(WORKFLOW_TEXT, 'web-io', 'runs-on: ubuntu-24.04',
                                          'runs-on: ubuntu-24.04\n    env:\n      PROBE: "1"'))
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert on(values) == {'web', 'amp_ads', 'ci_scripts'}


def test_editing_an_area_filter_runs_that_area(tmp_path, repo):
    base = commit_workflow(repo, WORKFLOW_TEXT)
    head = commit_workflow(repo, edit_job(WORKFLOW_TEXT, 'changes', "set_output dja '^(corpan/dja/",
                                          "set_output dja '^(corpan/dja/|corpan/dja-next/"))
    values = repo.select(tmp_path, 'merge_group', base, head)
    assert on(values) == {'dja', 'ci_scripts'}


def test_a_comment_in_the_detection_step_runs_only_the_workflow_tests(tmp_path, repo):
    base = commit_workflow(repo, WORKFLOW_TEXT)
    head = commit_workflow(repo, edit_job(WORKFLOW_TEXT, 'changes', "          set_output dja '",
                                          "          # A note.\n          set_output dja '"))
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert on(values) == {'ci_scripts'}


@pytest.mark.parametrize('event', ['pull_request', 'merge_group'])
def test_editing_an_amp_job_keeps_full_amp_validation(tmp_path, repo, event):
    base = commit_workflow(repo, WORKFLOW_TEXT)
    head = commit_workflow(repo, edit_job(WORKFLOW_TEXT, 'amp-database', 'runs-on: ubuntu-24.04',
                                          'runs-on: ubuntu-24.04\n    concurrency: probe'))
    values = repo.select(tmp_path, event, base, head)
    assert {'amp', 'amp_core', 'amp_database', 'amp_build', 'ci_scripts'} <= on(values)
    assert not on(values) & (OTHER - {'ci_scripts'})


@pytest.mark.parametrize('old, new', [
    ("npm_config_fetch_retries: '2'", "npm_config_fetch_retries: '3'"),  # workflow env
    ('          plan_args=(--github)', '          plan_args=(--github --full)'),  # detection logic
])
def test_editing_shared_workflow_parts_runs_every_job(tmp_path, repo, old, new):
    base = commit_workflow(repo, WORKFLOW_TEXT)
    assert WORKFLOW_TEXT.count(old) == 1
    head = commit_workflow(repo, WORKFLOW_TEXT.replace(old, new))
    values = repo.select(tmp_path, 'pull_request', base, head)
    assert on(values) >= (AREAS - {'shared_ts'}) | {'amp_core', 'amp_database', 'amp_build'}


@pytest.mark.parametrize('event', ['merge_group', 'push'])
def test_unrelated_or_missing_base_runs_every_job(tmp_path, repo, event):
    repo.git('checkout', '-q', '-b', 'other')
    other = repo.commit(['amp/docs/a.md'])
    repo.git('checkout', '-q', 'main')
    head = repo.commit(['amp/docs/b.md'])
    for base in (other, '0' * 40):
        values = repo.select(tmp_path, event, base, head)
        assert on(values) >= AREAS | {'amp_core', 'amp_database', 'amp_build'}


def test_planner_outputs_never_share_a_name_with_an_area_filter():
    names = set(github_outputs(plan(['amp/src/math/engine.ts'])))
    assert all(name.startswith('amp') for name in names)
    assert not names & AREAS


@pytest.mark.parametrize('path', [
    'amp/browser-security.mjs',
    'amp/scripts/install-browser.mjs',
    'amp/scripts/configure-browser-sandbox.sh',
])
@pytest.mark.parametrize('event', ['pull_request', 'merge_group', 'push'])
def test_browser_policy_runs_all_automated_browser_consumers(tmp_path, repo, event, path):
    base = repo.git('rev-parse', 'HEAD')
    head = repo.commit([path])
    values = repo.select(tmp_path, event, base, head)
    assert {'amp', 'amp_core', 'amp_build', 'corpora_site', 'aha_app', 'amp_ads', 'web'} <= on(values)
    assert values['native'] == 'false'
