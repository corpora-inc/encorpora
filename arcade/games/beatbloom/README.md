# Beatbloom

A bed of earth is a grid: time one way, pitch the other. Tap a square and a
flower comes up and sings; every time the light crosses the bed it sings again.
There is nothing to win and nothing to lose. The band under it, the tuning and
every sound are the arcade's own music engine ([`parts/music`](../../parts/music)),
and this is the game where a child plays it.

What makes it ours is the **wind**. It takes the child's tune and plays it back
as something they did not make: behind itself, upside down, backwards, twice as
slow and an octave under. Its petals lie on the bed where its notes are, so the
turn can be seen as well as heard.

## The first ten seconds

One tap leaves the title. Two flowers are already in the bed and the light is
crossing them. A hand taps an empty square. That is all there is to know.

## Playing

- **Tap** to plant, tap a flower to pull it. **Draw** a finger along the bed to
  plant a run, from an empty square or on from a flower. A stroke never pulls.
- **Two beds**: flowers, and drums (a gourd booms, a mushroom taps, a pod
  rattles). Both show where there is room; on a phone a button goes between them.
- **The shed**, a button for each: which flower (the instrument), which drums are
  under it, the watering can (one, two or three drops: how quick), the wind, the
  bed, the rake. A button is there only when there is a choice, and a red bud on
  it means something new.
- **The rake** clears a bed. After a flower is pulled, or on a bed just raked, it is
  the way back: each pull, or the whole bed.
- **The dancer** hears the shape of the tune: stairs going up make it spin, a bed
  that is the same from both ends makes it bow, three low drums make it stomp.
  Each of the five has its own manner in all seven dances. Now and then it dreams of a dance it has not found, with a picture of a bed that
  brings it. A child may take that up or leave it.
- **A guest** who comes along brings a tune: the last one the child left in the guest's
  own bed. It sings it in every fourth round, in the tuning of the bed it is visiting,
  and the wind makes way. So a finished tune has somewhere to go, and two of a child's
  tunes make a longer piece. Tap the dancer to change guests.

On a tall frame time runs down the bed, on a wide one across, so that no square is
ever less than 44 px. Keys: arrows, Space or Enter; over the edge of one bed is the
other; 1 to 6 are the shed; Escape goes home.

## The five beds

| Bed | Its notes | Round | Dancer |
|---|---|---|---|
| Meadow | harmonics 8 9 10 12 14 of one string | eight, in twos | Dot, a beetle |
| Bronze | a slendro of 1/1 8/7 21/16 3/2 12/7 | eight, in fours | Clonk, a bell |
| Monsoon | the five of Hamsadhwani, 1/1 9/8 5/4 3/2 15/8 | seven: 3 and 2 and 2 | Stilt, a wading bird |
| Lanterns | five of maqam Bayati in its own cents: 0 498 702 996, and the second above, 1350 | eight, in twos | Zig, a paper lizard |
| Echo Cave | harmonics 6 7 8 9 10 of one string | six, in threes | Oom, mostly ears |

The same flowers can be moved from bed to bed: the child hears their own tune in
another of the world's tunings. A shorter bed leaves the end of a tune unheard and
never drops it. The score is [`five-beds`](../../parts/music/scores/beatbloom.ts).

## In time

`src/game/sequencer.ts` is the engine's conductor with one more player. When it
hands out a bar, the bar's flowers go with it, on its grid exactly. The tests drive
it with the engine's own late, uneven ticks:

- each flower sounds once a round, on its column to a billionth of a second, in all
  five beds at all three speeds, and is always handed out before its time;
- a tap sounds within 12 ms; planted just ahead of the light it is still heard with
  it, and planted as the light arrives it is not struck twice (`NEAR`, 120 ms);
- pulled, it is taken back out of what was already written;
- raked, the bed is still at once;
- a tap in a bed just come to is heard: its instruments are made while the one before
  plays, and if one is late the flower is struck as soon as it is there;
