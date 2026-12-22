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
  a child who only taps. It does not find a head behind a wall; an aimed ball does.
- **Hold longer** and the ball in the mittens grows. The biggest bursts: it
  gets whoever stands beside, and knocks a wall down for a while. Holding, you
  stand in the open.
- **Duck.** On the press. You cannot stay down for ever.
- **Snowballs** lie by the wall, four at most. An empty pile throws nothing
  until there is snow: tapping as fast as one can is no use.
- **The other side** pops up, looks, winds up where a child can see it (an arm,
  a lean, three strokes over it, a drum) and throws. One at a time till late.
  Whoever throws the same ball three times running is seen coming.
- **A round** ends when a side has its hits, or when the sun is down and the
  bell rings. Nobody is ever out: a hit is a hat of snow, a laugh, and on.
- **Keys.** Arrows or WASD aim, Space throws (hold it for a bigger ball), C or
  X or Shift ducks, Escape is the menu.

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

Twelve yards, each with something: a bough full of snow to shake down on
somebody, wind and a striped sock that shows it, a sled with a parcel to knock
off, lanterns at dusk, gusts. When a yard's wins are in, friends from other
yards come over and the weather is anyone's guess.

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
| `src/visits.ts`, `tools/` | The career; win rates; every screen at every size. |

## Who wins

Rounds won in a hundred, by `node tools/strengths.ts 200`: a yard as it is
first met, and with twenty wins there. A child who loses meets an easier yard
from the next round on (this table has none of that). The last three columns do
not think: taps anywhere, pulls anywhere, and one same throw for ever.

| Yard | tapper | careless | middling | careful | taps | pulls | one key | seconds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Garden Gate | 100 | 99 | 100 | 100 | 52 | 12 | 0 | 41 |
| Garden Gate, all wins in | 92 | 93 | 100 | 100 | 47 | 36 | 0 | 37 |
| Milk Lane | 100 | 100 | 100 | 100 | 67 | 64 | 0 | 31 |
| Milk Lane, all wins in | 93 | 92 | 100 | 100 | 43 | 29 | 0 | 45 |
| Pear Orchard | 90 | 94 | 100 | 100 | 84 | 78 | 0 | 35 |
| Pear Orchard, all wins in | 68 | 74 | 88 | 88 | 64 | 39 | 0 | 41 |
| Mill Hill | 85 | 81 | 100 | 100 | 65 | 60 | 0 | 38 |
| Mill Hill, all wins in | 72 | 80 | 99 | 96 | 43 | 36 | 25 | 47 |
| Sled Run | 73 | 86 | 100 | 100 | 37 | 36 | 0 | 54 |
| Sled Run, all wins in | 19 | 34 | 75 | 86 | 17 | 15 | 1 | 55 |
| Lantern Square | 65 | 66 | 94 | 99 | 13 | 15 | 0 | 56 |
| Lantern Square, all wins in | 9 | 14 | 35 | 68 | 8 | 16 | 2 | 57 |
| Fox Hedge | 47 | 84 | 100 | 100 | 23 | 40 | 1 | 52 |
| Fox Hedge, all wins in | 26 | 37 | 67 | 81 | 32 | 32 | 1 | 51 |
| Long Lake | 35 | 79 | 97 | 99 | 32 | 40 | 48 | 50 |
| Long Lake, all wins in | 7 | 17 | 42 | 59 | 9 | 16 | 0 | 58 |
| Whisper Pines | 36 | 36 | 67 | 98 | 12 | 4 | 0 | 62 |
| Whisper Pines, all wins in | 26 | 22 | 45 | 68 | 24 | 20 | 0 | 58 |
| Moose Meadow | 20 | 28 | 76 | 94 | 11 | 18 | 0 | 62 |
| Moose Meadow, all wins in | 10 | 18 | 56 | 71 | 11 | 17 | 3 | 60 |
| Storm Ridge | 4 | 12 | 38 | 65 | 6 | 15 | 0 | 61 |
| Storm Ridge, all wins in | 3 | 7 | 25 | 59 | 6 | 8 | 0 | 63 |
| Hob's Hollow | 4 | 15 | 60 | 78 | 2 | 5 | 1 | 63 |
| Hob's Hollow, all wins in | 10 | 13 | 37 | 60 | 6 | 10 | 2 | 62 |

## What is new, and when

A hundred visits of three rounds, really played, tapping only Play, the save
stored and loaded between them (`node tools/career.ts --table <child>`). Wins
are counted, and are not news.

A careless child:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 3 | 3 | 3 | 8 |
| 5 | 6 | 4 | 5 | 8 | 4 | 13 | 15 |
| 10 | 8 | 6 | 7 | 9 | 11 | 24 | 14 |
| 20 | 10 | 7 | 10 | 10 | 11 | 41 | 7 |
| 50 | 12 | 8 | 15 | 10 | 15 | 90 | 12 |
| 100 | 12 | 8 | 20 | 11 | 19 | 170 | 10 |

The longest wait for something new: 11 sessions.

A middling one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 3 | 3 | 3 | 8 |
| 5 | 6 | 5 | 5 | 7 | 4 | 15 | 15 |
| 10 | 9 | 6 | 8 | 10 | 11 | 29 | 17 |
| 20 | 11 | 7 | 10 | 11 | 12 | 49 | 7 |
| 50 | 12 | 8 | 16 | 11 | 15 | 130 | 11 |
| 100 | 12 | 8 | 20 | 12 | 19 | 232 | 9 |

The longest wait for something new: 9 sessions.

A careful one:

| Session | yard | rival | fort | bauble | look | wins | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 1 | 3 | 3 | 3 | 8 |
| 5 | 6 | 5 | 5 | 8 | 4 | 15 | 16 |
| 10 | 9 | 6 | 7 | 10 | 11 | 30 | 15 |
| 20 | 12 | 8 | 10 | 10 | 12 | 53 | 9 |
| 50 | 12 | 8 | 16 | 11 | 15 | 134 | 10 |
| 100 | 12 | 8 | 20 | 11 | 18 | 260 | 7 |

The longest wait for something new: 12 sessions.

## What is kept

Wins and rounds by yard, how far each yard has eased, hits, snow, the fort,
baubles, friends met, looks owned and worn, what is new and not yet told,
rounds toward the next parcel. A round left in the middle keeps its hits and is
no loss.
