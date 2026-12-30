# Tidebloom

A block-placement puzzle in tide pools. Three pieces wash into the tray: sea
glass, coral, shell slabs, sea stars, kelp, mussels and bubbles, fused into
shapes. Drag one into the pool. Fill a row or a column and it splashes away.
Friends asleep in the sand (crabs, snails, seahorses, an otter) wake when the
cell over them splashes, and swim to the cove. There is no gravity and no
timer. A level is never lost: it ends when its goals are met. When no piece
in the tray fits, the tide comes in and washes the three rows or columns that
help most, waking what sleeps there. Only an endless run ends, when nothing
fits.

Each move that splashes something raises the **swell** by one, up to ×8, and
every splash scores times the swell. Three moves in a row with no splash and
the swell falls flat (the three dots by the swell show how many are left).
Two lines at once score four times one; three, nine. So the game rewards
setting up clears that come one after another, not just taking each one.

In endless there is a **sea star** too: a row splashed is one half of it (it
shows on the pool's left edge), a column the other (on the top edge). With both,
a star opens where they cross, washes the water two cells each way around it,
wakes who sleeps there and scores 120. While a piece is held where it would
finish a star, the star and its water show.

And in endless **kelp sprouts in quiet water**: with each new hand, three small
sprouts stand in any quarter of the pool where nothing was put down since the
last one: pale shoots in a ring of sand, for their cells are free. One piece
anywhere in that quarter sends them away, for ten points each; a piece held over
it makes them bow. Left alone for another hand (the first of a run for two), they
take root in the very cells where they stood. So filling
one corner over and over closes the rest of the pool. The star and the kelp are
what make looking about pay (`src/thinking.test.ts`). A line in endless is worth 5, and a piece 1
whatever its size, so that a score is worth what it was before there were
stars.

- **Shells**: the moves set them. Three for finishing at or under the
  level's budget, two for a little over (`twoLine`: half again, at least four
  moves), one for finishing at all. Each tide the pool needed costs a shell,
  never below one. A pool gone on so long that one shell is all it can bring
  gets a hand from the sea every five moves, at no cost, but not while it asks
  for lines or points. A few moves before the first, and from then on, each new
  hand brings a piece that can finish something where there is one, and the tide
  waits a move if a piece in the hand could win: so the last splash is more often
  the child's. So a young child finishes every level with a shell and an
  older one chases three. The bar shows the three shells, and the moves left stand
  under the one they keep: it tips as they run low and falls, and the next has its
  own number. The first never goes and has none, for nothing is lost by running out.
- **Levels**: 80 in ten places of eight. The first four are drawn by hand;
  each brings in one thing and then mixes it with the old:
  - Sunny Shallows: friends asleep in the sand. Rows, then columns, then two
    at once, rocks (cells that are not there, lines run around them), the
    swell. Levels 1 to 3 teach by play: whenever the child waits a couple
    of seconds, a hand drags a good piece to a good place.
  - Coral Garden: coral buds bloom when their cell splashes, and pools of
    every shape (a ring, a heart, a gate, two pools side by side).
  - Barnacle Bay: crusts take a clear to wash away, hard ones two (the first
    cracks them), pearls in the sand, friends asleep under crusts.
  - Moonlit Kelp: kelp blocks a cell without filling it, so a line through it
    cannot fill until a splash beside it cuts it. The puffer, a piece of one
    cell, sweeps the 3×3 around it clean.

  Past them is the open sea, where the third shell takes planning: Sunset Reef
  (small pieces, wide pools), Shipwreck Sound (hard crusts and friends locked
  under them), Icy Inlet (narrow water, large pieces), Pearl Trench (pearls to
  gather), Puffer Forest (kelp everywhere, and puffers) and Whale Road (all of
  it).

  A pool already won is dealt anew when played again, and the careful player
  has won each of its deals within its line (`src/replay.ts`,
  `tools/deals.ts`). Only the teaching pools keep their own deal.
