# Puttpond

Pull back from an acorn, let go, and it rolls through a pond snail's garden
into a cup: mini golf with nothing to lose.

## The play

- **Pull** back from anywhere and let go; it goes the other way, as hard as the
  pull was long. Dots show the way to the first bounce and a little beyond, and
  they are the roll itself, run ahead. A small pull is let go of.
  From near an edge a shorter pull is as strong.
- **Press and hold** still: a line toward the finger, its strength swinging on
  ten beads. Lifting stops it there and hits nothing; a tap on the acorn hits it
  (a finger shows that, until it has been done once), a tap beside puts it down. A finger that rests and then moves is a pull.
  **Keys**: the first shows a soft line up the garden (after that, the way of the
  last stroke), left and right turn it, up and down change the strength, Space
  hits.
- A round is three holes, and two from the far gardens on, where each is longer.
  Its card shows each hole with the child's own way through it. Par is a row of acorn caps, one spent with each
  stroke; past par, the bar says how many more. Par is what a careful
  simulated child makes about two times in three (`parFrom`), and never under
  two. A hole gives one to three blossoms: all three at par, one always.
- There is no limit of strokes. After two on a hole the snail will show the way
  along the lane, and not how hard (`wayOn`): it searches nothing and knows no
  bank shot. At a mill its line is hollow until the gate would let the acorn by.
  After six strokes (two more for each lantern or small cup) it offers to carry
  the acorn to a short straight roll from the cup.
- A stroke is kept as it is hit, with where it will end; then it is shown.
- When the acorn drops the garden does something about it (`src/game/endings.ts`):
  the cup blooms, the snail tumbles or hides, the frog leaps, the lanterns flare,
  flowers come up along the last stroke. Fifteen forms, each only where it is
  true, and none again until most of the others have been. A hole in one has two
  of its own, and one the snail helped with has its own too.
- A child who is carried, or takes more than that, meets a slightly wider cup
  next time, and three blossoms take one step of that back.

| Garden | What is in it |
|---|---|
| Moss Steps | banks and slanted corners; stones from the second round on |
| Sandy Nook | sand holds it |
| Brook Bend | a stream carries it |
| Lily Turn | a leaf turns, and turns it |
| Frog Landing | a frog hops it on, once in a stroke |
| Mill Row | a gate that opens and shuts with the mill's sails |
| Toadstool Ring | toadstools spring it back |
| Old Roots | all of it, mixed |

Then all eight again **by lantern**, which is another game: the cup is a bud,
shut, until the acorn has rolled past every lantern. Fireflies go from what is
still to do to the bud.

Then 24 far gardens with two new ways to play, first alone and then together:

- **Three cups**: two small ones to go into before the last one opens.
- **Lay a log**: before the first stroke a child may lay one bank in one of
  three places, by a tap or with the log button, and play off it.

After those, wild gardens made from a seed as they are come to, for ever; growing
harder slowly; and one hole for each day, the same for everyone. That one is a
short hole of stones, sand and water, and opens when a child has met those
(`TODAY_FROM`). Both are proved as they are made
(`find` in `src/core/gardens.ts`): a seed that careful play does not finish in a
few strokes, or where a middling child would often need the snail, is passed
over. The next one is made a little at a time while nothing rolls.

## The rolling

`src/core/sim.ts` is a pure simulation in steps of 1/120 s, with a sine, a
logarithm and an arc of its own, so that no path, and no choice of a hole, depends on the device. Its tests hold, on all 360
holes: the same shot gives the same path, step for step; every dot is a place
the acorn passes; it always comes to rest; at full strength it crosses no bank,
stone or shut gate; a bank gives back the angle it was given.

`tools/grow.ts` chose the 360 holes: each has the strokes that prove it, kept in
`src/core/holes.json` and played again by a test. No two have the same lanes and
banks. What a garden is about lies in the way: 6 in 10 of those who play it meet
it, and all on its first hole. Nothing is drawn on anything else (`crowded`). **A change to the rolling, the maker or `planFor` needs
`node tools/grow.ts mend` after it.**

## How children fare

Simulated, tapping only Play: two rounds a visit. The careless child's aim is
off by about 10 degrees and the strength by a third.

| Child, 30 visits | Strokes a hole | 3 blossoms | 2 | 1 | In one | Carried by the snail |
| --- | --- | --- | --- | --- | --- | --- |
| careless | 4.8 | 34% | 41% | 25% | 1% | 10% |
| middling | 3.9 | 58% | 36% | 6% | 2% | 2% |
| careful | 3.6 | 71% | 27% | 1% | 2% | 1% |

Strokes a hole, with no snail to carry them, stopped at 24:

| Player | By day | By lantern | Far gardens |
| --- | --- | --- | --- |
| careful | 2.7 | 4.0 | 4.8 |
| middling | 3.0 | 4.6 | 5.5 |
| careless | 3.9 | 5.5 | 7.0 |
| careless, taking every line the snail gives | 3.5 | 4.9 | 6.0 |
| careful, taking every line | 2.7 | 4.0 | 4.8 |
| only takes the snail's line, never aims | 7.0 | 9.2 | 10.5 |
| flings at full strength, any way | 9.7 | 13.5 | 16.6 |
| Space, Space, and nothing else | 23.4 | 24.0 | 24.0 |

