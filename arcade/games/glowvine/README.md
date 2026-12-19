# Glowvine

A one-button swinging game. Bobbin, a small glowing puffling, swings through a
night meadow on vines. Hold the button: a vine shoots to the nearest glowing
bloom ahead and Bobbin swings on it. Let go: Bobbin flies. Hold again in the
air to catch the next bloom. Letting go on the rise, moving forward, is a
**sweet release**: a little push, a spin, a chime. Each catch in a row plays
the next note of a tune.

Moon drops (three a level) sit on the risky lines: high over a bloom, low
under a bramble. Berries mark the easy line between blooms. Red caps bounce
Bobbin back up. Puffs hold for a moment and then blow away. Some blooms
drift. Brambles pop Bobbin, and so does the mist at the bottom. In a level
Bobbin comes back at the last lily pad that was passed, in under a second.

- **Levels**: 15 in three worlds of five: Dusk Meadow, Lantern Falls and
  Starfall Peaks. Each world brings in one new thing at a time and then mixes
  them. A level is a journey of about 290 to 390 m with three or four lily
  pads: a calm stretch, a tricky passage with a moon drop off the line, a
  pad to rest on, another passage, a branch up to the last drop, and a climb
  and a long glide into the lantern. A child who plays well takes 35 to
  80 s; one still learning, from 45 s to about two and a half minutes. Level
  1 has caps under nearly every gap, so a child who lets go at the wrong
  moment bounces back up. Until level 1 is first finished, a finger glyph
  shows "hold" on the pad and in the air, and "let go" at the moment for a
  sweet release. There are no text tutorials.
- **Endless**: opens after level 3. The course grows as Bobbin goes from a
  pool of 14 patterns (runs, zigzags, waves, dips over caps, glides, high
  branches with a ring of berries, bounces, climbs, puffs, drifting blooms,
  brambles, gates, moving brambles), each laid with its own numbers, never
  the same twice in a row. It gets harder up to 1,200 m. A signpost stands
  every 100 m and lights as Bobbin passes it, with a chime and a call. The
  best distance stands in the world as a pole of light with a star and a
  "BEST" ribbon in the vine's glow; passing it calls "New best!". A fall can
  be undone twice a run by a problem ("Float back up").
- **Wardrobe**: 6 furs, 5 hats and 5 vine glows to earn, besides the ones
  every child starts with. Every one
  is earned by play: moon drops, berries gathered, or metres in endless.
  Points buy them sooner (`skus`, priced by the host). A seed pod, offered
  after every third level finished, gives the next one when its problem is
  solved.

## The seam with AMP

- **Rounds**: a level is one round, and its score is the moon drops taken
  (0 to 3). An endless run is one round, and its score is the metres flown.
- **Problems**: `chest` is the seed pod on the results card after every third
  level finished. `revive` is "Float back up" after a fall in endless. Neither
  is asked in the middle of a swing. Every outcome gets about a second of the
  game's own card, which a tap skips, and then play goes on: "A gift!",
  "Up you float!", "Next time!", "The pod sleeps", "No bubbles now". The
  card's picture shows what happened: Bobbin in a bubble only when Bobbin
  floats back up, otherwise Bobbin resting on a lily pad. A card never
  reopens with a choice that no longer works. When the host adds time, a
  "More time!" chip shows. The game names no amount.
- **Wallet**: the game reads prices from the host and spends through it. What
  is owned comes from the host's record when it has one (`ownedKnown`). A
  price shows only when it can be paid now. With no wallet, each item shows
  what play earns it.
- **Saves**: one small JSON document. It is read defensively and merged field
  by field when another device saved first (`src/save.ts`).
- **Reports**: `level-finished`, `endless-run`, `offer`.
- **Stress**: `settings.stress` flies endless from 1,500 m with the pilot.
  That is the hardest course with the most on screen.

## The code