- **Play is a tour** (`nextUp` in `src/save.ts`): the next pool not won yet, and
  now and then the day's pool or endless, in turn: the first when the two have
  just opened, then when the first place is done and at the end of every third
  place after it. With every pool won the turn comes after every three, and the
  tour goes on all round the sea, first to pools short of three shells. A visit
  begins with the levels: a run or a day's pool left from another visit waits
  on its own tile. Next, on every card, leads the same way, and a card says so
  when something opens. News a card has no room for, or that came as no card
  was shown, waits in the save (`untold`) for the next one.
- **Endless**: opens after level 3. Hands are always fair, and
  until 600 points one of the three can always clear a line, if there is such
  a hand. From 300 points,
  barnacles drift in with each hand; from 1,500, kelp takes root, more and
  more as the score climbs, so every run meets its tide. Friends and pearls
  wash in too. The best score is kept. A run left for a menu or by the clock
  waits: Endless carries it on. Three goals sit in the bar ("Wake 5 friends", "Swell ×6", "Cut 4 kelp"), each met in one run for two pearls;
  when the run ends, each met goal makes way for a new one, harder as more
  are done, and one that has waited three runs unmet makes way too
  (`src/core/goals.ts`). Past 500 points a friend may sleep
  **shimmering** (up to one in five, deeper is likelier): its own look, and
  its own place in the cove, so the cove fills over weeks.
- **Today's pool**: one puzzle a day, the same for everyone on that date,
  made on the device from the date (no network). What it asks changes with
  the day of the week, and now and then one of its friends shimmers. Shells go
  by moves against its par. A day's pool left unfinished waits, whatever day it
  is; its card counts the days' pools won, and nothing is lost by missing one.
- **The cove**: one sea from the sunny top to the moonlit bottom, a quarter of
  it to each hand-drawn world. The 24 friends swim there as they are freed.
  Each has a page: its name, its world, how often it was
  freed, one true thing about it, and its shimmering form once found. A friend
  not found yet is a pale shape. Twenty **treasures** (a sand castle, a ship's
  wheel, a little lighthouse) wash in by friends freed, all told
  (`src/core/treasures.ts`), so they come to every child; and in a visit that has
  brought nothing else new after fourteen pieces the tide leaves the next one:
  three at most, while a child's cove is young (`find` in `desk.ts`). The next one
  shows faintly where it will stand. In play, a friend
  from the cove swims past the pool now and then.
- **Wardrobe**: piece looks (sea glass, candy, moonstone, ember, aurora,
  gold, opal, night sea), pool floors (sandy, lagoon, twilight, rosy, frost,
  mossy, amber, starry) and splashes (bubbles, sparkle, fish, sea snow, glow
  sparks, gold dust, petals, rainbow). Each is earned by play: shells, friends found, the endless best,
  or days of today's pool. Points buy one sooner (`skus`, priced by the host):
  a tap shows a look large, and a button of its own buys it;
  eight come only from play. A treasure clam, there after three pools won
  (over however many visits) and until it is answered, gives the next one when its problem is solved; the child
  chooses whether to wear it. A look earned by play is told, and offered to wear,
  on the card of the pool that earned it.
- **Hints and undo**: the hint (a glow on the piece and where it goes) and
  undo (up to five moves back) cost a pearl each, but the first undo in a pool
  is free. A hint is paid for once,
  while it shows; an undo gives back what the move had brought. Pearls come from winning
  (one a shell), from the sand, from endless (one per 400 points) and from
  today's pool. In the teaching levels the hint is free.

## The seam with AMP

- **Rounds**: a level is one round, scored by its shells (0 to 3). An endless
  run is one round for each visit to it, scored by its points so far. Today's pool
  is one round, scored by its shells.
