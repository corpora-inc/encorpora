"""Which games a change accepts, and that ci.yml asks for exactly those."""
from pathlib import Path

import pytest
import yaml

from arcade_games import IMPORTED, SAMPLE, affected, games

ROOT = Path(__file__).resolve().parents[2]
EVERY = ['deepswarm', 'dragonjar', 'plumrow']


@pytest.mark.parametrize('changed, accepted', [
    ([], []),
    (['amp/src/math/engine.ts', 'README.md'], []),
    (['arcade/games/plumrow/src/main.ts'], ['plumrow']),
    (['arcade/games/plumrow/game.json', 'arcade/games/dragonjar/src/a.ts', 'arcade/games/plumrow/README.md'], ['dragonjar', 'plumrow']),
    # The sample is the check's own suite's to accept, and a removed game no one's.
    (['arcade/games/hello/src/game.ts', 'arcade/games/gone/game.json'], []),
    # Words about the games change none of them.
    (['arcade/README.md', 'arcade/QUALITY.md', 'arcade/games/README.md', 'arcade/kit/README.md'], []),
    (['arcade/kit/src/guest.ts'], EVERY),
    (['arcade/check/src/check.ts'], EVERY),
    (['arcade/devhost/src/page.ts'], EVERY),
    (['arcade/parts/audio/index.ts'], EVERY),
    (['arcade/biome.json'], EVERY),
    (['arcade/package-lock.json'], EVERY),
    (['arcade/games/plumrow/src/main.ts', 'arcade/kit/src/guest.ts'], EVERY),
    (['dynawalla/packs/sdk/src/port.ts'], EVERY),
    (['dynawalla/packs/sdk/README.md'], []),
    (['dynawalla/games/horde/src/game.ts'], ['deepswarm']),
    (['dynawalla/packs/shared/curriculum/a.ts'], ['deepswarm']),
])
def test_a_change_accepts_what_it_can_affect(changed, accepted):
    assert affected(changed, EVERY) == accepted


def test_the_games_are_the_ones_in_the_checkout():
    found = games(ROOT / 'arcade/games')
    assert SAMPLE not in found
    assert set(IMPORTED.values()) <= set(found)


def test_no_games_at_all_is_a_stale_glob_not_a_pass(tmp_path):
    with pytest.raises(SystemExit, match='gone stale'):
        games(tmp_path)


def test_the_acceptance_job_is_skipped_when_no_game_is_affected():
    jobs = yaml.safe_load((ROOT / '.github/workflows/ci.yml').read_text())['jobs']
    accept = jobs['arcade-accept']
    # An empty matrix is an error, not a skip: the `if` must come first.
    assert "needs.changes.outputs.arcade_games != '[]'" in accept['if']
    assert accept['strategy']['matrix']['game'] == '${{ fromJSON(needs.changes.outputs.arcade_games) }}'
    assert 'arcade-accept' in jobs['ci-gate']['needs']
