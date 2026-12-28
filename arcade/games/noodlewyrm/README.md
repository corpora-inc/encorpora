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
- **Wishes.** Ten guests come over the first eighty runs, the first in the very
  first one, once the child has turned three times and the wyrm is long enough:
  a little hat, stairs, a wave, a fence, a ring, a fold, lightning, wide steps,
  a snail bun, a big hoop. A wish is asked only when the wyrm can draw all of
  it; if a bump makes it too short the guest goes, and comes again. The picture
  has a dot for each cell, and it and the body turn orange as far as it is
  drawn. A shape counts turned, mirrored, from either end, and a size larger.
  Most of one along its path, and then another way: "Nearly!", and a ring where
  it turned off. Nobody hears that who was not drawing.
- **It is drawn on purpose.** The first shape is not one that going for
  dumplings makes: children who never try get it in 6 (careless) and 12
  (middling) of 400 runs. A horseshoe came by itself in nearly every one.
- **How to draw one.** Until a guest's shape has been drawn three times, a pale
  path lies on the soup with an arrow at each turn, and the pad for the next
  turn is lit. The path is in one piece, never cut by the edge, and clear, so
  to follow it is never a bump. A turn late or another way does not throw it
  away: it slides along, goes on a size larger where it can, or lies there to be
  taken up again. For the very first wish a hand is on the pad too.
- **The path is an offer.** The wyrm waits a moment at a turn of it. Two waits
  that nobody used and it waits no more in that run, and fewer times in the
  next, until a shape is drawn (`src/core/patience.ts`).
- **Slow is not unwilling, nor is the wrong pad.** A child who tries presses when
  a pad is lit, right or wrong, soon or late, and little else while a path lies
  there. For such a child the wyrm waits as long as they take and a little
  longer, up to six seconds, and it is remembered. While it waits, the first
  press of another pad only makes it shake its head; the second is obeyed. What
  is waited over eighteen seconds is the run's own time, so that a run still
  fits two minutes.
- **A guest is patient, and then content.** Whoever goes along a new guest's path
  in two runs, one after another, and does not finish it, is thanked for seven
  tenths of it, and the shape's name is not said. Never a child who was not trying,
  and never once that guest has been met: a child who ignores the
  paths is given nothing but a whole shape, drawn by chance now and then.
- **Thanks.** The guest's picture draws the shape once more, and the guest comes
  through the soup, under all that lies in it and with no stone on its face, each in its own manner, and leaves something: Stilt drops a
  row of buns, Honka calls the dumplings to the wyrm, Mossback lets it go over
  itself for a while, Slo holds the lanterns still.
- **Many forms.** Fourteen ways to eat a dumpling and twelve to bump
  (`src/game/moods.ts`), none again before eight others. Every fourth dumpling
  is gold and feeds for two. The cards have over forty titles.
- **Pace.** The first step takes 0.43 s, and gets a little quicker with each
  dumpling. A long run with few bumps for what was eaten makes the next one start quicker, many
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
| Ring Pot | 98 and 686 | no soup in the middle |
| Clover Plate | 164 and 1,148 | four notches in the sides |
| Round Dish | 212 and 1,484 | no corners |
| Twin Ponds | 266 and 1,862 | two halves, two ways between, and the friend |

From 130 runs guests come in twos: one wish, and at once another.

A careless child eats 16 dumplings a run, so for any child who steers the runs
are what counts. One who never presses has two to four gardens after twenty visits.

Play leads to a garden never seen, then round all that are open.

Twelve noodles, nine toppings and nine bowls are earned by dumplings, runs,
wishes and guests; none changes how the wyrm goes. Points can bring one sooner.
Play is on their page too, to go straight off in what was just put on.

## Simulated children

`src/core/child.ts` plays the game's own rules. 25 runs in each of the twelve
gardens at the slowest pace:

| Child | Longest, mean (by garden) | Dumplings | Bumps | Wishes | Longest with peppers |
|---|---|---|---|---|---|
| never presses | 4.7 (4 to 7) | 2 | 1.5 | 0 | 4.6 |
| presses anything | 5.3 (4 to 9) | 3 | 8.1 | 0 | 4.2 |
| careless | 12.2 (9 to 18) | 16 | 6.6 | 0.1 | 8.6 |
| middling | 26.3 (21 to 45) | 33 | 7.8 | 0.7 | 13.0 |
| careful | 62.6 (50 to 86) | 48 | 2.2 | 1.7 | 36.2 |

These children draw a wish by the path from where they are, some strokes
wrong, and do not know whether the wyrm is long enough. Held keys, keys in
turn, stairs and going along every row all stay below the careless child in
every garden (`thinkingPays`). One who only follows the path for new guests, and
thinks of nothing else, stays far below the careful child (`hintDoesNotPlay`).

A new guest's path, over fifteen visits (`src/core/patience.test.ts`): children
who take none of the paths, half of them, or all. A turn that is due is pressed
in time 6, 8 and 97 times in 10, 10 and 100.

| Child | Paths taken | Seconds waited a run, first visit | After it | Finished, of those taken | Guests by visit 10 |
|---|---|---|---|---|---|
| careless | none | 2.8 | 0.4 | | 1.4 |
| careless | half | 1.4 | 0.8 | 60% | 5.9 |
| careless | all | 1.3 | 0.6 | 79% | 6 |
| middling | none | 0.7 | 0.0 | | 2.5 |
| middling | all | 0.5 | 0.2 | 92% | 6 |
| careful | all | 0.1 | 0.0 | 98% | 6 |

With a hand that varies from press to press, in ten visits, taking every path:

| Seconds to press | Wrong pads in 10 | First wish by run 3 | Guests by visit 10 |
|---|---|---|---|
| 1.8, 2.4, 3 or 4 | 0 | all | 6 |
| 1 | 4 | 12 of 12 | 5.8 |
| 1 | 6 | 11 of 12 | 5.2 |
| 2.4 | 4 | 12 of 12 | 5.1 |
 The looks for wishes cost 2, 10, 30 and 45.

A career of three runs a visit, tapping only Play, with no points and no
problems (`node tools/career.ts --table`), the middling child:

| Visit | Gardens | Guests | Peppers | Looks | New since the mark before |
|---|---|---|---|---|---|
| 1 | 2 | 1 | | 6 | 5 |
| 5 | 5 | 4 | yes | 11 | 12 |
| 10 | 7 | 6 | yes | 17 | 10 |
| 20 | 8 | 8 | yes | 20 | 6 |
| 50 | 9 | 10 | yes, and guests in twos | 26 | 10 |
| 100 | 12 | 10 | the same | 29 | 6 |

These children take half of the paths shown. Something is new in each of the first ten visits for all three children. The
longest wait before the fiftieth is 5 visits, and 11 after it.

## Its sound

*Slow Soup* ([`parts/music/scores/noodlewyrm.ts`](../../parts/music/scores/noodlewyrm.ts)):
bowls, a ladle and a long gut string, stirred in three, three and two. The
band fills as the wyrm grows. A dumpling is a slurp, higher the longer the
wyrm, and now and then a hiccup, a puff or a hum after it; each way to turn has
its own note. Open soup, soup
among stones and clay, and soup that flows each sound their own way, and so do
Mossback's ride and Slo's still soup. Each guest has a flourish, on the beat and in
a chord of its own. A lid knocks once when something new to bump into is close ahead. The music is calm before a problem.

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
| `src/game/moods.ts` | The ways to eat, to bump and to cross the soup. |
| `tools/stills.ts` | Stills of all of those, to look at. |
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
