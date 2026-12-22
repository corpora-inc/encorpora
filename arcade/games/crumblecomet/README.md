# Crumblecomet

A baker in the sky wears a cloud for a hat. Bounce a small comet off it and
crumble a wall of biscuits, crackers and sugar ice; what is cut loose falls, and
she catches it.

It is the old and loved kind of play with a paddle, a ball and a wall. What is
ours: the paddle is somebody, who watches the comet; and a **piece cut off from
the rest comes away by itself**. Three blocks or fewer with nothing beside them
wobble loose and fall, and the hat can catch them for crumbs. So where to aim is a
question from the first wall, and the last few blocks never drag on.

## The first ten seconds

One tap leaves the title. The comet sits on the hat with a dotted line showing
where it will go. A hand and two arrows show the one move. A tap, anywhere, throws
it; if nobody taps, it goes by itself. A child who does nothing sees it fall, a
bird bring it back, and the game go on.

## Playing

- **The hat follows** a finger or a mouse anywhere on the screen, or the arrow
  keys while they are down. A tap, Space or up throws a comet that is riding.
- **Aiming.** Where the comet meets the hat is where it goes: the middle sends it
  up, the edges out to the side.
- **In the first sky**, and for a child who has had a hard time, a ring shows where
  the comet will come down.
- **Dropping it** costs a moment and up to three of this wall's crumbs. A bird
  brings it back. In the first three skies that is all, however often. After that
  a sky has five or six fetches (the bird and its number on the bar), and one more
  drop lets the oven go cold: the wall then waits exactly as it is, the next try is
  gentler, and one tap goes on with it.
- **Buns**: three with nothing dropped, two for one or two drops, one for the rest.
- **A hard time** (four drops, or a cold oven) makes the next comet slower, the
  hat wider and the fetches one more, in up to four steps. A wall with nothing
  dropped takes back one step. It is there tomorrow.

| Block | Its shape | What it does |
|---|---|---|
| Biscuit | oblong, scalloped, pricked | one knock |
| Cracker | square, saw-edged | two; the first bites its corner off |
| Sugar ice | a cut gem | slides along its row and takes what it meets |
| Jam puff | a dome with a red middle | one, and a sprinkle falls |
| Popping sugar | a burr that will not sit still | one, and its neighbours feel it |
| Layer cake | as many layers as it has left | three |
| The oven | a door with a fire, on two small clouds | glides to and fro; a sprinkle for each knock |

Sprinkles, each with a picture of its own: a wider hat, a slow comet, two comets,
honey on the hat (the comet sticks until the finger lifts or taps), a shower that
knocks four blocks, and a hot comet that goes straight through. None is bad.

In three of the skies a bird crosses under the wall. A comet that rises into it is
carried over the top.

## No rally stalls

All in `src/core/round.ts`, in equal steps of 1/120 s, from a seed:

- The comet moves less than half its own width in a step at its quickest, so it
  cannot pass through a block or the hat.
- One that goes nearly flat is turned, gently, until it does not.
- After a while with nothing met it leans toward the nearest block, more the
  longer it lasts; with seven blocks left it leans almost at once.
- It never leaves the hat quite straight up.

The tests play every picture and 24 made walls at nearly twice the usual speed and
look at each step; and with a hat that always catches dead centre, the hand that
would loop for ever, no comet goes ten seconds with nothing met.

## The walls

Forty pictures in eight skies (`src/core/bakes.ts`), ten blocks wide, one letter a
block. Between them come walls made from a seed (`src/core/wild.ts`), the same on
both sides. Later some of those have one rule changed: twin comets, a wall of ice,
two sprinkles for one, busy birds, popping sugar everywhere, cake along the top.

Play goes to the wall put down last, else to what is next. The last four put down
are kept as they were. After the last picture there are made walls for good,
slowly quicker.

## What is new, and when

A visit is five minutes or so, tapping only Play, with no points and no problems
(`node tools/career.ts --table`; `src/career.test.ts` holds it):

| Session | picture | sky | turn | look | wall | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 1 | 0 | 4 | 3 | 4 |
| 5 | 10 | 3 | 0 | 7 | 14 | 12 |
| 10 | 18 | 4 | 0 | 9 | 34 | 11 |
| 20 | 31 | 7 | 2 | 12 | 78 | 21 |
| 50 | 40 | 8 | 6 | 18 | 226 | 20 |
| 100 | 40 | 8 | 6 | 21 | 499 | 3 |

The longest wait for something new: 30 sessions.

Walls are counted and are not news. Thirty visits of simulated children
(`src/core/players.ts`). They see the comet late, guess where it will land, miss by
some and look away; the better two sometimes aim:

| Child, 30 visits | 3 buns | 2 | 1 | Oven cold | Seconds a wall, middle | Gentlest | Walls | Pictures | Looks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 21% | 45% | 32% | 3% | 40 | 3 of 4 | 107 | 39 | 13 |
| middling | 70% | 27% | 3% | 0% | 37 | 1 of 4 | 128 | 40 | 14 |
| careful | 94% | 6% | 0% | 0% | 30 | 0 of 4 | 150 | 40 | 16 |
| a hat left still | 0% | 4% | 79% | 17% | 70 | 4 of 4 | 44 | 21 | 9 |
| a hat swept to and fro | 0% | 4% | 71% | 25% | 53 | 4 of 4 | 59 | 26 | 10 |

The seconds are of play, for walls that were cleared.

## What is kept

The most buns for each picture, walls and buns ever, how gentle the comet is, the
last four walls put down (each block's knocks left), looks and which are worn,
what was won and not yet shown, rounds toward the oven, treats waiting.

## Sound

*Sugar Seventh* (`arcade/parts/music/scores/crumblecomet.ts`): a bakery kneading in
ten, round one chord of 4:5:6:7. Each block of a rally is the next note up that
chord.

## The files

| File | Holds |
|---|---|
| `src/core/` | The rules, the walls, the simulated children. No screen, sound or clock. |
| `src/save.ts`, `src/wardrobe.ts` | What is kept, which wall is next, and the looks. |
| `src/game/table.ts`, `art.ts`, `skies.ts` | What is drawn. |
| `src/game/app.ts`, `seam.ts`, `sound.ts`, `words.ts` | The screens; what a wall earns; the score; what is said, and when it is true. |
| `tools/` | Every screen at every size; the career. |
