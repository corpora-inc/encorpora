# Noodlewyrm

Steer a noodle wyrm round a bowl of soup. It eats dumplings and grows; and
with a body that long it can draw: a guest at the rim wishes for a shape, and
the wyrm makes it by going that way.

Swipe, press one of four big pads, tap beside the wyrm, or use the arrows or
WASD. A run ends by itself, gently, when eight lanterns on the rim are lit and
the soup rises. The card shows how long the wyrm grew.

## How it plays

- **One press, one turn.** Two quick ones are both kept and made in order, up
  to three; none is ever into its own neck. The eyes, the head and a note
  answer the press at once, and a turn that waits brings the next cell sooner.
  One swipe is one turn, however slow, long or slanted; a finger that stays
  down and goes round a corner has turned again. A held key turns once.
- **A bump is not the end.** It costs three pieces of tail and a moment of
  stars. The wyrm then faces a way on by itself, and for a step its own body is
  no wall. What the card counts is the longest it has been, so a bump takes
  nothing back.
- **Wishes.** Ten guests come over the first eighty runs, each with a shape:
  a long pull, a hook, stairs, a bowl, a ring, a fold, a fence, wide steps, a
  snail bun, a big hoop. The shape's picture, and the wyrm's own body, turn
  orange as far as it is drawn; for a guest never met, once the shape is begun,
  the pad that goes on with it is lit. A shape counts any way round. A guest whose
  shape is not begun lets another wish; guests not met take turns, run by run.
- **Pace.** The first step takes 0.43 s, and gets a little quicker with each
  dumpling. A long run with few bumps makes the next one start quicker, many
  bumps or a short run slower, and it is remembered. Nothing says so.
- **Peppers**, for a child who wants them, from the eighth run: one bump ends
  the run, with a best of its own for each garden.
- **The first lesson.** The first dumpling is straight ahead. For the next a
  hand presses the pad, and small rings lead from the dumpling. Nothing stops
  and nothing can be got wrong. A child who has not turned for a while sees the
  rings again: they say where it is, and leave the way to the child.

| Garden | Opens after | Its own |
|---|---|---|
| Broth Garden | | the edge comes in at the other side |
| Stepping Stones | 2 runs | five stones |
| Hopping Pot | 5 | a second dumpling that hops, and holds still when the wyrm is near |
| Two in a Bowl | 9 | a friend who goes underneath, hurts nobody and leaves buns |
| Moonlit Broth | 14 | the wyrm glows; each dumpling has a glint |
| Whirl Ponds | 21 | in at one whirl, out at the other |
| Slow River | 30 | dumplings drift |
| Garden Wall | 42 | the edge is a wall |

Play leads to a garden never seen, then round all that are open.

Twelve noodles, nine toppings and nine bowls are earned by dumplings, runs,
wishes and guests; none changes how the wyrm goes. Points can bring one sooner.

## Simulated children

`src/core/child.ts` plays the game's own rules. 25 runs in each of the eight
gardens at the slowest pace:

| Child | Longest, mean (by garden) | Dumplings | Bumps | Wishes | Longest with peppers |
|---|---|---|---|---|---|
| never presses | 4.5 (4 to 7) | 1 | 2.2 | 0.1 | 4.4 |
| presses anything | 5.8 (4 to 10) | 4 | 6.8 | 0.3 | 4.8 |
| careless | 13.4 (10 to 19) | 17 | 6.0 | 1.5 | 9.7 |
| middling | 26.1 (19 to 43) | 34 | 7.1 | 2.9 | 14.1 |
| careful | 48.6 (42 to 66) | 42 | 2.5 | 4.2 | 28.6 |

A career of three runs a visit, tapping only Play, with no points and no
problems (`node tools/career.ts --table`), the middling child:

| Visit | Gardens | Guests | Peppers | Looks | New since the mark before |
|---|---|---|---|---|---|
| 1 | 2 | 1 | | 6 | 5 |
| 5 | 5 | 4 | yes | 11 | 12 |
| 10 | 7 | 5 | yes | 15 | 7 |
| 20 | 8 | 8 | yes | 19 | 8 |
| 50 | 8 | 10 | yes | 26 | 9 |
| 100 | 8 | 10 | yes | 29 | 3 |

Something is new in each of the first ten visits for all three children. The
longest wait before the fiftieth is 8 visits (careless 6, careful 8). After it
there are three or four more things, and one wait of 23 visits.

## Its sound

*Slow Soup* ([`parts/music/scores/noodlewyrm.ts`](../../parts/music/scores/noodlewyrm.ts)):
bowls, a ladle and a long gut string, stirred in three, three and two. The
band fills as the wyrm grows. A dumpling is a slurp, higher the longer the
wyrm; each way to turn has its own note. The music is calm before a problem.

## Problems

One, on the card, every third run: lift the lid of a pot. A right answer gives
the next look. A run never asks for one.

## What is kept

Dumplings, runs, each guest's count, the longest in each garden (with peppers
apart), the garden played last, the pace, the looks and what has opened and not
been shown yet. A run is stored at every lantern, at a wish, in the menu and at
a pause, so one left without an ending keeps what it ate.

## Files

| File | Holds |
|---|---|
| `src/core/run.ts` | A run, step by step, the same for the same seed and presses. |
| `src/core/knots.ts` | The shapes: read from the turns along the body. |
| `src/core/gardens.ts`, `src/core/child.ts` | The gardens; simulated children, and the pilot. |
| `src/save.ts`, `src/wardrobe.ts`, `src/game/seam.ts` | What is kept, the looks, what a run earns. |
| `src/game/view.ts` | Where things go in any frame; the body as one smooth line. |
| `src/game/input.ts` | Swipes, pads and taps as turns. |
| `src/game/art.ts`, `src/game/app.ts`, `src/style.css` | What is seen. |

`src/core/run.test.ts` proves, over every garden and many seeds, that no
dumpling lands on the wyrm, that every turn kept is made in order, that there
is a way on from every bump, and that every shape can be drawn.
