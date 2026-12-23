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
  a child who keeps losing to it, any animal grows sleepier (`eased`): the first
  four a little after each of three losses, the deeper ones from the third loss
  to the eighth, looking less far and beginning to miss things. One win, and it
  is itself again. Each speaks in its own words (a dozen lines or more for every
  moment that comes often, a line said not said again until the others have
  been, and none that counts to four where it takes five) and its own voice.
- **Blossoms**: three from each animal: win; win when it starts; win with no help
  (no hint, no undo, ladybirds off).
- **Help**: undo and hints are free. The drop that lost a game can be taken back
  too, once a game, from its card; the loss goes with it, and it counts as help. A hint looks as deep as the owl does.
  Ladybirds, an option that is on at first, sit on each place where a row would
  be finished next: a green one on a blossom for yours, a red one in a ring for
  theirs, the marks the fruit carry.
- **Twists** (`src/core/twists.ts`), each opened by beating animals: *Pine
  cones* (some places are taken, new ones each game), *Pull one out* (your own
  fruit from the foot of a column), *Dewdrop* (one wild fruit each, which
  counts for both), *Five in a row* (nine columns by five), and *Mixed basket*
  (the size and two or more of these, a surprise each time). A **ribbon** for
  each animal beaten in each twist, and a **gold ribbon** when it is won with no
  help. A game of a twist says before the first drop
  what it is and shows as many fruit as make a row, and one not yet won in has a
  dot on it.
- **Puzzles**: 120 in five baskets: win in one to four drops, or find the one
  drop that saves you. Each has exactly one right first move, proven by a full
  search of every reply. After those the game makes its own without end, and every
  tenth of them hangs a lantern on the title's trellis. A
  wrong drop comes back out; try as often as you like. What is asked is drawn as
  fruit: as many of yours as there are drops, or three of theirs and one of yours
  in the way.
- **Today's puzzle**: made on the device from the date, the same for everyone.
  Short ones early in the week, the longest on Sunday. Every tenth, whenever
  it comes, hangs a lantern too.
- **Harvest run**: one animal after another, stronger and stronger, every
  second game a twist, no undo and no hints, as far as it goes. A shared
  trellis carries the run on. A game of the run left for another waits as it was.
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
problems, five or six games a session (`tools/sessions.ts`; the mean of five).
It wins as often as the ladder below says and never gets better: only the
animals ease, as they do in play. `npm run --silent career` prints one such child's
hundred sessions by name.

| Session | Animals beaten | Blossoms (27) | Jars (24) | Gold lids (24) | Ribbons (45) | Gold ribbons (45) | Looks (17) | Puzzles | Best run |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 | 2.2 | 5.8 | 0 | 0 | 0 | 4.4 | 1 | 0 |
| 5 | 4 | 9.4 | 14.8 | 1 | 2.2 | 1.6 | 9 | 4.4 | 3.4 |
| 10 | 6 | 15.8 | 17.8 | 4.6 | 4.8 | 3 | 12.2 | 9 | 4.4 |
| 20 | 8.4 | 22.2 | 21 | 7 | 8.4 | 4.8 | 12.8 | 16.4 | 5.2 |
| 50 | 9 | 26.6 | 23.6 | 13 | 18.8 | 15.4 | 14 | 38.4 | 5.8 |
| 100 | 9 | 27 | 23.8 | 18.4 | 31.6 | 27.6 | 15.8 | 73.4 | 5.8 |

The first session brings the first jars and blossoms and the second animal; by
the fifth, three twists and the harvest run are open; about the tenth, every
twist but the mixed basket; about the twentieth, that too, and the owl. Most
of the ribbons, half the gold lids and the last looks come after that. A test holds
that no child, careless, middle or careful, goes ten sessions with nothing new
before the fiftieth. After it, a middle child still has new things in
twelve or more of the next fifty. A lantern is not counted as new after the
first. Puzzles past 120, the day's puzzle, the mixed basket and
the run do not end.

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

After losing to the same animal many times in a row (80 games each; `--eased`
measures only these), before that child's next win:

| Animal | careless, 4 losses | 8 losses | middle, 4 | 8 | careful, 4 | 8 |
|---|---|---|---|---|---|---|
| Nodkin | 83% | 83% | 98% | 98% | 100% | 100% |
| Pipwick | 63% | 63% | 96% | 96% | 99% | 99% |
| Mumble | 45% | 45% | 96% | 96% | 96% | 96% |
| Bristlenub | 28% | 28% | 85% | 85% | 98% | 98% |
| Thumpkin | 13% | 38% | 73% | 91% | 86% | 94% |
| Hazelnip | 4% | 45% | 34% | 94% | 64% | 94% |
| Brockle | 0% | 30% | 33% | 90% | 45% | 93% |
| Russetail | 4% | 31% | 26% | 88% | 33% | 96% |
| Hoolow | 4% | 40% | 30% | 89% | 31% | 95% |

