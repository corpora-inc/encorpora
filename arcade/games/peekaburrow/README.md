# Peekaburrow

A memory game on a hillside of burrow doors. Knock on a door and someone
looks out: a mole, a teapot held up in two paws, a snail with a checked
shell. Find the other one like it and they move in together: one hops across
the hill to the other's door, bunting goes up, and flowers grow where the
empty burrow was. A hill is done when everyone is home.

## What is counted

A **slip** (a word the child never sees): opening a wrong door when a door
already opened held the one you wanted. Opening the very same doors together again,
once they were seen not to match, is a slip as well, after the first time on a hill, which is
only told; forgetting where a face was never is. Looking somewhere new is never a slip,
so luck does not decide the daisies, only memory does. A glimpse (the good
morning, Nod's yawn, a gust) does not count as having looked. A slip lets a
petal fall over the door that did it, where the child is looking, from one of
the three daisies in the bar; a hill is never lost, and finishing keeps at least
one daisy. The allowance for each grows with the hill and is tighter by
moonlight (`allowance` in `src/core/hills.ts`).

A child who won one daisy on each of the last three hills, or two on one of them, is dealt
the next gently: fewer doors where there are 16 or more, less alike, and more slips let by for
two daisies (`gentler` in `src/core/hills.ts`). Nobody says so. A young child then wins two or
more on about half of such hills, any door on one in fifteen; hill after hill past the first
world, on about a third (`src/core/players.test.ts`).

The first time the same doors are opened together again, a petal over the door trembles, slips
out a little and holds: seen, not only said.

**Knocking without thinking** does not pay. `src/core/players.test.ts` plays every hill with
children who keep nothing in mind (the same two doors, a new one each time Nod says so, the
first few, any door, along the rows, one door with all the others, each taking the pair the wind holds open; and one who wakes Nod for
every door). They win about one daisy of three, on the first world between one and two; a
middling child wins 2.7 to 2.9. The first two hills have six doors, and there nearly
everyone wins three. One door tried with all the others wins 2.9 there: it finds most pairs by
looking at new doors, which is never a slip. A careless child who looks at the good morning does as well.
With no slip let by, that hand would still win 2.8, and a young child go from 2.7 to 2.45.

**Going home**: five ways from the start (a hop, two hops, head over heels, with a suitcase,
with a wave) and sixteen more as families move in, by umbrella to on a warm pie, each told on
the card (`src/core/ways.ts`), and each way of moving has its own sound.

**Coming back** is as fair as starting. A hill left for another day, or for
another game, is come back to with every door as it was, and nothing looked
behind before counts against anyone: a friend has forgotten too. On another day
every door still shut opens for a moment first, to look again. Doors that traded
places before the child could see it are where they were seen last, and then
walk.

**A double tap** does one thing. For under half a second after a hill begins, a
menu closes, a friend's turn ends or a miss, a second tap on the same place
opens nothing; a new screen takes no second tap either. The first hill's good
morning is seen to its end.

A miss stays open 1.8 seconds; the next tap closes it at once. A child who is
a long while without a match gets a kind gust: it blows a whole pair open for a
moment. It comes sooner each time, and the third holds the doors open until
someone knocks, so no hill is a wall.

**Nod**, a dormouse, sleeps on his cushion under the hill. Wake him and he
yawns so hard that four doors blow open, a whole pair among them (the open
door's match first). Then he naps through four matches. There is nothing to
buy or run out of.

## Ways to play

- **Hills**: 64 in eight worlds of eight, each world bringing in one thing and
  then mixing it with the old. Dandelion Down: 6 to 16 doors, some with a good
  morning (every door open for two seconds). Bramble Bank: near twins, the
  same mole in another hat. Breezy Ridge: doors grow feet and trade places, two
  or three at a time, where the child can watch; gusts. Lantern Hollow: night,
  a lantern that follows the finger, and the first room of a turn goes dark
  after a moment. Triplet Terrace: threes. Muddle Moor: up to 36 doors, all of
  it at once. Finishing a world opens the same eight **by moonlight**: more
  doors, nearer twins, one more thing going on, fewer petals to spare. Past the
  last moonlit hill are two more worlds. Shadow Fell: one of each pair stands
  with the light behind, and only its outline shows (no hill holds two outlines
  alike). Kite Crest: a set of kites, and all the rest. A hill with every petal kept,
  Nod left asleep, no pair shown by the kind wind and no second look on another day wins its three daisies in gold: a middling child on a quarter of the
  day's hills, one who forgets little on seven in ten.
- **Play** leads to the next hill, and one round in four to a friend not yet beaten,
  and one in four to today's hill or, every other time, a walk (`nextPlay` in `src/save.ts`).
- **Friends**: seven, met one after another, each a memory with its own
  numbers (`src/core/friends.ts`): Dabble the duckling forgets most of what he
  sees, Velvet the mole points next door, Nibble is quick with four doors in
  mind, Bumble is slow and steady, Clover holds a dozen, Russet the fox plays
  the odds, Moonwit the owl forgets nothing and plays the odds. The odds are
  solved exactly for two perfect memories (`best` in `src/core/mind.ts`):
  sometimes the best second door is one already known. A friend plays a little
  more like Dabble for each match the child has lost, and takes one step back for each won
  (`eased`).
- **Lantern walk**: no end. Five lanterns; a slip puts one out; a hill with no
  slips lights one again. Hills grow from 6 doors to 36. Fourteen places stand
  beside it, from a crooked signpost to a rocket, each told as a walk first comes that far.
- **Today's hill**: one for everyone on that date, made on the device; the day
  of the week sets what it is about. The days played are counted, and a missed one takes nothing away.

Eleven picture sets (238 pictures): the hill's twenty folk, a pantry, an attic,
hats, snails, moths, odd socks, toadstools, teacups, one mole's moods, and kites.
Eight are built of two features and a color. Two pictures in a deal always
differ in a feature, never in color alone.

## What lasts

- **The village**: every pair matched helps a family (the folk's own, or the
  hill's host when the pictures are things). Each has a home of its own shape: a
  cheese for the mice, a boat for the ducklings, a hollow tree for the owls. It
  grows at 1, 8, 25, 60, 110, 170, 250 and 400 pairs: a door, a chimney, a garden
  of what they grow, an upstairs, bunting, lanterns, a flag with their face, a
  golden weathervane.
- **Gardens**: flowers bring things, forty-eight of them, one at a time: a swing,
  a pond, a big wheel. On a visit the child sets them out, two to a garden, and
  moves them as they like. Each family loves one thing, and the line about them
  hints at which (`src/core/garden.ts`).
- **The day**: up to four families are out of doors on any date, flying a kite or
  guarding one strawberry; others tomorrow.
- **Games left in progress**: the last six are kept, whatever is played next, and
  each goes on from where it is found: a hill's own door, the walk, a friend. What
  a walk has reached counts at once.
- **Pictures**: a book of every picture met.
- **Errands**: three at a time ("4 matches in a row", "Help 9 foxes"), longer
  as they go. The animal one asks for is the family helped least; it hosts every hill
  of things while the errand is open, and lives on the next hill of animals, so the
  hills Play leads to always move it (`errands.test.ts`: on more than nine in ten). Each plants a flower in the village, today's hill plants one, and so
  do every 25 pairs.
- **Looks**: eight kinds of door, seven hills by season, six welcomes. Each is
  earned by play; points buy one sooner; a parcel gives the next one.

What is new, and when, for a middling eight-year-old who only ever presses Play, ten
minutes a visit (`src/career.ts`, at 3.2 seconds a turn, every visit opening the save the last one stored). Hills and daisies are not
counted as news; `house` counts a family's garden and all that is built after it. `src/career.test.ts` fails if a young, a middling
or a keen child has a visit with nothing new in the first ten, or more than nine such in
the first fifty.

| Session | way | world | friend | beaten | look | place | home | thing | book | house | golden | hills | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 2 | 2 | 2 | 10 | 0 | 5 | 2 | 0 | 0 | 0 | 10 | 18 |
| 5 | 3 | 4 | 6 | 7 | 14 | 6 | 6 | 6 | 2 | 6 | 0 | 30 | 34 |
| 10 | 4 | 7 | 6 | 12 | 15 | 6 | 7 | 10 | 8 | 17 | 0 | 53 | 32 |
| 20 | 4 | 12 | 6 | 21 | 18 | 6 | 9 | 17 | 10 | 32 | 0 | 93 | 43 |
| 50 | 4 | 16 | 6 | 21 | 20 | 6 | 12 | 38 | 11 | 70 | 1 | 128 | 70 |
| 100 | 4 | 16 | 6 | 21 | 21 | 6 | 20 | 48 | 11 | 90 | 5 | 128 | 43 |

The longest wait for something new: 6 sessions.

`npm run career` prints it as the acceptance check reads it, `-- --table` as above.
The same test file also plays a child who does two hills, a match and a walk or today's
hill each visit, for a hundred visits, with eleven such children.

How often each simulated child wins against each friend, on the small hill of 12 doors
(the first match; one just lost gets easier):

| Child | Dabble | Velvet | Nibble | Bumble | Clover | Russet | Moonwit |
|---|---|---|---|---|---|---|---|
| Young: holds about two doors | 70% | 34% | 19% | 8% | 8% | 5% | 2% |
| Middling | 92% | 79% | 62% | 51% | 39% | 30% | 22% |
| Keen: forgets little | 97% | 88% | 76% | 66% | 55% | 49% | 34% |
| Forgets nothing | 97% | 88% | 77% | 71% | 59% | 50% | 35% |

## The seam with AMP

- **Rounds**: a hill, today's hill, a match and a whole walk are each one
  round, scored by daisies, daisies, pairs found and pairs found.
- **Problems**: `chest` is the parcel on the card after three hills,
  counted over visits; it waits there until it is asked for, and either answer begins the count again.
  `revive` lights three lanterns again when a walk's are out, once a walk.
  Neither is asked with a door open. Every answer gets about a second of the
  game's own card, which a tap skips, then play goes on: "A present!", "Two
  flowers!", "Another will come", "Light!", "Moonlight will do". Declined or
  unavailable, the card the child chose from comes back, the offer on it only
  while `problems.available` is true.
- **Clock**: none when `settings.hostClock`; otherwise a small one in the bar.
  At time-up a hill in progress is kept and comes back next visit.
- **Wallet**: prices come from the host, spends go through it, and what is owned
  comes from the host's record when it has one.
- **Saves**: one small document (`src/save.ts`, under 4 KB), read defensively,
  merged field by field when another device saved first.
- **Reports**: `hill-finished`, `walk`, `match`, `daily`, `offer`.
- **Stress**: thirty-six doors at night, opening and walking, a welcome every
  quarter second.

## The code

Built on the [arcade parts](../../parts/README.md): chance, the save, the looks,
the host's rules, the loop, sound, effects, screens and their layout.

- `src/core/`: the rules, pure and deterministic, with no DOM. `game.ts` (doors,
  turns, slips, stirs), `pictures.ts` (the sets, and how near a deal is),
  `hills.ts`, `friends.ts`, `mind.ts` (a memory and how it plays), `players.ts`
  (simulated children), `errands.ts`, `village.ts`,
  `garden.ts`.
- `src/art/`: every picture, drawn in code. `folk.ts`, `things.ts`, `house.ts`, `garden.ts`,
  `icons.ts`, `pen.ts`.
- `src/game/`: `play.ts` (the hill on the canvas), `scene.ts` (the hill, the
  doors), `worlds.ts` (what makes each of the eight worlds its own place), `layout.ts`, `fx.ts`, `sound.ts` (says to the score what has happened), `mood.ts` (what the play
  feels like, for the score),
  `lines.ts` (over 340 things said, none again soon), `app.ts` (the screens),
  `seam.ts` (the kit, tested against a fake `Arcade`).

**A full hill** has its own moment (`celebrate` in `play.ts`): lamps along every row
light as one home after another cheers, a note from each, then all of
them at once; two to four seconds, which a tap cuts short. The card comes up after it and
leaves the hill in sight.

**The score** is Under the Hill (`arcade/parts/music/scores/peekaburrow.ts`): seven equal
steps, a highlife bell, balafon and thumb piano, and three knocks from under the ground. It
begins nearly bare, and each home filled brings a player in; the last pair and the last
lantern thin it. Each of the eight worlds has a ground of its own, and moonlight a ninth. Each of the folk is a drum
with its own voice, each thing a note of what it is made of, the same behind both of its
doors. `mood.ts` works out what the play feels like, in one place; `sound.ts` tells the score.

The rules answer a tap at once and the view only shows what they said, so a
fast child never waits: a door opens while the last pair is still hopping,
while a miss is still open, while doors are walking.

Keys: arrows go from door to door, Enter or Space knocks, N wakes Nod, Escape
opens the menu.

## Checks

    npm test          rules, hills and friends with simulated children, a hundred visits, save, seam, layout, lines
    npm run full-save a save with every field away from a new child's, for the check's `reload` rule
    npm run accept    the arcade check's rules, then tools/layout.ts and tools/play.ts

`tools/layout.ts` walks every screen at ten frame sizes, each with that
device's safe-area insets, and checks that each control and each door fits
outside the insets, is at least 44 px and overlaps nothing, and that no text
is cut or covered. `tools/play.ts` goes in and out of the menus
and cards and leaves games half done. In the game's frame, `arcadeTest.pilot = "perfect"` or
`"young"` plays for a script; `settings.pilot` plays as a middling child, and `arcadeInsets` sets the insets.

Commands: [`../README.md`](../README.md#commands).
