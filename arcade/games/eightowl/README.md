# Eightowl

Cards with the owls. Match the top card by its picture or its number; an eight
is an owl, goes on anything, and opens its eyes in the suit you name; take a
card when nothing fits; first with an empty wing wins. One to three owls play
against the child. A round is about a minute, two at the longest places.

The kind of play is the old shedding game known as crazy eights. The deck, the
owls, the places and what the cards do here are our own.

## The deck

Four suits, moon, acorn, feather and mushroom, numbers 1 to 9: 36 cards. The
four marks differ in outline before they differ in color. The number is a
numeral and as many marks to count, with the numeral and one mark at the top,
where they still show when another card lies over it. The suit to match has a
sign of its own beside the pile, always, because an owl may have changed it.

The number, the mark and the gold disc stand in the top left corner, which the
next card never covers, in a hand of any size on any phone
(`src/game/layout.test.ts`).

## Two ways to play, and the rules of four houses

- **Two cards lie open** beside the stock, from the first round on. When nothing
  goes, take one you can see, or chance the stock.
- **Same numbers go together**, from the Hedge on. If one of your fours goes, all
  of them do, and the one you touch lies on top: it says what comes next. Owls
  go one at a time.

Half the turns at the first table offer a choice of card, to lay or to take, and
about six in ten later (`src/core/children.test.ts` holds the first session at
four in ten and more).

Each of the last four places has a rule of its own. Its picture stands over the
sign beside the pile, and once known another house borrows it now and then:

| Place | Rule |
|---|---|
| The Cave | One number up or down goes too. |
| The Snowfield | A card laid on its own number throws a snowball: the next takes one. |
| The Bandstand | A lantern shines on one suit, whose cards go on anything. With every card laid it moves on: moon, acorn, feather, mushroom. |
| The Bell Tower | An eight cannot be the last card. |

At the last two each is dealt six cards, not five: cards go fast there. At the
first place the child has four and the owl five, so that a first round is a short
one and kind. The first
time nothing in the hand goes, where to take one is shown.

## Cards that do something

At some places five of the numbers do something, drawn on the disc and listed
under the place's name while you play:

| Number | | What it does |
|---|---|---|
| 5 | nap | the next player dozes through a turn |
| 2 | parcel | the next player takes two, and then has their turn |
| 7 | gust | play goes round the other way (three or four at the table) |
| 1 | again | go again |
| 9 | flock | every other card of its suit in your hand flies off with it |

Each comes by itself first. What is new, a card or a way to play, is shown
moving before the first round with it, until it is touched, once.

## The hand

Tap a card, or drag or flick it to the table. What can be laid stands up, has a
bright edge and is not in shade; when nothing can, what can be taken has the
edge instead. While an owl plays the whole hand lies lower, in a light shade. A
card tapped then stands up in a broken edge, for up to four seconds of the
others' play, and is tried when the turn comes: laid if it goes, and if not
answered as any other, with a shake. The second tap of a
double tap lays nothing. An eight opens the four suits, each with a small mark
for every card of it you hold; a tap beside them takes the eight back. Keys:
left and right along the hand, up for the stock and the open cards, Enter, Escape, H for the eye.

The eye points at the best card the game knows, or the best to take, and never
lays it. It is free, three times a round, with two of the child's own turns
between; past that it still makes everything that goes give a hop, as it does by
itself for a child who waits. It used to point at a good one and not the best, and
that cost a child who trusted it up to eight rounds in a hundred. Now nobody wins
less for asking, and nobody who takes every hint wins more than a child who thinks
(`src/core/children.test.ts`). In the first lesson the wing tip points at the best. The very first
hand always has a card that goes.

## The owls

An owl chooses by a few reasons (`src/core/mind.ts`), two dials and a habit. The
dials: how often it notices a card that fits (else it takes one, and says
"Oh! I had one!"), and how well it weighs what it sees. It is given its own hand,
the pile, the open cards, and how many cards the others hold; never their
cards. A test swaps them at every seat and the owl does the same. All its chance
is from the round's seed. After a second loss running at a place, its owls
quietly notice less (`parts/turns`), a step for each loss more, up to the
place's own most (`eases` in `src/core/places.ts`): few where the owls are easy
already, or any card would win.

Each has a body cut its own way, a face and something it wears, so it is known
by its outline.

The habit is for a child to learn. An owl never misses its own thing, takes it
from the open cards, and leaves the suit of one it holds. Once in a round, with
six cards or fewer, it may hold back: it takes a card and lays none, which a
child is never asked to. It says so, and a thought beside its head shows the kind
it waits for. If it passes a card over and then lays it after all, it says "Oh! I
had one!" It says one thing in a turn (`src/game/speech.ts`), and a test holds
every line of every owl against the table, over thousands of turns. Once an owl
has been beaten its sign stands beside its name among the keepsakes. Each also
has its own pace.

