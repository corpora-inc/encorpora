"""The pipeline stall alarm against 2026-12-18, the day it was written for.

Fixtures are that day's recorded times: CI green times of AMP commits on main,
production releases (the deploy's completed rollouts), and merge queue events.
"""
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import amp_pipeline_stall as stall


def at(text):
    return datetime.fromisoformat(text).replace(tzinfo=timezone.utc)


# AMP commits, newest first, with the time CI went green (None: never green).
MORNING = [
    ('c4edc52830', '2026-12-18T06:20:55'), ('dda1cca065', '2026-12-18T06:04:24'),
    ('84f6144349', None), ('7423534cfc', '2026-12-18T05:18:05'),
    ('17cb7367bc', '2026-12-18T04:49:59'), ('d4fc195ded', '2026-12-18T04:48:59'),
    ('d77cf3d355', None), ('da4dcedfc9', '2026-12-18T04:57:41'),
    ('716fffec8c', '2026-12-18T03:34:20'), ('813feb228f', '2026-12-18T04:03:37'),
    ('2b57b6bae1', None), ('f39a7622f8', '2026-12-18T03:31:35'),
    ('a3dabfcd52', '2026-12-18T03:55:13'), ('1390c1ffae', '2026-12-18T04:11:16'),
    ('3e7e5d6e56', '2026-12-18T03:00:04'), ('9fa1056ec8', '2026-12-18T02:36:57'),
    ('9a0abeaeec', '2026-12-18T00:45:12'), ('c0ac5d05f4', None), ('eaeed7185c', None),
    ('e145700003', '2026-12-18T00:24:11'), ('62ed0b0006', None),
    ('7e3de13d73', '2026-12-17T20:00:00'),
]
# Production's releases: when each rollout completed.
RELEASES = [
    ('2026-12-17T20:30:00', '7e3de13d73'), ('2026-12-18T00:48:33', 'e145700003'),
    ('2026-12-18T01:13:42', '9a0abeaeec'), ('2026-12-18T02:58:14', '9fa1056ec8'),
    ('2026-12-18T03:34:10', '3e7e5d6e56'), ('2026-12-18T03:59:45', '716fffec8c'),
    ('2026-12-18T05:17:26', '17cb7367bc'), ('2026-12-18T05:51:38', '7423534cfc'),
    ('2026-12-18T06:36:01', 'dda1cca065'), ('2026-12-18T07:04:57', 'c4edc52830'),
]


def status_at(now, commits=MORNING, releases=RELEASES):
    """What `release-status.sh --json` would have said at `now`."""
    order = [sha for sha, _ in commits]
    green = next((sha, when) for sha, when in commits if when and at(when) <= now)
    live = [sha for when, sha in releases if at(when) <= now][-1]
    return {'green': {'commit': green[0], 'verdict': 'green', 'at': green[1] + 'Z'},
            'prod': {'commit': live, 'behind_green': order.index(live) - order.index(green[0])}}


def minutes(start, end):
    now = at(start)
    while now <= at(end):
        yield now
        now += timedelta(minutes=1)


def test_an_ordinary_release_morning_never_fires():
    assert not [now for now in minutes('2026-12-18T00:00', '2026-12-18T09:00')
                if stall.behind(status_at(now), now)]


def test_thirty_minutes_would_have_fired_on_ordinary_releases():
    # Why the limit is not 30: green to live took up to 44 minutes that morning.
    with patch.object(stall, 'BEHIND_LIMIT', timedelta(minutes=30)):
        fired = {status_at(now)['green']['commit'] for now in minutes('2026-12-18T00:00', '2026-12-18T09:00')
                 if stall.behind(status_at(now), now)}
    assert fired == {'3e7e5d6e56', '7423534cfc', 'c4edc52830'}