- in every bed, under every wind and with a guest, no two notes struck together are
  nearer than 170 cents unless they are one (`friendly` in `src/core/winds.ts`);
- the fullest bed, at the quick speed, never strikes more than twice the power of one flower
  at any moment, nor more than eight strikes;
- every note is checked against ratios written out a second time in the test.

With the sound off the light keeps the same time by itself, and everything else
is the same.

## What is new, and when

A round of the light over a tune not heard yet in this visit, or a wind not heard on it,
with three things in the bed, makes the garden grow by one. So making and listening bring
new things; waiting does not, nor does one flower pulled and planted again. A shape brings
more: the first time in a visit that a bed makes its dancer spin, tumble, bow or stomp, the
garden grows by five besides. Thirty-one things come up (`src/core/grow.ts`): beds, instruments, drums, winds,
and dancers who will come along to other beds. In a child's first twelve visits the
garden has also grown overnight, so the next is always near. Each of the five dancers has
seven dances to find, and there are twenty duets of a guest and a bed.

Two minutes a visit, with no points and no problems. The simulated child taps Play, goes
on to another bed every second visit, takes a new pot every fourth until the shelf is full,
and taps the dancer every third
(`npm run career -- --table careless`, `middling`, `careful`). Each cell is things,
duets, dances, and what is new since the row above:

| Visit | Careless | Middling | Careful |
|---|---|---|---|
| 1 | 1, 0, 2 (+3) | 2, 0, 3 (+5) | 5, 0, 7 (+12) |
| 5 | 6, 0, 6 (+9) | 9, 0, 8 (+12) | 15, 0, 12 (+15) |
| 10 | 11, 0, 6 (+5) | 16, 2, 12 (+13) | 20, 1, 21 (+15) |
| 20 | 17, 2, 13 (+15) | 20, 3, 19 (+12) | 24, 3, 35 (+20) |
| 50 | 22, 5, 17 (+12) | 26, 4, 34 (+22) | 30, 12, 35 (+15) |
| 100 | 27, 10, 18 (+11) | 31, 8, 35 (+10) | 31, 15, 35 (+4) |
| longest wait in 100 | 12 visits | 9 | 36, after the fiftieth |

Does thought bring more than a hand that goes anywhere? One visit of 72 taps, sixty times over
(`TABLE=1 npm test` prints it): things that came up and dances found. The one who thinks copies
the dancer's dream.

| Child | First visit | A garden long grown |
|---|---|---|
| Taps anywhere | 7.4 | 4.4 |
| One key again and again | 0 | 0 |
| Sweeps along the rows | 7 | 4 |
| Thinks about half the time | 9.9 | 6 |
| Thinks | 12 | 8 |

`src/game/seam.test.ts` holds all three to the bar over fifty visits. The same
dance in another bed is counted as new: it is another dancer's, but it is found the same way.

## What is kept

Every pot (a tune, its drums, its bed, its instrument, its speed, its wind, and what was
last raked), twelve to a child, as the finger lifts. A full shelf makes no more: nothing is
ever thrown out to make room. If the same pot is changed on two devices at once, the one
that stores last keeps its version. Also kept: what has come up, what has not been tried,
the dances and duets found, who comes along, and the instrument and drums last chosen in each bed.

A **seed packet** waits on the pots' page once two things have come up: a problem, and the
next thing on a right answer. It is only ever an offer. Nothing is sold.

| File | Holds |
|---|---|
| `src/core/` | Beds, strokes, winds, dances, growing: pure, no sound, no screen. |
| `src/game/sequencer.ts` | The child's notes in the engine's time. |
| `src/game/sound.ts` | The five bands, and what the hand says to them. |
| `src/game/seam.ts` | What planting earns. |
| `src/game/layout.ts`, `art.ts`, `app.ts` | Where, how it looks, and the screens. |
| `src/full.ts` | A garden long lived in, and one with everything found: for the tests, the check's `reload` and the layout walk. |