The sign stands beside its head for a moment, too, each time it lays its own
kind. Pipkin, the first owl, is dealt at least three little ones of his five for as
long as the child knows no other table, so that two in three of the cards he lays
are little; it gains him nothing.

Of all it lays, how much is its own thing, with the habit and without it (600
rounds each; `rules.test.ts` holds each at 15 more):

| Owl | Known for | With | Without |
|---|---|---|---|
| Pipkin | numbers to 3 | 67% | 45% |
| Bramble | even numbers | 50% | 31% |
| Dot | mushrooms | 51% | 25% |
| Marlow | moons, slowly | 55% | 26% |
| Tansy | feathers | 52% | 23% |
| Hob | numbers from 6 | 47% | 30% |
| Quill | keeps the suit | 82% | 52% |
| Sorrel | acorns | 54% | 26% |
| Flint | the same number | 31% | 16% |
| Wisp | changes the suit, quickly | 68% | 50% |
| Odette | cards that do something | 54% | 38% |
| Old Hush | no habit, and misses nothing | | |

How often each simulated child wins (`node tools/owls.ts`, 1,000 rounds each).
All of them are shown what goes, as a real one is. `enter` only presses Enter;
`mindless` lays or takes anything it may. With four at the table an even share
is 25%. "Eased most" is after as many losses as the place counts.

| Place | Players | enter | mindless | careless | middling | careful | careful, eased most | Turns each | With a choice |
|---|---|---|---|---|---|---|---|---|---|
| The Stump | 2 | 71% | 73% | 80% | 88% | 92% | 93% | 9.5 | 48% |
| The Hedge | 2 | 71% | 73% | 82% | 87% | 89% | 89% | 8.4 | 58% |
| The Well | 2 | 58% | 55% | 64% | 75% | 80% | 83% | 9.5 | 61% |
| The Jetty | 3 | 51% | 53% | 61% | 70% | 72% | 78% | 7.1 | 60% |
| The Meadow | 2 | 48% | 49% | 57% | 69% | 75% | 85% | 7.6 | 62% |
| The Forge | 3 | 55% | 55% | 64% | 74% | 77% | 82% | 7.0 | 59% |
| The Loft | 2 | 38% | 40% | 51% | 64% | 72% | 82% | 7.9 | 64% |
| The Hives | 4 | 42% | 38% | 45% | 55% | 57% | 73% | 6.1 | 59% |
| The Cave | 3 | 43% | 44% | 48% | 56% | 56% | 75% | 5.7 | 63% |
| The Snowfield | 3 | 39% | 33% | 46% | 55% | 57% | 74% | 7.3 | 61% |
| The Bandstand | 3 | 43% | 48% | 56% | 62% | 63% | 75% | 5.2 | 71% |
| The Bell Tower | 4 | 27% | 24% | 31% | 37% | 38% | 53% | 5.7 | 67% |

The arcade's own children (`src/core/children.test.ts`) play every table, the
first too: thinking beats tapping, Enter alone and every other way of not thinking
by at least ten in a hundred, and whoever only asks the eye does worse than a child
who thinks. Nine rounds in ten end within two minutes at every place, for a careless
child too, who looks at each move for three seconds.

## What is new, and when

Every round is a step along the path to the next place, and a win is two; the
card after a round shows the path move, won or lost. The first rounds at a
place are as it was built; after that its owner is at home and owls the child
has met come to visit, with cards the child knows. Each owl gives three
keepsakes (at the first, third and sixth win with it there). Card backs come
with wins, lights over the table with rounds. A right answer at a nest gives
the next look.

A child who only taps the big button (Play; Next after a win; Again after a
loss), three rounds a session, with no points and no problems (`node
tools/career.ts --table`; `src/game/seam.test.ts` holds it for twenty seeds of
each child):

**careless**: 55% of rounds won; the longest run without a win 9

| Session | place | play | keepsake | gold | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 2 | 0 | 3 | 5 |
| 5 | 6 | 6 | 6 | 0 | 6 | 15 |
| 10 | 8 | 7 | 15 | 0 | 11 | 17 |
| 20 | 11 | 10 | 27 | 3 | 13 | 23 |
| 50 | 12 | 11 | 36 | 23 | 18 | 36 |
| 100 | 12 | 11 | 36 | 31 | 18 | 8 |

The longest wait for something new: 6 sessions.

**middling**: 63% of rounds won; the longest run without a win 4

| Session | place | play | keepsake | gold | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 1 | 0 | 3 | 4 |
| 5 | 6 | 6 | 8 | 0 | 6 | 18 |
| 10 | 8 | 7 | 13 | 0 | 11 | 13 |
| 20 | 12 | 11 | 26 | 1 | 13 | 24 |
| 50 | 12 | 11 | 36 | 16 | 18 | 30 |
| 100 | 12 | 11 | 36 | 34 | 18 | 18 |

