# Sparkscale Springs

An idle builder. The player runs a hot-spring bathhouse on a mountain for
dragons. Sooty dragons fly in and queue at the Soak Pool, then walk the line
through the Scrub Brushes, Rinse Falls, Fluff Fans and the Shine Bench, a
little cleaner at each. They leave sparkling and pay in **pearls**: round,
white and pink, never gold. Otters in towels are the helpers. Each otter
hired at a station stands there and washes, so the place runs by itself.

A tap on a station splashes it: the dragon there wriggles and comes a little
cleaner, and the line hurries for a moment. Before the first otter, taps are
all there is. After that, taps help and otters carry the place. A tap on the "+" sign
of the next station opens it.

The scene is the reward, and it shows what was bought, with no numbers. The
five stations stand along a path that winds down the whole deck. Each station
takes a new look at levels 10, 25, 40, 55 and 75 (a bigger basin, new
fittings, steam, gold trim, a canopy, starlight). A crew is a few otters
at work, a count badge, and a towel rack, bench or hut that grows with it.
Dragons wait in a tidy line, at most four drawn, with a pennant for the rest.
The bathhouse grows with the mountains: a full hall, an upper floor, two
wings, a chimney, a pagoda top, bunting, gold roofs, a great gate.

- **The baths** are a line. A station works only as fast as its crew lets it,
  and the slowest station holds up the queue. Dragons wait in a visible line
  in front of it and a "Dragons wait here" tag shows on its card. Levels
  raise what each station adds to a dragon's pay. Otters raise how fast it
  works. Brushing, fanning and polishing are slow work and need two or three
  otters where the pool needs one, and every otter costs the same wherever it
  is hired and makes the next one dearer. So the choice every few seconds is
  pay or speed, and above all **where**: an otter where the dragons wait
  hurries the whole line, and the dragons there hop for it.
  A line with nobody held up pays more, up to double (`smoothPay`): lights run
  along its path and the card says "Smooth line ×1.8". No purchase ever lowers
  the pay (`src/model/choosing.test.ts` tries thousands).
  Opening a new station never slows the line, and every dragon then pays
  more.
- **The geysers** (from about a million pearls, or the first move) fill on
  their own, faster with taps. When one bursts it pays a lump of pearls and
  starts a **rush**: twice as many dragons for a while, with a flock in the
  sky.
- **The nests** (from the second mountain) hold dragon friends met in the
  Dragon Book. Each friend has a perk: Moss makes otters faster, Storm makes
  rushes last, Night adds to the away pearls, and so on. Friendship hearts
  grow with each dragon of that kind washed, so the perk grows too. One nest
  comes with each move, up to nine.
- **Visitors**: every two or three minutes a rare dragon lands at the gate
  with a "!" and waits as long as it takes. A tap greets it: a gift of
  pearls, and its page in the Dragon Book. Eight rare dragons, five of them
  only from later mountains.
- **The garden** (from the second mountain): each of the first ten mountains
  finds one new place, and it stays found. On each mountain it is opened again
  with pearls and grown with levels, and it looks grander at 10, 20, 35 and
  50. The Tea House (dragons in line hold cups and tip), the Mud Bath (bog
  dragons, a line of its own), the Roof Garden (washed dragons sit on the
  bathhouse roof and wave), the Kitchen (an otter chef carries dumplings down
  the line: crews work faster), the Snow Plunge (snow dragons), the Festival
  (fireworks nights every few minutes: a rush, and fireworks to tap and catch),
  the Gift Shop (plush dragons of every kind met: the bigger the book, the
  more everything pays), the Star Pool (star dragons) and the Wishing Well (a
  wish every few minutes brings the kind nearest to sparkling nearer).
- **The Dragon Book**: 30 kinds: sixteen bathers (six of them only on the
  high mountains, past the tenth), six pool guests and eight visitors, each
  with five friendship hearts. Its second layer: a kind met often enough
  **sparkles** for good, glows when it bathes, and leaves a gold statue along
  the garden hedge. The book pages, and its third page shows the ladder of
  number names with the springs' place lit.
- **Moving to a new mountain** (the restart) is one card. It shows the golden
  scales the move earns, what they do to the pay, what is kept (friends, book,
  decor), what is different there, and what it brings that is new. One otter
  comes along. Three charms to pick one from, each with its picture; each
  stacks three times.
