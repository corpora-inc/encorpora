# Dragonjar

A merge-drop puzzle. Slide the cloud over a glass jar and let go: a small
creature drops in. Two of a kind that touch become the next kind, bigger,
with a pop and a note. Ten kinds grow from a Drip to a Dragon Egg. Two eggs
that meet hatch a dragon: the jar shakes, the eggs crack, the dragon roars,
throws everything near it up, and flies out of the jar. The jar is never
cleared for you. When a creature rests above the dashed line for about
two seconds, the jar is full and the run is over.

## The chain

| | Kind | Radius | Points |
|---|---|---|---|
| 0 | Drip, a water drop | 0.40 | 1 |
| 1 | Bloop, a sprout | 0.54 | 3 |
| 2 | Fuzzle, a puff | 0.70 | 6 |
| 3 | Bean, a bear cub | 0.87 | 10 |
| 4 | Hoppit, a frog | 1.05 | 15 |
| 5 | Prickle, a hedgehog | 1.25 | 21 |
| 6 | Snork, a horned calf | 1.47 | 28 |
| 7 | Batling | 1.71 | 36 |
| 8 | Wyrmling | 1.97 | 45 |
| 9 | Dragon Egg | 2.26 | 55 |
| | A dragon (each jar has its own) | flies away | 500 |

The cloud serves only the first four kinds. Points are multiplied by the
**chain** (merges set off by one drop: a merge that makes a creature that
meets its twin counts twice, then three times) plus one for every three
drops in a row that each made a merge (the **streak**). Merges fill the
**magic** ring, faster in a chain. A full ring gives one power: **pop** (the
creature it lands on is gone), **rainbow** (it becomes the creature it lands
on, and the two merge), or **shrink** (one kind smaller). While a Dragon Egg is in the
jar, the power is always a rainbow: one rainbow on an egg hatches its dragon. Tap the ring to put
the power in the cloud; tap again to take it back. Every creature in the jar
watches the cloud, and its eyes go wide when the cloud is over its twin.

## Jars

| Jar | What is different | Opens at |
|---|---|---|
| Pantry Jar | Plain glass on a shelf by candlelight. | at once |
| Rocking Teacup | A slanted cup on a saucer, rocking slowly; everything slides with it. | 2 stars |
| Moon Bowl | A round bottom, low gravity, bouncier. | 5 stars |
| Storm Bottle | Two bumpers that kick, and a gust every 13 s, warned a moment before, from alternate sides. | 8 stars |

Each jar has three goals, a star each (make a Hoppit; a chain of 3; a streak
of 6; score 3,000; hatch a dragon). A goal is met the moment it happens and
is kept. **Today's jar** is the same for every child on a given day: a jar,
a twist (big drops, tiny drops, half full, floaty, bouncy, no magic) and a
goal. Meeting it adds to a streak of days. The **Book** has a page for each
kind and each jar's dragon, shown as a silhouette until met; the strip under
the jar during a run is the same chain, with the run's biggest ringed.

## Wardrobe

Five hats the creatures wear, four glasses and four trails behind a falling
creature, besides the ones every child starts with. Every one is earned by
play: stars, merges, pages of the Book, or dragons hatched. Points buy one
sooner (`skus`, priced by the host). A gift on the run's card every second
run gives the next one when its problem is solved; once all are given, it
gives a power for the next run.

## The seam with AMP

- **Rounds**: a run is one round, and its score is the run's points.
- **Problems**: `revive` is "Sweep the top" on the full jar's card, once a
  run: the top of the jar is swept away and play goes on. `chest` is the gift
  on the run's card. Neither is asked while creatures fall. Every outcome
  gets about a second of the game's own card, which a tap skips: "Swept
  clean!", "A gift!", "Magic for next time!", "Next time!". Declined or
  unavailable: nothing happened, and the same card comes back with the offer
  still on it. When the host adds time, a "More time!" chip shows. The game
  names no amount. With problems off the game is whole: a full jar ends the
  run.
- **Wallet**: prices come from the host and spends go through it. What is
  owned comes from the host's record when it has one (`ownedKnown`). A price
  shows only when it can be paid now; with no wallet, each item shows what
  play earns it.
- **Saves**: one small JSON document, read defensively and merged field by
  field with another device's save (the better of each). Nothing is stored
  before the load resolves.
- **Reports**: `run-ended` (jar, score, highest kind, seconds) and `offer`
  (reason, outcome). No awards.
- **Clock**: none of the game's own. At time up the run is banked and the
  end card shows the visit: best score, stars, new pages, dragons.
- **Stress**: a full Storm Bottle in a gust, a pilot dropping fast, chains,
  and a dragon hatching every 7 s.

## Physics

The game's own solver, in [`src/sim/physics.ts`](src/sim/physics.ts):
position-based dynamics with substeps (8 a tick at 120 ticks a second), the
method of Macklin et al., "Small Steps in Physics Simulation" (2019). Circles
only; the jar's walls are convex half-planes, so a circle can never pass
through one or snag on a corner. Each substep moves the bodies, pushes
overlapping pairs apart by inverse area (found by sorting along x), then
pushes bodies out of the walls and the bumpers, and takes the velocity from
the displacement. Friction and restitution are applied once a substep on the
velocities. A body that has not moved for 48 ticks sleeps until something
moves it, so a settled pile is exactly still. The same seed gives the same
jar to the last digit. A tick costs about 16 µs with a full jar.

A general engine (matter.js, planck.js) was considered and not used: it
brings polygons, joints and broad phases a jar of circles does not need, and
its piles still need tuning to rest without jitter. A solver for circles in
a convex jar is a few hundred lines, and its tests hold it to stillness.

## Tools

    node tools/runs.ts [seeds]     run length and the biggest kind reached, for a careful and a clumsy pilot, in every jar
    node tools/layout.ts           every screen at every frame size: controls, text, nothing clipped or covered
