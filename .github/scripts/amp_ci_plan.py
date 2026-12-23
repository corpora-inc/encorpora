"""Select fast PR checks and broad affected validation on main from changed paths."""

import argparse
from functools import lru_cache
import json
import math
from pathlib import Path
import re
import sys

from amp_inventory_paths import CONTENT_TESTS, requires_inventory

ROOT = Path(__file__).resolve().parents[2]
POLICY = {
    '.github/workflows/ci.yml', '.github/workflows/amp-deep-checks.yml',
    '.github/scripts/amp_ci_plan.py', '.github/scripts/test_amp_ci_plan.py',
    '.github/scripts/amp_inventory_paths.py', '.github/scripts/test_amp_inventory_paths.py',
    '.github/scripts/verify_amp_ui_sweep.py', '.github/scripts/test_amp_ui_sweep.py',
}
# These directories contain application screens/providers, not the shared
# mathematical figures imported by publication rendering on the server.
APP_UI = ('amp/src/web/app/', 'amp/src/web/features/')
# Browser guards too long to run in one job (every person at both widths):
# the deep-checks matrix splits them by person group and width, so a change to
# one selects that matrix, never a single lane that runs it whole.
SHARDED_BROWSER = ('amp/scripts/verify-no-flash-ui.ts', 'amp/scripts/no-flash-judge.ts')
NATIVE = ('amp/mobile/', 'amp/src/web/native-', 'amp/src/web/Native',
          'amp/scripts/verify-native-session.')
# Independent exact math oracles. They are Python, so no runtime, build or
# database code imports them: their consumers are the tests and review scripts
# that name them, found by reference rather than by a hand-kept list.
ORACLE = re.compile(r'amp/scripts/(independent-math-review|[a-z0-9_]+_oracle)\.py')
SMOKE_CORE = ('tests/contracts.test.ts', 'tests/brand.test.ts', 'tests/test-suite.test.ts')
COMPLETENESS_TEST = 'tests/problem-type-complete.test.ts'
# Reads the whole migrations directory: two PRs that each take the next number
# pass alone, and only the second's queue entry holds both files (#2586).
MIGRATION_NAMES_TEST = 'tests/migration-names.test.ts'
# Repo-wide source guards: fast tests that scan every file of a kind (grant
# readers across src, scripts and migrations; widths, hover and danger colour
# across the web stylesheets; email previews, auth stubs, the funnel event
# CHECK, the family index). A changed file anywhere they scan can break
# them, so quick plans run them; a changed-tests-only plan once let #2720 and
# #2741 merge and fail them on main. Each maps to the paths it reads (a
# guard reading one folder may be selected by its subfolders too).
SOURCE_GUARDS = {
    'tests/adult-grant-readers.test.ts': re.compile(
        r'amp/(?:src|scripts|migrations)/.+\.(?:[cm]?[jt]sx?|sql)'
        r'|amp/tests/fixtures/grant-reader[\w-]*\.json|amp/tests/helpers/grant-reader-audit\.ts'),
    'tests/page-layout.test.ts': re.compile(r'amp/src/web/.+\.(?:css|tsx?)'),
    'tests/button-hover.test.ts': re.compile(r'amp/src/web/.+\.css'),
    'tests/danger-surface-token.test.ts': re.compile(r'amp/src/web/.+\.css'),
    'tests/email.test.ts': re.compile(r'amp/(?:src|scripts)/.+\.(?:tsx?|mts|mjs)'),
    'tests/auth-stubs.test.ts': re.compile(r'amp/scripts/[^/]+\.ts|amp/src/web/auth\.ts'),
    'tests/funnel-events.test.ts': re.compile(r'amp/migrations/.+\.sql|amp/src/analytics/.+'),
    'tests/family-index.test.ts': re.compile(r'amp/src/families/.+'),
}
PROTECTED_DATABASE = {
    'amp/src/access-grants/': ('access-grants',),
    'amp/src/ai/': ('ai-usage', 'ai-explain', 'ai-family-insights'),
    'amp/src/billing/': ('stripe', 'purchase-consent'),
    'amp/src/parent-consent/': ('parent-consent', 'purchase-consent'),
    'amp/src/privacy/': ('retention', 'advertising-permission'),
    'amp/src/family/': ('family', 'practice-profiles'),
    'amp/src/account/': ('accounts', 'account-security', 'practice-profiles'),
    'amp/src/funding/': ('funding-invoice', 'funding-purchase'),
    'amp/src/funding-purchase/': ('funding-purchase',),
    'amp/src/commerce/': ('commerce',),
    'amp/src/schools/': ('schools', 'schools-evidence'),
    'amp/src/server/account-access.ts': ('schools',),
}


