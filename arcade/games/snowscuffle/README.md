# Snowscuffle

A snowball fight. You are a creature made of snow behind a snow wall; a hare, a
badger, a heron and others are behind theirs. Pull back and let go, and the
ball flies where the dots said. When one of theirs comes, tap your wall and duck:
down behind it you are safe. Whoever has more hits when the bell rings has won,
and a full row ends it there and then.

Built on the arcade's [parts](../../parts/README.md). `internal`; nobody has
heard it, no child has played it.

## How it plays

- **Throw.** Pull back like a sling, or push the way it should go: either is
  right, and the dots say. A tap is a soft lob at that place, a little off, for
  a child who only taps. An aim that passes close by somebody goes to them, more so
  on a small screen, and the dots show it.
- **A true aim hits, every time.** Whoever stands in a ball's way when it is let
  go is there when it comes. The same throw again hits again. A ball that meets
  one of theirs in the air bursts it and flies on.
- **Hold longer** and the ball in the mittens grows. The biggest takes the snow
  of two, and bursts: it gets whoever stands beside, and knocks a wall down for a
  while, so that whoever is behind it can be reached. Whoever sees a throw being
  aimed at them stays for it a moment; and leaning back to throw, the child is a
  smaller mark.
- **Duck** from a ball, on the press. An arrow over the child says when. Every ball
  takes a second and a half or more, and one tap keeps the child down till it has
  gone by; then whoever threw it comes up to see, and is there to be hit. An arm
  that goes back over there is a warning: a child who is down already is not thrown
  at till they look up, and nobody can hide for ever.
- **Snowballs** lie by the wall, four at most, and one more takes six seconds (two
  and a half behind the wall). A throw that finds somebody gives one back, so it is
  throwing at nobody that empties the pile. One at somebody still laughing under
  snow comes back too.
- **The other side** comes up one at a time, behind any of the three walls: first
  the top of a head, then it stands and looks. Any of them may throw, standing or
  with an arm over the wall: three strokes over it and a drum say so. Hit, it laughs
  and sinks down with snow on its head; hit twice behind one wall, it always tries
  another. A ball at a wall with nobody up is heard over there, and they keep their
  heads down for a while: longer for each one more.
- **A round** ends when a row is full, or when the sun is down and the bell rings.
  Whoever has more has won; as many each is a tie, and called one. A full row brings
  more snow for the fort. Nobody is ever out: a hit is a hat of snow, a laugh, and
  on. If nothing is thrown at them for a while they stand up and call.
- **Keys.** Left and right go from wall to wall, up and down a little higher or
  lower, Space throws (hold it for a bigger ball), C or X ducks, for as long as it
  is held, Escape is the menu.

A ball keeps the wind it was thrown into, so a gust never makes the dots lie.

| Friend | Its manner |
|---|---|
| Skip, a hare | up and down quickly; its ears show over the wall |
| Barrow, a badger | slow, broad, a big ball after a long wind-up |
| Stilt, a heron | tall; lobs that come down from high |
| Nub, a mole | small, and never long where it was |
| Hattie, an owl | two throws, one after the other |
| Fennel, a fox | half of its wind-ups are only that |
| Grand, a moose | antlers that never quite hide; a big ball |
| Old Hob, a hill | the biggest ball of all |

Twelve yards, then four more, each with something: a bough full of snow to shake down on
somebody, wind and a striped sock that shows it, a sled with a parcel to knock
off, lanterns at dusk, gusts. When a yard's wins are in, friends from other
yards come over and the weather is anyone's guess.

The last four each play another way: a friend beside you who follows a good
throw with one more; a packed ball that opens into three at the top; a night
where the dots show only by lantern; and a yard dealt anew every time.

## The files

| File | Holds |
|---|---|
| `src/core/sim.ts` | The yard: balls, walls, wind, rivals, the child. Pure, seeded, a sixtieth of a second a step. |
| `src/core/rivals.ts`, `yards.ts` | Who throws how; which yard has what; how hard. |
| `src/core/kids.ts`, `strengths.ts` | Simulated children, and hands that do not think. |
| `src/core/hands.ts` | The game as `playChildren` plays it: all that a hand can do. |
| `src/core/fort.ts`, `tricks.ts` | The twenty pieces of the fort; the sixteen baubles. |
| `src/save.ts`, `src/wardrobe.ts`, `src/game/seam.ts` | What is kept, the looks, what a round earns. |
| `src/game/aim.ts` | A finger to a throw; a frame to the yard. |
| `src/game/creatures.ts`, `scene.ts`, `marks.ts` | Everything drawn. |
| `src/game/app.ts`, `words.ts`, `sound.ts` | The screens, the words, what each act sounds in the score ([`three-uneven-beats`](../../parts/music/scores/snowscuffle.ts)). |
| `src/visits.ts`, `tools/` | The career; win rates; an even climb; every screen at every size, at its fullest. |
| `src/full.ts` | A save with every field set (`npm run full-save`), for the check's `reload` and the tests. |

