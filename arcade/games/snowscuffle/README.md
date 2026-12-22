# Snowscuffle

A snowball fight. You are a creature made of snow behind a snow wall; a hare, a
badger, a heron and others are behind theirs. Pull back and let go, and the
ball flies where the dots said. When an arm goes back over there, tap your wall
and duck: down behind it you are safe, and you make snowballs four times as fast.

Built on the arcade's [parts](../../parts/README.md). `internal`; nobody has
heard it, no child has played it.

## How it plays

- **Throw.** Pull back like a sling, or push the way it should go: either is
  right, and the dots say. A tap is a soft lob at that place, a little off, for
  a child who only taps. An aim that passes close by somebody goes to them, more so
  on a small screen, and the dots show it.
- **Hold longer** and the ball in the mittens grows. The biggest bursts: it
  gets whoever stands beside, and knocks a wall down for a while. Holding, you
  stand in the open.
- **Duck.** On the press. Down in time is down until it is over: one tap when an
  arm goes back is safe from every friend. With nothing coming you are up again soon.
- **Snowballs** lie by the wall, four at most. An empty pile throws nothing
  until there is snow. A ball that hits gives its snow back, so only misses empty
  the pile: looking pays.
- **The other side** pops up, looks, winds up where a child can see it (an arm,
  a lean, three strokes over it, a drum) and throws. One at a time till late.
  Behind a wall is safe over there too, but from the biggest ball. A throw they
  have seen twice lately they lean out of the way of; an arm that throws at
  nothing is watched.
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
| `src/core/fort.ts`, `tricks.ts` | The twenty pieces of the fort; the sixteen baubles. |
| `src/save.ts`, `src/wardrobe.ts`, `src/game/seam.ts` | What is kept, the looks, what a round earns. |
| `src/game/aim.ts` | A finger to a throw; a frame to the yard. |
| `src/game/creatures.ts`, `scene.ts`, `marks.ts` | Everything drawn. |
| `src/game/app.ts`, `words.ts`, `sound.ts` | The screens, the words, what each act sounds in the score ([`three-uneven-beats`](../../parts/music/scores/snowscuffle.ts)). |
| `src/visits.ts`, `tools/` | The career; win rates; an even climb; every screen at every size. |

## Who wins

Rounds won in a hundred, by `node tools/strengths.ts 200`: a yard as it is
first met, and with twenty wins there. A child who loses meets an easier yard
from the next round on (this table has none of that). The last four columns do
not think: taps anywhere, pulls anywhere, one same throw, and two in turn. How
hard each yard is comes from `node tools/even.ts`: the mean of three children
falls gently from the first to the last.