- **Twenty places** (`places.ts`), each with its own colours, a landmark on
  the ridge, small things about the deck, and one difference that changes what is best to buy: otters cost half at
  Moss Hollow, the Soak Pool pays triple on Dune Crown. After the twentieth
  they come round again at dawn, in snow, in bloom, and then numbered.
- **The Great Sleeper** (from the sixteenth move): the ridge behind the
  geysers is breathing. Splashes scrub its soot off, one part on each
  mountain: tail, wing, back, neck, horns, face. Then it wakes, and the next
  move is to the Moon. On every mountain after, one more picture hangs in the
  stars (forty of them; the sky holds the newest twenty-four).
- **Postcards** (`cards.ts`): a visitor greeted often enough writes home. Four
  cards from each of eight, a small story in pictures, kept in the Dragon Book.
- **Goals**: three at a time in the ribbon under the purse, sized to the
  place as it is (nineteen kinds, each with its picture: splash, hire, open,
  a new look, greet a visitor, catch fireworks, make a wish, say hello to Pip
  and so on). Each pays pearls. The ribbon then
  shows the nearest decor to earn, and then the move.
- **Decor** (`skus`): seven roofs, seven lantern strings and seven looks for Pip,
  the small dragon on the roof. Every piece is earned by play (dragons washed,
  kinds met, goals, moves, visitors). Points buy twelve of them sooner. Decor changes
  how the place looks and nothing else.

There is no text tutorial. A glowing ring and hand point at the Soak Pool,
then the "Hire" button glows. In those first steps a gold arrow floats over
the best purchase in the scene, its chip pulses, and its button glows. After
that what to buy is the child's to work out, and the arrow comes back only when
a child has bought nothing for a while (`POINT_AFTER`).

Every dragon is built its own way (`shapes.ts`): upright drakes, long wyrms,
round puffs, tall thin ones, small ones with great wings, low ones on four legs,
old stooped ones, and Pip. A splash is taken in sixteen ways (`reactions.ts`),
each with a sound of its own in the score,
dealt so none comes twice running, and the first one each dragon answers in the
way of its kind: Ember Drakes puff smoke, Granny Smoke sneezes.

## Something to save for

Prices keep pace. Each mountain costs more by as much as the mountain and the
scales anyone has by then make it pay (`priceScale`), and by what that mountain
asks on top (`climb`, one number for each, the same for every child), so that a
middling child is about twenty minutes on each, and the first few are quicker.
`journey.test.ts` holds the simulated one to twenty-five at most on a new child's
first twelve mountains, and on three from each of four saves from before. Other
hands take longer: some mountains are half an hour for a slower child. What a child brings beyond that
(charms, friends, scales from staying longer) is weighed at each move
(`tollFor`): prices take in most of it (`TOLL_SHARE`) and the rest stays in the
child's paws, and the charm just picked is a head start on top. Being quick is
never charged for. A child who is long on a mountain is helped, quietly: after
`HELP_AFTER` seconds there the springs pay more and more, and the next mountain
asks less (`pace`, never above 1).

Friends who help in different ways multiply; a second of one kind helps two
thirds as much as the first, a third half. So a mix of friends does most, and the picker puts a star on each friend
who would help in a way no nest does yet; an empty nest glows while there is one. (On a mountain begun before the third
version of the save, one kind still multiplies until the next move, so nobody
opens the game to less than they left.)

A visit begins with the goals already begun and new ones for the rest, so a goal
a child never does is never in the way.

Choosing pays. Ten visits, the same taps for every child. What differs is what
they choose: what to buy, and for a child who thinks, also which friends to keep
in the nests and which charm to take (`choosing.test.ts`; Rewards are
mountains):

| Ten visits, 24 games | Wins | Progress | Rewards | Moves | Never ended |
| --- | --- | --- | --- | --- | --- |
| tapper | 0% | 46% | 4.81 | 1941.42 | 0% |
| key-holder | 0% | 26% | 2.75 | 1241.83 | 0% |
| sweeper | 0% | 49% | 5.2 | 1951.83 | 0% |
| always the cheapest | 0% | 26% | 2.64 | 1009.17 | 0% |
| always the dearest | 0% | 21% | 2.26 | 965.54 | 0% |
| hint-taker | 0% | 46% | 4.82 | 1925.58 | 0% |
| careless | 0% | 64% | 6.7 | 2293.42 | 0% |
| careful | 0% | 89% | 9.36 | 2351.33 | 0% |

