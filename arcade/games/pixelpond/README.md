# Pixelpond

Picture logic in a pond at night. The numbers beside each row and column say how
many squares in a run are planted. Plant the lily pads where the numbers prove
they go; when the last one is down, the picture opens its eyes and swims away.

There is no clock in the game and nothing to lose. Every pond has one answer,
and logic alone reaches it: nobody ever has to guess.

## The first ten seconds

One tap leaves the title. The first pond is three by three, with one line that
is all pads. That line and its number are lit, pads appear along it counting 1,
2, 3, and a hand goes with them. There is nothing to read and no tool to choose.
A wrong square first only shows open water, and the hand shows the next line.
The second pond is shown the same way; the tools come with the third.

## Playing

- **Plant** a square, or a whole run in one stroke. A stroke keeps to its line:
  a finger that strays plants nothing beside it. Each pad of a run rings one
  bowl higher.
- **A mistake** goes under, in one of six ways, and open water shows there. That
  ends the stroke, so one long swipe is one mistake at most.
- **What it costs** is read from the board. A square the numbers already speak of
  was misread, and costs one; one they say nothing of yet was a guess, and costs
  two; a slip close on another costs one or two more, until three good strokes have
  gone by. In a child's first ponds every slip costs one. After two close together,
  a line that can be worked out lights by itself.
- **Fireflies**: three watch. When a pond has cost too much one drops off to
  sleep. One slip puts one to sleep at the most, and the last never sleeps. A
  sleeper stirs each time a child finishes what a line had proved, and at the second
  such proof on a five, or the third on a larger pond, it wakes (`WAKES`). A slip or a
  lucky pad takes one back; what the hint showed is no part of it, nor are the last
  squares of a pond, where there is little left to be wrong about (`LATE`).
- **The pebble** means "not here". It is the child's own note. A child who stops to
  think sees what it is for, on water the numbers prove, twice in all and once in a
  pond; that is about the tool, and does not count as help, but "All by yourself" is
  not said of that pond. The game never says a
  pebble is wrong unless the hint is asked.
- **A number touched** lights its line, and plants nothing.
- **A finished line** is struck through, and the water left in it goes still.
- **The hint** has three steps. First it lights the line to think about, and that
  is free. Asked again it shows the square, and a hand points there; more than one
  or two of those leave two fireflies, and never fewer, for to ask is not to slip.
  Asked a third time it points again: it never plants, so the button pressed for
  ever fills no pond. (Open water it has shown goes still.) It is always about the
  board as it is now, and it follows from the pads and the still water alone. "All by yourself" is said only when nothing was
  asked, nothing was lit and nothing was there at the start.
- **A gentle start**: after a pond that went hard for a child who was trying, the next
  begins with some of what logic proves already planted. A good one takes one step of
  that back, and so does one that was swept. Sweeping brings none, or hardly ever: too many of its strokes begin where
  the numbers say nothing yet, or sink (`Round.blind`).
- **Put down and picked up**: every stroke is kept. The last four ponds left half
  done wait, and Play goes to the newest first. The menu has "Someone else" for a
  child who is tired of this one: a stranger no larger comes, and this one waits
  where it was, in the Book or among the strangers. Play does not go back to it.

Keys: arrows move, Space or Enter plants, X puts a pebble, C plants the second
kind, H is the hint.

On a phone the squares of an eight or a ten are smaller than a finger. There the
first touch only looks, and shows the square large beside itself, never over a
number. The second lays a stroke out, counting its squares where no hand is, and
plants it where the finger lifts: a square too far can be drawn back first. A first
touch that slides along a line lays the stroke out at once, and back where it began
it plants nothing. A mouse plants at once.

Play does not lead to a pond whose squares would be under 20 px in the frame there
is: a drawn one waits for a larger frame, and a stranger comes smaller (`nextId`).

## Two kinds of pad

From about the tenth visit some ponds are planted with two kinds, and the numbers
say which: one of the second kind stands on a blossom. Two runs of one kind have
water between them; two of different kinds may touch, and that is the new thing to
think about. In the first such pond the hand shows one run at a time, and the tool
it needs beckons. Plant the wrong kind and it goes under, and the right one comes
up. Twelve creatures are drawn for this, and one stranger in five is of two kinds.

## Numbers asleep, and numbers in rings