- **Problems**: `chest` is the treasure clam on a winning card, from the third
  pool won since the last one was answered. `revive` is "Call a wave" when no piece fits in endless, once a run: three rows or
  columns wash clean and, if the tray still cannot all be placed, a fair hand
  washes in. Neither is asked while a piece is held. Every answer gets about
  a second of the game's own card, which a tap skips: the gift and its
  name, "+5 pearls", the wave, or a kind "Next time!" (the
  clam stays shut, or a friend rests on the sand). Time the host added shows as time ("+0:30").
  Declined or unavailable, the card the child chose from comes back, with the
  offer on it only while `problems.available` is true.
- **Clock**: none when `settings.hostClock`; otherwise a small chip in the bar.
  On time-up a pool in progress is in the save already and comes back next
  visit; a win counts from its last move, whatever is still on show.
- **Wallet**: prices come from the host, spends go through it, and what is
  owned comes from the host's record when it has one (`ownedKnown`). A price
  shows only when it can be paid now; with no wallet, each item shows what
  play earns it.
- **Saves**: one small JSON document (`src/save.ts`), version 2, read
  defensively; a version 1 save loads whole. It keeps a pool in progress of
  each kind, and up to five other levels left part way (marked on the map). The host's save is the base and only what this visit did is laid
  over it, so what a visit does not touch comes back as it was.
- **Pilot**: `settings.pilot` plays as the middling child, levels and endless.
- **Reports**: `level-finished`, `endless-run`, `daily`, `offer`.
- **Stress**: `settings.stress` fills the pool but for a cross and drops a sea
  star into it, so three rows and three columns burst at once, every half
  second.

## The fair dealer

`src/core/dealer.ts`. A hand is three pieces from the pool's weighted shapes.
The dealer draws up to 24 random hands and keeps the first whose three
pieces can all be placed, in some order, with the clears between
(`canPlaceAll`, a depth-first search). If none of the 24 can, it searches
every hand the pool can make (each multiset of shapes, in a seeded order)
and deals the first that can. Only when no hand at all can be placed does it
deal the pieces that fit one by one, or nothing. So a hand is never
unwinnable while a winnable one exists. `dealer.test.ts` proves it with an
independent, naive placer: over 80 careless endless runs and 400 crowded
random boards, every hand dealt is placeable, and wherever one is not, an
exhaustive check finds no placeable hand in the pool.

## Proving the levels

`node tools/solve.ts [level numbers]` plays each level twice, dealer and
all, and writes `src/core/proofs.json`:

- **par**: a beam search's winning line (`src/core/solver.ts`), with no tide.
- **hint**: the moves of the careful player, who always plays the hint's move.

In the hand-drawn worlds the three-shell budget is the larger of par plus 35%
(at least 3) and the hint's moves plus 15% (at least 2), plus a level's own
`room` where the middle player needs it (`budgetFor`). In the open sea it is
par plus 30% (at least 3, `seaBudget`), whatever the hints take. `npm test`
replays both lines for every level: the par wins three shells with no tide, the
hints finish with no tide (and win three in the hand-drawn worlds), and a
careless player finishes all 80.

`node tools/sea.ts` made the open sea: each pool drawn from a seed, mirrored,
and kept only if the careful player finishes it, a middling child is not
swamped, and the solver finds a line of a fair length.

`node tools/players.ts` plays every level and endless as three simulated
children (`src/core/players.ts`): careless (takes a clear it can see half the
time, else drops a piece anywhere it fits), middle (takes the best clear it can
see most of the time, else puts the piece snugly, near what the pool asks for;
no lookahead) and careful (the hint). It reports each one's moves, tides and
shells per level and per world. Mean shells, held by `levels.test.ts`:

| | Careless | Middle | Careful |
|---|---:|---:|---:|
| Hand-drawn worlds | 1.5 | 2.4 | 3.0 |
| Open sea | 1.1 | 1.5 | 2.1 |
| Endless, median points | 344 | 1,281 | 9,275 |

