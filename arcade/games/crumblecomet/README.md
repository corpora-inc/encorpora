# Crumblecomet

A baker in the sky wears a cloud for a hat. Bounce a small comet off it and
crumble a wall of biscuits, crackers and sugar ice; what is cut loose falls, and
she catches it.

It is the old and loved kind of play with a paddle, a ball and a wall. What is
ours is the paddle: she is somebody, and she is hungry.

- **She wishes.** A ring and a heart stand round a biscuit and its neighbours. A comet
  straight off the hat shines gold, and the ring with it; if the first thing it meets
  is the wish, all of it comes away. When the shine is spent both go plain. A plain
  comet only breaks a biscuit: the heart falls, she looks after it, and the ring goes
  over to the nearest one left. A wish is never lost. The first of all is low and in
  the middle, and the comet goes to it by itself until gold has been caught.
- **She catches.** What falls has to be caught. The basket on the bar says how many
  of the wished-for pieces fill it: more for a bigger wall, and more in later skies.
- **She throws it all back.** A full basket goes up again as a fan of biscuits, and
  each knocks a block down.
- **Some walls hide a tin.** It looks like any biscuit until the comet rings on it,
  and what the shape is nobody says until the dough is gone. The first is the third
  wall a child plays.

A piece cut off from the rest comes away by itself too: three blocks or fewer with
nothing beside them, whether a biscuit held them up or a piece of ice that slid away.
No wall starts with such a piece standing free. The last ones fall before the wall is
over, and can be caught, while the comet flies off over the top.

## The first ten seconds

One tap leaves the title, where the baker is playing the wall that Play leads to. The
comet rolls from edge to edge of the hat, with a dotted line showing where it will go.
A hand and two arrows glide to and fro with her (still, with reduced motion). A tap,
anywhere, throws the comet; if nobody taps, it goes by itself. For a child who does
nothing a bird brings it back; after two falls, or a quarter of a minute with no hand,
it waits on the hat, with the hand showing.

## Playing

- **The hat follows** a finger or a mouse anywhere on the screen, or the arrow
  keys while they are down. A tap, Space or up throws a comet that is riding.
- **Aiming.** Where the comet meets the hat is where it goes: the middle sends it
  up, the edges out to the side. A dotted line shows the way it left. On the hat it
  rolls, and goes the way it points when it is thrown.
- **In the first sky**, and for a child who has had a hard time, a ring shows where
  the comet will come down.
- **Dropping it** costs a moment and never a crumb. A bird
  brings it back. In the first three skies that is all, however often. After that
  a sky has six to twelve fetches (the bird and its number on the bar), and one more
  drop lets the oven go cold: the wall then waits exactly as it is, the next try is
  gentler, and one tap goes on with it.
- **Buns**, three to a wall, and the card draws what each is for, with no number to read: the wall crumbled;
  the comet looked after (no more than two fetches in the first three skies, one after
  them); and a full basket. With two comets up, losing one costs no bun; it is heard,
  and no line then says that nothing fell.
- **A treat** from the oven is spent when its wall is first played, not when it is
  looked at, and that wall starts with it again if it is put down.
- **A hard time** (four drops, or a cold oven) makes the next comet slower and the hat
  wider, with a fetch more for every second step, in up to four steps, and the comet
  leans to a block sooner. It keeps its shine: with help the basket fills more often,
  not less. A wall with one drop at most takes back one step. It is there tomorrow.

| Block | Its shape | What it does |
|---|---|---|
| Biscuit | oblong, scalloped, pricked | one knock |
| Cracker | square, saw-edged | two; the first bites its corner off |
| Sugar ice | a cut gem | slides along its row and takes what it meets |
| Jam puff | a dome with a red middle | one, and a sprinkle falls |
| Popping sugar | a burr that will not sit still | one, and its neighbours feel it |
| Layer cake | as many layers as it has left | three |
| Tin | a biscuit, until it is met | never breaks |
| The oven | a door with a fire, on two small clouds | glides to and fro; a sprinkle for each knock |

