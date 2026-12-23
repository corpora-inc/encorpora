# Snowscuffle

A snowball fight. You are a creature made of snow behind a snow wall; a hare, a
badger, a heron and others are behind theirs. Pull back and let go, and the
ball flies where the dots said. When an arm goes back over there, tap your wall
and duck: down behind it you are safe, and you make snowballs more than three times as fast.

Built on the arcade's [parts](../../parts/README.md). `internal`; nobody has
heard it, no child has played it.

## How it plays

- **Throw.** Pull back like a sling, or push the way it should go: either is
  right, and the dots say. A tap is a soft lob at that place, a little off, for
  a child who only taps. An aim that passes close by somebody goes to them, more so
  on a small screen, and the dots show it.
- **Hold longer** and the ball in the mittens grows. The biggest takes the snow
  of two, and bursts: it
  gets whoever stands beside, and knocks a wall down for a while. Holding, you
  stand in the open.
- **Duck.** On the press. Down in time is down until it is over: one tap when an
  arm goes back is safe from every friend. With nothing coming you are up again soon.
- **Snowballs** lie by the wall, four at most. An empty pile throws nothing
  until there is snow. A ball that hits gives a snowball back, so it is
  misses that empty the pile: looking pays. Settled behind the wall they are made
  quickly; bobbing up and down makes none.
- **The other side** pops up, looks, winds up where a child can see it (an arm,
  a lean, three strokes over it, a drum) and throws. One at a time till late.
  Behind a wall is safe over there too, but from the biggest ball. A throw they
  have seen twice lately they lean out of the way of, and so with clicks in one
  very same place, or big balls tossed at one; an arm that throws at nothing is
  watched. Taps one on top of the other go wide and are easily dodged. Hit twice
  in one place, a friend comes up in another.
- **A round** ends when a side has its hits, or when the sun is down and the
  bell rings. Nobody is ever out: a hit is a hat of snow, a laugh, and on.
- **Keys.** Arrows or WASD aim, Space throws (hold it for a bigger ball), C or
  X ducks, for as long as it is held, Escape is the menu.

A ball keeps the wind it was thrown into, so a gust never makes the dots lie.

| Friend | Its manner |
|---|---|
| Skip, a hare | up and down quickly; its ears show over the wall |
| Barrow, a badger | slow, broad, a big ball after a long wind-up |
| Stilt, a heron | tall; lobs that come down from high |
| Nub, a mole | small, and seldom where it was |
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

Rounds won in a hundred, by `node tools/strengths.ts 200`: a yard as it is
first met, and with twenty wins there. A child who loses meets an easier yard
from the next round on, there and a little in every other (this table has none
of that). The columns from `taps` on do not think: taps anywhere, pulls
anywhere, one same throw, two in turn, a click where somebody stood, taps at
all three stands in turn with a duck now and then, and big balls tossed at
them. How hard each yard is comes from `node tools/even.ts`: the mean of the
four children falls gently from the first to the last.

