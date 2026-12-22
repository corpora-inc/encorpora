# Flipfinch

Flip-to-capture on a garden lattice. Put a finch down so that a line of the
other side's birds is caught between two of yours, and one after another they
hop, turn over and come down in your feather. Most birds at the end wins. The
first lattice is four by four, and a match on it is about a minute.

Yours is pale, has a tuft and a spotted breast, and looks right. Theirs is
dark, wears a mask, has a long tail and looks left. So they are told apart with
no color. Where you may land, a small finch of yours waits in a ring; touch
one, and a line runs to everyone who would turn.

**What is ours.** *Nests*: a bird in a nest never turns, whoever it belongs to,
and a line may still run through it. *Lattices with gaps*, where a line ends.
A side with nowhere to land is passed over; the child never presses "pass".

- **Eight birds** (`src/core/rivals.ts`), each with its own taste, not only its
  own strength: Pud the duckling lands where nobody is; Crumb the sparrow grabs
  as many as it can; Wicket the wagtail runs for corners by any road; Rosehip
  the robin likes many places to go; Bossun the magpie keeps what cannot be
  taken; Tansy the hen takes few and waits; Quill the heron looks far; Soot the
  raven farthest.
- **Eleven gardens** (`src/core/board.ts`), from the Windowsill (4 x 4) to the
  Great Lattice (8 x 8). A seed turns each one round and sets the first four
  birds. The Wild Garden is made from its seed, the same from both ends.
- **The tour** (`src/core/tour.ts`): 48 stops, a bird in a garden each. Three
  are open at a time; Play leads to the first not won, and to another after a
  loss. After the last there is always another wild garden.
- **Twenty feathers** (`src/core/feats.ts`), found by doing something: turning
  birds three ways at once, keeping a nest, coming from behind. Many come in a
  match that is lost. Found five times, a feather is gold.
- **Help**: a hint and taking back are free, any number of times. A match won
  without either has its own mark. The hint looks further than any of the birds
  and shows one place; it never shows a move it knows to lose while there is
  another.
- **Looks**: nine finches, eight lattices, eight gardens. All are earned by
  play; points buy one sooner, and a basket (a problem solved) gives the next.

## How it plays

| File | Holds |
|---|---|
| `src/core/` | Rules, birds, tour, feathers. No screen, sound or clock. |
| `src/game/flock.ts` | The birds as seen, a moment behind the rules. |
| `src/game/birds.ts`, `scene.ts`, `marks.ts` | Every drawing. |
| `src/game/seam.ts`, `src/save.ts` | What a match does to the save. |
| [`parts/music/scores/flipfinch.ts`](../../parts/music/scores/flipfinch.ts), `src/game/sound.ts` | The score, and what play says to it. |
| `src/game/app.ts` | The screens, and the parts wired together. |

It stands on `turns` (the match), `search` (the birds and the hint) and `grid`
(the board on any screen). Where eight across leaves less than a finger's width
a cell, a touch shows the place and a second one lands. A lattice taller than
wide lies down in a wide frame. Keys: arrows and Enter, `H` for a hint, `U` to
take back.

**The score** is a Persian dance in six: Mahur, in its own cents, over a drone,
163.4 Hz. When the other birds are well ahead the garden turns to Delkash, with
the fifth for its home and Shur's narrow second, and comes home when it is
level. A bird turning is a whistled note; a line of them climbs the scale.

## The strengths, measured

`node tools/ladder.ts 40`: wins in a hundred for four simulated children, half
begun by each side, 40 matches: *mindless (taps whatever is lit) / careless /
middle / careful*. The rest are lost or shared.

