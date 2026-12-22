# Peekaburrow

A memory game on a hillside of burrow doors. Knock on a door and someone
looks out: a mole, a teapot held up in two paws, a snail with a checked
shell. Find the other one like it and they move in together: one hops across
the hill to the other's door, bunting goes up, and flowers grow where the
empty burrow was. A hill is done when everyone is home.

## What is counted

A **slip** (a word the child never sees): opening a wrong door when a door
already opened held the one you wanted. Looking somewhere new is never a slip,
so luck does not decide the daisies, only memory does. A glimpse (the good
morning, Nod's yawn, a gust) does not count as having looked. A slip lets a
petal fall over the door that did it, where the child is looking, from one of
the three daisies in the bar; a hill is never lost, and finishing keeps at least
one daisy. The allowance for each grows with the hill and is tighter by
moonlight (`allowance` in `src/core/hills.ts`).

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
  alike). Kite Crest: a set of kites, and all the rest.
- **Friends**: seven, met one after another, each a memory with its own
  numbers (`src/core/friends.ts`): Dabble the duckling forgets most of what he
  sees, Velvet the mole points next door, Nibble is quick with four doors in
  mind, Bumble is slow and steady, Clover holds a dozen, Russet the fox plays
  the odds, Moonwit the owl forgets nothing and plays the odds. The odds are
  solved exactly for two perfect memories (`best` in `src/core/mind.ts`):
  sometimes the best second door is one already known.
- **Lantern walk**: no end. Five lanterns; a slip puts one out; a hill with no
  slips lights one again. Hills grow from 6 doors to 36.
- **Today's hill**: one for everyone on that date, made on the device; the day
  of the week sets what it is about. Days in a row are counted.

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
- **Errands**: three at a time ("4 matches in a row", "Help 3 foxes"), longer
  as they go. Each plants a flower in the village, today's hill plants one, and so
  do every 25 pairs.
- **Looks**: eight kinds of door, seven hills by season, six welcomes. Each is
  earned by play; points buy one sooner; a parcel gives the next one.

What is new, and when (a middling eight-year-old playing two hills, a match,
and a walk or today's hill each visit). `src/career.test.ts` plays a hundred
visits with eleven such children. It fails if one of the first fifty brings
nothing, if nothing is left at the end, or if from the fiftieth on more than one
stretch of four visits in a hundred, or any of five, has no new hill, thing, look,
picture, friend or longest walk; flowers and rooms on houses are not counted:

| Visit | New |
|---|---|
| 1 | The first families, friends to play against, a look, the first errands, the first thing for a garden |
| 2 to 5 | Today's hill, the walk, near twins, the second and third friends |
| 10 | Doors that walk, moonlit hills, the third door, a dozen upstairs |
| 20 | Lantern Hollow and Triplet Terrace, the fourth friend, most pictures |
| 49 | Shadow Fell: a new rule |
| 53 | Kite Crest: a new picture set |
| 49 to 64 | Thirty-two hills in the two far worlds, by day and by moonlight |
| 50 to 100 | A thing for the gardens every two or three visits, the last at about the hundredth |
| 100 | Flags, a look or two, the last daisies, weathervanes still ahead |

Run `CAREER=1 npm test` to print each visit.

## The seam with AMP

- **Rounds**: a hill, today's hill, a match and a whole walk are each one
  round, scored by daisies, daisies, pairs found and pairs found.
- **Problems**: `chest` is the parcel on the card after every third hill.
  `revive` lights three lanterns again when a walk's are out, once a walk.
  Neither is asked with a door open. Every answer gets about a second of the
  game's own card, which a tap skips, then play goes on: "A present!", "Two
  flowers!", "It stays wrapped", "Light!", "Moonlight will do". Declined or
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
  doors), `layout.ts`, `fx.ts`, `sound.ts` (synthesized: a knock and a creak, a
  voice for each of the folk, five tunes that a hill plays as it fills),
  `lines.ts` (over 180 things said, none again soon), `app.ts` (the screens),
  `seam.ts` (the kit, tested against a fake `Arcade`).

The rules answer a tap at once and the view only shows what they said, so a
fast child never waits: a door opens while the last pair is still hopping,
while a miss is still open, while doors are walking.

Keys: arrows go from door to door, Enter or Space knocks, N wakes Nod, Escape
opens the menu.

## Checks

    npm test          rules, hills and friends with simulated children, a hundred visits, save, seam, layout, lines
    npm run accept    the arcade check's 12 rules, then tools/layout.ts and tools/play.ts

`tools/layout.ts` walks every screen at ten frame sizes, each with that
device's safe-area insets, and checks that each control and each door fits
outside the insets, is at least 44 px and overlaps nothing, and that no text
is cut or covered. `tools/play.ts` goes in and out of the menus
and cards and leaves games half done. In the game's frame, `arcadeTest.pilot = "perfect"` or
`"young"` plays for a script, and `arcadeInsets` sets the insets.

Commands: [`../README.md`](../README.md#commands).