| Yard | tapper | careless | middling | careful | taps | pulls | one key | two throws | one place | mash | big ones | seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Garden Gate | 99 | 98 | 100 | 100 | 0 | 3 | 0 | 0 | 0 | 14 | 1 | 45 |
| Garden Gate, all wins in | 87 | 78 | 93 | 96 | 0 | 4 | 0 | 1 | 0 | 5 | 8 | 49 |
| Milk Lane | 96 | 90 | 100 | 100 | 0 | 0 | 0 | 2 | 0 | 5 | 5 | 49 |
| Milk Lane, all wins in | 77 | 72 | 93 | 93 | 0 | 0 | 0 | 2 | 0 | 3 | 1 | 56 |
| Pear Orchard | 92 | 96 | 100 | 100 | 5 | 22 | 0 | 0 | 0 | 39 | 33 | 38 |
| Pear Orchard, all wins in | 72 | 81 | 98 | 100 | 2 | 3 | 0 | 0 | 0 | 21 | 14 | 43 |
| Mill Hill | 88 | 87 | 98 | 100 | 0 | 1 | 0 | 1 | 0 | 5 | 5 | 57 |
| Mill Hill, all wins in | 57 | 52 | 78 | 92 | 0 | 0 | 0 | 0 | 0 | 4 | 3 | 59 |
| Sled Run | 75 | 82 | 100 | 100 | 1 | 12 | 0 | 0 | 0 | 14 | 16 | 54 |
| Sled Run, all wins in | 54 | 53 | 92 | 97 | 1 | 1 | 0 | 0 | 0 | 8 | 5 | 56 |
| Lantern Square | 54 | 68 | 99 | 100 | 0 | 2 | 0 | 0 | 0 | 9 | 2 | 61 |
| Lantern Square, all wins in | 30 | 37 | 87 | 90 | 0 | 2 | 0 | 0 | 0 | 6 | 7 | 59 |
| Fox Hedge | 57 | 80 | 98 | 98 | 2 | 3 | 0 | 0 | 0 | 18 | 11 | 55 |
| Fox Hedge, all wins in | 50 | 66 | 98 | 100 | 1 | 5 | 0 | 0 | 0 | 15 | 16 | 53 |
| Long Lake | 63 | 75 | 96 | 100 | 1 | 2 | 0 | 0 | 0 | 14 | 8 | 55 |
| Long Lake, all wins in | 40 | 51 | 84 | 94 | 0 | 0 | 0 | 0 | 0 | 8 | 10 | 58 |
| Whisper Pines | 60 | 90 | 99 | 100 | 2 | 3 | 0 | 0 | 0 | 23 | 6 | 60 |
| Whisper Pines, all wins in | 40 | 67 | 98 | 100 | 0 | 4 | 0 | 0 | 0 | 13 | 5 | 60 |
| Moose Meadow | 65 | 60 | 98 | 99 | 0 | 0 | 0 | 0 | 0 | 6 | 4 | 60 |
| Moose Meadow, all wins in | 42 | 39 | 87 | 90 | 0 | 1 | 0 | 0 | 0 | 3 | 2 | 63 |
| Storm Ridge | 54 | 70 | 94 | 98 | 0 | 2 | 0 | 0 | 0 | 20 | 7 | 59 |
| Storm Ridge, all wins in | 28 | 46 | 84 | 91 | 0 | 0 | 0 | 0 | 0 | 3 | 1 | 63 |
| Hob's Hollow | 54 | 55 | 97 | 97 | 0 | 2 | 0 | 0 | 0 | 5 | 4 | 62 |
| Hob's Hollow, all wins in | 28 | 24 | 69 | 73 | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 64 |
| Two by Two | 63 | 66 | 88 | 88 | 3 | 5 | 0 | 0 | 0 | 36 | 4 | 63 |
| Two by Two, all wins in | 56 | 58 | 85 | 77 | 1 | 2 | 0 | 0 | 0 | 19 | 3 | 63 |
| Burst Hill | 43 | 59 | 95 | 100 | 0 | 1 | 0 | 0 | 0 | 12 | 1 | 64 |
| Burst Hill, all wins in | 15 | 17 | 72 | 88 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 64 |
| Lantern Night | 52 | 62 | 84 | 92 | 1 | 0 | 0 | 0 | 0 | 7 | 9 | 59 |
| Lantern Night, all wins in | 37 | 38 | 85 | 92 | 0 | 1 | 0 | 0 | 0 | 9 | 7 | 63 |
| Lucky Yard | 39 | 44 | 78 | 90 | 1 | 1 | 0 | 1 | 0 | 15 | 4 | 62 |
| Lucky Yard, all wins in | 36 | 25 | 69 | 73 | 1 | 1 | 0 | 0 | 0 | 7 | 1 | 63 |

With the easing, over 240 rounds of tapping only Play, a tapper and a careless
child win about seven rounds in ten, and never had more than five in a row
without a win; a careful one wins nineteen in twenty.

`src/core/fair.test.ts` plays `playChildren` in every yard, new, with its wins
in, and eased as far as it goes: the careful child beats the best of the hands
that do not think by twenty rounds in a hundred or more, and the careless one
beats them all. One yard is not held to that when fully eased: in Two by Two the
friend on the child's side then wins the round for whoever taps.

## What is new, and when

A hundred visits of three rounds, really played, tapping only Play, the save
stored and loaded between them (`node tools/career.ts --table <child>`). Wins
are counted, and are not news.

A careless child:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 2 | 3 | 3 | 7 |
| 5 | 5 | 4 | 5 | 9 | 5 | 12 | 17 |
| 10 | 7 | 6 | 7 | 9 | 11 | 23 | 12 |
| 20 | 11 | 7 | 10 | 10 | 11 | 44 | 9 |
| 50 | 14 | 8 | 16 | 10 | 15 | 118 | 14 |
| 100 | 16 | 8 | 20 | 10 | 19 | 222 | 10 |

The longest wait for something new: 8 sessions.

A middling one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 6 | 3 | 3 | 11 |
| 5 | 6 | 5 | 5 | 8 | 4 | 15 | 13 |
| 10 | 9 | 6 | 7 | 9 | 11 | 29 | 14 |
| 20 | 12 | 8 | 11 | 10 | 12 | 58 | 11 |
| 50 | 14 | 8 | 16 | 10 | 15 | 138 | 10 |
| 100 | 16 | 8 | 20 | 10 | 19 | 272 | 10 |

The longest wait for something new: 8 sessions.

A careful one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 6 | 3 | 3 | 11 |
| 5 | 6 | 5 | 5 | 8 | 4 | 15 | 13 |
| 10 | 9 | 6 | 7 | 9 | 11 | 30 | 14 |
| 20 | 12 | 8 | 10 | 9 | 12 | 60 | 9 |
| 50 | 14 | 8 | 16 | 10 | 15 | 146 | 12 |
| 100 | 16 | 8 | 20 | 10 | 19 | 284 | 10 |

The longest wait for something new: 8 sessions.

## What is kept

Wins and rounds by yard, how far each yard has eased, hits, snow, the fort,
baubles, friends met, looks owned and worn, what is new and not yet told,
rounds toward the next parcel. A round left in the middle keeps its hits and is
no loss.