# The arcade kit's host side, which AMP carries a generated copy of
# (amp/src/arcade-kit, `npm run vendor` in arcade/kit): a kit change is AMP
# runtime code, checked as a change to that copy, with the tests that read
# the copy and the shelf named so quick plans keep them.
ARCADE_KIT = 'arcade/kit/'
ARCADE_COPY = 'amp/src/arcade-kit/'
ARCADE_TESTS = dict(core=['tests/no-dynawalla.test.ts', 'tests/rewards-shelf.test.ts'],
                    database=['tests/rewards-games.integration.ts'])


# The directories the release images are built from, one per line. The deploy
# poll releases the newest green commit that touches any of them, and green
# needs a successful check named `amp` (amp/docs/deployment.md, "Releases").
# So a change under one of them outside amp/ (a game in arcade/) makes `amp`
# report, selecting no AMP check: that directory's own jobs report into
# ci-gate, which the poll requires too. Without it `amp` is skipped on such a
# commit, it is never green, and it waits for the next change to amp/.
RELEASE_INPUTS = 'amp/release-inputs.txt'
RELEASE_REASON = 'Release image input outside amp/; `amp` reports so the poll can release it'


def release_inputs(root=ROOT):
    """The listed directories, in order. Every reader parses the file this way."""
    path = Path(root) / RELEASE_INPUTS
    if not path.is_file():
        return ()
    lines = (line.split('#', 1)[0].strip() for line in path.read_text().splitlines())
    return tuple(line for line in lines if line)


FILM_MANIFEST = 'amp/src/content/films/manifest.json'
FILM_MANIFEST_TEST = 'tests/lesson-films.test.ts'
# The frontend architecture ratchet (amp/AGENTS.md, "Frontend architecture"):
# every change to the web app, or to its baseline, runs it, quick checks too.
RATCHET_BASELINE = 'amp/tests/architecture-ratchet.baseline.json'
RATCHET_TEST = 'tests/architecture-ratchet.test.ts'
WEB = 'amp/src/web/'

# amp-core and amp-database run as a matrix of shards, each on its own runner
# with its own database. One core file sets that lane's floor: 9 to 14
# minutes alone, 12 to 19 beside other files (2026-12-18). The longest files
# run in shards of their own (see split); six shards keep the shared ones under
# the core floor on a slow runner. More would not finish sooner.
SHARDS = {'core': 6, 'database': 6}
# Files a shard runs at once: run-ci-tests.mjs uses the runner's cores less one.
SLOTS = 3
# A shard costs a runner and about a minute of setup: small selections, such
# as most quick plans, stay on one.
MIN_SHARD_SECONDS = 300
WEIGHTS = 'amp/scripts/ci-test-weights.json'


# Import attributes after a specifier: `with { type: "json" }`.
_ATTRIBUTES = r"""(?:[^\S\n]+(?:with|assert)[^\S\n]*\{[^\n{}]*\})?"""
# Relative module specifiers, read strictly: one line, no whitespace or
# quotes, starting `./` or `../`, with an optional `?query` (Vite's `?url`).
# Only these name files here; packages come from node_modules.
_SPEC = r"""(["'])(\.\.?/[^\s"'`?]+)(?:\?[^\s"'`]*)?\1"""
# Static imports and re-exports: `import … from "x"` and `export … from "x"`,
# their `from` on the line that starts the statement or closes its braces.
# Side-effect imports: `import "x"`. Dynamic imports: `import("x")` with a
# plain string literal. The word `from` in a comment, a string or a template
# literal is not one of these, nor is the text that follows it.
STATIC_IMPORT = re.compile(
    r"""^[^\S\n]*(?:(?:import|export)\b[^\n"'`;]*?[^\S\n]|[\w$,*{}\s]*\}[^\S\n]*)from[^\S\n]*""" + _SPEC + _ATTRIBUTES + r"""[^\S\n]*;?[^\S\n]*$""",
    re.MULTILINE)
