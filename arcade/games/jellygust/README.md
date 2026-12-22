# Jellygust

Match three on a floating garden. Two jellies change places; three or more
alike in a line go, the rest fall, new ones come, and what falls into line goes
too. It has no timer, no lives and nothing to lose: a level is put down at any
swap and picked up as it stood.

**What makes it ours: the wind.** With every fourth swap (oftener in later
gardens) a gust blows, and for that swap and all that follows from it nothing
falls down: everything slides sideways, and the new ones blow in from the side.
It is shown before it comes. The windsock fills with each swap; on the swap it
will come with, everyone leans that way and arrows stand at the side it comes
from. So there is something to plan: which match to keep for the wind, and
where a kite will be blown.

- **The jellies**, six, each its own shape and manner: Bib (a bell with
  ribbons, bobs), Tuft (a cone with leaves, leans), Sol (eight points, turns),
  Mizzle (a drop with one eye, stretches), Lumb (a loaf, breathes and will not
  be hurried), Flit (four wings, flutters). They look at the finger.
- **What a garden asks**, a picture and a number over the board: lift the mist
  (a match on it; twice where it is thick), bring the kite down to the grass
  (clear what is under it), wake the sleepers (a match beside one; two if it
  has a blanket), fill the basket (with one kind). Each is shown once, in a
  small moving picture, before the level that has it first.
- **Powers**: four in a line leave a jelly with a breeze that clears its row or
  its column, five or a corner one with a whirl that clears all about it. Two
  powers may always change places, and both go off.
- **Hands**: drag one onto the next (one stroke is one swap, however long), or
  tap two, or arrows and Space, then an arrow for the way. A swap that makes
  nothing slides back and costs nothing. A swap asked for while others still
  tumble is done when they rest.
- **Never stuck**: when no swap would make anything, the same jellies change
  places in a ring until one would. Tests play every level on and on.
- **A hint** comes after ten seconds without a touch, and is the plainest match
  there is, never the best. A child who only follows hints finishes fewer
  levels than a careless one; a test holds that.
- **Suns**: one for finishing, two with an eighth of the swaps left, three with
  three in ten left.
- **Running out** of swaps ends a level softly: what was still to do, a second
  wind (a problem, and the same board goes on), or again at once, with no
  problem and two swaps more for each time it has happened, up to eight.
  Finishing takes one step of that back.
- **Finds**: thirty things for the garden, each drawn once. Every level blows
  seeds down, more for one finished; the bar on the card shows how near the
  next is, and its shape. The latest five stand on the title.
- **Kites**: eight, earned by suns and by levels played. The one chosen flies
  over the title and is the one that comes down in the levels. A basket (a
  problem) every four levels gives the next.

## The gardens

Eighty levels in ten gardens of eight, then levels made from their number,
without end. Each garden brings one thing: mist, the wind, the kite and the
sleepers in the first; more kites; more sleepers; the basket; thick mist; deep
sleepers; wind with every second swap; all six kinds; everything at once.
A level is always the same recipe, and dealt anew each time.

How many swaps a level gives is measured (`tools/budgets.ts`): what was enough
for most of a careless child's games there. How often in a hundred each
simulated child finishes, with no help (`node tools/budgets.ts --check`).
`blind` makes any swap that matches; `careless` notices five of them and mostly
thinks of what is asked; `careful` sees them all.

| Garden | Swaps given | blind | careless | middling | careful |
| --- | --- | --- | --- | --- | --- |
| Dandelion Down | 6 to 26 | 60 | 93 | 97 | 97 |
| Kite Hill | 17 to 38 | 54 | 78 | 86 | 86 |
| Nap Terrace | 6 to 27 | 50 | 77 | 88 | 88 |
| Basket Orchard | 10 to 38 | 63 | 75 | 84 | 85 |
| Woolly Morning | 10 to 33 | 27 | 74 | 88 | 89 |
| Bell Steps | 8 to 28 | 38 | 67 | 77 | 76 |
| Weathercock Roof | 8 to 29 | 35 | 71 | 81 | 81 |
| Lantern Dusk | 10 to 31 | 45 | 69 | 75 | 74 |
| Cloud Harbor | 21 to 35 | 42 | 63 | 68 | 71 |
| Moon Meadow | 16 to 34 | 39 | 60 | 69 | 74 |
| Past the last | 8 to 44 | 38 | 60 | 70 | 71 |