The fastest hands there are, a purchase a second and three taps, with nothing
looked at, make 6.5 where a child who thinks two times in three, with the same
friends and charms, makes 7.1; with their own friends the gap to a child who always
thinks is 6.6 to 9.2.

Levels past the twenty-fifth climb steeply. A full purse buys in bundles of 5,
10 or 25, so what is short is pearls and never taps.

A hundred visits of a middling child, through the real save
(`node tools/career.ts --table`):

| Visit | Mountain | New so far | New since the last mark | Everything on sale affordable |
|---|---|---|---|---|
| 1 | 1 | 25 | 25 | 0% of the time |
| 5 | 5 | 75 | 50 | 1% of the time |
| 10 | 8 | 105 | 30 | 4% of the time |
| 20 | 12 | 134 | 29 | 0% of the time |
| 50 | 27 | 202 | 68 | 1% of the time |
| 100 | 48 | 228 | 26 | 1% of the time |

Longest wait for something new: 2 visits, after visit 54.

"New" is a place, a kind, a sparkle, a postcard, a look, decor, a part of the
Sleeper or a picture in the stars. A mountain seen before in another light is
not counted.

## Numbers

`src/model/numbers.ts` writes every number in three digits at most and then
a name a child can say and put in order, each a thousand times the last:
1.23K, 45.6M, 7.8B, 9T, then 3.4 Pond, Lake, Sea, Ocean, World, Sun, Galaxy,
Universe, and round again with a star and which round it is: 1 Pond ★1 is a
thousand Universes, then Pond ★2. More stars is more, whatever the word. The book's Sizes page shows the round the springs are in. Numbers
are rounded down, so a price never looks smaller than it is. Nothing is ever
shown in scientific notation, which `numbers.test.ts` proves past 10^120.

## Away time

The save holds the time it was written. On load, the springs earn for the time
away, up to a cap (more with the Warm Welcome charm and the Night Dragon). The
otters take turns, so two hours bring about one visit's pearls and four times
as long twice as much: a good start, never the whole visit. A clock set
backwards gives nothing and takes nothing. A clock set far forward gives the
cap and no more. Under a minute away, no card. Being away never loses
anything: no decay, no streak, no timer runs out, visitors and crates wait.

The welcome card counts the pearls up and offers "Double them" when a
problem can be asked. The pearls are given either way.

## The seam with AMP

- **Rounds**: a visit is one round. Its score is the dragons washed that visit.
- **Problems**: `chest` is the crate that floats in on a balloon every few
  minutes, opened from its card. `boost` is "Double them" on the welcome
  card. Neither is asked unless the child taps it. Answering slowly earns
  nothing: the host pauses the game while a problem is open, so the springs
  stand still, and the away pearls were counted before the card opened. Each outcome ends in a moment
  of about a second with no button, which a tap skips: "+X pearls",
  "Doubled!", "Collected!" (the away pearls, given anyway), or a dozen kind
  ways to say the crate stays shut. When time was added, a "+1:00" pill shows.
  Declined returns to the card with the offer still on it. Unavailable
  returns to the welcome card with only "Collect", or to the springs with
  the crate still on the dock.
  With problems off, the crate never comes and the welcome card shows only
  "Collect".
- **Wallet**: prices from the host, spent through it. Owned decor comes from
  the host's record when it has one (`ownedKnown`), else from the save.
- **Saves**: one small JSON document, read defensively, merged field by field
  when another device saved first (the further place wins; book, scales,
  charms and decor owned are kept from both). Stored every few seconds and at
  once on a move, a purchase of decor and time-up.
- **Reports**: `visit`, `offer`, `move`.
- **Stress**: `settings.stress` starts on mountain 7 with every station, geyser
  and nest full, the six garden places found so far grown, a festival night
  with fireworks, six kinds sparkling, a rush on and the Thunder King at the
  gate.
