# Foldfox

An endless runner through a world of folded paper. A paper fox runs away from
the camera on a three-lane road. Swipe left or right to change lanes, up to
jump, down to slide; a tap jumps too. Arrow keys or WASD and Space on a
keyboard. Hedges are jumped, arches are slid under, walls and rolling carts
are gone round, and long rooftops are climbed by their ramps. Stars line the
risky ways.

Five lands, 650 m each, through an arch that names the next:

| Land | Look | Walls | Rolling at you |
|---|---|---|---|
| Paper Meadow | fences, bunting, streams under rail bridges, balloons, windmills | barns | hay wagons |
| Lantern Lane | cobbles, cottages, lamp posts, lantern strings overhead, kites | market stalls | lantern carts |
| Folded Sea | a plank pier with rope rails, waves and spray, boats, a lighthouse | crates | barrels |
| Snowfold Peaks | ice road, snow poles, tunnels of ice arches, falling snow | ice | snowballs |
| Starfold Night | a glowing road, star arches, shards, aurora, shooting stars | towers | comets |

After the fifth the lands go round again, faster. Each land has its own road,
edge, things overhead, air (petals, fireflies, spray, snow, twinkles) and
landmarks in the sky. Small detail thins out when the quality governor steps
down.

## How it plays

- **Teaching by play.** A new player's first hedge, arch and pair of walls come
  first. Time eases to a stop at the spot where the move works, a finger shows
  the swipe, and the right move carries on. Each move is taught once, ever.
- **The curve.** Speed rises from 10.5 to 23.5 m/s, most of it in the first
  2.6 km. Gaps between pieces shrink. Pieces come in five tiers: single
  obstacles first, then combinations, carts, rooftops and storms of all of
  them.
- **Power-ups**, every 300 to 460 m: the paper plane (fly over everything,
  weaving through sky stars, a safe landing), the fan (stars fly to you), the
  paper crane (breaks the next thing you hit), the gold star (stars count
  double).
- **Near misses**: going round a wall at the last moment is a whoosh and
  a small bonus (`+25` times the rank multiplier).
- **Pal pieces**: one folded diamond per land, on its riskiest line (over a
  jump or on a roof). Found over many runs, they fold paper pals that run
  beside you: a butterfly (3), a songbird (8), a sky fish (15), an owl (24),
  a whale (35).
- **Missions**, three at a time ("Slide under 5 arches in one run"). Every
  three finished raise the rank; the rank multiplies the score.
- **The wardrobe**: six animals (by rank), nine papers (by stars ever
  grabbed), five trails (by the furthest run), five pals (by pal pieces found, never
  sold). Every piece is earned by play. Where the host has a wallet, points
  open an animal, paper or trail sooner.

## Problems

Two moments, both pauses, never mid-run:

- `revive`: after a crash, once a run, "Solve one to keep running". A right
  answer unfolds the fox, then 3, 2, 1, and two seconds when nothing is solid.
  A wrong answer is "Next time!" and the run's card.
- `chest`: a gift on the run's card, after the first run of a visit and then
  every third. A right answer is a paper-plane start for the next run (up to
  three saved); a wrong one, "The gift stays wrapped".

A right or wrong answer gets a short in-world moment (a tap skips it), and
time the host added shows as `+1:00`. Declined or not shown, nothing
happened: the same choice comes back while the host can show a problem. The
game draws no clock. With problems off, neither is offered and the game is
whole.

## Files

- `src/sim/`: pure and deterministic, no DOM.
  - `physics.ts`: the runner, its moves, collisions. 120 ticks a second.
  - `pieces.ts`: the hand-made pieces, a small text format, with their tiers.
  - `track.ts`: lays pieces endlessly from a seed, with stars and power-ups.
  - `solver.ts`: a breadth-first search over the real physics that proves a
    stretch of track can be run with choices a tenth of a second apart.
  - `world.ts`: one run: teaching, power-ups, score, what missions count.
  - `autopilot.ts`: the runner behind the title, and under the stress load.
- `src/missions.ts`, `src/wardrobe.ts`, `src/save.ts`, `src/biomes.ts`.
- `src/game/`: what you see and hear. `app.ts` holds the screens; `seam.ts`
  the save, rounds, offers and the shop, tested against a fake `Arcade`;
  `render.ts` and `art.ts` draw everything in Canvas 2D (no images);
  `sound.ts` makes every sound and the music with Web Audio.
  `scenery.ts` holds each land's road, edge, set pieces and air.
- `tools/layout.ts`: every screen at every frame size, with safe areas; no
  text cut by its box or covered by another element.

Commands: [`../README.md`](../README.md#commands).

## Proof

`src/sim/track.test.ts` runs the solver over every piece, from each lane,
mirrored and not, at the slowest and fastest speed it is laid at, with the
choice moments shifted by half a step so no pattern needs a frame-perfect
press. It also runs whole generated tracks from the start into the fastest
stretch over eight seeds, and checks that the solver rejects impossible rows.
