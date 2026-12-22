# Pixelpond

Picture logic in a pond at night. The numbers beside each row and column say how
many squares in a run are planted. Plant the lily pads where the numbers prove
they go; when the last one is down, the picture opens its eyes and swims away.

There is no clock in the game and nothing to lose. Every pond has one answer,
and logic alone reaches it: nobody ever has to guess.

## The first ten seconds

One tap leaves the title. The first pond is three by three, with one line that
is all pads. That line and its number are lit, pads appear along it counting 1,
2, 3, and a hand goes with them. There is nothing to read and no tool to choose.
A wrong square first only shows open water, and the hand shows the next line.
The second pond is shown the same way; the tools come with the third.

## Playing

- **Plant** a square, or a whole run in one stroke. A stroke keeps to its line:
  a finger that strays plants nothing beside it. Each pad of a run rings one
  bowl higher.
- **A mistake** goes under with a few bubbles, and open water shows there. That
  ends the stroke, so one long swipe is one mistake at most. It costs a little
  of the fireflies' trust and nothing else.
- **Fireflies**: three watch. A few slips, or squares left to the hint, and one
  goes to sleep; the last never does. What a pond allows is `CARE` in
  `src/core/round.ts`.
- **The pebble** means "not here". It is the child's own note. The game never
  says one is wrong unless the hint is asked, and then it lifts it first.
- **A finished line** is struck through, and the water left in it goes still.
- **The hint** lights the line to look at and the next square logic can prove.
  Asked again, it does it.
- **A gentle start**: after a pond that went hard, the next begins with some of
  what logic proves already planted. A good one takes one step of that back.
- **Put down and picked up**: every stroke is kept. The last four ponds left half
  done wait, and Play goes to the newest first. The menu has "Someone else" for a
  child who is tired of this one: a stranger no larger, while this one waits.

Keys: arrows move, Space or Enter plants, X puts a pebble, H is the hint.

On a phone the squares of an eight or a ten are smaller than a finger. There the
first touch only looks, and shows the square large, clear of the hand; the second
plants, and can go on into a stroke (`arcade/parts/grid`). A mouse plants at once.

## The proof

`src/core/logic.ts` reads one line at a time and says only what every arrangement
of its runs agrees on. A puzzle it finishes has one answer and needs no guess.
The tests hold all 40 drawn creatures to it, and count their answers a second way
with a search that shares nothing with it.

**Strangers** (`src/core/wild.ts`) are made from a seed, in three sizes, and held
to the same proof as they are made: 200 of each size in the tests. A seed is the
same creature for ever, because saves hold it. The last fourteen met have a page in
the book.

## What is new, and when

Two ponds a visit, tapping only Play, with no points and no problems
(`node tools/career.ts --table`; `src/career.test.ts` holds it):

| Session | creature | stranger | pond | pad | New since |
| --- | --- | --- | --- | --- | --- |
| 1 | 4 | 0 | 1 | 2 | 5 |
| 5 | 10 | 2 | 2 | 3 | 8 |
| 10 | 18 | 4 | 3 | 4 | 10 |
| 20 | 34 | 8 | 4 | 6 | 19 |
| 50 | 40 | 62 | 6 | 9 | 11 |
| 100 | 40 | 162 | 6 | 9 | 0 |

The longest wait for something new: 52 sessions.

Strangers go on for ever and are not counted as news: after the fiftieth visit
they are what is left to find.

Thirty visits of simulated children (`src/core/players.ts`). They look along the
lines, do not always see what is there, sometimes plant on a hunch, and ask the
hint after looking in vain. "Mindless" plants anywhere. They are made up, and
say nothing of real children.

| Child, 30 visits | 3 fireflies | 2 | 1 | Gentlest start | Creatures | Ponds | Pads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 40% | 48% | 11% | 2 of 4 | 40 | 5 | 7 |
| middling | 94% | 6% | 0% | 0 of 4 | 40 | 5 | 7 |
| careful | 100% | 0% | 0% | 0 of 4 | 40 | 5 | 7 |
| mindless | 8% | 23% | 69% | 4 of 4 | 40 | 5 | 6 |

## Files

| File | Holds |
|---|---|
| `src/core/logic.ts` | The prover, the next step, and the second count. |
| `src/core/pictures.ts`, `src/core/wild.ts` | The drawn creatures, and those made from a seed. |
| `src/core/round.ts` | A pond being planted: slips, pebbles, hints, a gentle start, put down and picked up. |
| `src/core/ponds.ts`, `src/save.ts`, `src/wardrobe.ts` | The places, what is kept and where Play goes, the pads. |
| `src/game/seam.ts` | What a pond gives. |
| `src/game/table.ts` | The board and the room for its numbers. |
| `src/game/art.ts`, `src/style.css` | The look. |
| `src/music.ts`, `src/game/sound.ts` | The score, Counted Water, and what the hand plays in it. |
| `src/game/app.ts` | The screens, and the parts wired together. |
| `tools/` | Every screen at every size; the visits. |

The score: Ptolemy's even diatonic from 161.8 Hz, never retuned, in bars of ten
(3+2+3+2) at 64, china bowls with water in them. Its signature is a bowl one step
higher for each pad of a run.
