# Puttpond

Pull back from an acorn, let go, and it rolls through a pond snail's garden
into a cup: mini golf with nothing to lose.

## The play

- **Pull** back from anywhere and let go; it goes the other way, as hard as the
  pull was long. Dots show the way to the first bounce and a little beyond, and
  they are the roll itself, run ahead. A small pull is let go of.
- **Press and hold** still: the strength swings up and down on ten beads, toward
  the finger; it is hit as the finger lifts. **Keys**: the first shows the line,
  left and right turn it, up and down change the strength, Space hits.
- A round is three holes. Par is a row of acorn caps, one spent with each
  stroke. A hole gives one to three blossoms: all three at par, one always.
- There is no limit of strokes. The snail shows a way to try when it is asked
  (which way, never how hard: `advise`), and after six strokes it offers to
  carry the acorn to a short straight roll from the cup.
- A child who is carried, or takes more than six, meets a slightly wider cup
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

Then all eight again by lantern, with other holes and more in each; then wild
gardens, made from a seed as they are come to, for ever; and one hole for each
day, the same for everyone.

## The rolling

`src/core/sim.ts` is a pure simulation in steps of 1/120 s, with a sine of its
own, so that a path does not depend on the device. Its tests hold, on all 144
holes: the same shot gives the same path, step for step; every dot is a place
the acorn passes; it always comes to rest; at full strength it crosses no bank,
stone or shut gate; a bank gives back the angle it was given.

`tools/grow.ts` chose the 144 holes: each has the strokes that prove it, kept in
`src/core/holes.json` and played again by a test. "Best" is the fewest strokes
the search found, not a proof that there are none fewer. Par is one more. **A
change to the rolling or the maker needs `node tools/grow.ts` again.**

## How children fare

Simulated, tapping only Play: two rounds a visit. The careless child's aim is
off by about 10 degrees and the strength by a third.

| Child, 30 visits | Strokes a hole | 3 blossoms | 2 | 1 | In one | Carried by the snail |
| --- | --- | --- | --- | --- | --- | --- |
| careless | 3.9 | 29% | 54% | 17% | 1% | 10% |
| middling | 3.2 | 53% | 40% | 7% | 4% | 6% |
| careful | 2.9 | 69% | 28% | 3% | 8% | 4% |

One who only flings, any way at full strength, takes 7 to 10 strokes a hole
where the careless child takes 3 to 4.5, in every garden (stopped at 16).

## What is new, and when

The middling child, with no points and no problems. Only what a card has shown
is counted.

| Session | plant | look | garden | holes | New since |
| --- | --- | --- | --- | --- | --- |
| 1 | 2 | 1 | 0 | 6 | 3 |
| 5 | 8 | 4 | 3 | 30 | 12 |
| 10 | 15 | 8 | 6 | 60 | 14 |
| 20 | 25 | 11 | 13 | 120 | 20 |
| 50 | 47 | 16 | 15 | 300 | 29 |
| 100 | 60 | 17 | 15 | 600 | 14 |

The longest wait for something new: 7 sessions.

60 plants come up in the snail's garden on the title, one for a round at first
and then further apart. 12 things to roll and 8 shells are earned by play.

## What is kept

How far along the way; the blossoms of each hole; where the acorn lies in a hole
left half played, with its strokes and its round (one for each garden, and the
day's); totals, looks, what has been told, how wide the cup is.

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
| `tools/` | The choosing of holes, the career, every screen at every size. |