From about the twentieth visit some strangers' ponds keep a number or two asleep:
a shut eye stands there, and the line says nothing until it is finished, when the
number wakes. From about the thirtieth some numbers stand in a ring: so many pads
in all, and not how they lie. Later ponds have both. As few are told as the proof
can spare, and logic alone still reaches the picture. The first pond of each is
shown a run at a time.

A stranger's pond, of one kind of pad or of two, also goes deeper for a child who plants one alone, up to three
steps, and comes up again after a hard one (`deep` in the save).

## Waking

When the last pad is down the pads go and the creature comes up in one of five ways,
opens its eyes, bends, and goes home the way it is made to: frogs leap, crabs sidle,
moths circle up, turtles sink with a last look, ducks paddle off with rings behind
them. Fifteen ways, and never the last one again (`src/game/manners.ts`). A finished
line answers in one of five.

## Friends together

Meet all of a kind and they gather: frogs that sing one after another, ducks that
follow the finger, turtles in a tower, crabs that dance sideways, moths round a
light, a shoal, a ring, a parade, and the whole pond opening and shutting like a
flower; and much later the winged strangers come by themselves, and the long ones,
and the shelled. Twenty-two gatherings, nine ways to be together. A touch makes the nearest
leap with its own note, and the rest answer. Those not met yet stand there as
shapes, so a child can see who is still to come (`src/game/gather.ts`).

## The proof

`src/core/logic.ts` reads one line at a time and says only what every arrangement
of its runs agrees on. A puzzle it finishes has one answer and needs no guess.
The tests hold all 52 drawn creatures to it, in one color and in two, and count
their answers a second way with a search that shares nothing with it. The two are
also held against each other on 600 small boards made by chance.

**Strangers** (`src/core/grow.ts`) are grown from a seed on one of eight body plans:
long, winged, shelled, legged, tailed, belled, necked, eared, each with marks and
eyes of its own. They are held to the same proof as they are made, and made again if
a thumb that only follows the largest numbers would finish them. One after another
is another plan and another color, and no name comes back for 160. The first sort,
blobs, is still in `src/core/wild.ts`: a seed is the same creature for ever, because
saves hold it. The last fourteen met have a page in the book.

## What is new, and when

Two ponds a visit, tapping only Play, with no points and no problems
(`node tools/career.ts --table`; `src/career.test.ts` holds it):

| Session | way to play | creature | stranger | gathering | pond | pad | New since |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 4 | 0 | 0 | 1 | 2 | 5 |
| 5 | 1 | 10 | 2 | 0 | 2 | 3 | 8 |
| 10 | 2 | 18 | 4 | 0 | 3 | 4 | 11 |
| 20 | 2 | 35 | 7 | 2 | 4 | 6 | 22 |
| 50 | 4 | 49 | 53 | 8 | 6 | 9 | 27 |
| 100 | 4 | 52 | 150 | 14 | 6 | 9 | 9 |

The longest wait for something new: 7 sessions.

Strangers go on for ever, and are counted here but not as news. The wait never
reaches ten visits up to the hundredth, by test. After the sixty-sixth visit what
is new is a gathering of strangers every nine visits or so, to about the hundred and
seventieth. There is nothing new after that but the strangers themselves.

Thirty visits of simulated children (`src/core/players.ts`). They look along the
lines, do not always see what is there, sometimes plant on a hunch, and ask the
hint after looking in vain. "Mindless" plants anywhere; "swiper" swipes each row
from the left, and again from where it sank, which is the best a thumb can do. They are made up, and
say nothing of real children.

| Child, 30 visits | 3 fireflies | 2 | 1 | Gentlest start | Creatures | Ponds | Pads |
| --- | --- | --- | --- | --- | --- | --- | --- |
| careless | 61% | 37% | 2% | 2 of 4 | 45 | 5 | 7 |
| middling | 87% | 13% | 0% | 1 of 4 | 45 | 5 | 7 |
| careful | 100% | 0% | 0% | 0 of 4 | 45 | 5 | 7 |
| mindless | 13% | 24% | 63% | 4 of 4 | 45 | 5 | 6 |
| swiper | 5% | 47% | 48% | 1 of 4 | 45 | 5 | 6 |

