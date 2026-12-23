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
  match that is lost. Found five times, a feather is gold. Each is a small
  picture of its deed (`src/game/deeds.ts`), there before it is found.
- **Help**: a hint lights the good places, up to three, and the child picks. It
  is counted to the end of the match, so no place it lights gives a won match
  away. One in a small tower; two in a large one, for its last ten places. Two
  take-backs are free; a third, or a hint, costs the egg for no help.
- **Riddles** (`RIDDLES` in `src/core/board.ts`): every ninth match, from the
  twenty-eighth, is a tower with a few places left, where one landing wins and
  no other does; it has no hints. Sixteen, each in another tower; the Towers page keeps them.
- **Voices** (`src/game/voices.ts`): each bird has a dozen lines of its own for
  each thing it says, each kind once in a match, and none comes back within a
  dozen matches with it.
- **After a match that was not won** the card says one true thing the child did,
  with the tower as it stood (`src/core/told.ts`).
- **Looks**: nine finches, eight towers, eight skies. All are earned by play;
  points buy one sooner, and a basket (a problem solved) gives the next.

(In code a tower is a garden, and its brick a lattice.)

## How it plays

| File | Holds |
|---|---|
| `src/core/` | Rules, birds, tour, feathers. No screen, sound or clock. |
| `src/game/flock.ts` | The birds as seen, a moment behind the rules. |
| `src/game/birds.ts`, `scene.ts`, `marks.ts`, `deeds.ts` | Every drawing. |
| `src/full.ts`, `tools/full-save.ts` | A save with every field set, for the check. |
| `tools/layout.ts` | Every screen at its fullest, at ten sizes. |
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
| Wicket | 22 / 42 / 72 / 83 | 8 / 20 / 60 / 62 | 12 / 17 / 65 / 98 | 30 / 32 / 47 / 62 |
| Rosehip | 20 / 33 / 70 / 78 | 10 / 8 / 35 / 47 | 3 / 7 / 52 / 85 | 12 / 18 / 32 / 35 |
| Bossun | 15 / 37 / 60 / 75 | 8 / 7 / 28 / 38 | 0 / 0 / 13 / 72 | 5 / 18 / 25 / 52 |
| Tansy | 13 / 37 / 58 / 75 | 17 / 17 / 42 / 48 | 3 / 8 / 50 / 78 | 13 / 40 / 37 / 43 |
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
| Wicket | 35 / 60 / 90 / 98 | 25 / 33 / 83 / 100 |
| Rosehip | 35 / 55 / 93 / 93 | 28 / 38 / 93 / 100 |
| Bossun | 23 / 53 / 75 / 83 | 5 / 10 / 68 / 95 |
| Tansy | 20 / 53 / 83 / 95 | 28 / 25 / 80 / 98 |
| Quill | 25 / 55 / 80 / 90 | 10 / 3 / 50 / 85 |
| Soot | 20 / 45 / 80 / 88 | 10 / 20 / 65 / 90 |

**Hands with no thought in them** (`ladder.ts --thumbs`; 100 matches: won, and
eggs of three). One taps anything lit, one holds Enter, one sweeps along the
row, and one takes every hint and then only taps. Held by
`src/core/thumbs.test.ts`.

| Match | Taps | Holds Enter | Sweeps | Takes hints | Careless | Careful |
|---|---|---|---|---|---|---|
| Pud, Windowsill | 74%, 2.0 | 74%, 1.9 | 67%, 1.8 | 88%, 1.7 | 88%, 2.5 | 97%, 2.9 |
| Pud, Four Nests | 61%, 1.5 | 80%, 2.1 | 65%, 1.7 | 78%, 1.3 | 82%, 2.2 | 93%, 2.5 |
| Crumb, Courtyard | 32%, 0.8 | 34%, 0.8 | 29%, 0.7 | 49%, 0.7 | 82%, 2.2 | 100%, 3.0 |
| Wicket, Courtyard | 9%, 0.2 | 21%, 0.5 | 8%, 0.2 | 15%, 0.2 | 56%, 1.4 | 98%, 2.8 |
| Soot, Courtyard, eased by 6 | 12%, 0.3 | 17%, 0.4 | 21%, 0.5 | 24%, 0.4 | 59%, 1.6 | 93%, 2.7 |

Pud is easy for anyone, on purpose: against Pud thinking shows in the eggs.

**Does a hint help?** (`node tools/hints.ts 200`.) Each tower with the first bird
met there: wins in a hundred alone, and with every hint, choosing among the
places it lights. The same 200 matches both ways.

