# Latticelark

Sudoku in a garden: 4×4, 6×6 and 9×9. The board is a painted lattice and a
bird sits on its frame. Every row, column and box that is finished, and right, opens a
flower on the frame, sends the vine a little further round it, and adds one
note to a tune that belongs to that puzzle. The bird sings back the end of the
tune so far; when the last square is in, it sings the whole of it and flies
once round the garden.

There is no clock in the game, nothing to lose, and no puzzle that needs a
guess. Praise is true: a flower, a tune, a tick on a key and a kind word come
only for squares that are right (`praise.test.ts` plays wrong numbers on every
kind of board to hold it).

## The first puzzle, without a word

A child who cannot read learns the rule by watching it. In the first puzzle
the numbers of a row step forward one after another, each on the board and on
its key, and each key goes dim: one key is left. A hand shows the square it is
for, and, for the very first number only, the key. Then a column, then a box.
Touch another square and that one is shown instead, if it can be. After three
kinds of group it waits longer, and after the first win it is gone. The first
puzzle dealt is always one that can be shown from its first square to its last
(`firstTurn`, tested on 300 children). `src/core/reason.ts` works out what is
shown, for this and for the hints.

## Playing

- **Sizes**: 4×4, 6×6 and 9×9, one tap on the title. Each keeps its own puzzle
  open, so a 9×9 waits while a 4×4 is played; a puzzle survives a reload and
  the end of time. One left half done for another of its size waits too:
  Choose marks its strength with a dot, playing that kind again brings it back,
  and Today opens a list of all that wait. None goes by itself: with sixteen
  waiting, the child is asked which may go before another is begun.
- **Strengths**: Seed, Sprout, Bud, Bloom, Briar. A strength is the hardest
  technique the puzzle needs (below), not a guess from the number of givens.
- **Patterns**: boxes; diagonals (both must hold each number once); patches
  (boxes of odd shapes); windows (four more boxes on the 9×9).
- **Pictures**: on 4×4 and 6×6 the numbers can be flowers, fruit, little
  creatures or the night sky. No two in a set share a shape or a colour.
  Numerals are always one switch away.
- **Notes**, by the Notes key or Shift. A number put in takes its notes out of
  the squares it rules out; undo brings them back. "Notes fill in" is a switch.
- **Slips**: two of a number that see each other are tinted and underlined, and
  reach for each other. A group filled wrongly stays quiet: no flower opens.
  Nothing else is said unless "Point out slips" is on. A slip costs nothing.
- **The hint** teaches, and never plays (`src/core/hinting.ts`). The first tap
  says where to look, and costs no seed. The second says why, drawn as well as
  said: the numbers that are there step forward, or a number reaches along its
  lines and strikes out the squares it keeps for itself; one square is ringed.
  Then it is the child's turn, however often the bulb is tapped, and the
  picture plays on. It
  speaks of a slip first, and lifts out with it every number that was worked out
  from it. A step that only rules numbers out shows the notes that prove it and
  writes them in. The commonest hints are each said in twelve ways.
- **What counts**: every board that was thought about, or worked at with the
  bird, is a win and grows its bed. Seeds follow the share of the squares the bird
  did not tell, and are never fewer than one. "Notes fill in" costs nothing.
- **Tapping through** hints or keys is not play. A board is a win when a good part of it
  went in right at the first try with no light on it (45% of a 4×4, 28% of a
  6×6, 20% of a 9×9), or when a third or so was the child's own, slips put right
  included, with few wrong numbers, or when it was worked at for as long as
  watching the bird takes (5 seconds a square; `Play.worked`). Any other finished board plants a
  clover, and the first of a day grows the bed too and brings a seed. The song and
  the flight are the same, and nothing is said about time.
- **What a child has stays**: a visitor once met is written in the save
  (`guests`) and never leaves. `tools/live.json` (written by `tools/live.ts`) holds what the game first
  published paid for the same boards, and saves it wrote; the tests hold that no child
  gets less for the same play, and that nobody in those gardens is gone.
- **Next leads on**: a child who only ever taps Next is taken to the next size as
  soon as a size goes easily (two quick clean boards, or four clean ones), and
  now and then to a pattern newly open, the next strength, or the kind they have
  won least (`eased`, `leadOn`). What they were playing stays a tap away on the
  card.