# encorpora#2952: bb5c417f1 landed in one push with b68d85f51, whose CI run
# made it green at 23:34:49 (same amp/ tree). Had no other AMP commit followed,
# a deploy poll that ignored that run would have held production on c4edc5283.
HELD = {'green': {'commit': 'bb5c417f187993af5bb0006fd8678dce943d34ec', 'at': '2026-12-18T23:34:49Z',
                  'verdict': 'green (via b68d85f51ed4, same amp/ tree)'},
        'prod': {'commit': 'c4edc52830ef503d693f98cfceb4bd16e98fa10e', 'behind_green': 1}}


def test_production_held_behind_green_fires_after_an_hour():
    assert stall.behind(HELD, at('2026-12-19T00:34:00')) is None
    top = stall.behind(HELD, at('2026-12-19T00:35:00'))
    assert top.startswith('**Production is behind green** since 2026-12-18 23:34 UTC.')
    assert 'bb5c417f1879 (green (via b68d85f51ed4, same amp/ tree))' in top
    assert 'production runs c4edc52830ef, 1 AMP commit behind it' in top
    assert top.endswith('First command: `amp/scripts/release-status.sh`')


def test_production_held_behind_green_still_fires_hours_late():
    top = stall.behind(HELD, at('2026-12-19T05:13:00'))
    assert top.startswith('**Production is behind green** since 2026-12-18 23:34 UTC.')


def test_production_at_ahead_of_or_unknown_against_green_never_fires():
    late = at('2026-12-19T06:00:00')
    for lag in (0, -2, None):
        assert stall.behind({**HELD, 'prod': {**HELD['prod'], 'behind_green': lag}}, late) is None
    assert stall.behind({**HELD, 'green': None}, late) is None


def pr(number, merged=None, *removals):
    return {'number': number, 'mergedAt': merged and merged + 'Z', 'timelineItems': {'nodes': [
        {'createdAt': when + 'Z', 'reason': reason, 'actor': {'login': actor}}
        for when, reason, actor in removals]}}


def queue(when, reason, actor='github-merge-queue'):
    return (when, reason, actor)


# The merge queue on 2026-12-18 (`RemovedFromMergeQueueEvent`).
QUEUE = [
    pr(2910, '2026-12-18T00:41:14', queue('2026-12-18T00:41:14', 'merged')),
    pr(2911, None, queue('2026-12-18T00:41:14', 'merge_conflict')),
    pr(2912, '2026-12-18T01:45:53', queue('2026-12-18T01:45:52', 'merged')),
    pr(2944, '2026-12-18T17:23:55', queue('2026-12-18T17:23:55', 'merged')),
    pr(2938, '2026-12-18T23:39:41', queue('2026-12-18T16:19:02', 'failed_checks'),
       queue('2026-12-18T18:31:34', 'branch_protection_failure'),
       queue('2026-12-18T19:39:10', 'branch_protection_failure')),
    pr(2945, '2026-12-18T23:35:00', queue('2026-12-18T18:31:34', 'branch_protection_failure'),
       queue('2026-12-18T18:46:36', 'branch_protection_failure')),
    pr(2948, '2026-12-18T23:02:52', queue('2026-12-18T21:58:51', 'branch_protection_failure'),
       queue('2026-12-18T22:16:23', 'branch_protection_failure')),
    pr(2949, '2026-12-18T23:02:52', queue('2026-12-18T22:06:59', 'branch_protection_failure'),
       queue('2026-12-18T22:25:00', 'branch_protection_failure')),
]


def known_by(now):
    """The queue as the search would have returned it at `now`."""
    out = []
    for item in QUEUE:
        nodes = [n for n in item['timelineItems']['nodes'] if at(n['createdAt'][:-1]) <= now]
        merged = item['mergedAt'] if item['mergedAt'] and at(item['mergedAt'][:-1]) <= now else None
        if nodes or merged:
            out.append({**item, 'mergedAt': merged, 'timelineItems': {'nodes': nodes}})
    return out