Three levels a visit, pressing only Play, the save loaded again for each, no
points and no problems (`node tools/career.ts --children`):

| Child | Visit | Finished, ran out so far | Level | Gardens | Finds | Kites | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| careless | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| careless | 5 | 14, 1 | 15 | 2 | 7 | 4 |  |
| careless | 10 | 24, 6 | 25 | 4 | 13 | 4 |  |
| careless | 20 | 49, 11 | 50 | 7 | 17 | 6 |  |
| careless | 30 | 68, 22 | 69 | 9 | 19 | 8 | 3 |
| middling | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| middling | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| middling | 5 | 15, 0 | 16 | 2 | 8 | 4 |  |
| middling | 10 | 24, 6 | 25 | 4 | 13 | 5 |  |
| middling | 20 | 49, 11 | 50 | 7 | 17 | 6 |  |
| middling | 30 | 72, 18 | 73 | 10 | 19 | 8 | 2 |
| careful | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| careful | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| careful | 5 | 12, 3 | 13 | 2 | 7 | 4 |  |
| careful | 10 | 24, 6 | 25 | 4 | 13 | 4 |  |
| careful | 20 | 49, 11 | 50 | 7 | 17 | 7 |  |
| careful | 30 | 73, 17 | 74 | 10 | 19 | 8 | 2 |

## What is new, and when

`node tools/career.ts --table`: a middling child's hundred visits. A higher level
is not counted as new.

| Session | garden | jelly | thing | find | kite | level | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 4 | 1 | 2 | 2 | 3 | 4 |
| 5 | 2 | 5 | 3 | 8 | 4 | 15 | 12 |
| 10 | 4 | 6 | 3 | 13 | 5 | 24 | 9 |
| 20 | 7 | 6 | 6 | 17 | 6 | 49 | 11 |
| 50 | 10 | 6 | 6 | 23 | 8 | 116 | 11 |
| 100 | 10 | 6 | 6 | 30 | 8 | 233 | 7 |

The longest wait for something new: 13 sessions.

A test holds that each of the first ten visits brings something, that no wait in
the first sixty is longer than six, and that there is still something real past
the fiftieth.

## The sound

*Swans' Ladder* (`arcade/parts/music/scores/jellygust.ts`): five pure notes, those
of the raga Hamsadhvani, over a drone, in ten as 2+3+2+3. The signature is the
chain: each link is a glass bowl one rung higher than the last, all left ringing,
and each falls on the music's next step (`Sound.inTime`; the board waits for it,
never more than one step). When a gust is near, a harp that only the wind plays
comes in.

## What is kept

Suns by level, levels past the last garden, seeds, levels played, the longest
chain, how often swaps ran out, things seen, kites, what is new and not yet
shown, and up to four levels in the middle: a seed and the swaps made, which is
all of a board.

## The files

| File | Holds |
|---|---|
| `src/core/board.ts` | The board: swaps, matches, falls, the wind. Pure, from a seed. |
| `src/core/levels.ts`, `budgets.ts` | The gardens, and swaps given (made by `tools/budgets.ts`). |
| `src/core/children.ts`, `src/sim.ts` | Simulated children, and their visits. |
| `src/core/finds.ts` | What grows, and when. |
| `src/game/stage.ts` | The board as it is seen, a link at a time. |
| `src/game/app.ts`, `art.ts`, `lesson.ts`, `words.ts`, `sound.ts`, `seam.ts` | The screens, what is drawn, shown, said, heard and earned. |
| `tools/` | Budgets, the career, every screen at every size. |