- **A gentle start**: a child who has lately needed a good deal of help, or
  given puzzles up for others of the same kind, finds a few squares already
  planted (`leaned`, `planting.ts`). Wins alone take that away again. Today's
  puzzles are never changed.
- **A tap belongs to its screen**: a double tap on Next, or a click that ends
  after the screen has changed, does nothing on the new one (`turning.ts`).
- **Today**: a small, a middle and a large puzzle made from the date, the same
  for everyone, turning with the week. The month fills with flowers; a missed
  day takes nothing away. One begun and not finished waits under Today, with its
  day on it, and is won as a puzzle like any other; so is one of today's played
  again.

## Touch, on a square smaller than a finger

Nine squares across a 320 px screen are under 35 px, and no layout can change
that. So the board is not 81 small buttons but one surface
(`src/core/pick.ts`):

- Touching it enters nothing: it chooses a square, in the same frame, and the
  finger can slide to the right one before it lifts. A miss costs nothing.
- A held or sliding finger brings up a glass above it that shows, larger, what
  is under it.
- An empty square reaches up to 0.3 of a square into a filled neighbour, so
  beside a given it answers over 44 px. A touch is read a few px higher than
  it lands. In a simulation of a shaky finger on a half-filled board this
  misses far less often than plain squares do (`pick.test.ts`).
- What does enter a number is large: at 320×568 a key is 57×50 px, and more
  on anything bigger.
- With no square chosen, a number's key takes the number in hand, and each
  square touched gets it: down, slide until it stands where it should, let go.

`tools/layout.ts` does not measure the squares as controls. It says so, prints
their size at each frame, and plays them with real touch events instead.

## Proofs

- **One solution.** Every puzzle in the bank, 1,360 of them, is counted by two
  searchers that share no code: `solve.ts` (trying numbers) and `cover.ts`
  (exact cover, by dancing links). Both must find exactly one.
- **An honest grade.** `teach.ts` solves as a person does, always by the
  easiest step there is. For each puzzle the techniques of its tier solve it,
  and those one tier easier do not.

  | Tier | Techniques |
  |---|---|
  | Seed | the last square of a group; the only place in a box |
  | Sprout | the only place in a line; the only number that fits |
  | Bud | a number locked in a line of a box; pairs |
  | Bloom | triples; hidden pairs and triples |
  | Briar | X-wing, swordfish, XY-wing |

- **No wrong step.** Every step of every kind of puzzle is checked against the
  solution: none puts in a wrong number or rules out a right one.
- **No waiting.** Making a Briar puzzle can take seconds, so it is done once,
  by `tools/bank.ts`, and the puzzles ship (26 kB compressed). The game deals
  one by renaming its numbers and turning, mirroring and shuffling its lines
  as far as its pattern allows, which changes neither the number of solutions
  nor the techniques needed (tested on dealt boards too). A deal takes a few
  milliseconds at worst. A child's own walk goes through all the puzzles of a
  kind before one comes back, and then in other numbers and places.

A plain 4×4 has one strength because it can have only one: the maker tried
4,000 boards down to four givens and none needed more than Seed.

## How children fare

`node tools/players.ts` plays 120 puzzles of each kind as three simulated
children, who look for the easiest step, may not see it, sometimes put a wrong
number that looks right, and ask the bird after looking in vain
(`src/core/players.ts`; `players.test.ts` holds the ends of the table). Every
child finishes every puzzle. "Alone" is with no step given; "helps" is hints a
puzzle, and in brackets the same with the gentlest start.

