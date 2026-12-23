# Snowscuffle

A snowball fight. You are a creature made of snow behind a snow wall; a hare, a
badger, a heron and others are behind theirs. Pull back and let go, and the
ball flies where the dots said. When an arm goes back over there, tap your wall
and duck: down behind it you are safe. The first side to fill its row of hits
wins.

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
  while. Holding, you stand in the open.
- **Duck.** On the press. Down in time is down until it is over: one tap when an
  arm goes back is safe from every friend. With nothing coming you are up again soon.
- **Snowballs** lie by the wall, four at most, and one more takes six seconds (four
  behind the wall). A throw that finds somebody gives one back, so it is throwing
  at nobody that empties the pile.
- **The other side** comes up one at a time, behind any of the three walls: first
  the top of a head, then it stands, looks, winds up where a child can see it (an
  arm, a lean, three strokes over it, a drum) and throws. Hit twice behind one
  wall, it always tries another. A ball at a wall with nobody up is heard over
  there, and they keep their heads down for a while: longer for each one more.
- **A round** is won by filling the row. If the sun goes down and the bell rings
  first, nobody has won it, whoever has more. Nobody is ever out: a hit is a hat
  of snow, a laugh, and on. If nothing is thrown at them for a while they stand up
  and call, and leave their snow where it is.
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

Rounds won in a hundred, by `node tools/strengths.ts 60`: a yard as it is first
met, and with twelve wins there. A child who loses meets an easier yard from the
next round on, there and a little in every other: fewer hits to fill the row, and
slower friends (this table has none of that). `steady` has found the throw that
hits and does it again; `shaky` is the same with a hand that shakes; `keys` and
`mouse` never move a hair. The columns from `in turn` on do not look: a tap at
each wall in turn, the same with every third beat a duck, the same and down
whenever an arm goes back, and big balls. Each is given the pace that suits it
best, from three presses a second to one in two seconds.

| Yard | tapper | careless | middling | careful | steady | shaky | keys | mouse | in turn | turn and duck | arms | big ones | other blind hands | seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Garden Gate | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 0 | 27 | 0 | 0 | 2 | 33 |
| Garden Gate, all wins in | 100 | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 23 | 23 | 13 | 22 | 7 | 33 |
| Milk Lane | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 13 | 13 | 7 | 22 | 5 | 35 |
| Milk Lane, all wins in | 100 | 83 | 100 | 100 | 100 | 100 | 100 | 100 | 17 | 7 | 2 | 8 | 0 | 45 |
| Pear Orchard | 100 | 95 | 100 | 100 | 100 | 100 | 100 | 100 | 45 | 35 | 33 | 22 | 2 | 43 |
| Pear Orchard, all wins in | 100 | 52 | 83 | 95 | 97 | 97 | 100 | 100 | 22 | 7 | 5 | 7 | 0 | 54 |
| Mill Hill | 100 | 98 | 100 | 100 | 100 | 100 | 100 | 100 | 20 | 8 | 13 | 17 | 5 | 38 |
| Mill Hill, all wins in | 100 | 73 | 97 | 100 | 100 | 100 | 100 | 100 | 10 | 3 | 5 | 7 | 2 | 50 |
| Sled Run | 100 | 92 | 100 | 100 | 100 | 100 | 100 | 100 | 22 | 13 | 12 | 30 | 3 | 39 |
| Sled Run, all wins in | 98 | 50 | 95 | 98 | 100 | 100 | 100 | 100 | 10 | 0 | 7 | 13 | 0 | 50 |
| Lantern Square | 100 | 92 | 100 | 100 | 100 | 100 | 100 | 100 | 17 | 5 | 12 | 7 | 3 | 43 |
| Lantern Square, all wins in | 100 | 53 | 98 | 100 | 100 | 98 | 100 | 100 | 17 | 0 | 8 | 5 | 0 | 52 |
| Fox Hedge | 100 | 62 | 88 | 100 | 100 | 100 | 100 | 100 | 23 | 8 | 5 | 17 | 0 | 50 |
| Fox Hedge, all wins in | 93 | 40 | 90 | 100 | 100 | 100 | 100 | 100 | 7 | 3 | 20 | 5 | 0 | 53 |
| Long Lake | 100 | 83 | 95 | 100 | 100 | 100 | 100 | 100 | 12 | 0 | 2 | 5 | 0 | 49 |
| Long Lake, all wins in | 98 | 22 | 65 | 85 | 95 | 93 | 100 | 100 | 12 | 2 | 8 | 5 | 0 | 59 |
| Whisper Pines | 100 | 67 | 90 | 100 | 100 | 100 | 100 | 100 | 23 | 5 | 10 | 8 | 3 | 51 |
| Whisper Pines, all wins in | 97 | 35 | 88 | 97 | 98 | 98 | 100 | 100 | 17 | 3 | 13 | 5 | 0 | 57 |
| Moose Meadow | 100 | 78 | 100 | 100 | 100 | 100 | 100 | 100 | 20 | 5 | 13 | 15 | 5 | 46 |
| Moose Meadow, all wins in | 87 | 10 | 83 | 98 | 100 | 100 | 98 | 100 | 7 | 0 | 5 | 7 | 0 | 58 |
| Storm Ridge | 100 | 78 | 93 | 100 | 100 | 100 | 100 | 100 | 15 | 0 | 15 | 12 | 0 | 53 |
| Storm Ridge, all wins in | 93 | 3 | 25 | 57 | 75 | 68 | 92 | 97 | 3 | 0 | 5 | 5 | 0 | 63 |
| Hob's Hollow | 97 | 42 | 92 | 100 | 100 | 100 | 100 | 100 | 13 | 3 | 12 | 13 | 3 | 51 |
| Hob's Hollow, all wins in | 85 | 2 | 35 | 65 | 83 | 92 | 97 | 95 | 5 | 3 | 3 | 2 | 0 | 62 |
| Two by Two | 100 | 62 | 97 | 100 | 100 | 100 | 100 | 100 | 17 | 0 | 3 | 15 | 0 | 53 |
| Two by Two, all wins in | 63 | 2 | 30 | 78 | 82 | 82 | 95 | 97 | 7 | 0 | 7 | 5 | 2 | 62 |
| Burst Hill | 98 | 47 | 82 | 100 | 100 | 100 | 100 | 100 | 12 | 12 | 10 | 37 | 0 | 54 |
| Burst Hill, all wins in | 68 | 3 | 42 | 75 | 78 | 72 | 92 | 100 | 5 | 2 | 7 | 10 | 0 | 62 |
| Lantern Night | 100 | 45 | 98 | 100 | 100 | 100 | 100 | 100 | 8 | 3 | 12 | 17 | 27 | 51 |
| Lantern Night, all wins in | 92 | 2 | 40 | 58 | 82 | 80 | 93 | 100 | 5 | 2 | 12 | 5 | 0 | 62 |
| Lucky Yard | 95 | 33 | 78 | 97 | 98 | 98 | 98 | 100 | 3 | 2 | 5 | 15 | 0 | 57 |
| Lucky Yard, all wins in | 55 | 3 | 20 | 33 | 57 | 55 | 68 | 90 | 7 | 0 | 7 | 3 | 0 | 63 |