The arcade's own children (`arcade/parts/children`), a hole each, on a coarse
grid of strokes. A win: in before the snail carries it. Rewards: blossoms.

| The first round, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 37% | 98% | 1.32 | 11.64 | 2% |
| key-holder | 33% | 33% | 0.33 | 28.33 | 67% |
| sweeper | 0% | 0% | 0 | 40 | 100% |
| hint-taker | 87% | 97% | 1.78 | 5.28 | 3% |
| careless | 94% | 100% | 2.3 | 3.14 | 0% |
| careful | 100% | 100% | 2.91 | 1.74 | 0% |

| By day, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 28% | 96% | 1.21 | 14.28 | 4% |
| key-holder | 1% | 4% | 0.04 | 38.69 | 96% |
| sweeper | 3% | 38% | 0.4 | 32.47 | 62% |
| hint-taker | 84% | 95% | 1.78 | 6.56 | 5% |
| careless | 73% | 100% | 1.92 | 5.13 | 0% |
| careful | 99% | 100% | 2.54 | 3.08 | 0% |

| By lantern, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 18% | 84% | 0.93 | 20.39 | 16% |
| key-holder | 0% | 0% | 0 | 40 | 100% |
| sweeper | 1% | 24% | 0.27 | 36.2 | 76% |
| hint-taker | 84% | 91% | 1.72 | 9.11 | 9% |
| careless | 73% | 100% | 1.62 | 7.58 | 0% |
| careful | 100% | 100% | 2.38 | 4.56 | 0% |

| Far gardens, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 13% | 71% | 0.79 | 24.97 | 29% |
| key-holder | 0% | 0% | 0 | 40 | 100% |
| sweeper | 0% | 19% | 0.19 | 36.94 | 81% |
| hint-taker | 71% | 84% | 1.47 | 12.52 | 16% |
| careless | 60% | 100% | 1.52 | 9.07 | 0% |
| careful | 98% | 100% | 2.27 | 5.57 | 0% |

| Wild gardens, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 15% | 82% | 0.89 | 22.85 | 18% |
| key-holder | 0% | 0% | 0 | 40 | 100% |
| sweeper | 0% | 11% | 0.11 | 38.18 | 89% |
| hint-taker | 70% | 88% | 1.43 | 11.25 | 12% |
| careless | 62% | 100% | 1.45 | 8.93 | 0% |
| careful | 98% | 100% | 2.24 | 5.17 | 0% |

## What is new, and when

The middling child, with no points and no problems. Only what a card has shown
is counted.

| Session | plant | look | garden | way | today | holes | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 1 | 0 | 0 | 0 | 6 | 3 |
| 5 | 8 | 4 | 3 | 0 | 1 | 30 | 13 |
| 10 | 15 | 7 | 6 | 0 | 1 | 60 | 13 |
| 20 | 25 | 11 | 13 | 0 | 1 | 120 | 21 |
| 50 | 47 | 14 | 15 | 5 | 1 | 248 | 32 |
| 100 | 60 | 16 | 15 | 6 | 1 | 448 | 16 |

The longest wait for something new: 7 sessions.

60 plants come up in the snail's garden on the title, one for a round at first
and then further apart. 12 things to roll and 8 shells are earned by play.

## What is kept

How far along the way; the blossoms of each hole; where the acorn lies in each hole
left half played, with its strokes, lanterns, log and round (the last 24, and
always the one Play leads to); totals, looks, what has been told, how wide the cup is.

## The sound

*Snail's Pace* (`arcade/parts/music/scores/puttpond.ts`): Archytas' diatonic on
176.3 Hz, a slow ten. The signature is the acorn rattling in the cup while a
bell leans the last third of a tone home. Each bank of one stroke is a rung
higher.

## The files

| File | Holds |
|---|---|
| `src/core/sim.ts` | How it rolls, and the dots. |
| `src/core/maker.ts`, `gardens.ts`, `holes.json` | A hole from a seed; which holes are where; the chosen ones. |
| `src/core/mind.ts` | The simulated children, the snail's line and its carrying, the search. |
| `src/core/plants.ts` | What grows. |
| `src/save.ts`, `src/wardrobe.ts`, `src/career.ts` | What is kept, the looks, a child's visits. |
| `src/game/endings.ts` | What the garden does when the acorn drops. |
| `src/game/table.ts` | Where a hole goes on a screen; what a pull means. |
| `src/game/app.ts`, `art.ts`, `words.ts`, `sound.ts`, `seam.ts` | The screens, what is drawn, said, heard and earned. |
| `src/full.ts` | A save with every field set, for the tests and the check. |
| `tools/` | The choosing of holes, the career, every screen at every size. |