## Who wins

Rounds won in a hundred, by `node tools/strengths.ts 40`: a yard as it is first
met, and with twelve wins there. A child who loses meets an easier yard from the
next round on, there and a little in every other: a shorter row, and slower
friends (this table has none of that). `steady` has found the throw that hits and
does it again; `shaky` is the same with a hand that shakes; `keys` and `mouse` never
move a hair. `stands` is the careful child who never ducks, and `ducks` the same one
who ducks from every ball; `wild` is slow and wide and never ducks; `viewer` taps
once a second at anybody in view. The columns from `in turn` on do not look: a tap
at each wall in turn, the same with every third beat a duck, the same and down
whenever an arm goes back, big balls at each, and a big ball held at the middle wall
with a duck at every arm. Each is given the pace that suits it best.

| Yard | tapper | careless | middling | careful | steady | shaky | keys | mouse | stands | ducks | wild | viewer | in turn | turn and duck | arms | big ones | big at arms | other blind hands | seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Garden Gate | 98 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 98 | 100 | 83 | 100 | 18 | 45 | 57 | 20 | 40 | 13 | 31 |
| Garden Gate, all wins in | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 90 | 100 | 33 | 33 | 65 | 15 | 25 | 13 | 33 |
| Milk Lane | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 88 | 100 | 33 | 48 | 48 | 20 | 20 | 10 | 34 |
| Milk Lane, all wins in | 98 | 93 | 100 | 100 | 100 | 100 | 100 | 100 | 90 | 100 | 57 | 100 | 25 | 48 | 63 | 18 | 8 | 3 | 45 |
| Pear Orchard | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 80 | 100 | 40 | 40 | 65 | 18 | 20 | 15 | 40 |
| Pear Orchard, all wins in | 98 | 93 | 100 | 100 | 100 | 100 | 98 | 100 | 93 | 100 | 43 | 100 | 13 | 35 | 48 | 10 | 13 | 5 | 54 |
| Mill Hill | 100 | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 73 | 100 | 33 | 43 | 48 | 28 | 18 | 8 | 37 |
| Mill Hill, all wins in | 95 | 93 | 100 | 100 | 100 | 100 | 100 | 100 | 75 | 100 | 43 | 100 | 13 | 33 | 43 | 10 | 0 | 3 | 52 |
| Sled Run | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 75 | 100 | 35 | 35 | 50 | 20 | 28 | 5 | 32 |
| Sled Run, all wins in | 80 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 57 | 100 | 20 | 23 | 33 | 8 | 5 | 5 | 46 |
| Lantern Square | 100 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 98 | 100 | 45 | 100 | 18 | 15 | 60 | 8 | 30 | 5 | 41 |
| Lantern Square, all wins in | 80 | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 93 | 100 | 38 | 100 | 33 | 23 | 53 | 10 | 23 | 3 | 52 |
| Fox Hedge | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 98 | 100 | 85 | 100 | 28 | 43 | 68 | 35 | 33 | 8 | 44 |
| Fox Hedge, all wins in | 88 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 98 | 100 | 65 | 100 | 28 | 35 | 63 | 20 | 20 | 10 | 49 |
| Long Lake | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 80 | 100 | 20 | 43 | 70 | 15 | 13 | 5 | 48 |
| Long Lake, all wins in | 75 | 93 | 100 | 100 | 100 | 100 | 100 | 100 | 93 | 100 | 18 | 98 | 30 | 33 | 35 | 13 | 10 | 0 | 54 |
| Whisper Pines | 98 | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 90 | 100 | 53 | 100 | 5 | 33 | 65 | 10 | 53 | 5 | 49 |
| Whisper Pines, all wins in | 85 | 98 | 100 | 100 | 98 | 100 | 98 | 100 | 88 | 100 | 23 | 98 | 35 | 20 | 55 | 5 | 30 | 3 | 55 |
| Moose Meadow | 70 | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 50 | 100 | 23 | 15 | 38 | 5 | 13 | 5 | 43 |
| Moose Meadow, all wins in | 63 | 80 | 100 | 100 | 98 | 98 | 100 | 100 | 68 | 100 | 23 | 95 | 10 | 13 | 45 | 0 | 23 | 3 | 56 |
| Storm Ridge | 93 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 95 | 100 | 38 | 100 | 20 | 18 | 55 | 8 | 8 | 3 | 50 |
| Storm Ridge, all wins in | 53 | 88 | 100 | 100 | 95 | 98 | 100 | 100 | 60 | 100 | 5 | 100 | 15 | 18 | 63 | 3 | 20 | 0 | 62 |
| Hob's Hollow | 90 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 95 | 100 | 50 | 95 | 35 | 35 | 45 | 15 | 8 | 13 | 45 |
| Hob's Hollow, all wins in | 48 | 70 | 98 | 100 | 98 | 90 | 98 | 98 | 45 | 100 | 15 | 90 | 10 | 15 | 38 | 3 | 3 | 3 | 60 |
| Two by Two | 85 | 80 | 100 | 100 | 100 | 98 | 100 | 100 | 78 | 100 | 13 | 95 | 18 | 13 | 55 | 3 | 35 | 3 | 56 |
| Two by Two, all wins in | 48 | 73 | 100 | 100 | 95 | 93 | 95 | 98 | 60 | 100 | 15 | 90 | 5 | 38 | 55 | 5 | 20 | 3 | 62 |
| Burst Hill | 80 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 90 | 100 | 45 | 98 | 30 | 23 | 55 | 57 | 45 | 5 | 51 |
| Burst Hill, all wins in | 65 | 78 | 100 | 100 | 98 | 100 | 100 | 100 | 93 | 100 | 33 | 88 | 15 | 28 | 55 | 35 | 18 | 5 | 60 |
| Lantern Night | 73 | 90 | 100 | 100 | 98 | 100 | 98 | 100 | 88 | 100 | 35 | 93 | 23 | 38 | 38 | 8 | 3 | 10 | 48 |
| Lantern Night, all wins in | 35 | 60 | 100 | 100 | 85 | 93 | 88 | 100 | 28 | 100 | 3 | 83 | 10 | 35 | 40 | 0 | 13 | 5 | 61 |
| Lucky Yard | 55 | 88 | 100 | 100 | 98 | 98 | 100 | 100 | 80 | 100 | 43 | 98 | 20 | 28 | 53 | 15 | 20 | 3 | 57 |
| Lucky Yard, all wins in | 53 | 78 | 100 | 100 | 83 | 93 | 90 | 93 | 43 | 100 | 13 | 75 | 18 | 33 | 45 | 5 | 15 | 3 | 63 |

