# Crumblecomet

A baker in the sky wears a cloud for a hat. Bounce a small comet off it and
crumble a wall of biscuits, crackers and sugar ice; what is cut loose falls, and
she catches it.

It is the old and loved kind of play with a paddle, a ball and a wall. What is
ours: the paddle is somebody, who watches the comet; and a **piece cut off from
the rest comes away by itself**. Three blocks or fewer with nothing beside them
wobble loose and fall, and the hat can catch them for crumbs. So where to aim is a
question from the first wall. The size never changes, whether a biscuit held it up or a
piece of ice that slid away, and no wall starts with such a piece standing free.
The last one falls too, and can be caught, before the wall is over. What the hat
caught is on the card, and brings two of the looks.

## The first ten seconds

One tap leaves the title. The comet sits on the hat with a dotted line showing
where it will go. A hand and two arrows show the one move. A tap, anywhere, throws
it; if nobody taps, it goes by itself. A child who does nothing sees it fall and a
bird bring it back, twice; then it waits on the hat, with the hand, for them.

## Playing

- **The hat follows** a finger or a mouse anywhere on the screen, or the arrow
  keys while they are down. A tap, Space or up throws a comet that is riding.
- **Aiming.** Where the comet meets the hat is where it goes: the middle sends it
  up, the edges out to the side.
- **In the first sky**, and for a child who has had a hard time, a ring shows where
  the comet will come down.
- **Dropping it** costs a moment and never a crumb. A bird
  brings it back. In the first three skies that is all, however often. After that
  a sky has five or six fetches (the bird and its number on the bar), and one more
  drop lets the oven go cold: the wall then waits exactly as it is, the next try is
  gentler, and one tap goes on with it.
- **Buns**: three if no bird had to fetch the comet, two for one or two fetches, one
  for more. With two comets up, losing one costs no bun; it is heard, and no line
  then says that nothing fell.
- **A treat** from the oven is spent when its wall is first played, not when it is
  looked at, and that wall starts with it again if it is put down.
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

In four of the skies a bird crosses under the wall. A comet that rises into it is
carried over the top.

## No rally stalls

All in `src/core/round.ts`, in equal steps of 1/120 s, from a seed:

- The comet moves less than half its own width in a step at its quickest, so it
  cannot pass through a block or the hat.
- One that goes nearly flat is turned, gently, until it does not.
- Going up, it leans toward the nearest block it could reach, more the longer
  nothing is met; sooner in the first three skies, and with few blocks left. Coming
  down under the wall nothing turns it.
- After 5 s with nothing knocked a bird lifts it over the wall and lets go toward a
  block. After 6.5 s a bird pecks the nearest block away. Both can be seen.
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

Two skies come late, a picture at a time, from the sixtieth wall to the six hundred
and sixty-eighth:

- **Drifting Sky**: the whole wall goes to and fro.
- **Cutter Night**: there is tin in the dough. It never breaks, and what it is, nobody
  says until the dough is gone and the shape is left standing.

Play goes to the wall put down last, else to what is next. The last four put down
are kept as they were. After the last picture there are made walls for good,
slowly quicker.

## What is new, and when

A visit is five minutes or so, tapping only Play, with no points and no problems
(`node tools/career.ts --table`; `src/career.test.ts` holds it):

| Session | picture | sky | turn | look | wall | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 1 | 0 | 4 | 3 | 4 |
| 5 | 12 | 3 | 0 | 8 | 19 | 15 |
| 10 | 20 | 5 | 0 | 10 | 40 | 12 |
| 20 | 33 | 8 | 2 | 13 | 82 | 21 |
| 50 | 46 | 10 | 6 | 19 | 240 | 25 |
| 100 | 54 | 10 | 6 | 21 | 494 | 10 |

The longest wait for something new: 6 sessions.

Walls are counted and are not news. Thirty visits of simulated children
(`src/core/players.ts`). They see the comet late, guess where it will land, miss by
some and look away; the better two sometimes aim:

| Child, 30 visits | 3 buns | 2 | 1 | Oven cold | Seconds a wall, middle | Gentlest | Walls | Pictures | Looks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 26% | 41% | 31% | 2% | 39 | 3 of 4 | 116 | 42 | 15 |
| middling | 74% | 26% | 1% | 0% | 33 | 0 of 4 | 137 | 43 | 16 |
| careful | 94% | 6% | 0% | 0% | 33 | 0 of 4 | 139 | 43 | 16 |
| a hat left still | 0% | 0% | 100% | 0% | 25 | 4 of 4 | 6 | 6 | 5 |
| a hat swept to and fro | 0% | 7% | 70% | 23% | 46 | 4 of 4 | 70 | 29 | 12 |

The seconds are of play, for walls that were cleared, over all skies. The first
three are slower: there a careless child's middle time is 55 to 75 s for most
pictures (30 to 40 s for the boat, the snowflake and the igloo), and
the house, the turtle and the mushroom can take 80 to 105 s. In the first sky nineteen walls in twenty
are under 75 s.

The arcade's shared children (`arcade/parts/children`) play it with the keys
(`src/core/thinking.ts`, held by `thinking.test.ts`). In every sky the careful one
earns nearly three buns, a careless one between one and two by sky (about half of one in Oven Row and
Cake Hills), and tapping, sweeping or a held key about one at the very most. In the first three
skies those finish their walls too, with one bun each: nothing is lost there, on
purpose. In the first twenty seconds a careless child has crumbled a third of the wall.

A hat nobody touches is given two throws a visit and finds almost nothing. One swept
to and fro without looking still finishes walls, with many drops: it earns one bun
and hardly ever three. A careful child earns three nearly every time, late skies too.

## What is kept

The most buns for each picture, walls, buns and catches ever, how gentle the comet is, the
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
| `src/full.ts` | A save with every field set, for the acceptance check and the tests. |
| `tools/` | Every screen at every size, each at its fullest; the career; the full save. |
