# Foldfox

An endless runner through a world of folded paper. A paper fox runs away from
the camera on a three-lane road. Swipe left or right to change lanes, up to
jump, down to slide; a tap jumps too. Arrow keys or WASD and Space on a
keyboard. Hedges are jumped, arches are slid under, walls and rolling carts
are gone round, and long rooftops are climbed by their ramps. Stars line the
risky ways.

Eight lands, 400 m each, through a gate that opens on the next:

| Land | Look | Walls | Rolling at you |
|---|---|---|---|
| Paper Meadow | fences, bunting, streams under rail bridges, balloons, windmills | barns | hay wagons |
| Lantern Lane | cobbles, cottages, lamp posts, lantern strings overhead, kites | market stalls | lantern carts |
| Folded Sea | a plank pier with rope rails, waves and spray, boats, a lighthouse | crates | barrels |
| Snowfold Peaks | ice road, snow poles, tunnels of ice arches, falling snow | ice | snowballs |
| Starfold Night | a glowing road, star arches, shards, aurora, shooting stars | towers | comets |
| Cherry Canyon | blossom trees, red rock steps, a lacquered rail, bunting | gold-edged screens | red drums |
| Coral Deep | coral, tall weed, kelp at the edge, bubbles climbing | coral stacks | spiral shells |
| Cloud Kingdom | castles, balloons, little clouds, rainbows over the road | castle gates | small thunderclouds |

The first five are on the road from the start; the last three join it as the
metres ever run add up (`LANDS_AT` in `src/wardrobe.ts`). Each run begins in
the next land the child has reached, in turn, so nobody runs the first one over
and over. Each land has its own road, edge, things overhead, air and landmarks
in the sky. Small detail thins out when the quality governor steps down.

## How it plays