`src/core/fair.test.ts` holds this, in every yard, new and with its wins in: the
careful child of `playChildren` beats the best of the hands that do not look by
twenty rounds in a hundred or more; who ducks from every ball does better than the
same child who never does; a pull does as well as a tap by the same child, taking all
yards together; whoever is ahead at the end has won; a truer aim never wins less; and
a ball aimed true at somebody who stands there hits, by a pull or by the keys. A tap
or a click is a soft lob, a little off by design, and now and then lands beside.

## What is new, and when

A hundred visits of three rounds, really played, tapping only Play, the save
stored and loaded between them (`node tools/career.ts --table <child>`). Wins
are counted, and are not news.

A five-year-old who taps:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 2 | 3 | 3 | 3 | 9 |
| 5 | 6 | 5 | 6 | 8 | 5 | 15 | 17 |
| 10 | 9 | 6 | 9 | 9 | 11 | 30 | 14 |
| 20 | 12 | 8 | 13 | 9 | 12 | 55 | 10 |
| 50 | 14 | 8 | 18 | 10 | 15 | 134 | 11 |
| 100 | 16 | 8 | 20 | 10 | 19 | 253 | 8 |

The longest wait for something new: 8 sessions.

A careless child:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 2 | 2 | 3 | 3 | 8 |
| 5 | 6 | 5 | 6 | 6 | 5 | 15 | 16 |
| 10 | 9 | 6 | 9 | 7 | 10 | 30 | 13 |
| 20 | 12 | 8 | 12 | 8 | 11 | 59 | 10 |
| 50 | 14 | 8 | 18 | 10 | 15 | 142 | 14 |
| 100 | 16 | 8 | 20 | 11 | 19 | 275 | 9 |

The longest wait for something new: 8 sessions.

A careful one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 2 | 5 | 3 | 3 | 11 |
| 5 | 6 | 5 | 6 | 8 | 5 | 15 | 15 |
| 10 | 9 | 6 | 9 | 9 | 11 | 30 | 14 |
| 20 | 12 | 8 | 12 | 10 | 12 | 60 | 10 |
| 50 | 14 | 8 | 18 | 10 | 15 | 150 | 11 |
| 100 | 16 | 8 | 20 | 10 | 19 | 300 | 8 |

The longest wait for something new: 8 sessions.

## What is kept

Wins and rounds by yard, how far each yard has eased, hits, snow, the fort,
baubles, friends met, looks owned and worn, what is new and not yet told,
rounds toward the next parcel. A round left in the middle keeps its hits and is
no loss.