def test_the_queue_rejecting_green_changes_fires_from_the_first_rejection():
    now = at('2026-12-18T18:47:00')
    top = stall.rejecting(known_by(now), now)
    assert top.startswith('**The merge queue is rejecting green changes** since 2026-12-18 18:31 UTC.')
    assert '#2938, #2945 removed from the queue with reason `branch_protection_failure`' in top
    assert 'last at 2026-12-18 18:46 UTC; nothing has merged since #2944 at 2026-12-18 17:23 UTC' in top
    assert 'gh api repos/corpora-inc/encorpora/branches/main/protection' in top
    later = at('2026-12-18T22:30:00')
    assert stall.rejecting(known_by(later), later).startswith(
        '**The merge queue is rejecting green changes** since 2026-12-18 18:31 UTC.')


def test_the_queue_alarm_clears_on_a_merge():
    now = at('2026-12-18T23:03:00')
    assert stall.rejecting(known_by(now), now) is None
    assert stall.decide({}, known_by(now), now) == {
        'stalled': False, 'top': '', 'note': '#2949 merged at 2026-12-18 23:02 UTC'}


# When the AMP production check actually ran on 2026-12-18 (schedule and
# `workflow_run` after main CI; encorpora#2947: the schedule fires about twice
# a day). The queue stall ran 18:31 to 23:02; only 21:07 fell inside it.
RAN = ['00:15', '00:24', '00:41', '00:45', '01:04', '02:37', '03:00', '03:04', '03:31', '03:34',
       '03:55', '04:03', '04:11', '04:32', '04:49', '04:50', '04:57', '05:13', '05:18', '06:04',
       '06:20', '07:18', '07:43', '11:16', '16:35', '16:47', '17:13', '17:24', '21:07', '23:33',
       '23:34', '23:45', '23:53']


def test_the_queue_alarm_fires_at_the_times_the_check_really_ran():
    fired = [t for t in RAN if stall.rejecting(known_by(at(f'2026-12-18T{t}')), at(f'2026-12-18T{t}'))]
    assert fired == ['21:07']


def test_quiet_hours_without_a_merge_do_not_clear_it():
    # Nobody re-queued from 19:39 to 21:58; the queue was still broken.
    now = at('2026-12-18T21:50:00')
    top = stall.rejecting(known_by(now), now)
    assert top.startswith('**The merge queue is rejecting green changes** since 2026-12-18 18:31 UTC.')
    assert 'last at 2026-12-18 19:39 UTC' in top


def test_a_conflict_a_failed_check_or_a_person_never_fires():
    now = at('2026-12-18T01:00:00')
    assert stall.rejecting(known_by(now), now) is None
    by_hand = [pr(1, None, queue('2026-12-18T00:50:00', 'dequeued', 'someone'))]
    assert stall.rejecting(by_hand, now) is None
    failed = [pr(1, None, queue('2026-12-18T00:50:00', 'failed_checks'))]
    assert stall.rejecting(failed, now) is None


def test_the_queue_was_never_rejecting_in_the_morning():
    assert not [now for now in minutes('2026-12-18T00:00', '2026-12-18T09:00')
                if stall.rejecting(known_by(now), now)]


def test_a_day_old_rejection_is_forgotten():
    held = [pr(2950, None, queue('2026-12-18T00:00:00', 'branch_protection_failure'))]
    assert stall.rejecting(held, at('2026-12-19T00:00:00'))
    assert stall.rejecting(held, at('2026-12-19T00:01:00')) is None


def test_both_conditions_make_one_issue_top_block_with_its_time():
    now = at('2026-12-19T00:35:00')
    held = [pr(2950, None, queue('2026-12-19T00:00:00', 'branch_protection_failure'))]
    decision = stall.decide(HELD, held, now)
    assert decision['stalled'] is True
    first, second, checked = decision['top'].split('\n\n')
    assert first.startswith('**Production is behind green**')
    assert second.startswith('**The merge queue is rejecting green changes**')
    assert checked == 'Last checked 2026-12-19 00:35 UTC.'
    assert decision['note'].startswith('production runs c4edc52830ef (1 behind green; newest green bb5c417f1879)')
