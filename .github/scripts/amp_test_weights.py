"""Refresh amp/scripts/ci-test-weights.json from a full CI run.

Each amp-core and amp-database shard logs one line per test file that passed,
`[12/203] ok 41.7s tests/frontier.test.ts`. This reads those lines from every
shard of a run, lists the files that took LISTED_SECONDS or more, and gives
every other file their mean as the default. A file that ran in a shard of its
own keeps its current weight: alone it runs faster than beside other files,
and the split weighs files as they run beside others. A run that did not pass
the whole catalog is refused: its table would miss slow files.

Get a full run with `gh workflow run ci.yml --ref <branch>` (a manual run
selects every test), then:

    python3 .github/scripts/amp_test_weights.py RUN_ID
"""

import json
import os
import re
import subprocess
import sys

from amp_ci_plan import ROOT, WEIGHTS, test_catalog as catalog

LINE = re.compile(r'\[\d+/\d+\] ok ([\d.]+)s (tests/\S+?)\r?$', re.M)
JOB = re.compile(r'amp-(core|database) \d+/\d+')
ALONE = re.compile(r'Selected \w+ checks, shard \d+/\d+: 1 of \d+ files')
LISTED_SECONDS = 60


def times(log):
    """{file: seconds} for each file the log shows passing."""
    return {name: float(seconds) for seconds, name in LINE.findall(log)}


def missing(measured, root=ROOT):
    """Catalog files a lane did not pass, by lane."""
    files = catalog(root)
    return {lane: sorted(set(files[lane]) - set(measured.get(lane, {}))) for lane in ('core', 'database')}


def ran_alone(log):
    """Whether the log is of a shard that held one file."""
    return bool(ALONE.search(log))


def table(measured, current, alone=None):
    """The weights file for measured {lane: {file: seconds}}, keeping the
    current description and limit, and the current weight of each file in
    alone {lane: {file}} that has one."""
    measured = {lane: {name: current[lane].get(name, seconds) if name in (alone or {}).get(lane, ()) else seconds
                       for name, seconds in files.items()} for lane, files in measured.items()}
    result = {'about': current['about'], 'limit': current['limit'], 'default': {}}
    for lane in ('core', 'database'):
        rest = [seconds for seconds in measured[lane].values() if seconds < LISTED_SECONDS]
        result['default'][lane] = max(1, round(sum(rest) / len(rest))) if rest else 1
    for lane in ('core', 'database'):
        result[lane] = {name: round(seconds) for name, seconds
                        in sorted(measured[lane].items(), key=lambda item: (-item[1], item[0]))
                        if seconds >= LISTED_SECONDS}
    return result


def gh(*args):
    return subprocess.run(['gh', 'api', *args], check=True, capture_output=True, text=True).stdout


def main(argv):
    if len(argv) != 2 or not argv[1].isdigit():
        raise SystemExit('usage: amp_test_weights.py RUN_ID')
    repository = os.environ.get('GITHUB_REPOSITORY', 'corpora-inc/encorpora')
    jobs = gh('--paginate', f'repos/{repository}/actions/runs/{argv[1]}/jobs?per_page=100',
              '--jq', '.jobs[] | [.id, .name] | @tsv')
    measured, alone = {'core': {}, 'database': {}}, {'core': set(), 'database': set()}
    for line in jobs.splitlines():
        identifier, name = line.split('\t', 1)
        match = JOB.fullmatch(name)
        if match:
            log = gh(f'repos/{repository}/actions/jobs/{identifier}/logs')
            measured[match.group(1)].update(times(log))
            if ran_alone(log):
                alone[match.group(1)] |= set(times(log))
    gaps = {lane: files for lane, files in missing(measured).items() if files}
    if gaps:
        raise SystemExit('Not a full passing run; missing ' + ', '.join(
            f'{len(files)} {lane} files ({files[0]}, ...)' for lane, files in gaps.items()))
    path = ROOT / WEIGHTS
    path.write_text(json.dumps(table(measured, json.loads(path.read_text()), alone), indent=2) + '\n')
    print(f'Wrote {WEIGHTS}')


if __name__ == '__main__':
    main(sys.argv)
