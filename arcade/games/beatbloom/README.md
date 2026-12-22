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
  plant a run. A stroke does one thing, planting or pulling, and changes each
  square once.
- **Two beds**: flowers, and drums (a gourd booms, a mushroom taps, a pod
  rattles). Both show where there is room; on a phone a button goes between them.
- **The shed**, a button for each: which flower (the instrument), which drums are
  under it, the watering can (one, two or three drops: how quick), the wind, the
  bed, the rake. A button is there only when there is a choice, and a red bud on
  it means something new.
- **The rake** clears a bed. On a bare bed it brings back what was cleared.
- **The dancer** hears the shape of the tune: stairs going up make it spin, a bed
  that is the same from both ends makes it bow, three low drums make it stomp.
  Now and then it dreams of a dance it has not found, with a picture of a bed that
  brings it. A child may take that up or leave it.

On a tall frame time runs down the bed, on a wide one across, so that no square is
ever less than 44 px. Keys: arrows, Space or Enter; over the edge of one bed is the
other; 1 to 6 are the shed; Escape goes home.

## The five beds

| Bed | Its notes | Round | Dancer |
|---|---|---|---|
| Meadow | harmonics 8 9 10 12 14 of one string | eight, in twos | Dot, a beetle |
| Bronze | a slendro of 1/1 8/7 21/16 3/2 12/7 | eight, in fours | Clonk, a bell |
| Monsoon | the five of Hamsadhwani, 1/1 9/8 5/4 3/2 15/8 | seven: 3 and 2 and 2 | Stilt, a wading bird |
| Lanterns | the first five of maqam Bayati, in its own cents | eight, in twos | Zig, a paper lizard |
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
- every note is checked against ratios written out a second time in the test.

With the sound off the light keeps the same time by itself, and everything else
is the same.

## What is new, and when

A round of the light over a bed changed since the last one, with three things in it,
makes the garden grow by one. So planting and listening bring new things; waiting does
not. Thirty-one things come up (`src/core/grow.ts`): beds, instruments, drums, winds,
and dancers who will come along to other beds. In a child's first twelve visits the
garden has also grown overnight, so the next is always near. Each of the five dancers has
seven dances to find.

Two minutes a visit, tapping only Play, with no points and no problems
(`npm run career -- --table careless`, `middling`, `careful`). "Things" and "dances"
are how many of each by then:

| Visit | Careless | Middling | Careful |
|---|---|---|---|
| 1 | 1 things, 2 dances, 3 new | 1 things, 3 dances, 4 new | 3 things, 7 dances, 10 new |
| 5 | 6 things, 6 dances, 9 new | 8 things, 9 dances, 13 new | 14 things, 19 dances, 23 new |
| 10 | 11 things, 9 dances, 8 new | 15 things, 15 dances, 13 new | 19 things, 27 dances, 13 new |
| 20 | 17 things, 12 dances, 9 new | 20 things, 24 dances, 14 new | 23 things, 34 dances, 11 new |
| 50 | 22 things, 13 dances, 6 new | 25 things, 33 dances, 14 new | 29 things, 35 dances, 7 new |
| 100 | 27 things, 18 dances, 10 new | 30 things, 35 dances, 7 new | 31 things, 35 dances, 2 new |

"New" counts from the row above.

`src/game/seam.test.ts` holds all three to the bar over fifty visits. After about sixty
visits a careful child has found everything; what is left then is the instrument itself.

## What is kept

Every pot (a tune, its drums, its bed, its instrument, its speed, its wind, and what was
last raked), twelve to a child, as the finger lifts. A full shelf makes no more: nothing is
ever thrown out to make room. If the same pot is changed on two devices at once, the one
that stores last keeps its version. Also kept: what has come up, what has not been tried,
the dances found, and who comes along.

A **seed packet** waits on the pots' page once two things have come up: a problem, and the
next thing on a right answer. It is only ever an offer. Nothing is sold.

| File | Holds |
|---|---|
| `src/core/` | Beds, strokes, winds, dances, growing: pure, no sound, no screen. |
| `src/game/sequencer.ts` | The child's notes in the engine's time. |
| `src/game/sound.ts` | The five bands, and what the hand says to them. |
| `src/game/seam.ts` | What planting earns. |
| `src/game/layout.ts`, `art.ts`, `app.ts` | Where, how it looks, and the screens. |
| `src/full.ts` | A garden long lived in, for the tests and the layout walk. |