- `src/sim/`: pure and deterministic, with no DOM.
  - `sim.ts`: the swing. It is position-based at a fixed 120 Hz. Bobbin moves
    freely, then the vine keeps Bobbin within its length of the bloom. The
    velocity comes from the corrected position. When a slack vine goes taut,
    the speed away from the bloom turns into speed around it (`turn`), so a
    catch swings on and never stops dead.
  - `world.ts`: level data to blooms, caps, brambles, berries and drops.
  - `endless.ts`: the seeded course that grows for endless.
  - `pilot.ts`: a simple player. It flies the title screen and the stress
    load, and it plays for scripted checks. `steady` and `learner` give it a
    child's timing: late by a sixth or a quarter of a second, and a new idea
    each swing of when to let go.
  - `tape.ts`: a run as button run-lengths, and its replay.
- `src/levels.ts`: the 15 levels, written as beats along the way. A beat is a
  bloom so many metres on, a cap below the gap, berries on the flight, a drop
  over the top. `src/levels/replays.json` holds the proofs.
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: what is seen and heard. `app.ts` holds the screens, `run.ts` a
  run (fixed step, events into particles and sound, Bobbin's pose and
  squash), `render.ts` the canvas, `sound.ts` the synthesised sound, and
  `seam.ts` the save, rounds, offers and the shop (tested against a fake
  `Arcade` in `seam.test.ts`).
- `tools/solve.ts`: the level solver. `tools/durations.ts`: how long each
  level takes the solver, the pilot, a steady child and a learning child.
  `tools/layout.ts`: the layout test.

Commands: [`../README.md`](../README.md#commands).

## Tuning

The feel lives at the top of `src/sim/sim.ts`:

| Constant | What it does |
|---|---|
| `GRAVITY` | 22 m/s²: floaty enough to read a swing, heavy enough to fall with purpose |
| `RANGE` | how far the vine reaches |
| `REEL_TO`, `REEL_SPEED` | after a catch the vine reels in to a comfortable length, which pulls Bobbin up into the swing |
| `PUMP` | holding through the low point adds a little speed, so a swing grows |
| `KEEP` | the share of speed kept when the vine goes taut |
| `SWEET_*` | the window for a sweet release (angle, least speed) and its push |
| `BOUNCE`, `BOUNCE_MIN` | how caps throw Bobbin back up |
| `PUFF_HOLD`, `PUFF_REGROW` | how long a puff holds, and when it grows back |

The vine picks the bloom with the best mix of near and ahead
(`pickAnchor`). The bloom just let go of gives way to another for 0.8 s.

## Proving the levels

`node tools/solve.ts [level numbers]` runs a beam search through the real
physics. It finds two runs for each level: the quickest finish, and a run
that takes all three moon drops. They are written to
`src/levels/replays.json`. `npm test` replays both for every level, so a
level without a run that takes every drop fails the build. Change the physics
or a level, run the solver again, and read what it prints.

The simulation uses `Math.sin`, `hypot` and `atan2`. Replays are proven in
Node, which is the engine the tests run on. The game stores no replays and
shows no ghosts, so it does not need runs to match bit for bit across
browsers.

## The camera

On an upright phone the world is wide and the screen is tall, so the camera
shows at least 1.7 vine reaches across and leads Bobbin forward, more with
speed, and always keeps one vine's reach ahead on screen. `camera.test.ts`
proves it: at every release of every level's recorded runs, and along
endless courses, the next bloom is on screen at 390x800 and 320x524.

## Checks

    npm test          physics, levels (replayed, timed), endless, camera, save, wardrobe, seam
    npm run accept    the arcade check's 12 rules, then tools/layout.ts

`tools/layout.ts` walks every screen at seven frame sizes, from 568x276 to
1280x800, and checks that each control fits, is at least 44 px and overlaps
nothing. The screens are the title, the levels, each wardrobe shelf, a run, a
paused run, the menu, the results card with the seed pod, the moment after a
problem, the revive card, the endless summary and the end card. For a script
to reach a level's end, `window.glowvineAutopilot = true` in the game's frame
lets the pilot fly; a number (a seed) flies it with a steady child's timing.