- **One swipe is one move**, however slow and however long. A thumb that stays
  down can swipe again, quickly, after a rest, or by turning back. A tap jumps, and so does a
  slow press, before it is lifted. A press that can do nothing now (off the
  road's edge, up on the plane) still gets a lean and a rustle.
- **Teaching by play.** A new player's first hedge, arch and pair of walls come
  first. Time eases to a stop at the spot where the move works, a finger shows
  the swipe, and the right move carries on. Any other move is a wobble: a
  lesson cannot be failed. Each move is taught once, ever.
- **Folding.** Every 420 to 550 m a sheet of paper hangs across the road. The
  runner turns round to face the child and holds it up; time stands still while
  they fold it, a swipe along each crease, and it springs open. Each shape has
  several ways to fold; after thirty sheets some take three swipes, and their
  shape lasts longer:
  - the *paper plane* flies over everything, through a weave of stars;
  - the *paper boat* sails through hedges, arches and rolling things;
  - the *hopper* leaps higher than a wall and springs off whatever it lands on.
  The boat comes after two folds, the hopper after eight. Either takes one
  knock for the runner.
- **The curve.** Speed rises from 10.5 to 23.5 m/s, most of it in the first
  2.6 km. Gaps between pieces shrink. Pieces come in five tiers: single
  obstacles first, then combinations, carts, rooftops and storms of all of
  them. A new child, and one whose runs have been short, gets quiet help: a
  slower start and climb, wider gaps, the easy pieces for longer. Long runs
  take it away. Nothing says so.
- **Fair.** A move pressed a moment early is kept 0.2 s; a jump a moment after
  a roof's end still takes. Safety after a landing or a carry-on never runs out
  inside something. After the host's pause, time comes back over a second.
- **Power-ups**, every 300 to 460 m: the plane, the fan (stars fly to you), the
  crane (breaks the next thing you hit), the gold star (stars count double).
- **Near misses**: going round a wall at the last moment is a whoosh, a word
  and a small bonus (`+25` times the rank multiplier).
- **Pal pieces**: one folded diamond a land, on its riskiest line. They fold
  nine paper pals that run beside you.
- **Missions**, three at a time, each sized to the child's own typical run. One
  held long comes down to the child; any can be swapped for another, free.
  Every three finished raise the rank; the rank multiplies the score.
- **The wardrobe**: eight animals (by rank), fifteen papers (by stars, then by
  runs run), eight trails (by sheets folded), nine pals (by pal pieces, never
  sold). Each animal has its own body and way of going: the frog hops, the
  penguin waddles and slides on its belly, the bear is broad, the bunny's ears
  stream out in a jump. Every piece is earned by play and kept for good. Where
  the host has a wallet, points open an animal, paper or trail sooner.
- **Prizes are seen.** Each is a picture on the run's card, and one that can be
  worn is a button: on, or off again. When time ends the run they are on the end
  card, and one no card has drawn waits for the next (`tell` in the save). On a
  shelf the child has never chosen from, the newest piece is worn, so whoever
  only taps Run sees what they won. A pal joins the run it is finished in. A
  twinkle marks the wardrobe, the shelf and the piece until they are looked at.
- **What is said is so.** The best is the furthest, in metres: the rank, which
  multiplies the score, has no part in it. A line that praises something has its
  condition beside it (`src/game/words.ts`), and a line about paws is for an
  animal with paws.
- **Nothing is lost.** What a run has gathered is stored at each gate and
  whenever the host pauses, so a run left without an ending keeps it.

## Its sound

The score is *Paper Road* ([`parts/music/scores/foldfox.ts`](../../parts/music/scores/foldfox.ts)):
the five steps of Okinawa in pure fifths, a picked lute, bamboo, wooden slats,
and paper folded on the beat. `src/game/sound.ts` puts play in its words: a
state for each group of lands, for folding, for each shape, for a crash, a
choice, the card and the shelf; how fast the run is, how close the next thing
is and how far into the land; and every move, in key. A row of stars climbs the
scale. The music is calm before a problem is asked for. The game makes no sound
of its own.

## Problems

Two moments, both pauses, never mid-run:

- `revive`: after a crash, once a run, "Solve one to keep running" beside
  "Finish". The card waits for as long as the child likes. Presses left over
  from the run do nothing, and no key opens the problem until the child has
  moved to it. A right answer unfolds the runner, then 3, 2, 1, and two seconds
  when nothing is solid. A wrong one is a kind word and the run's card.
- `chest`: a gift on the run's card, after the first run of a visit and then
  every third. A right answer is a paper-plane start for the next run (up to
  three saved); a wrong one leaves the gift wrapped.

A right or wrong answer gets a short in-world moment (a tap skips it), and
time the host added shows as `+1:00`. Declined or not shown, nothing
happened: the same choice comes back while the host can show a problem. The
game draws no clock. With problems off, neither is offered and the game is
whole.

## Simulated children

Three children (`src/sim/child.ts`) play five runs a session through the
game's real save, missions and rules, with no points and no problems
(`src/career.ts`). They are the game's autopilot, made late and now and then
not answering at all.

| Child | Typical run, sessions 1 to 10, then 40 to 50 | First session | Longest wait for something new before the 50th |
|---|---|---|---|
| young | 401 m, 323 m; 39 s | reaches the second land | 7 sessions |
| middling | 402 m, 436 m; 41 s | reaches every one of the first five | 5 |
| careful | 2,172 m, 1,215 m; 98 s | reaches the sixth | 8 |

They only ever tap Run. New is what was put in front of them: a prize a card
drew and the runner wore, a land run in, a shape folded. Every one of the first
ten sessions brings something, for each of the three. The middling child
(`npm run --silent career -- --table`):

| Session | Lands | Shapes | Animals | Papers | Trails | Pals | New since |
|---|---|---|---|---|---|---|---|
| 1 | 5 | 2 | 1 | 2 | 1 | 1 | 11 |
| 5 | 5 | 3 | 3 | 5 | 2 | 3 | 9 |
| 10 | 6 | 3 | 4 | 10 | 3 | 4 | 9 |
| 20 | 7 | 3 | 5 | 10 | 4 | 5 | 4 |
| 50 | 8 | 3 | 6 | 14 | 7 | 8 | 12 |
| 100 | 8 | 3 | 7 | 14 | 8 | 8 | 2 |

Looking at the road pays, and nothing else does (`node tools/players.ts`;
progress is of 1,500 m, rewards are stars):

| A run, 200 games | Wins | Progress | Rewards |
|---|---|---|---|
| taps anywhere | 0% | 7% | 7 |
| waits | 0% | 6% | 13 |
| each move in turn | 0% | 6% | 7 |
| holds one move: left, right, jump, slide | 0% | 5%, 5%, 6%, 7% | 2, 2, 14, 13 |
| careless | 0% | 13% | 24 |
| careful | 88% | 94% | 210 |

`src/players.test.ts` holds that, and `src/career.test.ts` the curve, the gaps, the second land in a young
child's first session, and missions finished in every ten sessions.

## Files

- `src/sim/`: pure and deterministic, no DOM.
  - `physics.ts`: the runner, its moves, collisions. 120 ticks a second.
  - `pieces.ts`: the hand-made pieces, a small text format, with their tiers.
  - `track.ts`: lays pieces endlessly from a seed, with stars and power-ups.
  - `solver.ts`: a breadth-first search over the real physics that proves a
    stretch of track can be run with choices a tenth of a second apart.
  - `world.ts`: one run: teaching, power-ups, score, what missions count.
  - `autopilot.ts`: the runner behind the title, and under the stress load.
  - `tension.ts`: how fast and how close it has been, for the music.
  - `child.ts`: simulated children, for the tests, the career and the pilot.
- `src/missions.ts`, `src/wardrobe.ts`, `src/save.ts`, `src/biomes.ts`.
- `src/game/`: what you see and hear. `app.ts` holds the screens; `seam.ts`
  the save, rounds, offers and the shop, tested against a fake `Arcade`;
  `render.ts` and `art.ts` draw everything in Canvas 2D (no images);
  `sound.ts` tells the score what is happening. `scenery.ts` holds each land's
  road, edge, set pieces and air; `words.ts` every line the game says.
- `tools/layout.ts`: every screen at every frame size, with safe areas, for a
  new child and for the fullest save; no text or mark cut or covered, the runner
  on screen however it is turned, and eight animals told apart by outline.

Commands: [`../README.md`](../README.md#commands).

## Proof

`src/sim/track.test.ts` runs the solver over every piece, from each lane,
mirrored and not, and with the most help a child can get, at the slowest and fastest speed it is laid at, with the
choice moments shifted by half a step so no pattern needs a frame-perfect
press. It also runs whole generated tracks from the start into the fastest
stretch over eight seeds, and checks that the solver rejects impossible rows.
`src/game/input.test.ts` replays swipes of 30 to 320 px, quick and slow, on four
screens: each is one move. `src/sim/lesson.test.ts` tries every wrong move, and
every two, before the right one in each lesson.