`src/thinking.test.ts` holds that thinking pays. The shared simulated children
(`arcade/parts/children`), 200 runs and 160 pools of each place, on average; the
first ten have no thought in them:

| | Endless, points | Sunny Shallows, shells | Coral Garden, shells | Barnacle Bay, shells | Moonlit Kelp, shells |
|---|---:|---:|---:|---:|---:|
| tapper | 259.07 | 1.28 | 1.38 | 1.04 | 1.2 |
| key-holder | 263.18 | 1.29 | 1.29 | 1.14 | 1.37 |
| sweeper | 219.99 | 1.13 | 1.33 | 1.13 | 1.13 |
| column by column | 222.85 | 1.05 | 1.24 | 1.08 | 1.09 |
| from the last place | 264.98 | 1.29 | 1.4 | 1.09 | 1.17 |
| out from the corner | 402.17 | 1.3 | 1.39 | 1 | 1.14 |
| biggest, first gap | 299.89 | 1.46 | 1.24 | 1.08 | 1.24 |
| biggest, by columns | 310.9 | 1.18 | 1.28 | 1.13 | 1.25 |
| biggest, last gap | 299.71 | 1.25 | 1.24 | 1.18 | 1.3 |
| biggest, corner out | 456.65 | 1.38 | 1.29 | 1.27 | 1.18 |
| careless | 715.48 | 2.11 | 1.79 | 1.43 | 1.51 |
| careful | 1673.63 | 2.6 | 2.34 | 2.26 | 2 |

## What is new, and when

`npm run career` plays a hundred visits of forty pieces each, the save stored
and loaded between them, with no points and no problems, by a child who taps
only Play and Next. `career.test.ts` holds that each of the first ten visits
brings something new (for four children, twelve of each but the careful one, and visits half as long), that no more than five in a row bring nothing before the
fiftieth, that every visit begins with a level, and that the turns elsewhere
cost no more than a tenth of the pools won by visits 10 and 60 when Play never
left the levels. How many new things so far, and the last
few of them:

| Session | Careless | Middle | Careful |
|---:|---|---|---|
| 1 | 17: pool First Splash, pool Two Sleepers, pool Up and Down | 19: pool First Splash, pool Two Sleepers, pool Up and Down | 23: pool Up and Down, pool A Full Tray, pool Double Splash |
| 5 | 36: friend Sea slug, pool Ring Pool, pool Coral Steps | 42: friend Urchin, pool Garden Gate, pool Twin Pools | 45: pool Twin Pools, pool Swell Garden, pool Coral Crown |
| 10 | 57: treasure Shell harp, pool Pearl Beds, pool Under the Crust | 66: place Moonlit Kelp, pool Bay Party, pool Kelp Knots | 69: pool Puffer Pals, pool Kelp Maze, pool Moon Pool |
| 20 | 83: pool Moonrise, pool Low Sun, pool Wide Water | 94: treasure Lost barrel, pool Rusty Hold, pool Captain's Table | 101: place Icy Inlet, pool Safe Harbour, pool Thin Ice |
| 50 | 144: look pool:twilight, pool All Friends, treasure Paper boat | 145: treasure Ship's wheel, look pool:rosy, treasure Brass telescope | 146: friend Shimmering manta, treasure Brass telescope, look pool:rosy |
| 100 | 156: look splash:snow, treasure Striped parasol, friend Shimmering turtle hatchling | 160: treasure Striped parasol, goal Splash 15 lines, goal Find 6 pearls | 161: treasure Tiny submarine, treasure Striped parasol, treasure Kelp swing |
| longest with nothing new | 9 (after 68) | 9 (after 76) | 10 (after 83) |

## The code

