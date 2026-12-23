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
- **The rake** clears a bed. After a flower is pulled, or on a bed with less in it than was
  raked, it is the way back: each pull, or the whole tune, and what stood there is kept in
  its turn. A raked tune that has no place left goes into a pot of its own, in the cellar.
- **The dancer** hears the shape of the tune: stairs going up make it spin, a bed
  that is the same from both ends makes it bow, a phrase said twice makes it hop its own
  echo, low drums like steps make it stomp. Each bed has a dance of its own besides,
  that suits its round: high and low by turns in the Meadow, a great stroke on both beats
  of Bronze, a drum on each of three, two and two in Monsoon, everything between the
  beats in Lanterns, one note again and again in the Cave. Each of the five has its own
  manner in every dance. With more than one shape in a bed it does the one not danced yet.
  Now and then it dreams of a dance, with a picture of the flowers or the drums that bring
  it; if they go in the bed that is not up, the way there beckons. A child may take that
  up or leave it. On the Dancers page each dance it has found can be seen again.
- **A guest** who comes along brings a tune: the last one the child left in the guest's
  own bed. It sings it in every fourth round, in the tuning of the bed it is visiting,
  and the wind makes way. So a finished tune has somewhere to go, and two of a child's
  tunes make a longer piece. Tap the dancer to change guests.

On a tall frame time runs down the bed, on a wide one across, so that no square is
ever less than 44 px. Keys: arrows, Space or Enter; over the edge of one bed is the
other; 1 to 6 are the shed; 0, or Tab to it, is the dancer; Escape goes home.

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
with three things in the bed, makes the garden grow by one; by four if it is a line to sing,
one flower to a column and four or more. A tune made in this visit and then left to play a
whole round as it is grows it by eight, once. A shape the dancer knows grows it by five, the
first time in a visit in each bed. So making and listening bring new things; waiting does
not, nor does one flower pulled and planted again. Thirty-one things come up (`src/core/grow.ts`): beds, instruments, drums, winds,
and dancers who will come along to other beds. In a child's first twelve visits the
garden has also grown overnight, so the next is always near. There are fourteen dances, nine
that any dancer can find and one for each bed alone, and twenty duets of a guest and a bed.
A dance found again by another dancer is not counted as new.

Two minutes a visit, with no points and no problems. The simulated child taps Play, goes
on to another bed every second visit, takes a new pot every fourth until the shelf is full,
and taps the dancer every third
(`npm run career -- --table careless`, `middling`, `careful`). Each cell is things,
duets, dances, and what is new since the row above:

| Visit | Careless | Middling | Careful |
|---|---|---|---|
| 1 | 4, 0, 2 (+6) | 5, 0, 3 (+8) | 8, 0, 4 (+12) |
| 5 | 11, 0, 2 (+7) | 11, 0, 4 (+7) | 16, 0, 11 (+15) |
| 10 | 16, 0, 3 (+6) | 16, 0, 4 (+5) | 21, 0, 12 (+6) |
| 20 | 19, 2, 3 (+5) | 21, 2, 6 (+9) | 26, 3, 14 (+10) |
| 50 | 24, 8, 5 (+13) | 28, 8, 14 (+21) | 31, 9, 14 (+11) |
| 100 | 30, 11, 6 (+10) | 31, 13, 14 (+8) | 31, 13, 14 (+4) |
| longest wait in 100 | 12 visits | 10 | 32, after the fiftieth |

Does thought bring more than a hand that goes anywhere? One visit, over and over
(`TABLE=1 npm test` prints it): things that came up and dances found. The maker never looks
at the dream: it makes a tune, mostly by near steps, and stops to hear it a third of the time.

| Visit | Taps anywhere | Sweeps the rows | Makes a tune, listens | Copies the dream |
|---|---|---|---|---|
| First, 30 taps, the light after each | 6.3 | 5 | 10.4 | |
| First, 30 taps, the light after two | 4.5 | 4 | 7.9 | |
| First, 72 taps, the light after two | 7 | 6 | 10.7 | 15.6 |
| Garden long grown, 72 taps, the light after two | 3 | 2 | 4.2 | 9.6 |

One key again and again brings nothing.

`src/game/seam.test.ts` holds all three to the bar over fifty visits.

## What is kept

Every pot (a tune, its drums, its bed, its instrument, its speed, its wind, and what was
last raked), as the finger lifts. The shelf takes eleven. Then the place for a new pot shows
a full one, and a tap on it is the way to put one in the cellar, with all that is in it; any
of those comes back with a tap. Nothing is ever thrown out to make room. If the same pot is changed on two devices at once, the one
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
| `src/game/lines.ts` | What is said more than once, in many forms. |
| `src/game/layout.ts`, `art.ts`, `app.ts` | Where, how it looks, and the screens. |
| `src/full.ts` | A garden long lived in, and one with everything found: for the tests, the check's `reload` and the layout walk. |
