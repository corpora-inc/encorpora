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
- **Mistakes close together** cost more: the second counts for two and the third
  for three, until three good strokes have gone by. After two, a line that can be
  worked out lights by itself. So a child who slips now and then loses little,
  and swiping every row without a look at a number does clearly worse than
  thinking (below).
- **Fireflies**: three watch. When a pond has cost too much one drops off to
  sleep; the last never does. What a pond allows is `CARE` in `src/core/round.ts`,
  and `CARE_TWO` where two kinds grow, which allows more.
- **The pebble** means "not here". It is shown once, on water the numbers prove.
  It is the child's own note. The game never says one is wrong unless the hint is
  asked.
- **A number touched** lights its line, and plants nothing.
- **A finished line** is struck through, and the water left in it goes still.
- **The hint** has three steps. First it lights the line to think about, and that
  is free. Asked again it shows the square, and a hand points there; that counts.
  Asked a third time it points again: it never plants, so the button pressed for
  ever fills no pond. (Open water it has shown goes still.) It is always about the board as it is now, and it follows from the
  pads and the still water alone. "All by yourself" is said only when nothing was
  asked, nothing was lit and nothing was there at the start.
- **A gentle start**: after a pond that went hard, the next begins with some of
  what logic proves already planted. A good one takes one step of that back.
- **Put down and picked up**: every stroke is kept. The last four ponds left half
  done wait, and Play goes to the newest first. The menu has "Someone else" for a
  child who is tired of this one: a stranger no larger comes, and this one waits
  where it was, in the Book or among the strangers. Play does not go back to it.

Keys: arrows move, Space or Enter plants, X puts a pebble, C plants the second
kind, H is the hint.

On a phone the squares of an eight or a ten are smaller than a finger. There the
first touch only looks, and shows the square large beside itself, never over a
number. The second lays a stroke out, counting its squares where no hand is, and
plants it where the finger lifts: a square too far can be drawn back first. A
mouse plants at once.

## Two kinds of pad

From about the tenth visit some ponds are planted with two kinds, and the numbers
say which: one of the second kind stands on a blossom. Two runs of one kind have
water between them; two of different kinds may touch, and that is the new thing to
think about. In the first such pond the hand shows one run at a time, and the tool
it needs beckons. Plant the wrong kind and it goes under, and the right one comes
up. Twelve creatures are drawn for this, and one stranger in five is of two kinds.

## Friends together

Meet all of a kind and they gather: frogs that sing one after another, ducks that
follow the finger, turtles in a tower, crabs that dance sideways, moths round a
light, a shoal, a ring, a parade, and the whole pond opening and shutting like a
flower. Fourteen gatherings, nine ways to be together. A touch makes the nearest
leap with its own note, and the rest answer. Those not met yet stand there as
shapes, so a child can see who is still to come (`src/game/gather.ts`).

## The proof

`src/core/logic.ts` reads one line at a time and says only what every arrangement
of its runs agrees on. A puzzle it finishes has one answer and needs no guess.
The tests hold all 52 drawn creatures to it, in one color and in two, and count
their answers a second way with a search that shares nothing with it. The two are
also held against each other on 600 small boards made by chance.

**Strangers** (`src/core/wild.ts`) are made from a seed, in three sizes, and held
to the same proof as they are made: 200 of each size in the tests. A seed is the
same creature for ever, because saves hold it. Those of two kinds are held to it
with the kinds told apart: 120 of each size. The last fourteen met have a page in
the book.

## What is new, and when

Two ponds a visit, tapping only Play, with no points and no problems
(`node tools/career.ts --table`; `src/career.test.ts` holds it):

| Session | creature | stranger | gathering | pond | pad | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 4 | 0 | 0 | 1 | 2 | 5 |
| 5 | 10 | 2 | 0 | 2 | 3 | 8 |
| 10 | 18 | 4 | 0 | 3 | 4 | 10 |
| 20 | 35 | 7 | 2 | 4 | 6 | 22 |
| 50 | 49 | 53 | 8 | 6 | 9 | 25 |
| 100 | 52 | 150 | 14 | 6 | 9 | 9 |

The longest wait for something new: 7 sessions.

Strangers go on for ever, and are counted here but not as news. The wait never
reaches ten visits up to the hundredth, by test. After the sixty-sixth visit what
is new is a gathering of strangers every eight visits or so.

Thirty visits of simulated children (`src/core/players.ts`). They look along the
lines, do not always see what is there, sometimes plant on a hunch, and ask the
hint after looking in vain. "Mindless" plants anywhere; "swiper" swipes each row
from the left, and again from where it sank, which is the best a thumb can do. They are made up, and
say nothing of real children.

| Child, 30 visits | 3 fireflies | 2 | 1 | Gentlest start | Creatures | Ponds | Pads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 47% | 29% | 24% | 4 of 4 | 45 | 5 | 7 |
| middling | 85% | 13% | 2% | 1 of 4 | 45 | 5 | 7 |
| careful | 100% | 0% | 0% | 0 of 4 | 45 | 5 | 7 |
| mindless | 13% | 10% | 77% | 4 of 4 | 45 | 5 | 6 |
| swiper | 19% | 10% | 71% | 3 of 4 | 45 | 5 | 6 |

The children every game is asked with (`arcade/parts/children`), at each size: mean
fireflies over 60 ponds. `src/core/children.test.ts` holds the careful child a whole
firefly above the best of the mindless, and the careless one above them all.

| Pond | Best with no thought | Every hint taken | Careless | Careful |
| --- | --- | --- | --- | --- |
| 5 by 5 | 1.97 | 1 | 2.27 | 3 |
| 8 by 8 | 1.08 | 1 | 1.7 | 3 |
| 10 by 10 | 1.2 | 1 | 1.57 | 3 |
| 5 by 5, two kinds | 1.02 | 1 | 1.78 | 3 |
| 8 by 8, two kinds | 1 | 1 | 1.73 | 3 |
| 10 by 10, two kinds | 1 | 1 | 1.75 | 3 |

## Files

| File | Holds |
|---|---|
| `src/core/logic.ts` | The prover, the next step, and the second count. |
| `src/core/pictures.ts`, `src/core/wild.ts` | The drawn creatures, and those made from a seed. |
| `src/core/round.ts` | A pond being planted: slips, pebbles, hints, a gentle start, put down and picked up. |
| `src/core/ponds.ts`, `src/save.ts`, `src/wardrobe.ts` | The places, what is kept and where Play goes, the pads. |
| `src/game/seam.ts` | What a pond gives. |
| `src/game/gather.ts` | Friends together: who, when, and how they move. |
| `src/game/table.ts` | The board and the room for its numbers. |
| `src/game/art.ts`, `src/style.css` | The look. |
| `src/game/sound.ts` | What the hand plays in the score, [Counted Water](../../parts/music/scores/pixelpond.ts). |
| `src/game/app.ts` | The screens, and the parts wired together. |
| `src/full.ts` | A save with every field in use, for the tests and the tools. |
| `tools/` | Every screen at every size, each at its worst; the visits; the full save for the check's `reload`. |

The score: the scale of Kalyan in its shruti from 137.6 Hz, never retuned, in bars
of eleven (3+3+3+2) at 62, china bowls with water in them. Its signature is a bowl
one step higher for each pad of a run.
