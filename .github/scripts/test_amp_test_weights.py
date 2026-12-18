import json

from amp_ci_plan import ROOT, WEIGHTS
from amp_test_weights import LISTED_SECONDS, missing, ran_alone, table, times

LOG = '''2026-12-18T15:00:00.0000000Z Selected core checks, shard 1/3: 3 of 600 files:
2026-12-18T15:00:01.0000000Z ##[group][1/3] ok 0.9s tests/brand.test.ts
2026-12-18T15:00:01.1000000Z ok 1 - brand
2026-12-18T15:00:02.0000000Z ##[endgroup]
2026-12-18T15:17:00.0000000Z ##[group][2/3] ok 1004.2s tests/frontier-production-calibration.test.ts\r
2026-12-18T15:17:01.0000000Z [3/3] FAIL 12.0s tests/broken.test.ts
2026-12-18T15:17:01.0000000Z [3/3] TIMEOUT 600.0s tests/stuck.test.ts
'''


def test_reads_each_passing_file_and_ignores_failures():
    assert times(LOG) == {'tests/brand.test.ts': 0.9, 'tests/frontier-production-calibration.test.ts': 1004.2}


def test_lists_slow_files_and_weighs_the_rest_by_their_mean():
    current = json.loads((ROOT / WEIGHTS).read_text())
    measured = {'core': {'tests/a.test.ts': 2.0, 'tests/b.test.ts': 4.4, 'tests/slow.test.ts': 90.4},
                'database': {'tests/a.integration.ts': LISTED_SECONDS, 'tests/b.integration.ts': 20.0}}
    result = table(measured, current)
    assert result['limit'] == current['limit'] and result['about'] == current['about']
    assert result['default'] == {'core': 3, 'database': 20}
    assert result['core'] == {'tests/slow.test.ts': 90}
    assert result['database'] == {'tests/a.integration.ts': 60}


def test_a_run_that_skipped_files_is_refused(tmp_path):
    (tmp_path / 'amp/tests').mkdir(parents=True)
    for name in ('a.test.ts', 'b.test.ts', 'c.integration.ts'):
        (tmp_path / 'amp/tests' / name).write_text('')
    measured = {'core': {'tests/a.test.ts': 1.0}, 'database': {'tests/c.integration.ts': 1.0}}
    assert missing(measured, tmp_path) == {'core': ['tests/b.test.ts'], 'database': []}


def test_a_file_that_ran_alone_keeps_its_weight():
    current = json.loads((ROOT / WEIGHTS).read_text())
    assert ran_alone('Selected core checks, shard 1/5: 1 of 595 files:\n')
    assert not ran_alone(LOG)
    slow = next(iter(current['core']))
    measured = {'core': {slow: 500.0, 'tests/a.test.ts': 2.0}, 'database': {'tests/b.integration.ts': 3.0}}
    result = table(measured, current, {'core': {slow}, 'database': set()})
    assert result['core'][slow] == current['core'][slow]
    assert table(measured, current)['core'][slow] == 500