SIDE_EFFECT_IMPORT = re.compile(r"""^[^\S\n]*import[^\S\n]*""" + _SPEC + _ATTRIBUTES + r"""[^\S\n]*;?[^\S\n]*$""", re.MULTILINE)
DYNAMIC_IMPORT = re.compile(r"""(?<![\w$."'`])import\(\s*""" + _SPEC + r"""\s*\)""")
RESOLVE = ('', '.ts', '.tsx', '.js', '.mjs', '.json', '/index.ts', '/index.tsx')
CODE = ('.ts', '.tsx', '.js', '.mjs', '.jsx')


def import_specifiers(text):
    """The relative module specifiers a module imports, in order of appearance."""
    found = []
    for pattern in (STATIC_IMPORT, SIDE_EFFECT_IMPORT, DYNAMIC_IMPORT):
        found.extend((match.start(), match.group(2)) for match in pattern.finditer(text))
    return [specifier for _, specifier in sorted(found)]


def _not_test(path):
    return '__tests__' not in path.parts and not re.search(r'\.(test|spec)\.[cm]?[jt]sx?$', path.name)


def _is_file(path):
    """Whether path is a file. A path the filesystem cannot stat (too long, say)
    is not one: logged, never a reason for the plan to fail."""
    try:
        return path.is_file()
    except OSError as error:
        print(f'amp_ci_plan: not a file, {path}: {error}', file=sys.stderr)
        return False


def _resolve(current, specifier):
    """The file a relative specifier names, as the bundler resolves it, or None."""
    try:
        base = (current.parent / specifier).resolve()
    except OSError as error:
        print(f'amp_ci_plan: cannot resolve {specifier!r} from {current}: {error}', file=sys.stderr)
        return None
    for suffix in RESOLVE:
        candidate = Path(str(base) + suffix)
        if _is_file(candidate):
            return candidate
        if suffix == '' and specifier.endswith('.js') and _is_file(base.with_suffix('.ts')):
            return base.with_suffix('.ts')
    return None


@lru_cache(maxsize=4)
def browser_inputs(root=ROOT):
    """Every file the web app's code imports, followed from amp/src/web through
    relative imports (static and dynamic, tests excluded), wherever it lives:
    a change to any of them changes what the build bundles for browsers."""
    root = Path(root)
    web = root / 'amp/src/web'
    if not web.is_dir():
        return frozenset()
    pending = [p for p in sorted(web.rglob('*')) if p.suffix in CODE and _not_test(p)]
    seen = set(pending)
    while pending:
        current = pending.pop()
        try:
            text = current.read_text()
        except (OSError, UnicodeDecodeError) as error:
            print(f'amp_ci_plan: cannot read {current}: {error}', file=sys.stderr)
            continue
        for specifier in import_specifiers(text):
            candidate = _resolve(current, specifier)
            if candidate is None:
                continue
            try:
                candidate.relative_to(root)
            except ValueError:
                continue
            if candidate in seen or not _not_test(candidate):
                continue
            seen.add(candidate)
            if candidate.suffix in CODE:
                pending.append(candidate)
    return frozenset(p.relative_to(root).as_posix() for p in seen)


def test_catalog(root):
    files = sorted((root / 'amp/tests').glob('*.ts'))
    return {
        'core': [p.relative_to(root / 'amp').as_posix() for p in files
                 if p.name.endswith('.test.ts')
                 and 'amp/tests/' + p.name not in CONTENT_TESTS
                 and p.name != 'independent-review.test.ts'],
        'database': [p.relative_to(root / 'amp').as_posix() for p in files
                     if p.name.endswith('.integration.ts')],
    }


def browser_entries(root):
    scripts = json.loads((root / 'amp/package.json').read_text())['scripts']
    return {'amp/' + match for name, command in scripts.items() if name.startswith('test:')
            for match in re.findall(r'\btsx (scripts/verify-[\w-]+\.ts)\b', command)}