The children every game is asked with (`arcade/parts/children`), and thumbs that swipe
the lines in order or the largest numbers first: mean fireflies over 210 ponds,
and how often all three are lit at the end. `src/core/children.test.ts` holds the order
at every size: whoever thinks a whole firefly above every thumb; a careless child who
tries, slips and reads on above one who asks for every square, and ahead of every
thumb on both counts; and asking above them all but those two. Strangers
of two kinds stand beside the few that are drawn.

| Pond | Best thumb | Every square asked for | Careless | Careful |
| --- | --- | --- | --- | --- |
| 5 by 5, drawn | 1.93 (21%) | 2 | 2.55 (65%) | 3 |
| 8 by 8, drawn | 1.86 (21%) | 2 | 2.1 (24%) | 3 |
| 10 by 10, drawn | 1.9 (10%) | 2 | 2.11 (16%) | 3 |
| 5 by 5, drawn, two kinds | 1.67 (10%) | 2 | 2.32 (39%) | 3 |
| 8 by 8, drawn, two kinds | 1.54 (3%) | 2 | 2.28 (29%) | 3 |
| 10 by 10, drawn, two kinds | 1.8 (7%) | 2 | 2.21 (21%) | 3 |
| 5 by 5, strangers | 1.87 (17%) | 2 | 2.4 (58%) | 3 |
| 8 by 8, strangers | 1.97 (20%) | 2 | 2.14 (25%) | 3 |
| 10 by 10, strangers | 1.83 (3%) | 2 | 2.1 (17%) | 3 |
| 5 by 5, strangers, numbers asleep and in rings | 1.93 (20%) | 2 | 2.64 (71%) | 3 |
| 8 by 8, strangers, numbers asleep and in rings | 1.9 (23%) | 2 | 2.28 (34%) | 3 |
| 10 by 10, strangers, numbers asleep and in rings | 1.97 (10%) | 2 | 2.15 (16%) | 3 |

## What may never change

Once a child has played, no drawing, no name and no seed may change. A save holds a
half-done pond square by square, and a friend by its name: draw a creature anew and
the pond loses pads, and the friend has another face. Add new ones under new ids.
`src/core/round.test.ts` pins every drawn creature and the first forty strangers of
every sort and size by a hash; to change anything in `pictures.ts`, `grow.ts`, `wild.ts`
or the prover that moves one is to break that test, and it is the change that is wrong.

## Files

| File | Holds |
|---|---|
| `src/core/logic.ts` | The prover, the next step, and the second count. |
| `src/core/pictures.ts`, `src/core/grow.ts`, `src/core/wild.ts` | The drawn creatures, those grown from a seed, and their names in a save. |
| `src/core/round.ts` | A pond being planted: slips, pebbles, hints, a gentle start, put down and picked up. |
| `src/core/ponds.ts`, `src/save.ts`, `src/wardrobe.ts` | The places, what is kept and where Play goes, the pads. |
| `src/game/seam.ts` | What a pond gives. |
| `src/game/gather.ts` | Friends together: who, when, and how they move. |
| `src/game/manners.ts` | How creatures come and go, pads sink and lines answer. |
| `src/game/title.ts` | The title's picture, and the lanes friends swim in. |
| `src/game/table.ts` | The board and the room for its numbers. |
| `src/game/art.ts`, `src/style.css` | The look. |
| `src/game/sound.ts` | What the hand plays in the score, [Counted Water](../../parts/music/scores/pixelpond.ts). |
| `src/game/app.ts` | The screens, and the parts wired together. |
| `src/full.ts` | A save with every field in use, for the tests and the tools. |
| `tools/` | Every screen at every size, each at its worst; the visits; the full save for the check's `reload`. |

The score: the scale of Kalyan in its shruti from 137.6 Hz, never retuned, in bars
of eleven (3+3+3+2) at 62, china bowls with water in them. Its signature is a bowl
one step higher for each pad of a run. Each pond has players, chords and a pace of
its own over one ground: bowls in Reed Pond, a silk string in Plum Pool, glass at
First Ice, a reed and a slit drum on Lantern Water, slow low bowls and rising bubbles in The Deep End, and a
tune answered by another in Nearly Dawn. A second part joins as a third of the picture
is there, and glass over it at two thirds. When a firefly dozes the far reed falls
silent and a low breath comes in; it goes as the firefly wakes.
