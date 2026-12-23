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
  answer the press at once, and one turn that waits brings the next cell a little sooner.
  One swipe is one turn, however slow, long or slanted, and so is a short
  flick; a finger that stays
  down and goes round a corner has turned again. A held key turns once.
- **A bump is not the end.** It costs three pieces of tail and a moment of
  stars. The wyrm then faces a way on by itself, and for a step its own body is
  no wall. What the card counts is the longest it has been, so a bump takes
  nothing back.
- **Wishes.** Ten guests come over the first eighty runs, each with a shape:
  a horseshoe, a hook, stairs, a bowl, a ring, a fold, a fence, wide steps, a
  snail bun, a big hoop. A wish is asked only when the wyrm is long enough to
  draw all of it; if a bump makes it too short the guest goes, and comes again.
  The picture has a dot for each cell, and it and the wyrm's own body turn
  orange as far as it is drawn. A shape counts turned, mirrored and from either
  end; its size is its own. A guest whose shape is not begun lets another wish;
  guests not met take turns, run by run.
- **How to draw one.** For a guest never met, a pale path lies on the soup with
  an arrow at each turn, and the pad for the next turn is lit. The path is laid
  only where all of it is clear, so to follow it is never a bump. For the very
  first wish a hand is on the pad too, and the wyrm waits at each turn, a few
  seconds and three times a run at most. Go another way and nothing is lost: a
  new path is laid from there.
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
| Stepping Stones | 2 runs and 14 dumplings | five stones |
| Hopping Pot | 5 and 35 | a second dumpling that hops, and holds still when the wyrm is near |
| Two in a Bowl | 9 and 63 | a friend who goes underneath, hurts nobody and leaves buns |
| Moonlit Broth | 14 and 98 | the wyrm glows; each dumpling has a glint |
| Whirl Ponds | 21 and 147 | in at one whirl, out at the other |
| Slow River | 30 and 210 | dumplings drift |
| Garden Wall | 42 and 294 | the edge is a wall |

A careless child eats 16 dumplings a run, so for any child who steers the runs
are what counts. One who never presses has two to four gardens after twenty visits.

Play leads to a garden never seen, then round all that are open.

Twelve noodles, nine toppings and nine bowls are earned by dumplings, runs,
wishes and guests; none changes how the wyrm goes. Points can bring one sooner.
Play is on their page too, to go straight off in what was just put on.

## Simulated children

`src/core/child.ts` plays the game's own rules. 25 runs in each of the eight
gardens at the slowest pace:

| Child | Longest, mean (by garden) | Dumplings | Bumps | Wishes | Longest with peppers |
|---|---|---|---|---|---|
| never presses | 4.4 (4 to 6) | 1 | 2.2 | 0 | 4.3 |
| presses anything | 5.7 (4 to 10) | 3 | 6.7 | 0.2 | 4.8 |
| careless | 12.4 (9 to 18) | 16 | 5.9 | 1.2 | 8.9 |
| middling | 24.5 (18 to 39) | 33 | 7.0 | 2.5 | 13.8 |
| careful | 53.9 (45 to 77) | 46 | 2.1 | 4.3 | 32.8 |

These children draw a wish by the path from where they are, some strokes
wrong, and do not know whether the wyrm is long enough. Held keys, keys in
turn, stairs and going along every row all stay below the careless child in
every garden (`thinkingPays`); the nearest is 12.5 to 24.4, in Hopping Pot. One
who only follows the path for new guests, and thinks of nothing else, stays far
below the careful child (`hintDoesNotPlay`): 5.5 to 51.2 in Broth Garden.

A career of three runs a visit, tapping only Play, with no points and no
problems (`node tools/career.ts --table`), the middling child:

| Visit | Gardens | Guests | Peppers | Looks | New since the mark before |
|---|---|---|---|---|---|
| 1 | 2 | 1 | | 5 | 4 |
| 5 | 5 | 4 | yes | 11 | 13 |
| 10 | 7 | 6 | yes | 16 | 9 |
| 20 | 8 | 8 | yes | 19 | 6 |
| 50 | 8 | 10 | yes | 26 | 9 |
| 100 | 8 | 10 | yes | 29 | 3 |

Something is new in each of the first ten visits for all three children. The
longest wait before the fiftieth is 8 visits (careless 8, middling 5, careful 8).
After it there are three more, all looks, and one wait of 23 visits.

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
| `src/core/guide.ts` | The path for a guest never met. |
| `src/core/gardens.ts`, `src/core/child.ts` | The gardens; simulated children, and the pilot. |
| `src/save.ts`, `src/wardrobe.ts`, `src/game/seam.ts` | What is kept, the looks, what a run earns. |
| `src/game/view.ts` | Where things go in any frame; the body as one smooth line. |
| `src/game/input.ts` | Swipes, pads and taps as turns. |
| `src/game/art.ts`, `src/game/app.ts`, `src/style.css` | What is seen. |

`src/core/run.test.ts` proves, over every garden and many seeds, that no
dumpling lands on the wyrm, that every turn kept is made in order, that there
is a way on from every bump, that no wish stands which the wyrm is too short
for, and that a child who follows the path from the moment a wish is asked is
given it and never bumps.
