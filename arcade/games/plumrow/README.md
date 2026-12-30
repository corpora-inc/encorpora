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
  | Hazeltuft, squirrel | opens in the middle | four ahead |
  | Brockle, badger | counts who will reach each empty place | six ahead |
  | Russetail, fox | two traps at once | nine ahead |
  | Hoolow, owl | all of it | as deep as 420,000 positions go |

  The first four are made to be beaten: they miss things, as a person does. To
  a child who keeps losing to it, any animal grows sleepier (`eased`): the first
  four a little after each of three losses, the deeper ones from the third loss
  to the eighth, looking less far and beginning to miss things. Towers they
  miss a little more too, just so much that a child who keeps losing wins as
  often as before the animals were taught to see them (`ease.test.ts`), while
  tapping one column over and over wins no more than it did. One win, and it
  is itself again. Each speaks in its own words (a dozen lines or more for every
  moment that comes often, a line said not said again until the others have
  been, and none that counts to four where it takes five) and its own voice.
- **Blossoms**: three from each animal: win; win when it starts; win with no help
  (no hint, no undo, ladybirds off).
- **Help**: undo is free. The drop that lost a game can be taken back too, once
  a game, from its card, where it is the big button; the loss goes with it, and
  it counts as help. A row the child can stop or finish now lights up by itself,
  and the animal's next answer is its gentlest. Hints are three a game with two drops between them, the dots
  under the hand say how many are left. Where there is a row to finish or to stop,
  or a win that can be forced, a hint lights up its fruit and says nothing of the
  place; the same where only one drop will do. Else it points at a good drop
  (`hints.ts`). It costs nobody a game, and plays for nobody: both sides are held
  (`tools/taught.test.ts`, `tools/fair.test.ts`). Ladybirds, an option that is on at first, sit where a row would
  be finished next: a red one in a ring for theirs, and in the first games a
  green one on a blossom for yours, until two are won, and again for a child who has been losing (`marks.ts`).
- **No help** (`bare`): a game with no ladybirds, no hint and no undo, for the
  third blossom and the gold ribbons. It says so on its sign.
- **Twists** (`src/core/twists.ts`), each opened by beating animals: *Pine
  cones* (some places are taken, new ones each game), *Pick from below* (your own
  fruit from the foot of a column), *Dewdrop* (one wild fruit each, which
  counts for both), *Five in a row* (nine columns by five), and *Mixed basket*
  (the size and two or more of these, a surprise each time). A **ribbon** for
  each animal beaten in each twist, and a **gold ribbon** when it is won with no
  help. A game of a twist says before the first drop
  what it is and shows as many fruit as make a row, and one not yet won in has a
  dot on it.
- **Puzzles**: 120 in five baskets: win in one to four drops, or find the one
  drop that saves you. Each has exactly one right first move, proven by a full
  search of every reply. A hint lights up the fruit to think about, and shows the
  drop only after two that came back out. After those the game makes its own without end, and every
  tenth of them hangs a lantern on the title's trellis. A
  wrong drop comes back out; try as often as you like. What is asked is drawn as
  fruit: as many of yours as there are drops, or three of theirs and one of yours
  in the way.
- **Today's puzzle**: made on the device from the date, the same for everyone.
  Short ones early in the week, the longest on Sunday. Every tenth, whenever
  it comes, hangs a lantern too.
- **Harvest run**: one animal after another, stronger and stronger, every
  second game a twist, no undo and no hints, as far as it goes. A basket for each animal
  passed hangs in its label. A shared
  trellis carries the run on. A game of the run left for another waits as it was.
- **The cellar**: 24 jars of jam, each filled by a different way of winning (a
  slanting row, a row that touches the top, two rows with one fruit, a shared
  trellis), each drawn on a tiny trellis when its jar is touched (`way.ts`). Filled ten times, a jar gets a gold lid.
- **Looks**: six pairs of fruit, six trellises, five orchards, each by day and
  by night. Earned by play (blossoms, jars, puzzles, ribbons, the longest run,
  days of today's puzzle); points buy one sooner; a picnic basket (a problem
  solved) gives the next, with "Put it on" beside it: what the child has chosen
  stays on until they change it. With every look given, a basket holds a lantern for
  the title's trellis.

