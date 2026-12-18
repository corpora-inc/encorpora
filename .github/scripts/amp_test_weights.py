"""Refresh amp/scripts/ci-test-weights.json from a full CI run.

Each amp-core and amp-database shard logs one line per test file that passed,
`[12/203] ok 41.7s tests/frontier.test.ts`. This reads those lines from every
shard of a run, lists the files that took LISTED_SECONDS or more, and gives
every other file their mean as the default. A run that did not pass the whole
catalog is refused: its table would miss slow files.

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
LISTED_SECONDS = 60


def times(log):
    """{file: seconds} for each file the log shows passing."""
    return {name: float(seconds) for seconds, name in LINE.findall(log)}


def missing(measured, root=ROOT):
    """Catalog files a lane did not pass, by lane."""
    files = catalog(root)
    return {lane: sorted(set(files[lane]) - set(measured.get(lane, {}))) for lane in ('core', 'database')}


def table(measured, current):
    """The weights file for measured {lane: {file: seconds}}, keeping the
    current description and limit."""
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
    measured = {'core': {}, 'database': {}}
    for line in jobs.splitlines():
        identifier, name = line.split('\t', 1)
        match = JOB.fullmatch(name)
        if match:
            measured[match.group(1)].update(times(gh(f'repos/{repository}/actions/jobs/{identifier}/logs')))
    gaps = {lane: files for lane, files in missing(measured).items() if files}
    if gaps:
        raise SystemExit('Not a full passing run; missing ' + ', '.join(
            f'{len(files)} {lane} files ({files[0]}, ...)' for lane, files in gaps.items()))
    path = ROOT / WEIGHTS
    path.write_text(json.dumps(table(measured, json.loads(path.read_text())), indent=2) + '\n')
    print(f'Wrote {WEIGHTS}')


if __name__ == '__main__':
    main(sys.argv)