def referenced_entry(path, root):
    """An entrypoint reused as a helper is not safe to validate in isolation."""
    stem = Path(path).stem
    for folder in ('amp/tests', 'amp/scripts', 'amp/src'):
        for other in (root / folder).rglob('*'):
            if other.suffix not in ('.ts', '.tsx', '.js', '.mjs') or other == root / path:
                continue
            if re.search(r'[\'"`][^\'"`\n]*/' + re.escape(stem)
                         + r'(?:\.[cm]?[jt]sx?)?[\'"`]', other.read_text()):
                return True
    return False


def _sources(root):
    for folder in ('amp/tests', 'amp/scripts', 'amp/src'):
        for path in sorted((root / folder).rglob('*')):
            if path.is_file() and 'node_modules' not in path.parts:
                yield path.relative_to(root).as_posix(), path
    if (root / 'amp/package.json').is_file():
        yield 'amp/package.json', root / 'amp/package.json'


def oracle_consumers(path, root):
    """Consumers reached through literal references or the math-review discovery glob."""
    texts = {}
    for name, file in _sources(root):
        try:
            texts[name] = file.read_text()
        except UnicodeDecodeError:
            continue
    def names(stem):
        return re.compile(r'(?<![\w-])' + re.escape(stem) + r'(?![\w-])')
    users = {path}
    pending = [path]
    while pending:
        current = Path(pending.pop())
        pattern = names(current.stem)
        # discover_family_oracles imports every matching sibling, even without
        # a literal module reference. Include its dispatcher and follow its users.
        dispatcher = 'amp/scripts/independent-math-review.py'
        if (current.parent.as_posix() == 'amp/scripts'
                and current.match('*_math_oracle.py')
                and dispatcher in texts and dispatcher not in users):
            users.add(dispatcher)
            pending.append(dispatcher)
        for name, text in texts.items():
            if (name not in users and name.startswith('amp/scripts/') and name.endswith('.py')
                    and pattern.search(text)):
                users.add(name)
                pending.append(name)
    # One alternation scans each source once, however many users there are:
    # a pattern per user rescanned every source per user, which grew with
    # the tree until the planner's tests outran their CI time limit.
    stems = sorted({Path(user).stem for user in users}, key=len, reverse=True)
    pattern = re.compile(r'(?<![\w-])(?:' + '|'.join(map(re.escape, stems))
                         + r')(?![\w-])')
    return sorted(name for name, text in texts.items() if name not in users
                  and pattern.search(text))


def is_review_helper(consumer, root):
    """A non-test script under amp/tests that no test imports, run only by review scripts."""
    if not consumer.startswith('amp/tests/') or re.search(r'\.(test|integration)\.[jt]s$', consumer):
        return False
    stem = re.compile(r'(?<![\w-])' + re.escape(Path(consumer).stem) + r'(?![\w-])')
    for name, file in _sources(root):
        if name.startswith('amp/tests/') and name != consumer:
            try:
                if stem.search(file.read_text()):
                    return False
            except UnicodeDecodeError:
                continue
    return True


def helper_users(helper, root):
    """The files under amp/tests that use a helper there, followed through other
    helpers, and whether anything outside amp/tests and amp/scripts uses one."""
    texts = {}
    for name, file in _sources(root):
        try:
            texts[name] = file.read_text()
        except UnicodeDecodeError:
            continue
    users, pending, outside = set(), [helper], False
    while pending:
        stem = re.compile(r'(?<![\w-])' + re.escape(Path(pending.pop()).stem) + r'(?![\w-])')
        for name, text in texts.items():
            if name in users or name == helper or not stem.search(text):
                continue
            if name.startswith('amp/tests/'):
                users.add(name)
                if not re.search(r'\.(test|integration)\.[jt]s$', name):
                    pending.append(name)
            elif name.startswith('amp/src/') and not name.endswith('.md'):
                outside = True
    return sorted(users), outside


def file_weights(root):
    """Measured seconds per test file (WEIGHTS). A missing table weighs every
    file the same: the split is then by count, and still complete."""
    path = Path(root) / WEIGHTS
    if not path.is_file():
        return {'default': {'core': 1, 'database': 1}, 'core': {}, 'database': {}}
    return json.loads(path.read_text())