## Where Play leads

`src/tour.ts`. A child who only ever taps Play, and the big button on every card,
is led round the whole orchard. The next animal is most of it until all are
beaten; a way to play that opens is played there and then, from its own card;
puzzles, the day's one and a harvest run come in between; and after the ninth
animal, the ribbons, the blossoms that ask for more, and old friends. It is
worked out from the save alone. What was chosen in a menu is stayed with.

It knows how the child has been doing, with everybody (`form` in the save: how the
last dozen things ended). After two games without a win, or one by a child who has
won no more than half of the last eight, what comes next is likely to go well: an
animal this child usually beats, at something new while there is any. If that is
not won either, a puzzle. After a win there is something new again. A child who
has been losing to everybody also meets each animal Play leads to two losses
sleepier (`easeOf`). One picked from the menu is met as it is: only the losses to
it count.

A puzzle Play led to and that was left counts as an ending (`tryPuzzle`): another
one comes the next time, not for six endings, and for a dozen after two were left;
meanwhile the easiest animal, for one game hardly able to keep its eyes open (`DROWSY`).

Something is kept back for a quiet day. A visit that has finished five things and
found nothing new opens the next way to play, or once all are open gives a look: in
any of the first dozen visits, and later in the third quiet visit running. The
last six looks are kept for a long career: one of them in the ninth.

"Take it back" is the big button only when the turn it returns to is not already
lost, looked at eight drops ahead (`backHelps`). The careless child goes on to win
after it one time in three, and the younger one two in five.

Two simulated children who only tap Play, 50 sessions of six, eight seeds each: the
careless one wins 47 to 54 games in a hundred, and a younger one, who sees half of
its own rows and a third of the others', 48 to 51. Neither ever went more than
three games without a win or a puzzle solved, and no session had neither. One who
never sees a puzzle through wins as often, and never went more than six endings,
puzzles left among them, without a win. `tour.test.ts` holds this.

## What is new, and when

A simulated child who only taps Play, six games and puzzles a session, with no
points and no problems (`tools/rounds.ts`; `npm run career`). Every game is really
played, the drop that lost is taken back when the card offers it, and the save
goes out and comes back between sessions. This is the careless child, who wins
least and so waits longest:

| Session | animal | way | blossom | jar | ribbon | gold ribbon | look | basket | lids | puzzles | run | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 2 | 7 | 2 | 0 | 5 | 0 | 0 | 0 | 0 | 18 |
| 5 | 6 | 7 | 7 | 18 | 7 | 1 | 8 | 0 | 0 | 1 | 2 | 33 |
| 10 | 7 | 8 | 12 | 20 | 9 | 7 | 9 | 0 | 4 | 1 | 2 | 18 |
| 20 | 9 | 8 | 16 | 24 | 15 | 10 | 11 | 0 | 10 | 2 | 2 | 21 |
| 50 | 9 | 8 | 20 | 24 | 21 | 19 | 12 | 0 | 20 | 9 | 2 | 20 |
| 100 | 9 | 8 | 21 | 24 | 28 | 26 | 13 | 1 | 22 | 14 | 2 | 17 |

The longest wait for something new: 7 sessions.

Lids, puzzles and the best run are counts, and never counted as new. A test holds
that a careless, a middle and a careful child each find something new in every
one of the first ten sessions, and none goes ten without before the fiftieth.

A child who picks from the menus (`tools/sessions.ts`; the mean of five middle
children; how often they win is taken from the ladder below):

