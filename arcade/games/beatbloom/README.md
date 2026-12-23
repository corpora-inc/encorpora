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
- **The rake** clears a bed in one tap, whatever is in it. Beside the way home stands the
  **way back**: each flower pulled, then the last four rakings, one after another and round.
  Looking never changes their order. When there is a fifth, the one made longest ago goes to
  the **basket**, and the child is shown it go. The basket stands first in the cellar and
  holds the last ninety-six; a tap plants one in a pot of its own. One that must leave it is seen to go.
- **The dancer** hears the shape of the tune: stairs going up make it spin, a bed
  that is the same from both ends makes it bow, a phrase said twice makes it hop its own
  echo, low drums like steps make it stomp. Each bed has a dance of its own besides,
  that suits its round: high and low by turns in the Meadow, a great stroke on both beats
  of Bronze, a drum on each of three, two and two in Monsoon, everything between the
  beats in Lanterns, one note again and again in the Cave. Each of the five has its own
  manner in every dance. With more than one shape in a bed it does the one not danced yet.
  Now and then it dreams of a dance: a sign over its head, and no more, for the bed is the
  child's. Touched, it shows the dream on the bed: a broken line round each square where
  something goes, with the ghost of what goes there, while what does not belong grows faint.
  It stays while it is being planted. Touched again once it has been seen, or raked, it is put down. If it goes in
  the bed that is not up, the way there beckons. A child may take that up or leave it. On the Dancers page each dance it has found can be seen again.
- **Chords and grooves** are found too. Two or three flowers in a column that ring together,
  by their ratios in that bed's own tuning (`src/core/harmony.ts`), light up the first time
  the child stops to hear the tune they are in, one a round; so does a beat in which every drum keeps to its place, or a
  phrase of drums said twice. Each bed has from four to eleven chords and five grooves, on
  the other side of its dancer's page, where a tap says a chord again.
- **Hats** are given to the dancers, one after another, for as long as the garden grows, and
  no two of the first 280 are alike. The newest is put on; the child may choose another, or none.
- **Moths** come to a garden that sings, for as long as there is one. No two of thousands
  look alike. Each brings a small tune, to be heard on its page, or planted in a new pot and
  gone on with. The last three fly about over the bed. A dancer with no dance left to find
  dreams of the next moth's tune, and planting it brings the moth. That dream stays the same
  until its tune is made, whoever else comes meanwhile, and while it is being planted it
  stays in sight.
- **A guest** who comes along brings a tune: the last one the child left in the guest's
  own bed. It sings it in every fourth round, in the tuning of the bed it is visiting,
  and the wind makes way. So a finished tune has somewhere to go, and two of a child's
  tunes make a longer piece. Tap the guest to change it, or choose on a dancer's page. Asking the dancer for its dream leaves the guest where it is.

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
never drops it. The score is [`five-beds`](../../parts/music/scores/beatbloom.ts). Each bed
is music of another kind: a walk with a weave in eleven over it (Meadow); a slow core that a
gong closes, and two hands that interlock (Bronze); a flute with no drum, then the beat, then
strings like rain (Monsoon); a refrain between verses that a reed and a zither tell together
(Lanterns); a call that comes back twice from farther off, and then nearly nothing (the Cave).
Whoever sings in a bed does so while it is nearly bare, under the child's octave or over it,
and stops as the child's own tune fills it. Under a full bed each keeps one quiet voice of its
own out of the child's octave: the weave, the two hands, a low flute, a reed that glows, a
murmur that comes back.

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
with three things in the bed, makes the garden grow. What is made counts for more than what is
strewn (`src/core/harmony.ts`, with tunes children know as its tests): five flowers or so that
move from column to column, with rests where the child likes and a chord to end on; one note in
a rhythm; chords side by side, or with rests on the beats; a groove, its drums by turns or
struck together. Any change grows the garden by one, once the light has crossed it; when nothing
is made of it, only five times in a visit. **Stopping to hear what is made grows it by
twenty**: it plays on as it is for longer than this hand has lately waited between one change
and the next, and never for more than four times round, so that a slow hand and a quick one are
asked for the same. A groove alone
is worth half as much again, as it has fewer other finds. A chord lights up when the tune it is
in is left to play, one a round. A shape the dancer knows, and each kind of groove, adds five, the first
time in a visit in each bed. So making and listening bring new things; waiting does
not, nor does one flower pulled and planted again. Thirty-one things come up (`src/core/grow.ts`): beds, instruments, drums, winds,
and dancers who will come along to other beds. In a child's first twelve visits the
garden has also grown overnight, so the next is always near, and every night after by a little. From the first weeks on a moth
comes at every sixtieth step and a hat at every fifty-fifth, and neither ends. There are fourteen dances, nine
that any dancer can find and one for each bed alone, and twenty duets of a guest and a bed.
A dance found again by another dancer is not counted as new.

Two minutes a visit, with no points and no problems. The simulated child taps Play, goes
on to another bed every second visit, takes a new pot every fourth until the shelf is full,
and taps the dancer every third
(`npm run career -- --table careless`, `middling`, `careful`). Each cell is moths,
hats, chords, grooves, things, duets, dances, and what is new since the row above:

