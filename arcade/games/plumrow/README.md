# Plumrow

Four in a row in an orchard. Fruit falls down a wooden trellis and comes to
rest; four of yours in a row, any way it runs, wins. On the other side sits
one of nine animals, from a dormouse who forgets to look to an owl who looks
a dozen moves ahead. Yours is dark and round with a blossom on its skin,
theirs is light and another shape with a ring, so they are told apart without
color.

- **The animals** (`src/core/animals.ts`), each met by beating the one before:

  | Animal | Manner | Strength |
  |---|---|---|
  | Nodkin, dormouse | half asleep, drops where it dropped last | sees 6 wins in 10, stops 2 rows in 10 |
  | Pipwick, wren | lands next to wherever you played | sees most wins, stops about half |
  | Mumble, mole | digs low, can't make out slanting rows | one move ahead |
  | Bristlenub, hedgehog | stops nearly everything, slow to pounce | one move ahead |
  | Thumpkin, rabbit | always attacking | two ahead |
  | Hazelnip, squirrel | opens in the middle | four ahead |
  | Brockle, badger | counts who will reach each empty place | six ahead |
  | Russetail, fox | two traps at once | nine ahead |
  | Hoolow, owl | all of it | as deep as 420,000 positions go |

  The first four are made to be beaten: they miss things, as a person does. To
  a child who keeps losing to one of the first three, it grows a little sleepier
  (`ease`). Each speaks in its own words (over 200 lines in all, a line said
  is not said again until the others have been) and its own voice.
- **Blossoms**: three from each animal: win; win when it starts; win with no help
  (no hint, no undo, ladybirds off).
- **Help**: undo and hints are free. Ladybirds, an option that is on at first,
  sit on each place where a row would be finished next: green for yours, red
  for theirs.
- **Twists** (`src/core/twists.ts`), each opened by beating animals: *Pine
  cones* (some places are taken, new ones each game), *Pull one out* (your own
  fruit from the foot of a column), *Dewdrop* (one wild fruit each, which
  counts for both), *Five in a row* (nine columns by seven), and *Mixed basket*
  (the size and two or more of these, a surprise each time). A **ribbon** for
  each animal beaten in each twist.
- **Puzzles**: 120 in five baskets: win in one to four drops, or find the one
  drop that saves you. Each has exactly one right first move, proven by a full
  search of every reply. After those the game makes its own without end, and every
  tenth of them hangs a lantern on the title's trellis. A
  wrong drop comes back out; try as often as you like.
- **Today's puzzle**: made on the device from the date, the same for everyone.
  Short ones early in the week, the longest on Sunday.
- **Harvest run**: one animal after another, stronger and stronger, every
  second game a twist, no undo and no hints, as far as it goes. A shared
  trellis carries the run on.
- **The cellar**: 24 jars of jam, each filled by a different way of winning (a
  slanting row, a row that touches the top, two rows with one fruit, a shared
  trellis). Filled ten times, a jar gets a gold lid.
- **Looks**: six pairs of fruit, six trellises, five orchards, each by day and
  by night. Earned by play (blossoms, jars, puzzles, ribbons, the longest run,
  days of today's puzzle); points buy one sooner; a picnic basket (a problem
  solved) gives the next. With every look given, a basket holds a lantern for
  the title's trellis.

## What is new, and when

A simulated child who plays as a ten-year-old might, with no points and no
problems, five or six games a session (`src/career.test.ts`, the mean of five):

| Session | Animals beaten | Blossoms (27) | Jars (24) | Gold lids (24) | Ribbons (45) | Looks (17) | Puzzles | Best run |
|---|---|---|---|---|---|---|---|---|
| 1 | 1 | 2 | 4.6 | 0 | 0 | 4 | 1 | 0 |
| 5 | 4 | 8.6 | 15.4 | 0.8 | 2.8 | 8.8 | 4 | 3.6 |
| 10 | 5.4 | 13.6 | 18.6 | 3.8 | 6.2 | 10.8 | 7.8 | 3.8 |
| 20 | 7.6 | 20 | 21.4 | 7 | 11.8 | 12.4 | 15.2 | 4.4 |
| 50 | 9 | 26.4 | 23.6 | 13 | 23.2 | 14.8 | 37 | 6 |
| 100 | 9 | 27 | 24 | 20.6 | 42 | 17 | 76.2 | 7.4 |

The first session brings the first jars and blossoms and the second animal; by
the fifth, three twists and the harvest run are open; about the tenth, every
twist but the mixed basket; about the twentieth, that too, and the fox. The
owl, half the ribbons, half the gold lids and the last looks come after that,
the last of them near the hundredth. Puzzles past 120, the day's puzzle, the
mixed basket and the run do not end.

## The strengths, measured