| Session | Animals beaten | Blossoms (27) | Jars (24) | Gold lids (24) | Ribbons (45) | Gold ribbons (45) | Looks (17) | Puzzles | Best run |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 | 2 | 5.2 | 0 | 0 | 0 | 4 | 0.8 | 0 |
| 5 | 4 | 9.4 | 14.8 | 1.2 | 2.8 | 2 | 8.6 | 3.6 | 3 |
| 10 | 5.8 | 15 | 18.4 | 4.2 | 4.6 | 3.8 | 11.6 | 7.8 | 4.4 |
| 20 | 8.4 | 21.6 | 22 | 6.6 | 8.4 | 6.6 | 12.4 | 15.4 | 4.8 |
| 50 | 9 | 26.4 | 24 | 12.2 | 19.2 | 16 | 14.2 | 37.8 | 5.6 |
| 100 | 9 | 27 | 24 | 17.8 | 31.4 | 27.4 | 15.8 | 74.4 | 5.8 |

After the fiftieth a middle child still has new things in twelve or more of the
next fifty. A lantern is not counted as new after the first. Puzzles past 120, the
day's puzzle, the mixed basket and the run do not end.

## The strengths, measured

`node tools/ladder.ts 200 --write` plays each animal against the one below it,
half the games from each side, and against three simulated children
(`src/core/players.ts`), and keeps the result in `src/core/measured.json`. The
tests hold the ladder to its order.

| Animal | wins against the one below | a careless child beats it | a middle one | a careful one |
|---|---|---|---|---|
| Nodkin |  | 72% | 99% | 100% |
| Pipwick | 78% | 35% | 91% | 97% |
| Mumble | 68% | 26% | 87% | 94% |
| Bristlenub | 69% | 8% | 64% | 85% |
| Thumpkin | 73% | 1% | 31% | 62% |
| Hazeltuft | 58% | 1% | 16% | 49% |
| Brockle | 72% | 0% | 20% | 14% |
| Russetail | 77% | 0% | 9% | 10% |
| Hoolow | 100% | 0% | 3% | 0% |

(200 games each; 40 where the owl plays. The rest are lost or shared. Every game
is played from a seed, so the tool gives these same numbers each time.)

After losing to the same animal many times in a row (80 games each; `--eased`
measures only these), before that child's next win:

| Animal | careless, 4 losses | 8 losses | middle, 4 | 8 | careful, 4 | 8 |
|---|---|---|---|---|---|---|
| Nodkin | 80% | 80% | 96% | 96% | 100% | 100% |
| Pipwick | 63% | 63% | 96% | 96% | 99% | 99% |
| Mumble | 38% | 38% | 96% | 96% | 96% | 96% |
| Bristlenub | 21% | 21% | 83% | 83% | 95% | 95% |
| Thumpkin | 13% | 30% | 69% | 85% | 85% | 94% |
| Hazeltuft | 4% | 35% | 34% | 93% | 64% | 93% |
| Brockle | 0% | 29% | 33% | 88% | 43% | 90% |
| Russetail | 1% | 23% | 23% | 84% | 30% | 95% |
| Hoolow | 1% | 34% | 26% | 84% | 28% | 94% |

The harvest run does not ease.

Not thinking does not pay (`tools/fair.ts`, held by `tools/fair.test.ts`). Wins in a
hundred, and in brackets how full the trellis was when it ended, a win counting
as full. The tapper taps anywhere; the key-holder presses Enter alone; the sweeper
goes along the columns; the fourth taps the ladybirds and else anywhere. The careless child here is the
arcade's: it thinks a little more than half the time. (60 games; 40 against the
badger and the fox at no losses, 10 against the owl.)