- **Clock**: `hostClock` is true, and the game draws none. At time-up the
  springs close with a card of what was new, and the save is written.
- **Keys**: Tab for the buttons; the arrow keys move a ring between the things
  in the scene (visitor, crate, fireworks, stations, geysers, Sleeper, nests,
  garden), and Space or Enter does what a tap would.

## Sound

The score is "Steam and Bronze" (`arcade/parts/music/scores/sparkscale.ts`), a
bathhouse that runs like a gamelan. `sound.ts` tells it what the springs are
doing, how much is built, how near the move is, the light the mountain is in,
and each thing done with its weight and height. The signature is the kettle
that rings as a clean dragon pays: deeper the more it pays. The third time
running, a sound moves a step.

## The code

- `src/model/`: pure and deterministic, no DOM.
  - `economy.ts`: stations, geysers, charms, mountains and every constant.
  - `state.ts`: the springs as data, `rates` (the line as a power mean of
    station speeds, `LINE_SHAPE`), `tick`, buying, greeting, crates, away time
    and the move.
  - `dragons.ts`: the 30 kinds, their perks and when each sparkles.
    `wings.ts`: the garden's places. `goals.ts`, `advisor.ts` (what is worth
    buying next), `wardrobe.ts`, `save.ts`, `numbers.ts`.
  - `players.ts`: three simulated players (careless, middle, careful), who buy
    as slowly as a hand does and save and load between visits.
- `src/game/`: what is seen and heard. `app.ts` the screens and sheets,
  `scene.ts` the canvas (the path and its lines, otters, geysers, nests,
  visitors, fireworks), `stations.ts` the stations' looks, `garden.ts` the
  garden, `dragon.ts` and `otter.ts` the characters, `shapes.ts` how each kind is
  built, `reactions.ts` how a splash is taken, `spots.ts` where things stand, `backdrop.ts` the
  mountains, sky and bathhouse, `looks.ts` the places' colours, landmarks and
  the Sleeper, `lines.ts` what is said (a dozen ways each), `hold.ts` a buy
  button's press, `guard.ts` a new card's deaf moment, `pips.ts` the move's
  beads, `chips.ts` what fits a row, `sound.ts` what is told to the score, `keys.ts` one act
  a key press, `seam.ts` the kit.
- `tools/simulate.ts`: prints the three players' tables.
- `tools/career.ts`: a hundred visits, as the check reads them.
- `tools/layout.ts`: the layout test. `tools/play.ts`: a child's hands, tried in the page.

Commands: [`../README.md`](../README.md#commands).

## Checks

    npm test          numbers, economy, garden, save, decor, the seam in four setups, three players
    npm run accept    the arcade check's rules, then tools/layout.ts and tools/play.ts
    npm run career    a hundred visits: what each brought that was new
    npm run full-save    a save with everything in it: 2,198 bytes of the host's 32,768
    node tools/simulate.ts 30    the players' tables for thirty sessions

`players.test.ts` plays each kind of child for a hundred eight-minute visits
with hours away between them, saving and loading each time. It proves that
every visit buys something, that nobody waits a hundred seconds with
nothing affordable, that everything on sale is affordable less than a sixteenth
of the time and never most of a visit, that something new comes in each of the
first ten visits and never ten in a row without to the hundredth, and that the
Sleeper wakes and the Moon is reached. `choosing.test.ts` proves that thinking
goes much further than pressing whatever is lit, and that waiting for the arrow
does not play the game. `save.test.ts` proves that no golden scale is lost over
sixty mountains, that a goal half done is still half done at the next visit, and
that a save from the first version loads. `scene.test.ts` proves that Pip has
room on every house at every frame, that no two kinds are built alike, and that a
splash is taken in many ways.

`tools/play.ts` proves in the page that one click or tap buys once.

`tools/layout.ts` walks every screen at seven frame sizes, from 568x276 to
1280x800, and checks that each control fits, is at least 44 px, is not
covered and overlaps nothing, and that no text is cut. A card that says one of
many lines is measured with every one of them, and the decor also as a new child
finds it. It asks the scene too: Pip in full view, no station's number under
11 px, no two kinds of dragon with the same shadow, twenty splashes with no two
running taken alike.