The harvest run does not ease.

In the twists (`--twists`), the share of games in a hundred that a careless, a
middle and a careful child win. The owl is not measured here.

| Twist | Nodkin | Pipwick | Mumble | Bristlenub | Thumpkin | Hazelnip | Brockle | Russetail |
|---|---|---|---|---|---|---|---|---|
| Pine cones (60 games) | 70 / 98 / 100 | 38 / 95 / 100 | 18 / 85 / 98 | 5 / 55 / 78 | 2 / 22 / 62 | 0 / 13 / 35 | 2 / 13 / 20 | 0 / 3 / 18 |
| Pull one out (60 games) | 77 / 100 / 100 | 37 / 90 / 98 | 18 / 75 / 100 | 15 / 55 / 88 | 3 / 33 / 92 | 0 / 8 / 75 | 2 / 0 / 40 | 0 / 2 / 2 |
| Dewdrop (60 games) | 67 / 100 / 100 | 38 / 92 / 97 | 18 / 92 / 95 | 17 / 58 / 78 | 0 / 32 / 67 | 0 / 18 / 43 | 0 / 17 / 33 | 0 / 2 / 5 |
| Mixed basket (40 games) | 70 / 95 / 100 | 38 / 98 / 100 | 25 / 75 / 88 | 5 / 75 / 80 | 3 / 28 / 58 | 0 / 5 / 53 | 0 / 18 / 18 | 0 / 5 / 15 |
| Five in a row (30 games) | 77 / 97 / 100 | 33 / 97 / 93 | 13 / 87 / 83 | 0 / 63 / 73 | 0 / 3 / 43 | 0 / 13 / 40 | 0 / 7 / 3 | 0 / 7 / 7 |

How many fruit a middle child's games take, half of them no more than the first
number and none more than the one in brackets (`--lengths`, 30 games each):

| Twist | Pipwick | Mumble | Bristlenub | Thumpkin | Hazelnip |
|---|---|---|---|---|---|
| Four in a row | 21 (33) | 21 (42) | 30 (42) | 39 (42) | 36 (42) |
| Pine cones | 18 (39) | 25 (34) | 31 (39) | 36 (39) | 35 (37) |
| Pull one out | 17 (38) | 21 (46) | 23 (37) | 28 (41) | 22 (52) |
| Dewdrop | 19 (33) | 21 (42) | 27 (42) | 39 (42) | 35 (42) |
| Five in a row | 30 (45) | 41 (45) | 45 (45) | 45 (45) | 45 (45) |
| Mixed basket | 19 (78) | 26 (57) | 33 (83) | 41 (75) | 39 (71) |

At three seconds for each of the child's drops and one for the animal's, 45
fruit are a minute and a half. A game that time cuts short is kept, and goes on
where it was.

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

## Its music

The score is `arcade/parts/music/scores/plumrow.ts`: a soft baiao on five pure
notes, with a different one of them for home in each orchard. `src/game/sound.ts`
tells it what happens: where the child is (`title`, `shelf`, `calm`, `rising`
when the child has a place to win, `danger` when the animal has one, `asking`
under a problem), how full the trellis is and how far a run or a puzzle has
come, and each thing the hand does. A win, a loss and a shared trellis are
danced once the row has flowered, and go on quietly under the card. The nine
animals' voices are the game's own.

## Narrow columns

On an upright phone the trellis reaches the frame's edges if that makes a column
44 px wide. Nine columns cannot be that wide on a phone, nor eight at 320, nor
some trellises on a short phone held sideways: there a touch brings the fruit over a column and shows where it would rest, and a
second touch within a finger's width of that column drops it (`touched` in
`layout.ts`). Sliding to a column and letting go drops at once, as everywhere.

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
  in code), `sound.ts` (what the score is told, and the animals' voices), `words.ts`, `layout.ts`, `fx.ts`.
- `tools/`: `ladder.ts`, `sessions.ts` and `career.ts` (the simulated career), `puzzles.ts` (makes the pack), `layout.ts`.

## Checks

    npm test          rules, search, puzzles, jars, save, seam, match, words, layout, a career of 100 sessions, easing, sound
    npm run accept    the arcade check's rules, then tools/layout.ts

`tools/layout.ts` walks every screen at eight frame sizes from 568x276 to
1440x900, each with that device's safe-area insets, and checks that each control
fits outside the insets, is at least 44 px and overlaps nothing, and that no
text is cut, spills out of its control, or has something drawn over it. It also
finishes games with a row at the bottom, the top, the left, the right and both
slants, on every size of trellis, won and lost, and checks that no place of the
row is covered or dimmed while the card is up; and it watches the card, frame by
frame, through a declined problem.

Commands: [`../README.md`](../README.md#commands).
