# Latticelark

Sudoku in a garden: 4×4, 6×6 and 9×9. The board is a painted lattice and a
bird sits on its frame. Every row, column and box that is finished opens a
flower on the frame, sends the vine a little further round it, and adds one
note to a tune that belongs to that puzzle. The bird sings back the end of the
tune so far; when the last square is in, it sings the whole of it and flies
once round the garden.

There is no clock in the game, nothing to lose, and no puzzle that needs a
guess.

## Playing

- **Sizes**: 4×4, 6×6 and 9×9, one tap on the title. Each keeps its own puzzle
  open, so a 9×9 waits while a 4×4 is played; a puzzle survives a reload and
  the end of time. One left half done for another of its size waits too (the
  last six): Choose marks its strength with a dot, and playing that kind again
  brings it back.
- **Strengths**: Seed, Sprout, Bud, Bloom, Briar. A strength is the hardest
  technique the puzzle needs (below), not a guess from the number of givens.
- **Patterns**: boxes; diagonals (both must hold each number once); patches
  (boxes of odd shapes); windows (four more boxes on the 9×9).
- **Pictures**: on 4×4 and 6×6 the numbers can be flowers, fruit, little
  creatures or the night sky. No two in a set share a shape or a colour.
  Numerals are always one switch away.
- **Notes**, by the Notes key or Shift. A number put in takes its notes out of
  the squares it rules out; undo brings them back. "Notes fill in" is a switch.
- **Slips**: two of a number that see each other are tinted and underlined.
  Nothing else is said unless "Point out slips" is on. A slip costs nothing.
- **The hint** teaches, in three taps: where to look; why; then the bird does
  it. It names a slip first if there is one. A step that only rules numbers
  out shows the notes that prove it and writes them in.
- **Today**: a small, a middle and a large puzzle made from the date, the same
  for everyone, turning with the week. The month fills with flowers; a missed
  day takes nothing away.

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

## What is new, and when

Seeds come with every win: more for a larger and a deeper puzzle, one more for
a pattern, one more when the bird put nothing in. Each kind of puzzle has a bed
in the garden: one win for a sprout, 4 for a bloom, 12 for a grand plant, 30
for a golden one. `node tools/career.ts` plays three simulated children;
`career.test.ts` checks, for five seeds each, that there is always something
ahead. For the nine-year-old:

| Session | New |
|---|---|
| 1 to 3 | fruit pictures, the wren, diagonals, the first beds, the orchard |
| 5 to 8 | the glasshouse, the goldfinch, patches, the kingfisher, the night sky |
| 10 to 20 | the first grand plant, little creatures, the owlet, windows |
| 20 to 50 | frost, the hummingbird, the nightingale; ten more blooms |
| 50 to 70 | lanterns, rose dusk, the first golden plant |
| 100 | the sunbird (950 seeds), more golden beds |

Thirty beds of four stages, eight birds (each with a voice and a scale of its
own), six gardens (each a day and an evening), four picture sets, four
patterns. Points buy a thing sooner (`skus`, priced by the host).

## The seam with AMP

- **Rounds**: a puzzle is one round, ended with the squares filled in it.
  Leaving a puzzle ends the round and keeps the puzzle.
- **Problems**: `chest` is an egg on the card after a puzzle, after about three
  small ones or one large one. Solved, it hatches the next thing on the shelf,
  worn at once, or seeds when all are given. Missed: "Still asleep. Next
  time!" Either answer shows for under two seconds, a tap skips it, and the
  card comes back with every choice live. Declined or unavailable, the card is
  not even drawn again, and the egg is still on it. Nothing is asked inside a puzzle.
- **Clock**: none when `settings.hostClock`; otherwise a small one.
- **Wallet**: prices come from the host, spends go through it, and what is
  owned comes from the host's record when it has one.
- **Saves**: one small JSON document (`src/save.ts`), read defensively and
  merged when another device saved first.
- **Reports**: `puzzle-finished` (size, pattern, strength, squares the bird
  put in, daily or not) and `offer`.
- **Stress**: a full 9×9 with every note in, three groups blooming twice a
  second and the bird singing.
- **Idle**: 240 s. Thinking is play here.

## The code

- `src/core/`: the rules, pure and deterministic, no DOM. `shape.ts` (a board
  is a list of groups; a pattern is only more groups), `solve.ts`, `teach.ts`,
  `maker.ts`, `bank.ts`, `scramble.ts`, `play.ts` (moves, undo, notes, the
  hint in words), `pick.ts`, `song.ts`, `daily.ts`, `plants.ts`, `deck.ts`
  (reactions that do not repeat). `cover.ts` and `career.ts` are for tests and
  tools; the game never loads them.
- `src/save.ts`, `src/catalog.ts`: the save, and what is earned and how.
- `src/game/`: `app.ts` the screens, `stage.ts` the one canvas, `layout.ts`
  every place for any frame (pure, tested), `themes.ts` the colours (contrast
  tested in every garden), `board-art.ts`, `bird.ts`, `perch.ts`,
  `plant-art.ts`, `symbols.ts`, `glyphs.ts` (the numerals, drawn by hand),
  `scene.ts`, `fx.ts`, `sound.ts`, `lines.ts`, and `seam.ts`, tested against a
  fake `Arcade`.

Keys: arrows, 1 to 9, Shift with a number or N for notes, Backspace, Z undo,
Y redo, H hint, Escape.

## Checks

    npm test                the proofs, the rules, the touch, the seam, layout, colours
    npm run accept          the arcade check's 12 rules, then tools/layout.ts
    node tools/bank.ts      makes the bank again (about seven minutes)
    node tools/career.ts    the schedule of what is new

Commands: [`../README.md`](../README.md#commands).