| Plain puzzle | Five, just beginning | Eight, getting the hang of it | Twelve, an old hand |
|---|---|---|---|
| 4×4 Seed | 88% alone, 0.1 helps (0.1), 2.0 min | 100% alone, 0.0 helps (0.0), 0.8 min | 100% alone, 0.0 helps (0.0), 0.3 min |
| 6×6 Seed | 83% alone, 0.2 helps (0.1), 6.5 min | 100% alone, 0.0 helps (0.0), 2.5 min | 100% alone, 0.0 helps (0.0), 1.0 min |
| 6×6 Sprout | 52% alone, 0.7 helps (0.2), 9.6 min | 95% alone, 0.1 helps (0.0), 3.7 min | 100% alone, 0.0 helps (0.0), 1.4 min |
| 6×6 Bud | 23% alone, 1.7 helps (0.2), 11.8 min | 69% alone, 0.3 helps (0.0), 4.7 min | 100% alone, 0.0 helps (0.0), 1.7 min |
| 9×9 Seed | 73% alone, 0.3 helps (0.3), 26.3 min | 100% alone, 0.0 helps (0.0), 10.2 min | 100% alone, 0.0 helps (0.0), 4.0 min |
| 9×9 Sprout | 40% alone, 1.0 helps (0.3), 35.3 min | 98% alone, 0.0 helps (0.0), 13.5 min | 100% alone, 0.0 helps (0.0), 5.0 min |
| 9×9 Bud | 12% alone, 4.2 helps (0.3), 44.0 min | 62% alone, 0.5 helps (0.0), 17.4 min | 99% alone, 0.0 helps (0.0), 6.3 min |
| 9×9 Bloom | 8% alone, 4.8 helps (0.3), 46.5 min | 30% alone, 1.2 helps (0.0), 19.0 min | 85% alone, 0.1 helps (0.0), 6.6 min |
| 9×9 Briar | 13% alone, 5.2 helps (0.3), 46.9 min | 49% alone, 1.1 helps (0.0), 19.0 min | 61% alone, 0.5 helps (0.0), 7.2 min |

Thinking pays, and the hint does not play. The arcade's own simulated children,
on the first board; a win is one that counts:

| 4×4 Seed, 60 games | Wins | Progress | Seeds |
|---|---|---|---|
| taps anything | 18% | 15% | 0.18 |
| sweeps along | 12% | 14% | 0.12 |
| takes every hint | 0% | 0% | 0 |
| careless | 63% | 47% | 0.67 |
| careful | 100% | 100% | 2 |

On every strength, ten tricks (with the bulb, by trying keys, with notes that
fill themselves, by sweeping a number over the board) bring no win and no seed.
Tapping through the hints and waiting, so that the board seems worked at, brings
fewer seeds by the minute than the eight-year-old has; and tapping only the bulb fills
no square at all (`players.test.ts`).

## What is new, and when

Seeds come with every win: more for a larger and a deeper puzzle, one more for
a pattern, one more when the bird told nothing, two more for one of today's. They follow
the share of the squares the child found.
Each kind of puzzle has a bed in the garden: one win for a sprout, 4 for a
bloom, 12 for a grand plant, 30 for a golden one.

Thirty **visitors** come to live there, one to a bed: a snail, a hedgehog, a
frog, up to a small unicorn. They call on days of play (days need not follow one
another), for a few squares found, whether a puzzle is won that day or not: the
first ten one a day, the others at least one in every five; or sooner, with
seeds. They stand in the grass under the keys, hop when a group is finished, and
are never for sale.

`npm run career` plays the eight-year-old of the table above for a hundred visits
of ten minutes, for the acceptance check: only Play and Next, every square really
looked for, a long puzzle waiting from one visit to the next, and each visit
opened from the save the last one stored. `node tools/career.ts --all` plays all
three. `career.test.ts` holds, for each of them: something new in every one of
the first ten visits, and never more than eight without.

| Only tapping Play | First 6×6 | First 9×9 |
|---|---|---|
| Five, just beginning | visit 1, after 10 minutes | visit 86 |
| Eight, getting the hang of it | visit 1, after 2 minutes | visit 4, after 38 minutes |
| Twelve, an old hand | visit 1, after 1 minute | visit 1, after 3 minutes |

(The middle one of twelve seeds.) For the eight-year-old, how much there is by
each visit:

| Visit | Birds | Gardens | Pictures | Patterns | Visitors | Beds' stages | New since |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 0 | 1 | 1 | 1 | 2 | 6 |
| 5 | 1 | 1 | 1 | 1 | 5 | 4 | 7 |
| 10 | 1 | 1 | 1 | 1 | 10 | 6 | 7 |
| 20 | 2 | 2 | 1 | 2 | 12 | 9 | 8 |
| 50 | 3 | 2 | 2 | 2 | 18 | 14 | 13 |
| 100 | 3 | 3 | 2 | 3 | 29 | 21 | 20 |