| Animal, losses | tapper | key-holder | sweeper | taps the ladybirds | careless | careful |
|---|---|---|---|---|---|---|
| Nodkin, 0 | 15 (47) | 48 (66) | 50 (69) | 53 (83) | 59 (77) | 100 (100) |
| Pipwick, 0 | 3 (36) | 13 (42) | 20 (49) | 16 (60) | 41 (69) | 98 (100) |
| Mumble, 0 | 3 (43) | 13 (55) | 8 (44) | 3 (44) | 29 (66) | 90 (99) |
| Bristlenub, 0 | 0 (39) | 2 (45) | 0 (38) | 2 (40) | 22 (60) | 93 (99) |
| Thumpkin, 0 | 0 (25) | 0 (36) | 0 (28) | 0 (43) | 2 (49) | 72 (97) |
| Hazeltuft, 0 | 0 (24) | 0 (35) | 0 (24) | 0 (39) | 2 (48) | 57 (96) |
| Brockle, 0 | 0 (25) | 0 (32) | 0 (25) | 0 (39) | 1 (50) | 23 (88) |
| Russetail, 0 | 0 (27) | 0 (28) | 0 (32) | 0 (41) | 0 (57) | 20 (92) |
| Hoolow, 0 | 0 (23) | 0 (29) | 0 (30) | 0 (39) | 0 (52) | 10 (78) |
| Nodkin, 3 | 25 (61) | 60 (77) | 63 (81) | 65 (91) | 79 (89) | 100 (100) |
| Pipwick, 3 | 9 (49) | 23 (55) | 25 (60) | 37 (78) | 63 (83) | 100 (100) |
| Mumble, 3 | 11 (52) | 35 (66) | 27 (60) | 16 (57) | 56 (81) | 93 (99) |
| Bristlenub, 3 | 0 (46) | 18 (57) | 31 (63) | 13 (54) | 44 (74) | 97 (100) |
| Thumpkin, 3 | 0 (26) | 0 (34) | 0 (28) | 0 (48) | 10 (53) | 78 (98) |
| Hazeltuft, 3 | 0 (30) | 0 (45) | 0 (35) | 0 (42) | 8 (58) | 67 (98) |
| Brockle, 3 | 0 (28) | 0 (39) | 0 (34) | 0 (38) | 8 (54) | 34 (93) |
| Russetail, 3 | 0 (27) | 0 (25) | 2 (36) | 0 (40) | 3 (49) | 20 (91) |
| Hoolow, 3 | 0 (25) | 0 (24) | 0 (36) | 0 (39) | 3 (48) | 20 (91) |
| Nodkin, 8 | 25 (61) | 60 (77) | 63 (81) | 65 (91) | 79 (89) | 100 (100) |
| Pipwick, 8 | 9 (49) | 23 (55) | 25 (60) | 37 (78) | 63 (83) | 100 (100) |
| Mumble, 8 | 11 (52) | 35 (66) | 27 (60) | 16 (57) | 56 (81) | 93 (99) |
| Bristlenub, 8 | 0 (46) | 18 (57) | 31 (63) | 13 (54) | 44 (74) | 97 (100) |
| Thumpkin, 8 | 2 (44) | 8 (53) | 33 (61) | 11 (55) | 46 (75) | 95 (100) |
| Hazeltuft, 8 | 3 (45) | 13 (55) | 35 (62) | 8 (52) | 48 (77) | 95 (100) |
| Brockle, 8 | 2 (46) | 10 (53) | 32 (60) | 13 (55) | 49 (78) | 98 (100) |
| Russetail, 8 | 3 (46) | 10 (53) | 32 (60) | 11 (54) | 49 (78) | 99 (100) |
| Hoolow, 8 | 3 (45) | 10 (53) | 32 (60) | 11 (53) | 46 (76) | 99 (100) |

In the twists (`--twists`), the share of games in a hundred that a careless, a
middle and a careful child win. The owl is not measured here.

| Twist | Nodkin | Pipwick | Mumble | Bristlenub | Thumpkin | Hazeltuft | Brockle | Russetail |
|---|---|---|---|---|---|---|---|---|
| Pine cones (60 games) | 68 / 98 / 100 | 38 / 95 / 100 | 18 / 85 / 98 | 5 / 55 / 78 | 2 / 22 / 62 | 0 / 13 / 35 | 2 / 13 / 20 | 0 / 3 / 18 |
| Pick from below (60 games) | 75 / 100 / 100 | 35 / 90 / 98 | 18 / 75 / 100 | 15 / 55 / 88 | 3 / 33 / 92 | 0 / 8 / 75 | 2 / 0 / 40 | 0 / 2 / 2 |
| Dewdrop (60 games) | 65 / 100 / 100 | 37 / 92 / 95 | 18 / 92 / 95 | 17 / 58 / 78 | 0 / 32 / 67 | 0 / 18 / 43 | 0 / 17 / 33 | 0 / 2 / 5 |
| Mixed basket (40 games) | 68 / 95 / 100 | 35 / 98 / 100 | 23 / 75 / 88 | 5 / 75 / 80 | 3 / 28 / 58 | 0 / 5 / 53 | 0 / 18 / 18 | 0 / 5 / 15 |
| Five in a row (30 games) | 73 / 93 / 100 | 33 / 97 / 93 | 13 / 87 / 83 | 0 / 63 / 73 | 0 / 3 / 43 | 0 / 13 / 40 | 0 / 7 / 3 | 0 / 7 / 7 |