`src/core/fair.test.ts` holds this: in every yard, new, with its wins in and eased
as far as it goes, the careful child of `playChildren` beats the best of the hands
that do not look by twenty rounds in a hundred or more; every child wins the first
yard nine times in ten; a truer aim never wins less; and a ball aimed true at
somebody who stands there hits, by a pull or by the keys. A tap or a click is a soft
lob, a little off by design, and now and then lands beside.

## What is new, and when

A hundred visits of three rounds, really played, tapping only Play, the save
stored and loaded between them (`node tools/career.ts --table <child>`). Wins
are counted, and are not news.

A five-year-old who taps:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 5 | 3 | 3 | 10 |
| 5 | 6 | 5 | 6 | 6 | 5 | 15 | 14 |
| 10 | 9 | 6 | 9 | 8 | 10 | 30 | 14 |
| 20 | 12 | 8 | 13 | 8 | 11 | 60 | 10 |
| 50 | 14 | 8 | 20 | 8 | 14 | 147 | 12 |
| 100 | 16 | 8 | 20 | 9 | 19 | 283 | 8 |

The longest wait for something new: 8 sessions.

A careless child:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 5 | 3 | 3 | 10 |
| 5 | 6 | 5 | 6 | 7 | 5 | 15 | 15 |
| 10 | 8 | 6 | 9 | 8 | 10 | 28 | 12 |
| 20 | 11 | 7 | 12 | 9 | 12 | 48 | 10 |
| 50 | 14 | 8 | 19 | 9 | 15 | 121 | 14 |
| 100 | 16 | 8 | 20 | 9 | 19 | 221 | 7 |

The longest wait for something new: 9 sessions.

A careful one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 5 | 3 | 3 | 10 |
| 5 | 6 | 5 | 6 | 7 | 5 | 15 | 15 |
| 10 | 9 | 6 | 9 | 8 | 10 | 30 | 13 |
| 20 | 12 | 8 | 13 | 8 | 11 | 60 | 10 |
| 50 | 14 | 8 | 20 | 10 | 15 | 149 | 15 |
| 100 | 16 | 8 | 20 | 10 | 19 | 283 | 6 |

The longest wait for something new: 9 sessions.

## What is kept

Wins and rounds by yard, how far each yard has eased, hits, snow, the fort,
baubles, friends met, looks owned and worn, what is new and not yet told,
rounds toward the next parcel. A round left in the middle keeps its hits and is
no loss.