Thirty beds of four stages, thirty visitors, eight birds (each with a voice,
five notes, a build and a habit of its own; no two of them, and no two visitors,
share four fifths of their shape: `tools/shapes.ts` draws them all), six gardens (each a day and an evening), four picture
sets, four patterns. Points buy a bird, a garden, a picture set or a pattern
sooner (`skus`, priced by the host).

## What it sounds like

The music and every sound of the hand are a score, First Light
([`parts/music/scores/latticelark.ts`](../../parts/music/scores/latticelark.ts)):
a garden before sunrise, where solving lets the sun up. A number put in is a
string at the number's own pitch. A finished group is sung by the bird, each
bird in five notes of its own; the puzzle's tune is a note longer each time.
Every garden has its own: another home note, another pace, and three of the ten
thaats for before, almost, and solved (`garden(id)` in the score). The bulb's
last tap and a board done together each have a sound of their own.

`src/game/score.ts` is where play says what music needs: the **mood**
(`title`, `shelf`, `lesson`, `thinking`, `nearly`, `last`, `hint`, `tangled`,
`won`, `card`, `problem`, `hatched`, `asleep`, `end`), every **act** with its
pitch or weight, and the puzzle's **tune**. `src/game/sound.ts` tells the score;
`sound.test.ts` holds every mood and every act to a name the score has.

## The seam with AMP

- **Rounds**: a puzzle is one round, ended with the squares filled in it.
  Leaving a puzzle ends the round and keeps the puzzle.
- **Problems**: `chest` is an egg on the card after a puzzle, after about four
  small ones (four, won alone) or one large one. Solved, it hatches the next thing on the shelf,
  put on at once by a child who has chosen nothing of its kind yet, otherwise
  offered on the card; or seeds when all are given. Missed, it sleeps on. Either answer shows for under two seconds, a tap skips it, and the
  card comes back with every choice live. Declined or unavailable, the card is
  not even drawn again, and the egg is still on it. Nothing is asked inside a puzzle.
- **Clock**: none when `settings.hostClock`; otherwise a small one.
- **Wallet**: prices come from the host, spends go through it, and what is
  owned comes from the host's record when it has one.
- **Saves**: one small JSON document (`src/save.ts`), read defensively and
  merged when another device saved first.
- **Reports**: `puzzle-finished` (size, pattern, strength, squares the bird
  put in, daily or not) and `offer`.
- **Pilot**: the game plays itself on the small boards, through the same
  buttons and the same board, now and then wrong (`src/game/pilot.ts`).
- **Stress**: a full 9×9 with every note in, three groups blooming twice a
  second and the bird singing.
- **Idle**: 240 s. Thinking is play here.

## The code

- `src/core/`: the rules, pure and deterministic, no DOM. `shape.ts` (a board
  is a list of groups; a pattern is only more groups), `solve.ts`, `teach.ts`,
  `maker.ts`, `bank.ts`, `scramble.ts`, `play.ts` (moves, undo, notes, the
  hint in words), `pick.ts`, `song.ts`, `daily.ts`, `plants.ts`, `deck.ts`
  (reactions that do not repeat), `reason.ts` (why, as something to look at),
  `planting.ts`, `visitors.ts`. `cover.ts`, `players.ts` and `career.ts` are for
  tests and tools; the game never loads them.
- `src/save.ts`, `src/catalog.ts`: the save, and what is earned and how.
- `src/game/`: `app.ts` the screens, `stage.ts` the one canvas, `layout.ts`
  every place for any frame (pure, tested), `themes.ts` the colours (contrast
  tested in every garden), `board-art.ts`, `bird.ts`, `perch.ts`,
  `plant-art.ts`, `visitor-art.ts`, `symbols.ts`, `glyphs.ts` (the numerals, drawn by hand),
  `scene.ts`, `fx.ts`, `sound.ts`, `score.ts`, `lines.ts`, `turning.ts`, `pilot.ts`, and `seam.ts`, tested against a
  fake `Arcade`.

Keys: arrows, 1 to 9, Shift with a number or N for notes, Backspace, Z undo,
Y redo, H hint, Escape.

## Checks

    npm test                the proofs, the rules, the touch, the seam, layout, colours
    npm run accept          the arcade check's rules, then tools/layout.ts
    node tools/bank.ts      makes the bank again (about seven minutes)
    node tools/career.ts --all   what is new, session by session
    node tools/players.ts   how three children fare on every strength

Commands: [`../README.md`](../README.md#commands).
