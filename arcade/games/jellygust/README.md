# Jellygust

Match three on a floating garden. Two jellies change places; three or more
alike in a line go, the rest fall, new ones come, and what falls into line goes
too. It has no timer, no lives and nothing to lose: a level is put down at any
swap and picked up as it stood.

**What makes it ours: the wind.** With every fourth swap (oftener in later
gardens) a gust blows. It takes the whole row of every jelly that swap matched,
and what follows slides sideways; new ones blow in from the side. So a match that
stands takes three rows and one that lies takes one, and a standing match is worth
saving. Which way it will blow is shown from the first swap of the count: an arrow
under the windsock and one at the garden's edge. On the swap itself everyone leans.

- **The jellies**, six, each its own shape and manner: Bib (a bell with
  ribbons, bobs), Tuft (a cone with leaves, leans), Sol (eight points, turns),
  Mizzle (a drop with one eye, stretches), Lumb (a loaf, breathes and will not
  be hurried), Flit (four wings, flutters). They look at the finger.
- **What a garden asks**, a picture and a number over the board: lift the mist,
  bring kites down to the grass, wake sleepers, fill the basket (with matches of
  one kind; what a breeze sweeps up does not count), ring bells (each for its own
  jelly beside it), blow seed clocks (only a gust along their row takes them). The
  first mist is shown by the hand itself, which on the first level always points
  at a match that lifts some. Everything else has a small moving picture before
  the level that has it first.
- **Powers**: four in a line leave a jelly with a breeze that clears its row or
  its column, five or a corner one with a whirl that clears all about it. Two
  powers may always change places, and both go off. Shown when the first is made.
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
- **Kites**: eight, on a shelf: earned by suns and by levels played, or found in
  a basket (a problem, every four levels). None is sold; the shelf names no price
  and no number. The one chosen flies over the title and comes down in the
  levels. When every kite is here a basket brings seeds.

## The gardens

Eighty levels in ten gardens of eight, no two alike in shape and goals, then forty
more that come round without end on the same ground with other jellies. After the
first, each garden has one thing no other has:

| Garden | Only here |
|---|---|
| Dandelion Down | the first of mist, wind, kite and sleepers, by hand |
| Kite Hill | two kites at once, with mist under them |
| Nap Terrace | sleepers in the corners and nooks |
| Basket Orchard | the basket |
| Woolly Morning | mist that lies thick |
| Bell Steps | bells |
| Weathercock Roof | seed clocks, that only the wind takes |
| Lantern Dusk | dusk, which spreads after a swap that lifts none |
| Cloud Harbor | a gust with every second swap |
| Moon Meadow | everything floats up |

How many swaps a level gives is measured (`tools/budgets.ts`): what was enough
for most of a careless child's games there. How often in a hundred each
simulated child finishes, with no help (`node tools/budgets.ts --check`).
`blind` makes any swap that matches; `careless` notices five of them and mostly
thinks of what is asked; `careful` sees them all and saves a match for the wind.
A test holds each garden after the first to blind at least 20 below careless, and
`src/core/pays.test.ts` tries every garden, and each level of the first, with the
children every game is tried with (`arcade/parts/children`).

| Garden | Swaps given | blind | careless | middling | careful |
| --- | --- | --- | --- | --- | --- |
| Dandelion Down | 6 to 25 | 50 | 91 | 98 | 97 |
| Kite Hill | 14 to 49 | 35 | 78 | 93 | 87 |
| Nap Terrace | 8 to 20 | 36 | 76 | 86 | 89 |
| Basket Orchard | 14 to 26 | 51 | 78 | 84 | 84 |
| Woolly Morning | 8 to 28 | 32 | 86 | 94 | 94 |
| Bell Steps | 13 to 38 | 44 | 72 | 78 | 77 |
| Weathercock Roof | 9 to 24 | 37 | 74 | 83 | 94 |
| Lantern Dusk | 6 to 16 | 32 | 74 | 87 | 88 |
| Cloud Harbor | 6 to 15 | 37 | 78 | 89 | 93 |
| Moon Meadow | 6 to 26 | 38 | 77 | 85 | 89 |
| Past the last | 6 to 53 | 35 | 72 | 84 | 86 |

What planning for the wind is worth: a careful child on seven tenths of the swaps,
in a hundred (`no` judges every swap as in still air, `now` sees the gust on its
own swap, `saves` keeps a match for it).

| Garden | no | now | saves |
| --- | --- | --- | --- |
| Dandelion Down | 85 | 93 | 88 |
| Kite Hill | 72 | 77 | 71 |
| Nap Terrace | 31 | 51 | 56 |
| Basket Orchard | 44 | 59 | 59 |
| Woolly Morning | 39 | 50 | 51 |
| Bell Steps | 50 | 61 | 51 |
| Weathercock Roof | 23 | 58 | 70 |
| Lantern Dusk | 37 | 63 | 67 |
| Cloud Harbor | 33 | 58 | 66 |
| Moon Meadow | 39 | 60 | 62 |

Three levels a visit, pressing only Play, the save loaded again for each, no
points and no problems (`node tools/career.ts --children`):

| Child | Visit | Finished, ran out so far | Level | Gardens | Finds | Kites | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| careless | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| careless | 5 | 14, 1 | 15 | 2 | 7 | 4 |  |
| careless | 10 | 25, 5 | 26 | 4 | 13 | 4 |  |
| careless | 20 | 48, 12 | 49 | 7 | 18 | 6 |  |
| careless | 30 | 74, 16 | 75 | 10 | 21 | 8 | 2 |
| middling | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| middling | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| middling | 5 | 15, 0 | 16 | 2 | 8 | 4 |  |
| middling | 10 | 27, 3 | 28 | 4 | 14 | 5 |  |
| middling | 20 | 51, 9 | 52 | 7 | 19 | 7 |  |
| middling | 30 | 79, 11 | 80 | 10 | 21 | 8 | 2 |
| careful | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| careful | 3 | 8, 1 | 9 | 2 | 4 | 2 |  |
| careful | 5 | 14, 1 | 15 | 2 | 7 | 4 |  |
| careful | 10 | 28, 2 | 29 | 4 | 14 | 5 |  |
| careful | 20 | 56, 4 | 57 | 8 | 19 | 7 |  |
| careful | 30 | 85, 5 | 86 | 10 | 21 | 8 | 3 |

## What is new, and when

`node tools/career.ts --table`: a middling child's hundred visits. A higher level
is not counted as new.

| Session | garden | jelly | thing | find | kite | level | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 4 | 1 | 2 | 2 | 3 | 4 |
| 5 | 2 | 5 | 3 | 8 | 4 | 15 | 12 |
| 10 | 4 | 6 | 5 | 14 | 5 | 27 | 12 |
| 20 | 7 | 6 | 8 | 19 | 7 | 51 | 13 |
| 50 | 10 | 6 | 10 | 25 | 8 | 132 | 12 |
| 100 | 10 | 6 | 10 | 30 | 8 | 257 | 5 |

The longest wait for something new: 24 sessions.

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
| `src/full.ts` | A save with every field set, for the tests and the check. |
| `tools/` | Budgets, the career, the full save, every screen at every size. |