| Yard | tapper | careless | middling | careful | taps | pulls | one key | two throws | seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Garden Gate | 100 | 98 | 100 | 100 | 56 | 21 | 0 | 0 | 45 |
| Garden Gate, all wins in | 97 | 86 | 98 | 98 | 12 | 12 | 0 | 0 | 42 |
| Milk Lane | 100 | 98 | 100 | 100 | 21 | 26 | 0 | 1 | 44 |
| Milk Lane, all wins in | 93 | 82 | 97 | 94 | 8 | 10 | 0 | 0 | 52 |
| Pear Orchard | 95 | 83 | 100 | 100 | 60 | 60 | 0 | 0 | 41 |
| Pear Orchard, all wins in | 95 | 76 | 98 | 99 | 59 | 40 | 0 | 0 | 44 |
| Mill Hill | 99 | 97 | 100 | 100 | 19 | 20 | 0 | 1 | 51 |
| Mill Hill, all wins in | 82 | 68 | 85 | 95 | 25 | 11 | 0 | 0 | 56 |
| Sled Run | 85 | 59 | 98 | 100 | 14 | 8 | 0 | 0 | 56 |
| Sled Run, all wins in | 67 | 42 | 92 | 94 | 19 | 9 | 0 | 0 | 57 |
| Lantern Square | 76 | 66 | 96 | 96 | 8 | 5 | 0 | 0 | 61 |
| Lantern Square, all wins in | 46 | 34 | 82 | 87 | 12 | 3 | 0 | 0 | 62 |
| Fox Hedge | 53 | 68 | 90 | 98 | 19 | 18 | 0 | 0 | 62 |
| Fox Hedge, all wins in | 50 | 48 | 88 | 96 | 30 | 18 | 0 | 1 | 59 |
| Long Lake | 46 | 52 | 86 | 97 | 21 | 18 | 0 | 0 | 59 |
| Long Lake, all wins in | 25 | 19 | 64 | 81 | 7 | 6 | 0 | 0 | 63 |
| Whisper Pines | 45 | 53 | 88 | 100 | 20 | 2 | 0 | 0 | 63 |
| Whisper Pines, all wins in | 62 | 52 | 92 | 100 | 34 | 21 | 0 | 0 | 61 |
| Moose Meadow | 60 | 40 | 85 | 92 | 5 | 5 | 0 | 0 | 63 |
| Moose Meadow, all wins in | 24 | 19 | 72 | 75 | 7 | 4 | 0 | 0 | 64 |
| Storm Ridge | 43 | 40 | 83 | 95 | 21 | 8 | 0 | 0 | 61 |
| Storm Ridge, all wins in | 18 | 20 | 62 | 76 | 4 | 3 | 0 | 0 | 64 |
| Hob's Hollow | 45 | 44 | 82 | 88 | 12 | 4 | 0 | 0 | 64 |
| Hob's Hollow, all wins in | 24 | 23 | 66 | 68 | 7 | 2 | 0 | 0 | 64 |
| Two by Two | 66 | 47 | 82 | 77 | 14 | 8 | 0 | 0 | 64 |
| Two by Two, all wins in | 59 | 51 | 86 | 77 | 16 | 6 | 0 | 1 | 63 |
| Burst Hill | 51 | 28 | 83 | 95 | 18 | 13 | 0 | 0 | 64 |
| Burst Hill, all wins in | 33 | 20 | 69 | 88 | 16 | 9 | 0 | 0 | 64 |
| Lantern Night | 27 | 32 | 74 | 83 | 13 | 10 | 0 | 0 | 63 |
| Lantern Night, all wins in | 34 | 31 | 77 | 87 | 14 | 8 | 0 | 0 | 63 |
| Anybody's Yard | 47 | 41 | 80 | 81 | 17 | 13 | 2 | 3 | 62 |
| Anybody's Yard, all wins in | 33 | 25 | 70 | 74 | 12 | 9 | 0 | 1 | 63 |

## What is new, and when

A hundred visits of three rounds, really played, tapping only Play, the save
stored and loaded between them (`node tools/career.ts --table <child>`). Wins
are counted, and are not news.

A careless child:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 1 | 2 | 3 | 2 | 6 |
| 5 | 6 | 5 | 5 | 8 | 4 | 13 | 18 |
| 10 | 7 | 6 | 7 | 10 | 11 | 22 | 13 |
| 20 | 10 | 7 | 10 | 11 | 11 | 39 | 8 |
| 50 | 14 | 8 | 15 | 11 | 14 | 89 | 13 |
| 100 | 16 | 8 | 20 | 11 | 19 | 184 | 12 |

The longest wait for something new: 8 sessions.

A middling one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 4 | 3 | 3 | 9 |
| 5 | 6 | 5 | 5 | 7 | 4 | 15 | 14 |
| 10 | 8 | 6 | 7 | 9 | 11 | 28 | 14 |
| 20 | 12 | 8 | 10 | 9 | 12 | 55 | 10 |
| 50 | 14 | 8 | 16 | 10 | 15 | 130 | 12 |
| 100 | 16 | 8 | 20 | 10 | 19 | 251 | 10 |

The longest wait for something new: 8 sessions.

A careful one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 5 | 3 | 3 | 10 |
| 5 | 6 | 5 | 5 | 8 | 4 | 15 | 14 |
| 10 | 9 | 6 | 7 | 10 | 11 | 30 | 15 |
| 20 | 12 | 8 | 10 | 10 | 12 | 57 | 9 |
| 50 | 14 | 8 | 15 | 10 | 15 | 142 | 10 |
| 100 | 16 | 8 | 20 | 10 | 19 | 268 | 11 |

The longest wait for something new: 8 sessions.

## What is kept

Wins and rounds by yard, how far each yard has eased, hits, snow, the fort,
baubles, friends met, looks owned and worn, what is new and not yet told,
rounds toward the next parcel. A round left in the middle keeps its hits and is
no loss.