`node tools/ladder.ts 200 --write` plays each animal against the one below it,
half the games from each side, and against three simulated children
(`src/core/players.ts`), and keeps the result in `src/core/measured.json`. The
tests hold the ladder to its order.

| Animal | wins against the one below | a careless child beats it | a middle one | a careful one |
|---|---|---|---|---|
| Nodkin |  | 74% | 99% | 100% |
| Pipwick | 80% | 35% | 91% | 98% |
| Mumble | 67% | 27% | 88% | 95% |
| Bristlenub | 69% | 8% | 64% | 85% |
| Thumpkin | 73% | 1% | 31% | 62% |
| Hazelnip | 58% | 1% | 16% | 49% |
| Brockle | 72% | 0% | 20% | 14% |
| Russetail | 77% | 0% | 9% | 10% |
| Hoolow | 100% | 0% | 3% | 0% |

(200 games each; 40 where the owl plays. The rest are lost or shared. Every game
is played from a seed, so the tool gives these same numbers each time.)

## How it thinks

`src/core/board.ts` keeps, for every line of four, how much of each side's
fruit it holds, and from that, for every empty cell, how many rows it would
finish. A move touches only the lines through its cell. `src/core/search.ts` is
alpha-beta over that, deepening a move at a time, with a table of positions, a
forced reply looked past for nothing, and at its leaves a count of who will
reach each threat as the trellis fills. It keeps its own stack instead of
calling itself, so `step(n)` looks at `n` positions and returns. The loop gives
it six milliseconds a frame and at most 3.2 seconds of play; when the host
pauses, the loop stops, and so does the thought.

`board.test.ts` checks the bookkeeping against the plain way in ten thousand
positions of every twist; `search.test.ts` checks the search against plain
minimax, and thinking in slices against thinking at once; `puzzles.test.ts`
proves all 120 again and plays them out.

## When a game ends

The animal and the card wait until the last fruit has landed and the row has
flowered; a tap brings the card sooner, but not before that. Then the trellis
moves over and the card stands beside it (under it, on an upright phone), so the
finished row stays in full sight, undimmed, for as long as the card is up. What
was won is a row of small pictures; each says its name in turn, or when touched.
A problem declined or not to be had leaves the very same card standing, and the
moment after an answer happens in the card's own place.

## The seam with AMP

- **Rounds**: a game is one round (3 for a win, 1 shared, 0 lost); a puzzle is
  one round (1 when solved).
- **Problems**: `chest` is the picnic basket on the card after every third game
  or puzzle. `revive` is "Shake a few back out" on the card of a lost game, once a
  game: the last few turns come back out, to the latest one that was not yet
  lost. Neither is asked in a game, and playing again never asks. Each answer
  gets about a second of the game's own card, which a tap skips. Declined or
  unavailable, the card the child chose from comes back, with the offer on it
  only while `problems.available` is true.
- **Clock**: none when `settings.hostClock`; otherwise a small one by the
  animal's name. On time-up a game in progress is kept and comes back next visit.
- **Saves**: one small document (`src/save.ts`), read defensively, merged field
  by field. A game in progress is kept as its moves and played again to where it was.
- **Reports**: `game`, `run`, `puzzle`, `daily`, `offer`.
- **Stress**: fruit pouring in, rows flowering, and the owl thinking all the while.

## Keys

Arrows aim, Enter, Space or Down drops, 1 to 9 drops in that column. Down again
takes hold of the fruit at the foot (Pull one out). D the dewdrop, H a hint,
Z undo, Escape the menu.

## The code

- `src/core/`: the rules, the animals, the puzzles; pure and deterministic, no DOM.
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: `match.ts` (turns, thinking, undo, the second chance; no DOM),
  `seam.ts` (the kit), `play.ts` (the trellis in play), `app.ts` (the screens),
  `critters.ts`, `fruit.ts`, `trellis.ts`, `scenery.ts`, `icons.ts` (all drawn
  in code), `sound.ts` (all synthesised), `words.ts`, `layout.ts`, `fx.ts`.
- `tools/`: `ladder.ts`, `puzzles.ts` (makes the pack), `layout.ts`.

## Checks

    npm test          rules, search, puzzles, jars, save, seam, match, words, layout, a career of 100 sessions
    npm run accept    the arcade check's 12 rules, then tools/layout.ts

`tools/layout.ts` walks every screen at eight frame sizes from 568x276 to
1440x900, each with that device's safe-area insets, and checks that each control
fits outside the insets, is at least 44 px and overlaps nothing, and that no
text is cut, spills out of its control, or has something drawn over it. It also
finishes games with a row at the bottom, the top, the left, the right and both
slants, on every size of trellis, won and lost, and checks that no place of the
row is covered or dimmed while the card is up; and it watches the card, frame by
frame, through a declined problem.

Commands: [`../README.md`](../README.md#commands).