The longest wait for something new: 6 sessions.

**careful**: 63% of rounds won; the longest run without a win 6

| Session | place | play | keepsake | gold | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 1 | 0 | 2 | 3 |
| 5 | 6 | 6 | 10 | 0 | 6 | 21 |
| 10 | 9 | 8 | 17 | 0 | 11 | 17 |
| 20 | 12 | 11 | 26 | 1 | 13 | 18 |
| 50 | 12 | 11 | 36 | 13 | 18 | 27 |
| 100 | 12 | 11 | 36 | 32 | 18 | 19 |

The longest wait for something new: 6 sessions.

`play` is ways to play, rules of a house and cards that do something. `gold`:
an owl that has given all three keepsakes has three wishes, one after another, at
its own table, and no two owls the same three (`WISHES` in `src/core/deeds.ts`):
two of a suit on turns running, three of a suit in the round, an eight laid to call
a suit, one of every suit, four with the lantern's light, or the same suit or a new
one turn after turn. The wish stands over its head as the cards themselves, each with
its suit and gold once it is laid: for the same suit the one on the pile, for a new
one the three that are not on it. It keeps to its owl's own place, and a tail points
to who is asking; where the words have no room beside the cards the bar says them. A child who sets out for it in the
plainest way has it more often than not; Enter alone in under a third of rounds, and
less than half as often (`src/core/wishes.test.ts`). Won or lost, a wish
that comes true turns a keepsake to gold.

After seven sessions with nothing new an owl gives a gold keepsake unasked, so that
nobody waits more than ten sessions, up to the hundredth (`seam.test.ts`).

The card after a round tells one true thing the child did, of eleven kinds, and
not one it has told lately while another is true, today or tomorrow.

## What is kept

After every move the round itself, one for each place: closed, out of time, or
left to look at another place, it is there next time, card for card, with the
same replies to come. A new deal takes its place only once a card has moved. A win is stored as the last
card goes down, before anything is shown. New things wait in the save until a
card has shown them.

## The sound

*Round the Rafters* (`arcade/parts/music/scores/eightowl.ts`): owls passing one tune about, a note each.
Ptolemy's even diatonic on 244.3 Hz, a bar of ten as 3 2 3 2, and a hollow pipe
for each player at the table. The child's card is a string of its own, higher for a
higher number; an owl's is a roof beam on the same ladder. The slap of the paper
comes when the card lands. In play there are as many pipes as players, and none that
is nobody's: the first two hold every other note of the tune, and the third and the
fourth answer in what they leave. Each has its own steps of the bar, so that
whatever they choose no two strike together, and chooses afresh from several forms:
in twenty minutes no passage of eight seconds comes back note for note
(`src/game/sound.test.ts`). `src/game/loudness.test.ts` mixes the score with no
browser and holds two, three and four players between -26 and -16 LUFS. On the title and the shelves a psaltery tells the
tune whole. The signature is the
card owl waking: hoo, hoo-hoo.

**For whoever listens.** No measure can answer these:

- Does the tune come through? Two pipes share it, a note each, and trade between its
  lines; `whoA` and `whoB` in the score are its first line. It should be the line you
  hum afterwards, and not a wander.
- With three and four players, is it a table talking, or a crowd? The third and fourth
  pipes are meant to answer: shorter, and two decibels under the tune.
- Does it bear an hour, in the room with an adult, at 74 to the minute?
- Shut your eyes and lay a card: the string is yours, and higher for a higher number.
- The owl's wish coming true, the breath of an owl that holds back, and the hoo,
  hoo-hoo of the eight: is each one plain, and none a fright?

## Files

| File | Holds |
|---|---|
| `src/card-table/` | Cards that glide, turn over, are picked up and let go; a hand laid out so each can be touched. Nothing of this game. |
| `src/core/` | The rules, the minds, the places, a round as a `Match`. |
| `src/game/table.ts` | The table in play: what is drawn and what is touched. |
| `src/game/cards.ts`, `owls.ts`, `scenes.ts` | The drawing. |
| `src/game/app.ts`, `seam.ts` | The screens; what a round does to the save. |
| `src/core/children.test.ts` | The arcade's own children at every table: thinking beats every kind of not thinking by ten in a hundred and more, and whoever only asks the eye does worse than a child who thinks. |
| `src/core/deeds.ts` | What the child did, counted from the moves: the picture on the card after a round, and whether a wish came true. |
| `src/full.ts` | A child some weeks in, for the checks. |
| `tools/` | The owls measured, the career, a full save, every screen at every size. |