How many fruit a middle child's games take, half of them no more than the first
number and none more than the one in brackets (`--lengths`, 30 games each):

| Twist | Pipwick | Mumble | Bristlenub | Thumpkin | Hazeltuft |
|---|---|---|---|---|---|
| Four in a row | 21 (33) | 21 (42) | 30 (42) | 39 (42) | 36 (42) |
| Pine cones | 18 (39) | 25 (34) | 31 (39) | 36 (39) | 35 (37) |
| Pick from below | 17 (38) | 21 (46) | 23 (37) | 28 (41) | 22 (52) |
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
Its title, and what the animal says, are picked from what was true of that game
(`tale.ts`): two ways at once, straight up, from the very top. A win is danced in
one of three ways, by how the row ran.
A problem declined or not to be had leaves the very same card standing, and the
moment after an answer happens in the card's own place.

## The seam with AMP

- **Rounds**: a game is one round (3 for a win, 1 shared, 0 lost); a puzzle is
  one round (1 when solved).
- **Problems**: `chest` is the picnic basket on the card after every third game
  or puzzle. `revive` is "Shake a few back out" on the card of a lost game, once a
  game: the last few turns come back out, to the latest one that was not yet
  lost. Neither is asked in a game, and playing again never asks. The free way
  back is the big button on that card; the offer is quiet, stands last, and opens
  only for a finger that has been still (`turning.ts`): one still tapping at the
  trellis as the card comes presses nothing on it. Each answer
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

Arrows aim, Enter, Space or Down drops, 1 to 9 drops in that column. Held, a key
steers and does nothing else. Down again
takes hold of the fruit at the foot (Pick from below). D the dewdrop, H a hint,
Z undo, Escape the menu.

## The code

- `src/core/`: the rules, the animals, the puzzles; pure and deterministic, no DOM.
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how. `src/tour.ts`: where Play leads.
- `src/game/`: `match.ts` (turns, thinking, undo, the second chance; no DOM),
  `seam.ts` (the kit), `play.ts` (the trellis in play), `app.ts` (the screens),
  `critters.ts`, `fruit.ts`, `trellis.ts`, `scenery.ts`, `icons.ts` (all drawn
  in code), `sound.ts` (what the score is told, and the animals' voices), `words.ts`, `layout.ts`, `fx.ts`.
- `tools/`: `ladder.ts`, `rounds.ts` and `career.ts` (the simulated career, tapping only Play), `sessions.ts` (one from the menus), `fair.ts` (children who do not think), `puzzles.ts` (makes the pack), `layout.ts`.

## Checks

    npm test          rules, search, puzzles, jars, save, seam, match, words, layout, careers of 50 and 100 sessions, easing, fairness, what is said, sound
    npm run accept    the arcade check's rules, then tools/layout.ts

`tools/layout.ts` walks every screen at eight frame sizes from 568x276 to
1440x900, each with that device's safe-area insets, and checks that each control
fits outside the insets, is at least 44 px and overlaps nothing, and that no
text is cut, spills out of its control, or has something drawn over it. It also
finishes games with a row at the bottom, the top, the left, the right and both
slants, on every size of trellis, won and lost, and checks that no place of the
row is covered or dimmed while the card is up; and it watches the card, frame by
frame, through a declined problem. It taps on fast through the end of a lost game,
all over the frame, and nothing may open; holds down each key that acts; and
looks at each menu twice, a moment apart, and something must have moved.

Commands: [`../README.md`](../README.md#commands).