| Tower | Bird | Taps | Careless | Middle | Careful |
|---|---|---|---|---|---|
| Windowsill | Pud | 74 → 87 | 82 → 92 | 94 → 95 | 98 → 98 |
| Cradle | Pud | 57 → 70 | 73 → 71 | 91 → 91 | 91 → 92 |
| Kite | Crumb | 28 → 46 | 31 → 43 | 67 → 76 | 77 → 85 |
| Courtyard | Pud | 73 → 83 | 82 → 88 | 99 → 99 | 100 → 100 |
| Four Nests | Pud | 60 → 74 | 73 → 80 | 91 → 89 | 93 → 94 |
| Two Doors | Wicket | 25 → 34 | 19 → 30 | 63 → 71 | 89 → 91 |
| Long Stair | Crumb | 28 → 52 | 38 → 52 | 89 → 94 | 98 → 98 |
| Star | Wicket | 10 → 21 | 10 → 22 | 59 → 71 | 88 → 89 |
| Great Tower | Pud | 71 → 83 | 79 → 84 | 97 → 96 | 100 → 100 |
| Rose Window | Wicket | 6 → 12 | 9 → 12 | 67 → 73 | 99 → 99 |
| New Tower | Crumb | 31 → 54 | 42 → 55 | 86 → 89 | 95 → 98 |
| Hourglass | Tansy | 6 → 18 | 14 → 25 | 36 → 51 | 70 → 73 |
| Two Towers | Bossun | 12 → 23 | 19 → 27 | 28 → 39 | 41 → 59 |
| Crown | Tansy | 3 → 7 | 4 → 8 | 23 → 28 | 53 → 59 |
| Full House | Rosehip | 6 → 12 | 11 → 16 | 19 → 30 | 47 → 56 |

The three that fall here by one or two were played again on fresh matches, and
rose: Cradle, careless, 68 to 75 (1,500 matches); Four Nests, middle, 87 to 89
(1,500); Great Tower, middle, 94 to 96 (500). Small and large towers are held by
`src/core/hint.test.ts`, which counts positions to their end.

## What is new, and when

A simulated child who only taps Play, three matches a visit, with no points, no
problems and no help, whose save is stored and loaded between visits. Matches,
stops won and gold feathers are counted but are not called new.

**A mindless child, 50 visits.**

| Session | bird | garden | riddle | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 0 | 2 | 9 | 0 | 3 | 2 | 11 |
| 5 | 3 | 5 | 0 | 7 | 16 | 6 | 8 | 7 | 14 |
| 10 | 5 | 7 | 1 | 12 | 17 | 10 | 13 | 12 | 11 |
| 20 | 5 | 7 | 4 | 13 | 17 | 11 | 14 | 14 | 4 |
| 50 | 5 | 9 | 14 | 17 | 19 | 14 | 21 | 23 | 21 |

The longest wait for something new: 2 sessions.

**A careless child, 50 visits.**

| Session | bird | garden | riddle | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 0 | 2 | 7 | 0 | 3 | 2 | 9 |
| 5 | 3 | 5 | 0 | 6 | 14 | 6 | 8 | 6 | 14 |
| 10 | 5 | 7 | 1 | 12 | 16 | 9 | 13 | 12 | 12 |
| 20 | 6 | 10 | 4 | 20 | 18 | 12 | 17 | 21 | 13 |
| 50 | 8 | 14 | 14 | 37 | 18 | 14 | 23 | 41 | 22 |

The longest wait for something new: 2 sessions.

**A middle child, 180 visits.**

| Session | bird | garden | riddle | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 0 | 2 | 12 | 0 | 3 | 2 | 14 |
| 5 | 4 | 6 | 0 | 9 | 16 | 9 | 8 | 9 | 13 |
| 10 | 5 | 9 | 1 | 17 | 18 | 13 | 15 | 17 | 14 |
| 20 | 7 | 13 | 4 | 29 | 18 | 14 | 18 | 31 | 12 |
| 50 | 8 | 17 | 14 | 52 | 19 | 18 | 24 | 67 | 22 |
| 100 | 8 | 23 | 16 | 52 | 19 | 18 | 25 | 130 | 9 |

The longest wait for something new: 62 sessions.

**A careful child, 50 visits.**

| Session | bird | garden | riddle | stop | feather | gold | look | won | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4 | 0 | 2 | 9 | 0 | 3 | 2 | 11 |
| 5 | 5 | 7 | 0 | 12 | 17 | 10 | 8 | 12 | 19 |
| 10 | 6 | 10 | 1 | 22 | 19 | 14 | 16 | 23 | 15 |
| 20 | 7 | 14 | 4 | 34 | 19 | 15 | 18 | 37 | 10 |
| 50 | 8 | 17 | 14 | 52 | 20 | 18 | 24 | 75 | 21 |

The longest wait for something new: 2 sessions.

`node tools/career.ts --many`, eight careers of each child, fifty visits:

```
mindless: stops won 17 22 22 26 24 22 18 20; longest wait 2; faults: none
careless: stops won 37 34 36 36 35 35 36 37; longest wait 2; faults: none
middle: stops won 52 52 52 52 52 52 52 52; longest wait 2; faults: none
careful: stops won 52 52 52 52 52 52 52 52; longest wait 2; faults: none
```

Without looks, counting only birds, towers, riddles and feathers, the longest wait
in six careers of sixty visits was four.

Past the end of the tour a new tower opens every eighth win out there, about
every six visits. For the middle child above the last one opens at visit
118; after that nothing new comes, to the last visit simulated: the towers
made from a seed go on, and they are what there is.
