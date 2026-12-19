"""Is AMP's merge-to-production pipeline stalled? Read by `AMP production check`.

Two conditions, each from public data:

1. Production is behind green: the newest green AMP commit on main (the deploy
   rule, from `amp/scripts/release-status.sh --json`) went green more than
   BEHIND_LIMIT ago, and production still runs an older commit.
2. The merge queue is rejecting green changes: in the last LOOK_BACK the
   queue removed a pull request for a reason other than a failed check, a
   conflict or a person removing it (2026-12-17 and 12-18:
   `branch_protection_failure`), and nothing has merged since. Only a merge
   clears it: people may stop re-queuing long before the queue works again.

Both hold however late a run comes: GitHub starts the schedule about twice a
day (encorpora#2947), and no main CI completes while the queue is stuck.

Prints one JSON object: `stalled`, `top` (the issue's opening block, empty when
nothing holds) and `note` (the state, for the comment that closes the issue).
"""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import subprocess
import sys

REPO = 'corpora-inc/encorpora'
# Green to live took 21 to 44 minutes on 2026-12-18 (a deploy takes about 25,
# and a commit that goes green during one waits for it). 30 would have fired on
# three ordinary releases that morning.
BEHIND_LIMIT = timedelta(minutes=60)
LOOK_BACK = timedelta(hours=24)
# Removals that are the change's own business, not the queue rejecting it.
OWN_REASONS = {'merged', 'failed_checks', 'merge_conflict'}
QUEUE_BOT = 'github-merge-queue'
QUERY = '''query($q: String!) { search(query: $q, type: ISSUE, first: 100) { nodes { ... on PullRequest {
  number mergedAt timelineItems(last: 20, itemTypes: [REMOVED_FROM_MERGE_QUEUE_EVENT]) {
    nodes { ... on RemovedFromMergeQueueEvent { createdAt reason actor { login } } } } } } } }'''


def when(text):
    return datetime.fromisoformat(text.replace('Z', '+00:00'))


def clock(moment):
    return moment.strftime('%Y-%m-%d %H:%M UTC')


def behind(status, now):
    """Condition 1, or None."""
    green, prod = status.get('green') or {}, status.get('prod') or {}
    lag = prod.get('behind_green')
    if not green.get('at') or lag is None or lag <= 0:
        return None
    since = when(green['at'])
    if now - since <= BEHIND_LIMIT:
        return None
    verdict = green.get('verdict', 'green')
    return (
        f"**Production is behind green** since {clock(since)}.\n"
        f"Evidence: the newest green AMP commit {green['commit'][:12]} ({verdict}) went green at {clock(since)}; "
        f"production runs {prod['commit'][:12]}, {lag} AMP commit{'s' if lag != 1 else ''} behind it.\n"
        "First command: `amp/scripts/release-status.sh`"
    )


def removals(prs):
    """(time, pull request, reason) for each queue rejection, oldest first."""
    found = []
    for pr in prs:
        for event in pr['timelineItems']['nodes']:
            if event.get('reason') in OWN_REASONS or (event.get('actor') or {}).get('login') != QUEUE_BOT:
                continue
            found.append((when(event['createdAt']), pr['number'], event['reason']))
    return sorted(found)


def last_merge(prs):
    merged = [(when(pr['mergedAt']), pr['number']) for pr in prs if pr.get('mergedAt')]
    return max(merged) if merged else None


def rejecting(prs, now):
    """Condition 2, or None."""
    merge = last_merge(prs)
    since_merge = [r for r in removals(prs) if merge is None or r[0] > merge[0]]
    if not since_merge or now - since_merge[-1][0] > LOOK_BACK:
        return None
    numbers = sorted({number for _, number, _ in since_merge})
    reasons = sorted({reason for _, _, reason in since_merge})
    after = f"nothing has merged since #{merge[1]} at {clock(merge[0])}" if merge else 'nothing has merged since'
    return (
        f"**The merge queue is rejecting green changes** since {clock(since_merge[0][0])}.\n"
        f"Evidence: {', '.join(f'#{n}' for n in numbers)} removed from the queue with reason "
        f"{', '.join(f'`{r}`' for r in reasons)}, last at {clock(since_merge[-1][0])}; {after}.\n"
        f"First command: `gh api repos/{REPO}/branches/main/protection` "
        '(AGENTS.md, "Where protection lives")'
    )


def note(status, prs):
    """The state in one line, for the comment that closes the issue."""
    prod, green, merge = status.get('prod') or {}, status.get('green') or {}, last_merge(prs)
    parts = []
    if prod.get('commit'):
        lag = prod.get('behind_green')
        place = 'at or past green' if lag is not None and lag <= 0 else f'{lag} behind green' if lag else 'position unknown'
        parts.append(f"production runs {prod['commit'][:12]} ({place}; newest green {(green.get('commit') or 'none')[:12]})")
    if merge:
        parts.append(f'#{merge[1]} merged at {clock(merge[0])}')
    return '; '.join(parts)


def decide(status, prs, now):
    blocks = [block for block in (behind(status, now), rejecting(prs, now)) if block]
    if blocks:
        blocks.append(f'Last checked {clock(now)}.')
    return {'stalled': bool(blocks), 'top': '\n\n'.join(blocks), 'note': note(status, prs)}


def main():
    root = Path(__file__).resolve().parents[2]
    status = json.loads(subprocess.run([str(root / 'amp/scripts/release-status.sh'), '--json'],
                                       check=True, capture_output=True, text=True).stdout)
    now = datetime.now(timezone.utc)
    since = (now - LOOK_BACK).strftime('%Y-%m-%dT%H:%M:%SZ')
    found = subprocess.run(['gh', 'api', 'graphql', '-f', f'q=repo:{REPO} is:pr updated:>={since} sort:updated-desc',
                            '-f', f'query={QUERY}'], check=True, capture_output=True, text=True).stdout
    prs = [pr for pr in json.loads(found)['data']['search']['nodes'] if pr]
    decision = decide(status, prs, now)
    print(json.dumps(decision))
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a') as out:
            out.write('## Pipeline\n\n' + (decision['top'] or 'Not stalled: ' + decision['note']) + '\n')


if __name__ == '__main__':
    sys.exit(main())