| Visit | Careless | Middling | Careful |
|---|---|---|---|
| 1 | 0, 0, 1, 0, 5, 0, 2 (+8) | 0, 0, 1, 0, 4, 0, 3 (+8) | 0, 0, 0, 0, 6, 0, 4 (+10) |
| 5 | 4, 2, 4, 3, 12, 0, 2 (+19) | 3, 1, 6, 2, 11, 0, 4 (+19) | 8, 7, 2, 4, 15, 0, 11 (+37) |
| 10 | 11, 10, 8, 3, 17, 0, 3 (+25) | 9, 9, 7, 2, 16, 0, 5 (+21) | 24, 18, 3, 6, 20, 0, 12 (+36) |
| 20 | 19, 19, 10, 4, 20, 0, 4 (+24) | 17, 18, 9, 4, 20, 0, 6 (+26) | 56, 37, 7, 9, 26, 2, 14 (+68) |
| 50 | 34, 36, 14, 6, 26, 6, 5 (+51) | 39, 41, 16, 6, 27, 7, 14 (+76) | 181, 81, 25, 15, 31, 12, 14 (+208) |
| 100 | 56, 60, 21, 10, 31, 12, 7 (+70) | 88, 80, 27, 11, 31, 13, 14 (+114) | 356, 147, 36, 18, 31, 15, 14 (+258) |
| longest wait in 100 | 2 visits | 2 | none |

Does thought bring more than a hand that goes anywhere? One visit, forty times over, in every
bed: what came up, and dances, chords and grooves found. The makers never look at the dream, and
stop to hear a third of the time; the slow ones hear the light cross twice between taps. The
marcher plants two flowers in one column after another and never stops: it brings less than any
music that is listened to. In a row all visits are as long, so it is as much a minute.
`src/game/seam.test.ts` holds eight kinds of maker over every mindless hand and over the marcher,
in all five beds, at three paces, in a new garden and an old one, with the shared `thinkingPays`
(`TABLE=1 npm test` prints its tables; its makers are a little different).

| Visit | Taps anywhere | Pairs marched, never heard | A line | Pairs, heard | Chords on the beats | A tune ending on a chord | Two drums together |
|---|---|---|---|---|---|---|---|
| Meadow, first visit, 30 taps | 4.1 | 6.3 | 12.8 | 16.3 | 17.0 | 12.9 | 14.0 |
| Bronze, first visit, 30 taps | 4.2 | 6.4 | 11.4 | 14.8 | 14.8 | 12.8 | 12.9 |
| Monsoon, first visit, 30 taps | 4.0 | 6.6 | 11.4 | 15.7 | 15.6 | 14.6 | 12.9 |
| Lanterns, first visit, 30 taps | 4.5 | 6.3 | 11.1 | 14.3 | 14.8 | 12.1 | 14.0 |
| Echo Cave, first visit, 30 taps | 4.2 | 6.8 | 11.8 | 14.6 | 15.8 | 12.1 | 11.0 |
| Meadow, first visit, 24 slow taps | 4.2 | 5.3 | 11.3 | 13.8 | 16.0 | 11.6 | 14.0 |
| Bronze, first visit, 24 slow taps | 4.4 | 5.0 | 9.2 | 13.4 | 13.3 | 11.2 | 12.6 |
| Monsoon, first visit, 24 slow taps | 4.5 | 5.3 | 9.7 | 13.8 | 14.9 | 13.3 | 12.4 |
| Lanterns, first visit, 24 slow taps | 4.3 | 5.4 | 9.4 | 12.4 | 13.7 | 10.8 | 14.0 |
| Echo Cave, first visit, 24 slow taps | 4.0 | 5.8 | 10.3 | 12.6 | 14.3 | 10.1 | 11.0 |
| Meadow, long grown, 30 taps | 3.9 | 5.0 | 12.2 | 14.8 | 16.4 | 11.8 | 12.0 |
| Bronze, long grown, 30 taps | 3.8 | 5.2 | 10.1 | 13.4 | 13.8 | 11.9 | 11.0 |
| Monsoon, long grown, 30 taps | 3.8 | 5.3 | 10.1 | 14.3 | 14.5 | 13.5 | 11.0 |
| Lanterns, long grown, 30 taps | 4.1 | 5.2 | 9.9 | 12.6 | 14.3 | 11.1 | 12.0 |
| Echo Cave, long grown, 30 taps | 3.8 | 5.5 | 10.3 | 13.3 | 14.6 | 10.6 | 9.0 |

One key again and again brings nothing.

`src/game/seam.test.ts` holds all three to the bar over fifty visits.

## What is kept

Every pot (a tune, its drums, its bed, its instrument, its speed, its wind, and the last four
rakings), as the finger lifts, and the basket. The shelf takes eleven, and the pot played
longest ago goes to the cellar by itself when another comes, and is seen to go; a child may put any away, and any
comes back with a tap. A garden makes thirty pots; then the place for a new one shows a full
pot, and a tap on it leads to composting one of the child's choosing, which can be had back
until the game is closed. A raking is not a pot, so raking never fills anything. Three
devices' full gardens, joined, fit the save, and there is room for a new pot at once; of four gardens it keeps a hundred pots.
If the same pot is changed on two devices at once, the one
that stores last keeps its version. Also kept: what has come up, what has not been tried,
the dances and duets found, who comes along, and the instrument and drums last chosen in each bed.

A **seed packet** waits on the pots' page once two things have come up: a problem, and the
next thing, or a moth when all are up, on a right answer. It is only ever an offer. Nothing is sold.

| File | Holds |
|---|---|
| `src/core/` | Beds, strokes, winds, dances, growing: pure, no sound, no screen. |
| `src/core/harmony.ts` | What rings together, what is a groove, and what is made and not strewn. |
| `src/game/sequencer.ts` | The child's notes in the engine's time. |
| `src/game/sound.ts` | The five bands, and what the hand says to them. |
| `src/game/seam.ts` | What planting earns. |
| `src/game/lines.ts` | What is said more than once, in many forms. |
| `src/game/layout.ts`, `art.ts`, `app.ts` | Where, how it looks, and the screens. |
| `src/full.ts` | A garden long lived in, and one with everything found: for the tests, the check's `reload` and the layout walk. |