Sprinkles, each with a picture of its own: a wider hat, a slow comet, two comets,
honey on the hat (the comet sticks until the finger lifts or taps), a shower that
knocks four blocks, and a hot comet that goes straight through. None is bad.

In four of the skies a bird crosses under the wall. A comet that rises into it is
carried over the top.

## No rally stalls

All in `src/core/round.ts`, in equal steps of 1/120 s, from a seed:

- The comet moves less than half its own width in a step at its quickest, so it
  cannot pass through a block or the hat.
- One that goes nearly flat is turned, gently, until it does not.
- For four seconds after a knock it goes where the hat sent it. Then, going up, it
  leans toward the nearest block, more the longer nothing is met. That is under a
  tenth of its rise. For a child who has had a hard time it leans sooner.
- After 4.8 s with nothing knocked a bird lifts it over the wall and lets go toward a
  block. After 5.8 s a bird pecks the nearest block away (later where there is tin, which
  turns a comet toward the dough). Both can be seen, and neither
  comes when no hand is there.
- It never leaves the hat quite straight up.

The tests play every picture and 24 made walls at about twice the usual speed, and
look at the comet's edge and the hat's edge on every step. With a hat that always
catches dead centre, and with the hands of a careless, a middling and a careful
child, no wall goes ten seconds with nothing knocked (the longest measured: 9.8).

## The walls

Sixty pictures in ten skies (`src/core/bakes.ts`), ten blocks wide, one letter a
block. Between them come walls made from a seed (`src/core/wild.ts`), the same on
both sides. Later some of those have one rule changed: twin comets, a wall of ice,
two sprinkles for one, busy birds, popping sugar everywhere, cake along the top.

Two skies are apart from the ten in a row. Their pictures come one at a time, by walls
cleared:

- **Drifting Sky**, from the sixtieth wall: the whole wall goes to and fro.
- **Cutter Night**, from the third: there is tin in the dough. The first three cutters
  play as gently as the first sky.

Play goes to the wall put down last, else to what is next. The last four put down
are kept as they were. After the last picture there are made walls for good,
slowly quicker.

## What is new, and when

A visit is five minutes or so, tapping only Play, with no points and no problems
(`node tools/career.ts --table`; `src/career.test.ts` holds it):

| Session | picture | sky | turn | look | wall | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 4 | 2 | 0 | 5 | 4 | 7 |
| 5 | 14 | 4 | 0 | 8 | 21 | 15 |
| 10 | 23 | 5 | 1 | 11 | 45 | 14 |
| 20 | 39 | 9 | 2 | 14 | 95 | 24 |
| 50 | 53 | 10 | 6 | 19 | 262 | 24 |
| 100 | 59 | 10 | 6 | 21 | 531 | 8 |

The longest wait for something new: 6 sessions.

Walls are counted and are not news. Thirty visits of simulated children
(`src/core/players.ts`). They see the comet late, guess where it will land, miss by
some and look away; the better two sometimes aim:

| Child, 30 visits | 3 buns | 2 | 1 | Oven cold | Seconds a wall, middle | Gentlest | Walls | Pictures | Looks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 18% | 53% | 29% | 0% | 35 | 2 of 4 | 134 | 48 | 15 |
| middling | 45% | 53% | 3% | 0% | 32 | 1 of 4 | 150 | 48 | 16 |
| careful | 58% | 42% | 0% | 0% | 25 | 0 of 4 | 174 | 50 | 17 |
| a hat left still | 0% | 0% | 100% | 0% | 15 | 4 of 4 | 5 | 5 | 4 |
| a hat swept to and fro | 1% | 16% | 72% | 12% | 41 | 4 of 4 | 96 | 39 | 14 |