def split(files, weights, default, most):
    """Files in shards of about equal cost, for a matrix job.

    Every file is in exactly one shard. The result depends only on the set of
    files and their weights. A file not in `weights` (a new one) costs
    `default`. There are never more shards than files, and a selection under
    about MIN_SHARD_SECONDS stays in one, so no shard is empty unless there are
    no files at all (the lane's job is then skipped).

    A shard runs SLOTS files at once. A file that would take longer by itself
    than a shared shard takes in all runs alone: the longest files use several
    cores, and other files beside them only slow them down. Each shard lists
    its files costliest first, so the runner starts the long ones early."""
    files = sorted(set(files))
    cost = {name: float(weights.get(name, default)) for name in files}
    count = max(1, min(most, len(files), math.ceil(sum(cost.values()) / MIN_SHARD_SECONDS)))
    order = sorted(files, key=lambda name: (-cost[name], name))
    alone = []
    while len(alone) < count - 1:
        rest = order[len(alone):]
        if cost[rest[0]] < sum(cost[name] for name in rest) / (count - len(alone)) / SLOTS:
            break
        alone.append(rest[0])
    shared = count - len(alone)
    shards, loads = [[] for _ in range(shared)], [0.0] * shared
    for name in order[len(alone):]:
        lightest = min(range(shared), key=lambda index: (loads[index], index))
        shards[lightest].append(name)
        loads[lightest] += cost[name]
    return [[name] for name in alone] + shards


