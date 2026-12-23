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
- **Same numbers go together**, from the Well on. If one of your fours goes, all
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

The eye points at a good card, or a good one to take, and never lays it. It is
not the best while there is a better one to find, unless it wins at once. It is
free, three times a round, with two of the child's own turns between; past that
it still makes everything that goes give a hop, as it does by itself for a child
who waits. In the first lesson the wing tip points at the best. The very first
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

The habit is for a child to learn. An owl never misses its own thing, waits for
it at times with another card that goes, and takes it from the open cards; it may
even take a card and lay none, which a child is never asked to. So "Marlow keeps
to moons" is true, and can be used against him. It says a line of its own only
over a card that is its own thing. A young owl that passes over a card says "Oh!
I had one!"; an old one, "I'll wait." Once it has been beaten its sign stands
beside its name among the keepsakes. Each also has its own pace.

Of all it lays, how much is its own thing, with the habit and without it (600
rounds each; `rules.test.ts` holds each at 15 more):

| Owl | Known for | With | Without |
|---|---|---|---|
| Pipkin | numbers to 3 | 49% | 32% |
| Bramble | even numbers | 49% | 33% |
| Dot | mushrooms | 52% | 25% |
| Marlow | moons, slowly | 54% | 26% |
| Tansy | feathers | 53% | 23% |
| Hob | numbers from 6 | 47% | 30% |
| Quill | keeps the suit | 82% | 53% |
| Sorrel | acorns | 54% | 26% |
| Flint | the same number | 32% | 16% |
| Wisp | changes the suit, quickly | 68% | 50% |
| Odette | cards that do something | 56% | 37% |
| Old Hush | no habit, and misses nothing | | |

How often each simulated child wins (`node tools/owls.ts`, 1,000 rounds each).
All of them are shown what goes, as a real one is. `enter` only presses Enter;
`mindless` lays or takes anything it may. With four at the table an even share
is 25%. "Eased most" is after as many losses as the place counts.

| Place | Players | enter | mindless | careless | middling | careful | careful, eased most | Turns each | With a choice |
|---|---|---|---|---|---|---|---|---|---|
| The Stump | 2 | 77% | 78% | 81% | 90% | 93% | 96% | 12.2 | 51% |
| The Hedge | 2 | 82% | 81% | 86% | 93% | 96% | 97% | 18.1 | 53% |
| The Well | 2 | 61% | 64% | 73% | 80% | 83% | 86% | 9.2 | 60% |
| The Jetty | 3 | 50% | 50% | 60% | 70% | 73% | 79% | 7.2 | 60% |
| The Meadow | 2 | 48% | 50% | 58% | 69% | 76% | 85% | 7.7 | 62% |
| The Forge | 3 | 53% | 55% | 63% | 71% | 74% | 89% | 7.2 | 59% |
| The Loft | 2 | 38% | 40% | 51% | 64% | 72% | 81% | 8.0 | 65% |
| The Hives | 4 | 41% | 38% | 46% | 55% | 59% | 78% | 6.6 | 60% |
| The Cave | 3 | 45% | 44% | 51% | 57% | 57% | 77% | 5.7 | 63% |
| The Snowfield | 3 | 39% | 33% | 47% | 56% | 56% | 75% | 7.4 | 61% |
| The Bandstand | 3 | 43% | 48% | 53% | 58% | 60% | 69% | 3.9 | 66% |
| The Bell Tower | 4 | 26% | 24% | 31% | 37% | 41% | 56% | 5.2 | 63% |

The arcade's own children (`src/core/children.test.ts`) play every table, the
first too: thinking beats tapping, Enter alone and every other way of not thinking
by at least ten in a hundred, and whoever only asks the eye does worse than a child
who thinks.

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

**careless**: 53% of rounds won; the longest run without a win 6

| Session | place | play | keepsake | gold | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 1 | 0 | 2 | 3 |
| 5 | 5 | 5 | 5 | 0 | 5 | 13 |
| 10 | 8 | 7 | 11 | 0 | 11 | 17 |
| 20 | 11 | 10 | 23 | 1 | 12 | 20 |
| 50 | 12 | 11 | 36 | 15 | 18 | 35 |
| 100 | 12 | 11 | 36 | 31 | 18 | 16 |

The longest wait for something new: 9 sessions.

**middling**: 61% of rounds won; the longest run without a win 4

| Session | place | play | keepsake | gold | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 1 | 0 | 3 | 4 |
| 5 | 6 | 6 | 7 | 0 | 5 | 16 |
| 10 | 8 | 7 | 16 | 0 | 11 | 18 |
| 20 | 11 | 10 | 26 | 5 | 13 | 23 |
| 50 | 12 | 11 | 36 | 18 | 18 | 30 |
| 100 | 12 | 11 | 36 | 31 | 18 | 13 |

The longest wait for something new: 16 sessions.

**careful**: 64% of rounds won; the longest run without a win 5

| Session | place | play | keepsake | gold | look | New since |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 1 | 0 | 3 | 4 |
| 5 | 6 | 6 | 8 | 0 | 5 | 17 |
| 10 | 9 | 8 | 15 | 1 | 12 | 20 |
| 20 | 12 | 11 | 28 | 4 | 14 | 24 |
| 50 | 12 | 11 | 36 | 18 | 18 | 26 |
| 100 | 12 | 11 | 36 | 30 | 18 | 12 |

The longest wait for something new: 11 sessions.

`play` is ways to play, rules of a house and cards that do something. `gold`:
an owl that has given all three keepsakes has three wishes, one after another, at
its own table: be first down to one card, finish on this suit, lay three at once.
It asks as the round begins, the wish stands beside its head, and each that comes
true, won or lost, turns a keepsake to gold.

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
comes when the card lands. The signature is the
card owl waking: hoo, hoo-hoo.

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
