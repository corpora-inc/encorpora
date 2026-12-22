# Arcade

Reward games: short games a child plays with time earned in AMP. A game runs
in a sandboxed frame with no network, and talks to its host through one small
interface. The host owns every number (time, points, prices, awards); the
game never learns who the child is.

| Directory | What it is |
|---|---|
| [`kit/`](kit/README.md) | The interface: what a game calls (`connect`) and what a host runs (`createSession`, `mountGame`). The manifest validator. |
| [`devhost/`](devhost/README.md) | The development host: a game mounted as AMP mounts it, with a panel for every dial and a log of every message, or (`?play=1`) the player's page, to judge a game on a phone or a laptop. |
| [`check/`](check/README.md) | The acceptance check: one command against a game's directory, a clear list of what fails. |
| [`parts/`](parts/README.md) | What every game needs, as small tested parts: chance, saves, looks, the seam to the host, the loop, input, sound, effects, screens, the layout tool, the career. `node arcade/parts/bin/new-game.ts <id> "<Title>"` starts a game on them. |
| [`games/`](games/README.md) | The games. Each is a directory with a `game.json`; nothing central lists them. [`games/hello`](games/hello) is the sample. |

Start a game: [`games/README.md`](games/README.md).

Node 22.18 or later (`engines` in each `package.json`): every script runs
TypeScript directly, with the type stripping Node turns on by default from
22.18. AMP, the host, runs on Node 22. CI runs the arcade on Node 22.23.4;
the tests pass on Node 24 too.

The wire is the pack SDK's (`dynawalla/packs/sdk`): the same handshake,
envelope, call book and tap-zoom guard, with the arcade's own method table.
Why its own table, and not new pack capabilities: [`kit/README.md`](kit/README.md#why-not-pack-capabilities).