def plan(paths, root=ROOT, full=False, quick=False):
    paths = sorted(set(paths))
    # A change to the selection policy or its workflows is validated by the
    # complete selection it produces, on pull requests and the queue as well.
    if any(path in POLICY for path in paths):
        full = True
    catalog = test_catalog(root)
    if not catalog['core'] or not catalog['database']:
        raise ValueError('Cannot plan validation without both test catalogs')
    result = dict(core=[], database=[], build=False, typecheck=False, colors=False,
                  browser=False, browser_scripts=[], content=False, content_force=False, native=False)
    reasons = []
    # Tests selected because a changed input feeds them, kept by quick checks.
    targeted = dict(core=[], database=[])

    def broad(reason):
        result.update(core=catalog['core'][:], database=catalog['database'][:],
                      build=True, typecheck=True, colors=True, browser=True,
                      content=True, content_force=True, native=True)
        reasons.append(reason)

    if full:
        broad('Full validation requested or comparison base unavailable')
    entries = browser_entries(root)
    beside = tuple(name + '/' for name in release_inputs(root) if name != 'amp')
    rides = False
    for path in paths:
        # Git quotes unusual names. Never mistake an unparsed name for an
        # unrelated file, or interpolate filenames into shell commands.
        if not path or path.startswith('/') or any(c in path for c in ('"', '\\', '\n', '\r')) or '..' in Path(path).parts:
            broad('Unrecognized changed-path encoding')
            continue
        if path in POLICY:
            broad('Validation policy changed')
            continue
        if path == 'web/io/data/apps.json':
            result['core'].append('tests/brand.test.ts')
            reasons.append('Product manifest contract')
            continue
        if path.startswith(ARCADE_KIT) or path.startswith(ARCADE_COPY):
            for lane, names in ARCADE_TESTS.items():
                targeted[lane].extend(names)
            path = ARCADE_COPY + path.removeprefix(ARCADE_KIT).removeprefix(ARCADE_COPY)
        if not path.startswith('amp/'):
            rides |= path.startswith(beside)
            continue
        # The published lesson films: data that src/content/lesson-films.ts
        # reads, and whose own test checks every entry. The app bundles it
        # (its own chunk, loaded where films are listed), so a publish changes
        # browser code: it runs the build and its bundle budget. It starts no
        # browser, database or content suites, as a change to src/ does.
        if path == FILM_MANIFEST:
            result['core'].append(FILM_MANIFEST_TEST)
            targeted['core'].append(FILM_MANIFEST_TEST)
            result.update(typecheck=True, build=True)
            reasons.append('Published lesson-film manifest: bundled, so built and budgeted')
            continue
        # A file outside src/ that the app bundles (the film player, which the
        # film screen imports) is browser code: the build and its budget.
        if not path.startswith('amp/src/') and path in browser_inputs(root):
            result.update(typecheck=True, build=True)
            reasons.append('Bundled into the web app from outside src: ' + path)
            if path.startswith('amp/film/'):
                continue
        # The standalone film kit has its own unit job behind ci-gate.
        if path.startswith('amp/film/'):
            continue
        # The ratchet's counts: data only its own test reads.
        if path == RATCHET_BASELINE:
            result['core'].append(RATCHET_TEST)
            targeted['core'].append(RATCHET_TEST)
            reasons.append('Architecture ratchet baseline')
            continue
        if path.startswith('amp/docs/') or path in ('amp/README.md', 'amp/AGENTS.md'):
            reasons.append('Documentation only')
            continue
        if path.startswith(NATIVE):
            broad('Native or shared native integration changed')
            continue
        if ORACLE.fullmatch(path) and (root / path).is_file():
            unknown, users = [], dict(core=[], database=[])
            consumers = oracle_consumers(path, root)
            # A helper that tests import runs the oracle for them: its tests
            # are the oracle's, and it is no runtime use of it (#2815).
            for helper in [c for c in consumers if c.startswith('amp/tests/')
                           and not re.search(r'\.(test|integration)\.[jt]s$', c)
                           and not is_review_helper(c, root)]:
                tests, outside = helper_users(helper, root)
                if not outside:
                    consumers.remove(helper)
                    consumers.extend(t for t in tests if t not in consumers
                                     and re.search(r'\.(test|integration)\.[jt]s$', t))
            for consumer in consumers:
                relative = consumer.removeprefix('amp/')
                lane = next((name for name, files in catalog.items() if relative in files), None)
                if lane:
                    users[lane].append(relative)
                elif consumer in CONTENT_TESTS or consumer == 'amp/tests/independent-review.test.ts':
                    result['content'] = True
                elif consumer.endswith('.md'):
                    pass
                elif is_review_helper(consumer, root):
                    result['content'] = True
                elif consumer == 'amp/package.json' or consumer.startswith('amp/scripts/'):
                    result['content'] = True
                else:
                    unknown.append(consumer)
            if unknown:
                broad('Math oracle used outside tests and review scripts: ' + ', '.join(unknown))
                continue
            for lane in ('core', 'database'):
                result[lane].extend(users[lane])
                targeted[lane].extend(users[lane])
            result['content'] = True
            reasons.append('Math oracle; run the tests that use it')
            continue
        relative = path.removeprefix('amp/')
        lane = next((name for name, files in catalog.items() if relative in files), None)
        if lane and not referenced_entry(path, root):
            result[lane].append(relative)
            result['typecheck'] = True
            reasons.append('Changed ' + lane + ' test entrypoint')
            continue
        if path in CONTENT_TESTS or path == 'amp/tests/independent-review.test.ts':
            result.update(content=True, typecheck=True)
            reasons.append('Content validation entrypoint')
            continue
        if path in SHARDED_BROWSER:
            result.update(typecheck=True, browser=True)
            reasons.append('Sharded browser guard')
            continue
        if path in entries and (root / path).is_file() and not referenced_entry(path, root):
            result['browser_scripts'].append(relative)
            result['typecheck'] = True
            reasons.append('Changed browser entrypoint')
            continue
        if path.startswith(APP_UI) or (path.startswith('amp/src/web/') and path.endswith('.css')):
            result.update(core=catalog['core'][:], build=True, typecheck=True,
                          colors=True, browser=True)
            result['content'] |= requires_inventory([path])
            reasons.append('Application UI; no database runtime changed')
            continue
        if path.startswith('amp/src/'):
            result.update(core=catalog['core'][:], database=catalog['database'][:],
                          build=True, typecheck=True, colors=True, browser=True)
            result['content'] |= requires_inventory([path])
            result['native'] |= bool(re.match(r'amp/src/(server/(app|auth)\.|web/(auth|main|learning-transport|BookReader)\.)', path))
            reasons.append('Shared runtime or server code')
            continue
        broad('Unknown, shared helper, fixture, configuration, or removed entrypoint: ' + path)
    # Whether AMP's own code, tests or documents changed: the quick checks
    # below are for those, not for a game that only rides in the image.
    amp_changed = bool(reasons)
    if rides:
        reasons.append(RELEASE_REASON)
    result['affected'] = bool(reasons)
    # PRs and queue candidates prove compilation, stable contracts and changed
    # tests. Broad regression suites run asynchronously on main; protected
    # account/money/consent areas retain focused database checks before merge.
    if quick and not full:
        changed = {name: [p.removeprefix('amp/') for p in paths
                          if p.removeprefix('amp/') in files] + targeted[name]
                   for name, files in catalog.items()}
        if result['build']:
            changed['core'].extend(p for p in SMOKE_CORE if p in catalog['core'])
        if any(p.startswith(WEB) for p in paths):
            changed['core'].append(RATCHET_TEST)
        # Source-artifact completeness is cheap enough for every AMP PR and
        # queue candidate, including oracle-, test- and documentation-only edits.
        if amp_changed:
            changed['core'].append(COMPLETENESS_TEST)
        if any(p.startswith('amp/migrations/') for p in paths):
            changed['core'].append(MIGRATION_NAMES_TEST)
        for guard, scanned in SOURCE_GUARDS.items():
            if any(scanned.fullmatch(p) for p in paths):
                changed['core'].append(guard)
        api_changed = any(p.startswith(('amp/src/server/', 'amp/migrations/')) for p in paths)
        if api_changed:
            changed['database'].extend(['tests/database.integration.ts', 'tests/starter.integration.ts'])
        for prefix, names in PROTECTED_DATABASE.items():
            if any(p.startswith(prefix) for p in paths):
                changed['database'].extend(f'tests/{name}.integration.ts' for name in names)
        for name in ('core', 'database'):
            missing = sorted({p for p in changed[name] if p not in catalog[name]})
            if missing:
                raise ValueError('A required quick-check test is missing: ' + ', '.join(missing))
            result[name] = changed[name]
        if amp_changed:
            reasons.append('Fast PR/queue checks; broad regression runs on main')
    for name in ('core', 'database', 'browser_scripts'):
        result[name] = sorted(set(result[name]))
    if result['browser']:
        result['browser_scripts'] = []
    result['reasons'] = sorted(set(reasons))
    result['mode'] = 'full' if full else 'quick' if quick else 'affected'
    weights = file_weights(root)
    result['shards'] = {lane: split(result[lane], weights[lane], weights['default'][lane], most)
                        for lane, most in SHARDS.items()}
    # The matrix values: `amp-core 2/3` runs `run-ci-tests.mjs core --shard 2/3`.
    result['shard_ids'] = {lane: [f'{index}/{len(shards)}' for index in range(1, len(shards) + 1)]
                           for lane, shards in result['shards'].items()}
    return result


def github_outputs(result):
    """Step outputs. Every name is `amp`-prefixed and unique: ci.yml appends
    these to the same $GITHUB_OUTPUT as its area filters, where a repeated name
    silently replaces the earlier value (an unprefixed `native` once switched
    the Rust job on for content PRs and off for Rust PRs)."""
    return {
        'amp_plan': json.dumps(result, separators=(',', ':')),
        **{name: str(enabled).lower() for name, enabled in {
            'amp': result['affected'],
            'amp_core': bool(result['core']), 'amp_database': bool(result['database']),
            'amp_build': result['build'] or result['typecheck'],
            'amp_browser': result['browser'] or bool(result['browser_scripts']),
            'amp_content': result['content'], 'amp_content_force': result['content_force'],
            'amp_mobile': result['native'],
        }.items()},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true')
    parser.add_argument('--github', action='store_true')
    parser.add_argument('--quick', action='store_true')
    args = parser.parse_args()
    result = plan(sys.stdin.read().splitlines(), full=args.full, quick=args.quick)
    if not args.github:
        print(json.dumps(result, indent=2))
        return
    for name, value in github_outputs(result).items():
        print(f'{name}={value}')


if __name__ == '__main__':
    main()