- `src/core/`: the rules, pure and deterministic, with no DOM.
  `grid.ts` (bit rows), `board.ts` (tiles, crusts, kelp, what sleeps under),
  `shapes.ts` (45 shapes, no rotation), `dealer.ts`, `game.ts` (moves, the
  swell, endless drift, undo, the wave), `solver.ts`, `levels.ts`,
  `sea.json` (the open sea), `pool.ts` (levels drawn as text), `daily.ts`,
  `goals.ts`, `treasures.ts`, `creatures.ts`.
- `src/places.ts`: the score in ten places. `src/mind.ts`, `src/career.ts`: the
  game for simulated children.
- `src/save.ts`, `src/wardrobe.ts`, `src/replay.ts`: the save, what is earned
  and how, and an old pool dealt anew.
- `src/game/`: what is seen and heard. `desk.ts` every rule about what a child
  keeps (starting, a move, undo, leaving, time up), with no DOM; `app.ts` the
  screens, `cove.ts`, `words.ts` (a dozen forms of everything said often), `play.ts` the
  pool in play (drag, snap, ghost, the clear preview, the burst cascade, the
  title's pool that plays itself, the stress load), `layout.ts`, `hud.ts`,
  `sprites.ts` (fused tiles drawn in code), `creatures-art.ts`, `scenery.ts`,
  `fx.ts` (pooled particles), `sound.ts` and `score.ts` (what play tells the music;
  `../music.ts` fits it to the score), and `seam.ts` (tested against a fake `Arcade` in `seam.test.ts`).

## Sound and the score

The music is Low Water (`../../parts/music/scores/tidepool.ts`): just
intonation, a slow three, glass tines, a harp and the sea. Play tells it, in one
place (`score.ts`), its state when that changes (title, menu, calm, swell, tide,
win, stuck, problem, end, with the place, the swell, how full the pool is and
how far through) and every action as it happens. `src/music.ts` puts that in the
score's names: each place has its own tune, voice and one thing under it
(`src/places.ts`: a bell on the wreck, ice ringing in the inlet), a tight pool lifts the key and quickens, a problem hushes it
before it opens, and a win takes it home.

The hand plays in the same key: a piece lands on a marimba by its column, a
clear's run climbs with the swell and turns at the top, each friend answers on
its own step, and the tide comes in on a conch. `sound.ts` is the list of what
sounds; the game makes none of its own.

## Feel

A finger lifts the piece above itself (half its height plus most of a cell)
so the finger never hides where it goes; a mouse lifts it a little. On a phone
held sideways the pool runs down to the edge of the glass: there the piece
comes down to the finger as it nears the edge, so every row can be reached
(`liftAt` in `layout.ts`). The
ghost shows where it would land and the lines it would clear glow. While a piece is held where
it would wake a friend, the friend peeks; a friend whose line is nearly full
stirs. The snap
looks a cell each way and keeps its last spot unless the piece moves well
off it, so a drop never jitters. A piece that cannot go glides back. Keys:
1, 2, 3 pick a piece, the arrows move it, Enter or Space puts it down, Tab
changes piece, Escape lets go (or opens the menu), H hints, Z undoes.

## Checks

    npm test          rules, dealer, levels (both lines, the curve), endless, daily, career, save, desk, wardrobe, seam, words, layout
    npm run full-save a save with every field in use, for the check's `reload`
    npm run accept    the arcade check's rules, then tools/layout.ts

`tools/layout.ts` walks every screen (and a friend's page) at seven frame sizes from 568x276 to
1280x800, each with that device's safe-area insets, and checks that each
control fits outside the insets, is at least 44 px and overlaps nothing, and
that no text is cut, spills out of its control, or has something drawn over
it. On three small phones held sideways it also drags a piece to every row with
real touches (`node tools/layout.ts --finger` stops after that), and it taps
each kind of button twice, quickly: the second tap must do nothing on the next
screen, and nothing may be spent. In the game's frame, `tidebloomTest.pilot = "careful"` or `"careless"`
plays for a script, and `tidebloomInsets` sets the insets.

Commands: [`../README.md`](../README.md#commands).
