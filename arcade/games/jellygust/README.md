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
beside the windsock and one at the garden's edge. On the swap itself everyone leans.

- **The jellies**, six and one who comes late, each its own shape and manner: Bib (a bell with
  ribbons, bobs), Tuft (a cone with leaves, leans), Sol (eight points, turns),
  Mizzle (a drop with one eye, stretches), Lumb (a loaf, breathes and will not
  be hurried), Flit (four wings, flutters), and past the gardens Pip (a heart with
  freckles, beats). They look at the finger.
- **What a garden asks**, a picture and a number over the board: lift the mist,
  bring kites down to the grass, wake sleepers, fill the basket (with matches of
  one kind; what a breeze sweeps up does not count), ring bells (each for its own
  jelly beside it), blow seed clocks (only a gust along their row takes them). The
  first mist is shown by the hand itself, which on the first level always points
  at a match that lifts some. Everything else has a small moving picture before
  the level that has it first.
- **Powers**: four in a line leave a jelly with a breeze that clears its row or
  its column, five or a corner one with a whirl that clears all about it. Two
  powers may always change places, and both go off. No card explains them: the
  first one swells where it stands, and at the next still moment the hand shows a
  swap that uses it. Once the child has used one, neither comes again.
- **Hands**: drag one onto the next (one stroke is one swap, however long), or
  tap two, or arrows and Space, then an arrow for the way. A swap that makes
  nothing slides back and costs nothing. A swap asked for while others still
  tumble is done when they rest; one that cannot be is answered, they shake their heads.
- **Never stuck**: when no swap would make anything, the same jellies change
  places in a ring until one would. Tests play every level on and on.
- **A hint** comes after ten seconds without a touch, and is the plainest match
  there is, never the best. A child who only follows hints finishes fewer
  levels than a careless one; a test holds that.
- **Suns**: one for finishing, two and three for swaps left, as many as are something
  on that level: three are what three in ten middling children would leave there.
  Swaps added after a loss make finishing easier, and no sun.
- **The card** says one true thing of the board, as a picture and a number: its
  longest chain, the most one gust took, or the whirls made.
- **The score** the host is told is suns first and then swaps left, so a longer and
  clumsier level never scores more.
- **Running out** of swaps ends a level softly: what was still to do, a second
  wind (a problem, and the same board goes on), or again at once, with no
  problem and two swaps more for each time it has happened, up to eight.
  Finishing takes one step of that back.
- **Finds**: thirty things for the garden, each drawn once. Every level blows
  seeds down, more for one finished; the bar on the card shows how near the
  next is, and its shape. The latest five stand on the title. On their page each can
  be touched, says its name and does its thing; the next three are there as shapes.
- **Kites**: eight, on a shelf: earned by suns and by levels played, or found in
  a basket (a problem, every four levels). None is sold; the shelf names no price
  and no number. The one chosen flies over the title and comes down in the
  levels. When every kite is here a basket brings seeds.

## The gardens

Eighty levels in ten gardens of eight, then a hundred and ninety-eight under nine skies,
no two alike in what they are to a child (`lookOf`). After the last sky they come
round without end on the same ground with other jellies. After the first, each garden
has one thing no other has, and each sky a way of its own that the wind or the garden goes:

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
| Chimney Hollow | the wind comes from above, and takes columns |
| Wandering Mist | each gust takes the mist along |
| Changing Bells | after every swap the bells ask for another |
| Seesaw Isle | after each gust everything falls the other way |
| Pip's Corner | the seventh jelly |
| High Kites | kites that go home to the sky |
| Crosswind Common | a gust takes rows and columns |
| Gale Heights | a gust with every swap |
| Parting Winds | the wind blows from the middle to both sides |

Which ground a level has, how many swaps it gives and what makes its suns is searched
for and measured (`tools/budgets.ts`): a ground where swapping anything that matches
finishes well under half of the games, a careless child about four in five, and a child who
thinks ahead clearly more. How often in a hundred each simulated child finishes, with no
help (`node tools/budgets.ts --check`). `blind` makes any swap that matches; `careless`
notices five of them and mostly thinks of what is asked; `careful` sees them all, and
thinks through the best few: what falls into place of itself, and what could be done next.
`src/core/pays.test.ts` holds it level by level, on deals the search never saw: after the
third, blind finishes 55 at most and careful at least 25 more than blind.

| Where | Swaps given | blind | careless | middling | careful |
| --- | --- | --- | --- | --- | --- |
| Dandelion Down | 8 to 21 | 53 | 90 | 98 | 100 |
| Kite Hill | 12 to 34 | 30 | 74 | 94 | 99 |
| Nap Terrace | 8 to 26 | 35 | 78 | 87 | 96 |
| Basket Orchard | 16 to 32 | 42 | 79 | 85 | 96 |
| Woolly Morning | 8 to 30 | 34 | 88 | 94 | 99 |
| Bell Steps | 18 to 31 | 33 | 73 | 87 | 92 |
| Weathercock Roof | 12 to 27 | 40 | 78 | 88 | 98 |
| Lantern Dusk | 8 to 24 | 39 | 83 | 92 | 97 |
| Cloud Harbor | 8 to 18 | 40 | 79 | 93 | 96 |
| Moon Meadow | 12 to 32 | 37 | 78 | 88 | 93 |
| Chimney Hollow | 8 to 30 | 38 | 80 | 90 | 96 |
| Wandering Mist | 8 to 23 | 42 | 82 | 90 | 96 |
| Changing Bells | 9 to 34 | 38 | 78 | 84 | 95 |
| Seesaw Isle | 8 to 32 | 43 | 80 | 90 | 98 |
| Pip's Corner | 8 to 32 | 37 | 76 | 88 | 98 |
| High Kites | 13 to 34 | 39 | 78 | 88 | 96 |
| Crosswind Common | 8 to 26 | 42 | 80 | 89 | 97 |
| Gale Heights | 8 to 32 | 41 | 79 | 90 | 91 |
| Parting Winds | 8 to 33 | 36 | 80 | 88 | 96 |
What planning for the wind alone is worth: a child who does not think ahead otherwise, on
seven tenths of the swaps, in a hundred (`no` judges every swap as in still air, `now` sees the gust on its
own swap, `saves` keeps a match for it).

