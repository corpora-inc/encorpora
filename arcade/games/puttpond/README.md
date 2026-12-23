# Puttpond

Pull back from an acorn, let go, and it rolls through a pond snail's garden
into a cup: mini golf with nothing to lose.

## The play

- **Pull** back from anywhere and let go; it goes the other way, as hard as the
  pull was long. Dots show the way to the first bounce and a little beyond, and
  they are the roll itself, run ahead. A small pull is let go of.
  From near an edge a shorter pull is as strong.
- **Press and hold** still: a line toward the finger, its strength swinging on
  ten beads. Lifting stops it there and hits nothing; a tap on the acorn hits it,
  a tap beside puts it down. A finger that rests and then moves is a pull.
  **Keys**: the first shows a soft line up the garden (after that, the way of the
  last stroke), left and right turn it, up and down change the strength, Space
  hits.
- A round is three holes. Par is a row of acorn caps, one spent with each
  stroke; past par, the bar says how many more. A hole gives one to three blossoms: all three at par, one always.
- There is no limit of strokes. After two on a hole the snail will show the way
  along the lane, and not how hard (`wayOn`): it searches nothing and knows no
  bank shot. At a mill its line is hollow until the gate would let the acorn by.
  After six strokes (two more for each lantern or small cup) it offers to carry
  the acorn to a short straight roll from the cup.
- A stroke is kept as it is hit, with where it will end; then it is shown.
- A child who is carried, or takes more than that, meets a slightly wider cup
  next time, and three blossoms take one step of that back.

| Garden | What is in it |
|---|---|
| Moss Steps | banks, slanted corners, stones |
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

After those, wild gardens made from a seed as they are come to, for ever; and
one hole for each day, the same for everyone. Both are proved as they are made
(`find` in `src/core/gardens.ts`): a seed that careful play does not finish in a
few strokes, or where a middling child would often need the snail, is passed
over. The next one is made a little at a time while nothing rolls.

## The rolling

`src/core/sim.ts` is a pure simulation in steps of 1/120 s, with a sine of its
own, so that a path does not depend on the device. Its tests hold, on all 360
holes: the same shot gives the same path, step for step; every dot is a place
the acorn passes; it always comes to rest; at full strength it crosses no bank,
stone or shut gate; a bank gives back the angle it was given.

`tools/grow.ts` chose the 360 holes: each has the strokes that prove it, kept in
`src/core/holes.json` and played again by a test. "Best" is the fewest strokes
the search found, not a proof that there are none fewer. Par is one more. No two have
the same lanes and banks. **A change to the rolling, the maker or `planFor` needs
`node tools/grow.ts mend` after it.**

## How children fare

Simulated, tapping only Play: two rounds a visit. The careless child's aim is
off by about 10 degrees and the strength by a third.

| Child, 30 visits | Strokes a hole | 3 blossoms | 2 | 1 | In one | Carried by the snail |
| --- | --- | --- | --- | --- | --- | --- |
| careless | 4.8 | 17% | 47% | 37% | 0% | 3% |
| middling | 3.9 | 36% | 48% | 16% | 2% | 3% |
| careful | 3.5 | 48% | 45% | 7% | 7% | 2% |

Strokes a hole, with no snail to carry them, stopped at 24:

| Player | By day | By lantern | Far gardens |
| --- | --- | --- | --- |
| careful | 2.4 | 4.3 | 4.8 |
| middling | 2.6 | 4.8 | 5.2 |
| careless | 3.3 | 5.9 | 6.8 |
| careless, taking every line the snail gives | 3.1 | 5.3 | 5.9 |
| careful, taking every line | 2.3 | 4.2 | 4.7 |
| only takes the snail's line, never aims | 6.7 | 9.5 | 10.2 |
| flings at full strength, any way | 8.7 | 13.0 | 16.4 |
| Space, Space, and nothing else | 22.9 | 24.0 | 24.0 |

The arcade's own children (`arcade/parts/children`), a hole each, on a coarse
grid of strokes. A win: in before the snail carries it. Rewards: blossoms.

| The first round, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 42% | 98% | 1.34 | 10.96 | 2% |
| key-holder | 33% | 33% | 0.33 | 28.33 | 67% |
| sweeper | 0% | 0% | 0 | 40 | 100% |
| hint-taker | 90% | 98% | 1.81 | 4.71 | 2% |
| careless | 94% | 100% | 2.35 | 2.94 | 0% |
| careful | 100% | 100% | 2.96 | 1.6 | 0% |

| By day, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 34% | 96% | 1.22 | 12.78 | 4% |
| key-holder | 6% | 6% | 0.07 | 38.04 | 94% |
| sweeper | 8% | 46% | 0.5 | 29.95 | 54% |
| hint-taker | 83% | 93% | 1.63 | 6.98 | 7% |
| careless | 82% | 100% | 1.91 | 4.58 | 0% |
| careful | 100% | 100% | 2.56 | 2.71 | 0% |

| By lantern, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 19% | 84% | 0.95 | 21.06 | 16% |
| key-holder | 0% | 0% | 0 | 40 | 100% |
| sweeper | 0% | 31% | 0.31 | 34.76 | 69% |
| hint-taker | 84% | 89% | 1.32 | 9.76 | 11% |
| careless | 77% | 100% | 1.4 | 7.19 | 0% |
| careful | 100% | 100% | 1.92 | 4.6 | 0% |

| Far gardens, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 11% | 72% | 0.77 | 24.76 | 28% |
| key-holder | 0% | 0% | 0 | 40 | 100% |
| sweeper | 0% | 20% | 0.2 | 36.35 | 80% |
| hint-taker | 73% | 81% | 1.19 | 13.19 | 19% |
| careless | 63% | 100% | 1.33 | 8.89 | 0% |
| careful | 96% | 100% | 1.89 | 5.51 | 0% |

| Wild gardens, 216 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 23% | 85% | 1.07 | 20.41 | 15% |
| key-holder | 11% | 11% | 0.26 | 35.89 | 89% |
| sweeper | 0% | 17% | 0.17 | 37.56 | 83% |
| hint-taker | 81% | 90% | 1.8 | 9.78 | 10% |
| careless | 72% | 100% | 1.78 | 7.71 | 0% |
| careful | 98% | 100% | 2.63 | 4.57 | 0% |

## What is new, and when

The middling child, with no points and no problems. Only what a card has shown
is counted.

| Session | plant | look | garden | way | holes | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 1 | 0 | 0 | 6 | 3 |
| 5 | 8 | 4 | 3 | 0 | 30 | 12 |
| 10 | 15 | 7 | 6 | 0 | 60 | 13 |
| 20 | 25 | 10 | 13 | 0 | 120 | 20 |
| 50 | 47 | 14 | 15 | 5 | 300 | 33 |
| 100 | 60 | 16 | 15 | 6 | 600 | 16 |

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
| `src/game/table.ts` | Where a hole goes on a screen; what a pull means. |
| `src/game/app.ts`, `art.ts`, `words.ts`, `sound.ts`, `seam.ts` | The screens, what is drawn, said, heard and earned. |
| `src/full.ts` | A save with every field set, for the tests and the check. |
| `tools/` | The choosing of holes, the career, every screen at every size. |
