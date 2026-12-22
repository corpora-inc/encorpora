# Flipfinch

Flip-to-capture in a pigeon tower, as they build them of mud brick near
Isfahan: a wall of arched niches, each a home for one bird. Put a finch down so
that a line of the other side's birds is caught between two of yours, and one
after another they hop, turn over and come down in your feather. Most birds at
the end wins. The first tower is four by four, and a match on it is about a
minute.

Yours is pale, has a tuft and a spotted breast, and looks right. Theirs are
dark and look left, and each rival brings a kind of its own: Pud's have flat
bills, Wicket's two streaming tails, Quill's a heron's plume. So the sides are
told apart with no color. Where you may land, a small finch of yours waits in a
ring; touch one, and a line runs to everyone who would turn.

**What is ours.** *Nests*: a bird in a nest never turns, whoever it belongs to,
and a line may still run through it. *Niches bricked up*, where a line ends.
*Towers with guests*: more birds at home before the match begins. A side with
nowhere to land is passed over, and a picture on the tower shows it.

- **Eight birds** (`src/core/rivals.ts`), each with its own taste, not only its
  own strength: Pud the duckling takes as few as it can and stays off the
  corners; Crumb the sparrow grabs as many as it can; Wicket the wagtail runs
  for corners by any road; Rosehip the robin likes many places to go; Bossun
  the magpie keeps what cannot be taken; Tansy the hen takes few and waits;
  Quill the heron waits for the places nobody can take back; Soot the raven
  shuts doors until you have nowhere to land.
- **Towers** (`src/core/board.ts`): fifteen on the tour, from the Windowsill
  (4 x 4) to the Great Tower (8 x 8); twelve more past its end, one after
  another; and the New Tower, made from its seed, the same from both ends. A
  seed turns each one round and sets the first birds. On the Windowsill whoever
  begins loses if nobody errs (a test solves it), so there the rival begins,
  the first match of all with them; elsewhere it is even.
- **The tour** (`src/core/tour.ts`): 52 stops, a bird in a tower each. Three
  are open at a time; Play leads to the first not won, and to another after a
  loss. A win leaves up to three eggs: one for winning, one for no help, one
  for winning by a quarter of the tower.
- **Twenty feathers** (`src/core/feats.ts`), found by doing something: turning
  birds three ways at once, keeping a nest, coming from behind. Many come in a
  match that is lost. Found five times, a feather is gold.
- **Help**: taking back is free. A hint teaches and does not play: it shows a
  sound place, the next after the best; two or three in a match, none for the
  last third.
- **Looks**: nine finches, eight towers, eight skies. All are earned by play;
  points buy one sooner, and a basket (a problem solved) gives the next.

(In code a tower is a garden, and its brick a lattice.)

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
a cell, a touch shows the place and a second one lands; a hand shows that, the
first time. A tower taller than wide lies down in a wide frame. Keys: arrows and Enter, `H` for a hint, `U` to
take back.

**The score** is a Persian dance in six: Mahur, in its own cents, over a drone,
163.4 Hz. When the other birds are well ahead the tune turns to Delkash, with
the fifth for its home and Shur's narrow second, and comes home when it is
level. A bird turning is a whistled note; a line of them climbs the scale.

## The strengths, measured

**The first match of all** (Pud on the Windowsill, Pud begins; 300 seeds): a
mindless child, who taps whatever is lit, wins 71 in 100, a careless one 79, a
middle one 95, a careful one 99.

`node tools/ladder.ts 60`: wins in a hundred, *mindless / careless / middle /
careful*, seated as the game seats them. The rest are lost or shared.

| Bird | Windowsill | Cradle | Courtyard | Four Nests |
|---|---|---|---|---|
| Pud | 75 / 83 / 95 / 98 | 58 / 75 / 95 / 88 | 80 / 88 / 100 / 100 | 58 / 73 / 85 / 90 |
| Crumb | 38 / 57 / 97 / 98 | 18 / 45 / 80 / 83 | 28 / 40 / 88 / 100 | 42 / 32 / 60 / 67 |
| Wicket | 22 / 45 / 77 / 90 | 12 / 25 / 65 / 70 | 8 / 15 / 67 / 97 | 23 / 45 / 62 / 77 |
| Rosehip | 20 / 33 / 70 / 78 | 10 / 8 / 35 / 47 | 3 / 7 / 52 / 85 | 12 / 18 / 32 / 35 |
| Bossun | 15 / 37 / 60 / 75 | 8 / 13 / 28 / 42 | 0 / 0 / 12 / 43 | 5 / 28 / 25 / 42 |
| Tansy | 15 / 35 / 60 / 75 | 12 / 15 / 33 / 32 | 0 / 2 / 12 / 58 | 3 / 25 / 27 / 32 |
| Quill | 10 / 23 / 60 / 70 | 5 / 13 / 18 / 20 | 0 / 0 / 5 / 13 | 7 / 7 / 8 / 12 |
| Soot | 13 / 20 / 68 / 75 | 3 / 3 / 17 / 25 | 0 / 2 / 17 / 38 | 18 / 12 / 10 / 10 |

