"""Which arcade games a change can affect: the ones `arcade-accept` accepts.

Each game's acceptance check is a job of its own and takes minutes. A change
to one game cannot break another, so only that game is accepted. A change to
what every game is built from or checked with (the kit, the parts, the
development host, the check, the pack SDK the kit compiles) accepts them all.

Reads changed paths on stdin, one a line, and prints a JSON list of games:
`[]` when none is affected, and then `arcade-accept` is skipped, which
`ci-gate` counts as a pass. `--all` prints every game: a manual run, a range
that could not be read, or an edit to the arcade's own jobs in ci.yml.

The games are read from the checkout, so a new one is covered by existing and
a removed one is not asked for. The sample game is left out: the check's own
suite, in the `arcade` job, accepts it.
"""

import json
from pathlib import Path
import re
import sys

GAMES = Path('arcade/games')
SAMPLE = 'hello'
GAME = re.compile(r'^arcade/games/([^/]+)/')
# Anything else under arcade/ reaches every game: its directories and the files
# beside them (one install of the tools, one lint configuration). A README
# reaches none.
SHARED = re.compile(r'^(arcade/(?!games/).+|dynawalla/packs/sdk/(src/.+|package\.json))$')
PROSE = re.compile(r'\.md$')
# What a game imports by path from outside the arcade.
IMPORTED = {'dynawalla/games/horde/': 'deepswarm', 'dynawalla/packs/shared/': 'deepswarm'}


def games(root=GAMES):
    found = sorted(path.parent.name for path in root.glob('*/package.json'))
    if not found:
        raise SystemExit(f'::error::no game under {root}/: this glob has gone stale.')
    return [name for name in found if name != SAMPLE]


def affected(changed, every):
    names = set()
    for path in changed:
        game = GAME.match(path)
        if game:
            names.add(game.group(1))
        elif SHARED.match(path) and not PROSE.search(path):
            return list(every)
        names |= {name for prefix, name in IMPORTED.items() if path.startswith(prefix)}
    return [name for name in every if name in names]


def main(argv):
    every = games()
    changed = [line.strip() for line in sys.stdin if line.strip()]
    print(json.dumps(every if '--all' in argv else affected(changed, every), separators=(',', ':')))


if __name__ == '__main__':
    main(sys.argv[1:])