The seconds are of play, for walls that were cleared. By sky, on its pictures, with no
easing (`src/core/thinking.test.ts` holds that aiming pays, that each sky asks more,
and that the hat decides where the comet goes):

| Three buns, first try | careful | the same, never aiming | careless | swept to and fro | Cleared by a hand far behind |
| --- | --- | --- | --- | --- | --- |
| Breakfast Sky | 97% | 73% | 51% | 0% | 100% |
| Cracker Cliffs | 80% | 52% | 22% | 0% | 100% |
| Sugar Frost | 74% | 40% | 9% | 0% | 100% |
| Bird Roads | 77% | 38% | 9% | 0% | 94% |
| Oven Row | 79% | 36% | 4% | 0% | 83% |
| Cake Hills | 69% | 38% | 3% | 0% | 83% |
| Night Kitchen | 64% | 41% | 5% | 0% | 82% |
| Honey Dawn | 66% | 34% | 0% | 0% | 69% |
| Drifting Sky | 58% | 29% | 4% | 0% | 78% |
| Cutter Night | 58% | 37% | 3% | 0% | 83% |

How often the basket fills, with each step of help:

| | none | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| careless, Breakfast Sky | 60% | 78% | 83% | 88% | 83% |
| careless, Bird Roads | 28% | 41% | 49% | 60% | 61% |
| careless, Cake Hills | 23% | 33% | 40% | 48% | 57% |
| careless, Cutter Night | 16% | 20% | 33% | 43% | 43% |
| a hand far behind, Breakfast Sky | 34% | 78% | 75% | 73% | 72% |
| a hand far behind, Bird Roads | 14% | 48% | 43% | 48% | 47% |
| a hand far behind, Cake Hills | 4% | 26% | 33% | 33% | 45% |
| a hand far behind, Cutter Night | 5% | 14% | 16% | 21% | 33% |
| swept to and fro, Breakfast Sky | 14% | 45% | 46% | 45% | 49% |
| swept to and fro, Bird Roads | 3% | 15% | 18% | 13% | 18% |
| swept to and fro, Cake Hills | 0% | 2% | 1% | 0% | 3% |
| swept to and fro, Cutter Night | 0% | 1% | 3% | 4% | 5% |

The arcade's shared children (`arcade/parts/children`) play it with the keys too
(`src/core/thinking.ts`). In every sky the careful one earns a bun and a half more
than tapping, sweeping or a held key.

A hat nobody touches is given two throws a visit and finds almost nothing. One swept
to and fro without looking still finishes the first three skies, where nothing is
lost, on purpose: one bun, some nine drops a wall. After them it finishes a third or so
at the first try, and hardly ever fills a basket.

## What is kept

The most buns for each picture, walls, buns and catches ever, how gentle the comet is, the
last four walls put down (each block's knocks left, the basket, what was dropped or missed,
and the sprinkles still working), looks and which are worn,
what was won and not yet shown, rounds toward the oven, treats waiting.

## Sound

*Sugar Seventh* (`arcade/parts/music/scores/crumblecomet.ts`): a bakery kneading in
ten, round one chord of 4:5:6:7. Each block of a rally is the next note up that
chord. Her wish is the chord as far as its fifth, left waiting; met, it has its seventh.
Each piece of gold is a note further up, and the throw comes down again.

## The files

| File | Holds |
|---|---|
| `src/core/` | The rules, the walls, the simulated children. No screen, sound or clock. |
| `src/save.ts`, `src/wardrobe.ts` | What is kept, which wall is next, and the looks. |
| `src/game/table.ts`, `art.ts`, `skies.ts` | What is drawn. |
| `src/game/app.ts`, `seam.ts`, `sound.ts`, `words.ts` | The screens; what a wall earns; the score; what is said, and when it is true. |
| `src/full.ts` | A save with every field set, for the acceptance check and the tests. |
| `tools/` | Every screen at every size, each at its fullest; the career; the full save. |