A bird that keeps winning eases from the second loss, a step for each, and a
win takes back one step. It eases for a child who is choosing: how well the
moves were chosen, by what can be seen, is measured (`care`), and tapping
whatever is lit is not helped along. Nobody is told. Eased by five
(`ladder.ts 40 5`):

| Bird | Windowsill | Courtyard |
|---|---|---|
| Pud | 90 / 98 / 100 / 100 | 90 / 100 / 98 / 100 |
| Crumb | 60 / 73 / 98 / 100 | 55 / 48 / 95 / 98 |
| Wicket | 55 / 63 / 95 / 100 | 15 / 33 / 88 / 98 |
| Rosehip | 35 / 55 / 93 / 93 | 28 / 38 / 93 / 100 |
| Bossun | 23 / 50 / 73 / 80 | 8 / 5 / 68 / 95 |
| Tansy | 38 / 55 / 73 / 85 | 8 / 33 / 75 / 98 |
| Quill | 25 / 55 / 80 / 90 | 10 / 3 / 50 / 85 |
| Soot | 20 / 45 / 80 / 88 | 10 / 20 / 65 / 90 |

**With every hint there is**, played as shown, a mindless child wins 2 of the
52 stops at the first try, and a careless one 10.

## What is new, and when

A simulated child who only taps Play, three matches a visit, with no points, no
problems and no help, whose save is stored and loaded between visits. Matches,
stops won and gold feathers are counted but are not called new.

**A mindless child, 50 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 2 | 9 | 0 | 3 | 2 | 11 |
| 5 | 3 | 5 | 7 | 16 | 6 | 8 | 7 | 14 |
| 10 | 4 | 7 | 11 | 16 | 10 | 13 | 11 | 8 |
| 20 | 5 | 8 | 14 | 18 | 13 | 16 | 14 | 7 |
| 50 | 6 | 10 | 21 | 19 | 14 | 22 | 21 | 10 |

The longest wait for something new: 7 sessions.

**A careless child, 50 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 2 | 7 | 0 | 3 | 2 | 9 |
| 5 | 4 | 5 | 8 | 16 | 7 | 8 | 8 | 17 |
| 10 | 4 | 7 | 11 | 17 | 8 | 13 | 11 | 8 |
| 20 | 6 | 10 | 21 | 18 | 13 | 17 | 21 | 10 |
| 50 | 8 | 15 | 42 | 20 | 15 | 24 | 42 | 16 |

The longest wait for something new: 5 sessions.

**A middle child, 120 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 2 | 12 | 0 | 3 | 2 | 14 |
| 5 | 4 | 6 | 9 | 17 | 5 | 8 | 9 | 14 |
| 10 | 6 | 9 | 18 | 18 | 14 | 16 | 18 | 14 |
| 20 | 7 | 13 | 27 | 18 | 16 | 18 | 27 | 7 |
| 50 | 8 | 18 | 52 | 19 | 18 | 24 | 68 | 13 |
| 100 | 8 | 26 | 52 | 20 | 19 | 25 | 135 | 10 |

The longest wait for something new: 17 sessions.

**A careful child, 50 visits.**

| Session | bird | garden | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 2 | 9 | 0 | 3 | 2 | 11 |
| 5 | 5 | 7 | 12 | 16 | 11 | 8 | 12 | 18 |
| 10 | 6 | 11 | 23 | 18 | 14 | 16 | 23 | 15 |
| 20 | 7 | 14 | 34 | 19 | 15 | 18 | 34 | 7 |
| 50 | 8 | 18 | 52 | 20 | 17 | 24 | 71 | 12 |

The longest wait for something new: 5 sessions.

`node tools/career.ts --many`, eight careers of each child, fifty visits:

```
mindless: stops won 21 22 23 23 22 23 22 22; longest wait 8; faults: none
careless: stops won 42 35 38 38 36 36 38 43; longest wait 5; faults: none
middle: stops won 52 52 52 52 52 52 52 52; longest wait 5; faults: none
careful: stops won 52 52 52 52 52 52 52 52; longest wait 5; faults: none
```

Past the end of the tour a new tower opens every eighth win out there, about
every six visits. For the middle child above the last one opens about visit
103; after that nothing new comes, to the last visit simulated: the towers
made from a seed go on, and they are what there is.