| Where | no | now | saves |
| --- | --- | --- | --- |
| Dandelion Down | 85 | 91 | 89 |
| Kite Hill | 67 | 75 | 66 |
| Nap Terrace | 33 | 57 | 63 |
| Basket Orchard | 38 | 61 | 60 |
| Woolly Morning | 40 | 55 | 58 |
| Bell Steps | 52 | 60 | 59 |
| Weathercock Roof | 29 | 63 | 78 |
| Lantern Dusk | 48 | 73 | 73 |
| Cloud Harbor | 41 | 67 | 72 |
| Moon Meadow | 37 | 63 | 62 |
| Chimney Hollow | 46 | 65 | 61 |
| Wandering Mist | 43 | 74 | 72 |
| Changing Bells | 50 | 62 | 59 |
| Seesaw Isle | 40 | 69 | 77 |
| Pip's Corner | 44 | 67 | 69 |
| High Kites | 49 | 67 | 72 |
| Crosswind Common | 37 | 50 | 48 |
| Gale Heights | 48 | 67 | 67 |
| Parting Winds | 34 | 67 | 72 |

Three levels a visit, pressing only Play, the save loaded again for each, no
points and no problems (`node tools/career.ts --children`):

| Child | Visit | Finished, ran out so far | Level | Gardens | Finds | Kites | Longest wait |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| careless | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| careless | 5 | 14, 1 | 15 | 2 | 7 | 3 |  |
| careless | 10 | 25, 5 | 26 | 4 | 13 | 4 |  |
| careless | 20 | 50, 10 | 51 | 7 | 19 | 6 |  |
| careless | 30 | 77, 13 | 78 | 10 | 21 | 8 | 2 |
| middling | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| middling | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| middling | 5 | 15, 0 | 16 | 2 | 8 | 4 |  |
| middling | 10 | 29, 1 | 30 | 4 | 15 | 4 |  |
| middling | 20 | 52, 8 | 53 | 7 | 19 | 6 |  |
| middling | 30 | 79, 11 | 80 | 10 | 21 | 8 | 2 |
| careful | 1 | 3, 0 | 4 | 1 | 2 | 2 |  |
| careful | 3 | 9, 0 | 10 | 2 | 5 | 2 |  |
| careful | 5 | 15, 0 | 16 | 2 | 8 | 4 |  |
| careful | 10 | 29, 1 | 30 | 4 | 15 | 4 |  |
| careful | 20 | 58, 2 | 59 | 8 | 19 | 7 |  |
| careful | 30 | 86, 4 | 87 | 11 | 22 | 8 | 2 |

## What is new, and when

`node tools/career.ts --table`: a middling child's hundred visits. A higher level
is not counted as new.

| Session | garden | jelly | changes play | find | kite | level | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 4 | 1 | 2 | 2 | 3 | 4 |
| 5 | 2 | 5 | 4 | 8 | 4 | 15 | 13 |
| 10 | 4 | 6 | 6 | 15 | 4 | 29 | 12 |
| 20 | 7 | 6 | 8 | 19 | 6 | 52 | 11 |
| 50 | 13 | 6 | 13 | 25 | 8 | 133 | 19 |
| 100 | 19 | 7 | 19 | 30 | 8 | 267 | 18 |

The longest wait for something new: 8 sessions.

Tests hold that each of the first ten visits brings something, that no wait in the first
hundred is longer than eight, and that something which changes how it is played (a thing to
do, or a way the wind blows) comes at least every ten visits to the hundredth.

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
shown, and up to twelve levels in the middle: a seed and the swaps made, which is
all of a board.

## The files

| File | Holds |
|---|---|
| `src/core/board.ts` | The board: swaps, matches, falls, the wind. Pure, from a seed. |
| `src/core/levels.ts`, `budgets.ts` | The gardens and the skies; the ground, swaps and suns of each level (made by `tools/budgets.ts`). |
| `src/core/children.ts`, `src/sim.ts` | Simulated children, and their visits. |
| `src/core/finds.ts` | What grows, and when. |
| `src/game/stage.ts` | The board as it is seen, a link at a time. |
| `src/game/app.ts`, `art.ts`, `lesson.ts`, `words.ts`, `sound.ts`, `seam.ts` | The screens, what is drawn, shown, said, heard and earned. |
| `src/full.ts` | A save with every field set, for the tests and the check. |
| `tools/` | Budgets, the career, the full save, every screen at every size, and stills of any level in play (`npm run look -- 3 41`). |
