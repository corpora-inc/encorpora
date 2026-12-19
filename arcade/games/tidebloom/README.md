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

- **Shells**: the moves set them. Three for finishing at or under the
  level's budget, two for a little over (`twoLine`: half again, at least four
  moves), one for finishing at all. Each tide the pool needed costs a shell,
  never below one. So a young child finishes every level with a shell and an
  older one chases three; the bar shows the moves left before the next
  shell slips.
- **Levels**: 32 in four worlds of eight. Each world brings in one thing and
  then mixes it with the old:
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
- **Endless**: opens after level 3. Hands are always fair. From 300 points,
  barnacles drift in with each hand; from 1,500, kelp takes root, more and
  more as the score climbs, so every run meets its tide. Friends and pearls
  wash in too. The best score is kept. Three goals sit in the bar ("Wake 5
  friends", "Swell ×6", "Cut 4 kelp"), each met in one run for two pearls;
  when the run ends, each met goal makes way for a new one, harder as more
  are done (`src/core/goals.ts`). Past 1,500 points a friend may sleep
  **shimmering** (up to one in five, deeper is likelier): its own look, and
  its own place in the cove, so the cove fills over weeks.
- **Today's pool**: one puzzle a day, the same for everyone on that date,
  made on the device from the date (no network). What it asks changes with
  the day of the week. Shells go by moves against its par. A streak counts
  the days in a row.
- **The cove**: the 24 friends, six to a world, as they are freed. Each has
  a page: its name, its world, how often it was freed, one true thing about
  it, and its shimmering form once found. A friend not found yet is a pale
  shape, with the world it sleeps in.
- **Wardrobe**: piece looks (sea glass, candy, moonstone, ember, aurora,
  gold), pool floors (sandy, lagoon, twilight, frost, starry) and splashes
  (bubbles, sparkle, fish, petals, rainbow). Each is earned by play: shells,
  friends found, the endless best, or days of today's pool. Points buy one
  sooner (`skus`, priced by the host). A treasure clam, offered after every
  third pool won, gives the next one when its problem is solved.
- **Hints and undo**: the hint (a glow on the piece and where it goes) and
  undo (up to five moves back) cost a pearl each. Pearls come from winning
  (one a shell), from the sand, from endless (one per 400 points) and from
  today's pool. In the teaching levels the hint is free.

## The seam with AMP

- **Rounds**: a level is one round, scored by its shells (0 to 3). An endless
  run is one round, scored by its points. Today's pool is one round, scored by
  its shells.
- **Problems**: `chest` is the treasure clam on the card after every third
  win. `revive` is "Call a wave" when no piece fits in endless, once a run: three rows or
  columns wash clean and, if the tray still cannot all be placed, a fair hand
  washes in. Neither is asked while a piece is held. Every answer gets about
  a second of the game's own card, which a tap skips: "A gift!" with the
  gift and its name, "+5 pearls", "Here comes a wave!", or "Next time!" (the
  clam stays shut, or a friend rests on the sand). Time the host added shows as time ("+0:30").
  Declined or unavailable, the card the child chose from comes back, with the
  offer on it only while `problems.available` is true.
- **Clock**: none when `settings.hostClock`; otherwise a small chip in the bar.
  On time-up a pool in progress is saved and comes back next visit.
- **Wallet**: prices come from the host, spends go through it, and what is
  owned comes from the host's record when it has one (`ownedKnown`). A price
  shows only when it can be paid now; with no wallet, each item shows what
  play earns it.
- **Saves**: one small JSON document (`src/save.ts`), read defensively and
  merged field by field when another device saved first.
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

The three-shell budget is the larger of par plus 35% (at least 3) and the
hint's moves plus 15% (at least 2), plus a level's own `room` where the
middle player needs it (`budgetFor`). `npm test` replays both lines for every
level and checks each wins three shells with no tide, and that a careless
player finishes all 32 levels.

`node tools/players.ts` plays every level and endless as three simulated
children (`src/core/players.ts`), sixty runs a level each: careless (takes a
clear it can see half the time, else drops a piece anywhere it fits), middle
(takes the best clear it can see most of the time, else puts the piece
snugly, near what the pool asks for; no lookahead) and careful (the hint).
It reports each one's moves, tides and shells per level and per world.

## The code

- `src/core/`: the rules, pure and deterministic, with no DOM.
  `grid.ts` (bit rows), `board.ts` (tiles, crusts, kelp, what sleeps under),
  `shapes.ts` (45 shapes, no rotation), `dealer.ts`, `game.ts` (moves, the
  swell, endless drift, undo, the wave), `solver.ts`, `levels.ts`,
  `pool.ts` (levels drawn as text), `daily.ts`, `creatures.ts`.
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: what is seen and heard. `app.ts` the screens, `play.ts` the
  pool in play (drag, snap, ghost, the clear preview, the burst cascade, the
  title's pool that plays itself, the stress load), `layout.ts`, `hud.ts`,
  `sprites.ts` (fused tiles drawn in code), `creatures-art.ts`, `scenery.ts`,
  `fx.ts` (pooled particles), `sound.ts` (synthesised; notes climb with the
  swell), and `seam.ts` (tested against a fake `Arcade` in `seam.test.ts`).

## Feel

A finger lifts the piece above itself (half its height plus most of a cell)
so the finger never hides where it goes; a mouse lifts it a little. The
ghost shows where it would land and the lines it would clear glow. The snap
looks a cell each way and keeps its last spot unless the piece moves well
off it, so a drop never jitters. A piece that cannot go glides back. Keys:
1, 2, 3 pick a piece, the arrows move it, Enter or Space puts it down, Tab
changes piece, Escape lets go (or opens the menu), H hints, Z undoes.

## Checks

    npm test          rules, dealer, levels (both lines), endless, daily, save, wardrobe, seam, layout
    npm run accept    the arcade check's 12 rules, then tools/layout.ts

`tools/layout.ts` walks every screen (and a friend's page) at seven frame sizes from 568x276 to
1280x800, each with that device's safe-area insets, and checks that each
control fits outside the insets, is at least 44 px and overlaps nothing, and
that no text is cut, spills out of its control, or has something drawn over
it. In the game's frame, `tidebloomTest.pilot = "careful"` or `"careless"`
plays for a script, and `tidebloomInsets` sets the insets.

Commands: [`../README.md`](../README.md#commands).
