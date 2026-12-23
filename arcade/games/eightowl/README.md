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

## Two ways to play that come later

- **Two cards lie open** beside the stock, from the second place on. When nothing
  goes, take one you can see, or chance the stock.
- **Same numbers go together**, from the Meadow on. If one of your fours goes, all
  of them do, and the one you touch lies on top: it says what comes next. Owls
  go one at a time.

With them about six turns in ten offer a choice of card; without, three did.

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
edge instead. A card tapped up to a second and a half early is laid when the
turn comes. The second tap of a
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

The habit is for a child to learn: it shows in what the owl lays, it is hinted at
in what it says, and once the owl has been beaten it is drawn beside its name
among the keepsakes. Each also has its own pace.

| Owl | Known for | | Owl | Known for |
|---|---|---|---|---|
| Pipkin | lowest number first | | Quill | keeps the suit |
| Bramble | lays its eights at once | | Sorrel | acorns |
| Dot | mushrooms | | Flint | holds back cards that do something |
| Marlow | moons, slowly | | Wisp | changes the suit, quickly |
| Tansy | feathers | | Odette | lays cards that do something at once |
| Hob | highest number first | | Old Hush | no habit, and misses nothing |

How often each simulated child wins (`node tools/owls.ts`, 1,000 rounds each).
All of them are shown what goes, as a real one is. `enter` only presses Enter;
`mindless` lays or takes anything it may. With four at the table an even share
is 25%. "Eased most" is after as many losses as the place counts.

| Place | Players | enter | mindless | careless | middling | careful | careful, eased most | Turns each | With a choice |
|---|---|---|---|---|---|---|---|---|---|
| The Stump | 2 | 86% | 84% | 85% | 89% | 90% | 94% | 15.0 | 22% |
| The Hedge | 2 | 77% | 78% | 84% | 92% | 94% | 96% | 12.1 | 51% |
| The Well | 2 | 70% | 66% | 76% | 87% | 90% | 94% | 16.3 | 53% |
| The Jetty | 3 | 56% | 57% | 66% | 76% | 82% | 92% | 10.8 | 51% |
| The Meadow | 2 | 49% | 48% | 59% | 69% | 75% | 89% | 8.2 | 62% |
| The Forge | 3 | 50% | 47% | 53% | 62% | 67% | 85% | 6.7 | 60% |
| The Loft | 2 | 40% | 44% | 52% | 65% | 70% | 88% | 6.4 | 60% |
| The Hives | 4 | 40% | 38% | 44% | 54% | 57% | 80% | 6.2 | 60% |
| The Cave | 3 | 29% | 28% | 39% | 45% | 50% | 78% | 6.2 | 63% |
| The Snowfield | 3 | 37% | 34% | 44% | 50% | 53% | 80% | 6.2 | 61% |
| The Bandstand | 4 | 25% | 26% | 32% | 38% | 39% | 68% | 4.6 | 62% |
| The Bell Tower | 4 | 22% | 23% | 29% | 35% | 36% | 58% | 4.8 | 63% |

Thinking is worth 14 to 30 points in a hundred over pressing Enter at every place
after the first, and 13 to 27 over laying anything. At the first place anyone
wins.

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

**careless**: 49% of rounds won; the longest run without a win 8

| Session | place | keepsake | look | New since |
| --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 3 | 4 |
| 5 | 6 | 8 | 5 | 12 |
| 10 | 8 | 15 | 11 | 15 |
| 20 | 11 | 22 | 13 | 12 |
| 50 | 12 | 36 | 18 | 20 |
| 100 | 12 | 36 | 18 | 0 |


**middling**: 55% of rounds won; the longest run without a win 6

| Session | place | keepsake | look | New since |
| --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 3 | 4 |
| 5 | 6 | 9 | 5 | 13 |
| 10 | 9 | 17 | 11 | 17 |
| 20 | 12 | 26 | 13 | 14 |
| 50 | 12 | 36 | 18 | 15 |
| 100 | 12 | 36 | 18 | 0 |


**careful**: 58% of rounds won; the longest run without a win 4

| Session | place | keepsake | look | New since |
| --- | --- | --- | --- | --- |
| 1 | 2 | 2 | 3 | 4 |
| 5 | 6 | 9 | 5 | 13 |
| 10 | 8 | 16 | 11 | 15 |
| 20 | 12 | 27 | 14 | 18 |
| 50 | 12 | 36 | 18 | 13 |
| 100 | 12 | 36 | 18 | 0 |

After the fiftieth session only the tables differ: who comes, and with which cards.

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
higher number; an owl's is a roof beam on the same ladder. The signature is the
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
| `src/full.ts` | A child some weeks in, for the checks. |
| `tools/` | The owls measured, the career, a full save, every screen at every size. |
