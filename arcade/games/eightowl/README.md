# Eightowl

Cards with the owls. Match the top card by its picture or its number; an eight
is an owl, goes on anything, and opens its eyes in the suit you name; take a
card when nothing fits; first with an empty wing wins. One to three owls play
against the child. A round is one or two minutes.

The kind of play is the old shedding game known as crazy eights. The deck, the
owls, the places and what the cards do here are our own.

## The deck

Four suits, moon, acorn, feather and mushroom, numbers 1 to 9: 36 cards. The
four marks differ in outline before they differ in color. The number is a
numeral and as many marks to count, with the numeral and one mark at the top,
where they still show when another card lies over it. The suit to match has a
sign of its own beside the pile, always, because an owl may have changed it.

At some places five of the numbers do something, drawn on a gold disc on the
card and listed under the place's name while you play:

| Number | | What it does |
|---|---|---|
| 5 | nap | the next player dozes through a turn |
| 2 | gift | the next player takes two, and then has their turn |
| 7 | wind | play goes round the other way (three or four at the table) |
| 1 | echo | go again |
| 9 | flock | every other card of its suit in your hand flies off with it |

Each comes by itself first, and is shown before the first move with it.

## The hand

Tap a card, or drag or flick it to the table. What can be laid stands up, has a
bright edge and is not in shade; when nothing can, the stock bobs instead. A
card tapped a moment early is laid when the turn comes. The second tap of a
double tap lays nothing. An eight opens the four suits, each with a small mark
for every card of it you hold; a tap beside them takes the eight back. Keys:
left and right along the hand, up for the stock, Enter, Escape, H for the eye.

The eye shows one good card, free, as often as wanted. A child who only waits
sees everything that fits give a hop; the best is not pointed out unless asked
(in the first lesson the wing tip points).

## The owls

An owl chooses by a few reasons (`src/core/mind.ts`) and two dials: how often it
notices a card that fits (else it takes one, as a child does who misses it) and
how well it weighs what it sees. It is given its own hand, the pile, and how
many cards the others hold. It is never given their cards; a test swaps them
and the owl does the same. All its chance is from the round's seed. After a
second loss running at a place, its owls quietly notice less (`parts/turns`).

How often each simulated child wins (`node tools/owls.ts`, 1,000 rounds each;
all of them are shown what fits, as a real one is). `mindless` lays any card that is
up. With four at the table an even share is 25%.

| Place | Players | mindless | careless | middling | careful | careful, eased 4 | Turns each |
|---|---|---|---|---|---|---|---|
| The Stump | 2 | 86% | 87% | 89% | 89% | 97% | 14.6 |
| The Hedge | 2 | 79% | 83% | 85% | 86% | 99% | 14.0 |
| The Well | 2 | 72% | 74% | 78% | 83% | 98% | 17.9 |
| The Jetty | 3 | 62% | 65% | 66% | 70% | 90% | 12.0 |
| The Meadow | 2 | 62% | 66% | 70% | 73% | 93% | 12.3 |
| The Forge | 3 | 56% | 57% | 62% | 67% | 92% | 14.4 |
| The Loft | 2 | 51% | 54% | 60% | 65% | 84% | 9.4 |
| The Hives | 4 | 46% | 49% | 52% | 55% | 81% | 10.4 |
| The Cave | 3 | 39% | 44% | 47% | 50% | 73% | 9.9 |
| The Snowfield | 3 | 41% | 44% | 48% | 50% | 78% | 9.1 |
| The Bandstand | 4 | 31% | 35% | 39% | 39% | 57% | 6.7 |
| The Bell Tower | 4 | 24% | 28% | 32% | 33% | 48% | 7.2 |

Luck is a large part of this kind of game, and that is part of why children like
it: care is worth between 3 and 14 points in a hundred, most at the Loft.

## What is new, and when

Every round is a step along the path to the next place, and a win is two; the
card after a round shows the path move, won or lost. The first rounds at a
place are as it was built; after that its owner is at home and owls the child
has met come to visit, with cards the child knows. Each owl gives three
keepsakes (at the first, third and sixth win with it there). Card backs come
with wins, lights over the table with rounds. A right answer at a nest gives
the next look.

A child who only taps Play, three rounds a session, with no points and no
problems (`node tools/career.ts --table`; held by `src/game/seam.test.ts`):

**careless**: 59% of rounds won; the longest run without a win 8

| Session | place | keepsake | look | New since |
| --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 3 | 4 |
| 5 | 6 | 7 | 5 | 11 |
| 10 | 8 | 14 | 7 | 11 |
| 20 | 11 | 26 | 11 | 19 |
| 50 | 12 | 36 | 17 | 17 |
| 100 | 12 | 36 | 18 | 1 |

**middling**: 61%; the longest run without a win 5

| Session | place | keepsake | look | New since |
| --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 3 | 4 |
| 5 | 6 | 7 | 5 | 11 |
| 10 | 8 | 13 | 7 | 10 |
| 20 | 12 | 26 | 11 | 21 |
| 50 | 12 | 36 | 18 | 17 |
| 100 | 12 | 36 | 18 | 0 |

**careful**: 62%; the longest run without a win 6

| Session | place | keepsake | look | New since |
| --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 3 | 4 |
| 5 | 6 | 7 | 5 | 11 |
| 10 | 8 | 18 | 7 | 15 |
| 20 | 12 | 29 | 11 | 19 |
| 50 | 12 | 36 | 18 | 14 |
| 100 | 12 | 36 | 18 | 0 |

After the fiftieth session only the tables differ: who comes, and with which cards.

## What is kept

After every move the round itself: closed, or out of time, it is there next
time, card for card, with the same replies to come. A win is stored as the last
card goes down, before anything is shown. New things wait in the save until a
card has shown them.

## The sound

*Round the Rafters* (`src/music.ts`): owls passing one tune about, a note each.
Ptolemy's even diatonic on 161.3 Hz, a bar of ten as 3 2 3 2, and a hollow pipe
for each player at the table. A child's card is a plucked string, higher for a
higher number; an owl's is a roof beam on the same ladder. The signature is the
card owl waking: hoo, hoo-hoo.

## Files

| File | Holds |
|---|---|
| `src/deck/` | Cards, a deal, a stock made again. Nothing of this game. |
| `src/card-table/` | Cards that glide, turn over, are picked up and let go; a hand laid out so each can be touched. Nothing of this game. |
| `src/core/` | The rules, the minds, the places, a round as a `Match`. |
| `src/game/table.ts` | The table in play: what is drawn and what is touched. |
| `src/game/cards.ts`, `owls.ts`, `scenes.ts` | The drawing. |
| `src/game/app.ts`, `seam.ts` | The screens; what a round does to the save. |
| `tools/` | The owls measured, the career, every screen at every size. |