| Bird | Windowsill | Cradle | Courtyard | Four Nests |
|---|---|---|---|---|
| Pud | 68 / 80 / 85 / 93 | 53 / 73 / 93 / 95 | 73 / 83 / 95 / 100 | 73 / 75 / 88 / 88 |
| Crumb | 30 / 53 / 75 / 78 | 18 / 43 / 70 / 73 | 18 / 53 / 93 / 100 | 35 / 33 / 65 / 65 |
| Wicket | 15 / 30 / 50 / 63 | 5 / 28 / 58 / 65 | 13 / 13 / 75 / 100 | 20 / 33 / 63 / 80 |
| Rosehip | 10 / 20 / 38 / 45 | 8 / 15 / 28 / 45 | 5 / 5 / 48 / 85 | 15 / 18 / 25 / 43 |
| Bossun | 10 / 23 / 50 / 63 | 3 / 10 / 13 / 23 | 0 / 0 / 13 / 50 | 8 / 23 / 33 / 50 |
| Tansy | 5 / 18 / 30 / 38 | 10 / 5 / 15 / 18 | 0 / 5 / 18 / 68 | 13 / 23 / 28 / 45 |
| Quill | 5 / 15 / 35 / 43 | 0 / 3 / 8 / 13 | 0 / 0 / 8 / 18 | 0 / 13 / 10 / 13 |
| Soot | 3 / 8 / 25 / 33 | 3 / 3 / 5 / 15 | 0 / 0 / 5 / 10 | 8 / 15 / 8 / 13 |

A bird that keeps winning eases from the second loss, a step for each, and a
win takes back one step. Eased by five (`ladder.ts 40 5`):

| Bird | Windowsill | Courtyard |
|---|---|---|
| Crumb | 58 / 63 / 93 / 90 | 43 / 48 / 95 / 98 |
| Wicket | 25 / 53 / 83 / 85 | 20 / 35 / 98 / 100 |
| Rosehip | 25 / 33 / 73 / 78 | 38 / 43 / 100 / 100 |
| Bossun | 13 / 35 / 63 / 88 | 10 / 15 / 60 / 98 |
| Tansy | 20 / 33 / 70 / 85 | 10 / 30 / 85 / 98 |
| Quill | 10 / 38 / 60 / 83 | 3 / 15 / 65 / 90 |
| Soot | 10 / 35 / 48 / 55 | 5 / 8 / 53 / 93 |

## What is new, and when

A simulated child who only taps Play, three matches a visit, with no points, no
problems and no help, whose save is stored and loaded between visits. Matches
and stops won are counted but are not called new.

**A careless child, 30 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 2 | 8 | 0 | 3 | 2 | 10 |
| 5 | 3 | 5 | 6 | 13 | 5 | 8 | 6 | 17 |
| 10 | 4 | 7 | 10 | 16 | 8 | 12 | 10 | 13 |
| 20 | 6 | 10 | 19 | 19 | 12 | 17 | 19 | 17 |

The longest wait for something new: 4 sessions.

**A middle child, 100 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 2 | 11 | 0 | 3 | 2 | 13 |
| 5 | 4 | 6 | 9 | 17 | 8 | 8 | 9 | 23 |
| 10 | 5 | 9 | 15 | 17 | 12 | 14 | 15 | 14 |
| 20 | 7 | 11 | 30 | 19 | 14 | 18 | 30 | 12 |
| 50 | 8 | 11 | 48 | 19 | 18 | 24 | 73 | 11 |
| 100 | 8 | 11 | 48 | 20 | 19 | 25 | 147 | 3 |

The longest wait for something new: 28 sessions.

**A careful child, 30 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 3 | 11 | 0 | 3 | 3 | 13 |
| 5 | 4 | 7 | 11 | 16 | 10 | 8 | 11 | 25 |
| 10 | 6 | 11 | 23 | 18 | 15 | 16 | 23 | 21 |
| 20 | 8 | 11 | 37 | 19 | 16 | 18 | 37 | 6 |

The longest wait for something new: 5 sessions.

Twenty-four such careers (eight of each child, fifty visits) had something new
in each of the first ten visits and never ten in a row without. After the
fiftieth, new things are few: the wild gardens go on, and they are what there is.
