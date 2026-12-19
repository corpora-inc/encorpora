# Sparkscale Springs

An idle builder. The player runs a hot-spring bathhouse on a mountain for
dragons. Sooty dragons fly in and queue at the Soak Pool, then walk the line
through the Scrub Brushes, Rinse Falls, Fluff Fans and the Shine Bench, a
little cleaner at each. They leave sparkling and pay in **pearls**: round,
white and pink, never gold. Otters in towels are the helpers. Each otter
hired at a station stands there and washes, so the place runs by itself.

A tap on a station splashes it: the dragon there gets a little cleaner, and
the station hurries for a moment. Before the first otter, taps are all there
is. After that, taps help and otters carry the place. A tap on the "+" sign
of the next station opens it.

The scene is the reward, and it shows what was bought, with no numbers. The
five stations stand along a path that winds down the whole deck. Each station
takes a new look at levels 10, 25, 50, 100 and 200 (a bigger basin, new
fittings, steam, gold trim, a canopy, starlight). A crew is a few otters
at work, a count badge, and a towel rack, bench or hut that grows with it.
Dragons wait in a tidy line, at most four drawn, with a pennant for the rest.
The bathhouse grows with the mountains: a full hall, an upper floor, two
wings, a chimney, a pagoda top, bunting, gold roofs, a great gate.

- **The baths** are a line. A station works only as fast as its crew lets it,
  and the slowest station holds up the queue. Dragons wait in a visible line
  in front of it and a "Dragons wait here" tag shows on its card. Levels
  raise what each station adds to a dragon's pay. Otters raise how fast it
  works. The choice every few seconds is pay or speed, and which station.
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
  with pearls and grown with levels, and it looks grander at 10, 25, 50 and
  100. The Tea House (dragons in line hold cups and tip), the Mud Bath (bog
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
  scales the move earns, "Dragons pay +X%" (or "×21.6" later), what is kept
  (friends, book, decor), what the next mountain brings that is new (the
  nests, a garden place, a new kind of guest), and that the springs start
  again. A move asks twenty times the scales already held, and each mountain
  pays forty times more than the last, so after the first few a mountain is a
  place to live in for two or three visits. Three charms
  to pick one from (Golden Soap, Quick Paws, Hot Rocks, Big Splash, Cozy Nest
  and four more; each stacks three times). Each mountain has its own sky:
  Ember Peak, Frost Peak, Moss Hollow, Cloud Top, Star Summit, then round
  again, numbered.
- **Goals**: three at a time in the ribbon under the purse, sized to the
  place as it is (splash, hire, open, reach a level, a crew size, greet a
  visitor, burst a geyser, earn so much). Each pays pearls. The ribbon then
  shows the nearest decor to earn, and then the move.
- **Decor** (`skus`): four roofs, four lantern strings and four looks for Pip,
  the small dragon on the roof. Every piece is earned by play (dragons washed,
  kinds met, goals, moves, visitors). Points buy them sooner. Decor changes
  how the place looks and nothing else.

There is no text tutorial. A glowing ring and hand point at the Soak Pool,
then the "Hire otter" button glows. After that a gold arrow floats over
the best purchase in the scene, its chip pulses, and its button glows.

## Numbers

`src/model/numbers.ts` writes every number in three digits at most and then
a name a child can say and put in order, each a thousand times the last:
1.23K, 45.6M, 7.8B, 9T, then 3.4 Pond, Lake, Sea, Ocean, World, Sun, Galaxy,
Universe, and round again with a "+": 1 Pond+ is a thousand Universes, then
Pond++. The book's Sizes page shows the round the springs are in. Numbers
are rounded down, so a price never looks smaller than it is. Nothing is ever
shown in scientific notation, which `numbers.test.ts` proves past 10^120.

## Away time

The save holds the time it was written. On load, the springs earn for the
time away at the place's average rate, up to two hours (more with the Warm
Welcome charm and the Night Dragon). A clock set backwards gives nothing and
takes nothing. A clock set far forward gives the cap and no more. Under a
minute away, no card. Being away never loses anything: no decay, no streak,
no timer runs out, visitors and crates wait at the gate.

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
  "Doubled!", "Collected!" (the away pearls, given anyway), "Next time!"
  with "The crate stays shut". When time was added, a "+1:00" pill shows.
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
  springs close with "Time to rest!" and the save is written.

## The code

- `src/model/`: pure and deterministic, no DOM.
  - `economy.ts`: stations, geysers, charms, mountains and every constant.
  - `state.ts`: the springs as data, `rates` (the line as a power mean of
    station speeds, `LINE_SHAPE`), `tick`, buying, greeting, crates, away time
    and the move.
  - `dragons.ts`: the 30 kinds, their perks and when each sparkles.
    `wings.ts`: the garden's places. `goals.ts`, `advisor.ts` (what is worth
    buying next), `wardrobe.ts`, `save.ts`, `numbers.ts`.
  - `players.ts`: three simulated players (careless, middle, careful).
- `src/game/`: what is seen and heard. `app.ts` the screens and sheets,
  `scene.ts` the canvas (the path and its lines, otters, geysers, nests,
  visitors, fireworks), `stations.ts` the stations' looks, `garden.ts` the
  garden, `dragon.ts` and `otter.ts` the characters, `backdrop.ts` the
  mountains, sky and bathhouse, `sound.ts` the synthesised sound, `seam.ts` the kit.
- `tools/simulate.ts`: prints the three players' tables.
- `tools/layout.ts`: the layout test.

Commands: [`../README.md`](../README.md#commands).

## Checks

    npm test          numbers, economy, garden, save, decor, the seam in four setups, three players
    npm run accept    the arcade check's 12 rules, then tools/layout.ts
    node tools/simulate.ts 30    the players' tables for thirty sessions

`players.test.ts` plays each kind of child for thirty eight-minute sessions
with two to twenty hours away between them. It proves that every session buys
something, that the longest wait with nothing affordable is under 30 s in the
first three sessions and under 2 minutes after, that the place keeps growing,
that from the seventh session no session moves more than once, that the
careful player still has goals at session 30, and that in sessions 11 to 30
something new comes (a garden place, a kind, a sparkle, a new look, a
mountain) in at least 14 of 20, never three in a row without.

`tools/layout.ts` walks every screen at seven frame sizes, from 568x276 to
1280x800, and checks that each control fits, is at least 44 px, is not
covered and overlaps nothing, and that no text is cut.
