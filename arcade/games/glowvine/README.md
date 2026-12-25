# Glowvine

A one-button swinging game. Bobbin, a small glowing puffling, swings through a
night meadow on vines. Hold the button: a vine shoots to the nearest glowing
bloom ahead and Bobbin swings on it. Let go: Bobbin flies. Hold again in the
air to catch the next bloom. Letting go on the rise, moving forward, is a
**sweet release**: a little push, a spin, a chime. Each catch in a row plays
the next note of a tune.

Moon drops (three a level) are what there is to aim for. The first of all is
in the cradle of the first swing, the early ones on the good line, the later
ones high over a bloom or low under a bramble, with berries leading to them.

Until a child has twelve, the way is shown, whole: small dots along the rest of
the swing, larger ones along the flight, up to the drop. Two notes rise, and
dots and ring turn gold when it is time to let go. The sign is tried out before
it is shown (`momentOf`): a child who answers it a quarter of a second late has
the drop, and so has one who lets go as the ring touches it, nine times in ten
and better at every count of drops (`src/game/run.test.ts`). A drop floats to
meet Bobbin, from further off the fewer a child has (`callOf`), and from further
still when the child let go while the sign was gold (`DROP_PROMISE`), so that a
quick hand and a slow one are answered too.
With twelve it is the child's own eye. One had already hangs there as a pale
outline, and its moon at the top is ringed. Berries mark the easy line between blooms. Red caps bounce
Bobbin back up. Puffs hold for a moment and then blow away. Some blooms
drift. Brambles pop Bobbin, and so does the mist at the bottom. In a level
Bobbin comes back at the last lily pad that was passed, in under a second.

No rule may take a drop from a careful child to stop a blind finger. A rule was tried by which
drops slept until a vine had been held for 0.8 s; children whose swings are short, or
who press early and hold, as the game shows them, lost their first moon.
`SHORT_HANDS` (tools/plain.ts) are those children, and `src/fair.test.ts` holds
each to what it took before.

Timing pays. A vine let go of before it has swung needs half a second to grow
again, so hammering the button drops Bobbin; a child who holds and lets go on
the rise flies on. `node tools/fair.ts` prints every level and Endless flown by
three simulated children and twelve blind fingers, and `src/fair.test.ts`
holds it: every blind finger is slower than the steady child and the learner on
every level, and a child who aims takes more moon drops than one who does not
(1.7 a level to 0.6).

- **Levels**: 40, in eight worlds of five, each about 290 to 400 m with three
  or four lily pads. Each world brings something of its own, then mixes it
  with the rest: Dusk Meadow (caps, puffs), Lantern Falls (drifting blooms,
  brambles), Starfall Peaks (gates, climbs, moving brambles), Breezy Moor
  (columns of rising air), Snapdragon Dell (flowers that throw Bobbin), Ring
  Canyon (rings of light that carry Bobbin on), Frost Hollow (moonlight where
  Bobbin floats) and Comet Garden (all of it). A child who plays well takes
  half a minute to a minute, one still learning about the same with a fall or
  two, a young one up to about two minutes. Until level 1 is first finished,
  a hand shows "hold" and "let go". There are no text tutorials.
- **Kindness**: every third fall from one pad, a mushroom grows where Bobbin
  sank, or the bramble that caught Bobbin falls asleep.
- **What is kept**: a moon drop is the child's the moment it is taken. A level
  left, or stopped by the clock, goes on from the last lily pad next time. Each
  level keeps its own place. Play waits for the child's save to come. Play,
  and the bright button of every card, follow one tour, kept in the save: new
  levels, and after every third tonight's garden or Endless; when every level
  is done, the garden, then by turns a level with something still to find and
  Endless.
  A level flown without a fall lights its golden lantern.
- **The lantern**: at the end Bobbin settles into the light in full view and
  the last catches of the flight come back as a quick run of notes; on an
  upright screen the lantern rises into the sky with Bobbin in it. The card,
  below or beside, draws the flight as a row of lights, each as high as its
  note, brighter where a sweet release rang into it.
- **Tonight's garden**: opens after level 5. A new course each day, the same
  all day, laid from the date and flown by three simulated children before a
  child sees it; its drops hang where they flew. A night missed costs nothing.
  From the sixth night on, every third garden has a rule of its own, twelve
  in turn: moonfall, berry rain, dragons, dandelions, wind, rings, dancing blooms,
  great caps, a road of rings, moon bounces, fountains of air, dragons by
  moonlight.
- **Coming back**: after the menu or a pause the flight is held still until the
  child presses: on the vine that press is the hand that held it, in the air it
  only sets things going.
- **Endless**: opens after level 3. The course grows from a pool of 14
  patterns, and four more as their worlds are met, never the same twice in a
  row, harder up to 1,200 m, and then with fewer and fewer rests. Every 300 m it passes into another place: the
  worlds a child has been to and a glimpse of the next. A signpost stands every
  100 m, and the best distance stands as a pole of light with a "BEST" ribbon.
  Berries and metres are kept every two seconds, and as the page closes. A flight closed in the air
  is gone on with, on the same course: Play leads to it first. A fall ends it, closed page or not.
  A fall can be undone twice a run by a problem ("Float back up").
- **Wardrobe**: 15 furs, 15 hats, 14 vine glows, 13 trails and 16 friends, each
  with a drawing, a way of flying and a gift of its own (to point out a moon
  drop, to sing the next note, to light the way), earned by moon
  drops, berries, metres in Endless, golden lanterns, or nights in the garden.
  Friends take more nights than they once did; a child whose shelf said fewer keeps those numbers (`earnOf`).
  Points buy many of them sooner (`skus`, priced by the host). What play earns
  is shown on the card that earned it, with a tap to wear it, and marked in
  the wardrobe until seen. A seed pod, offered once three lanterns are
  reached and kept until it is opened, gives the next one when its problem is solved.

## A hundred sessions

A learning child, five minutes a day, no points and no problems, who taps
only the bright button, with the save stored and read back between visits
(`node tools/career.ts --table`; `steady` and `young` print the others).
`src/career.test.ts` holds this table, and that no child goes ten sessions
without something new before the fiftieth.

| By session | New things so far | Come since the last row |
|---|---|---|
| 1 | 14 | level 1, a place: Dusk Meadow, level 2, level 3, Endless, level 4, fur: mint, fur: berry, fur: sky, fur: ember, hat: acorn, glow: rose, glow: lilac, trail: petals |
| 5 | 47 | level 5, level 6, a place: Lantern Falls, Tonight's garden, level 7, level 8, hat: flowers, glow: aqua, fur: moss, hat: feather, level 9, level 10, level 11, a place: Starfall Peaks, level 12, trail: stars, level 13, level 14, level 15, level 16, a place: Breezy Moor, fur: night, glow: ember, glow: frost, level 17, level 18, level 19, level 20, level 21, a place: Snapdragon Dell, hat: wizard, hat: bell, trail: leaves |
| 10 | 80 | level 22, level 23, level 24, level 25, glow: rainbow, fur: storm, hat: mushroom, trail: notes, level 26, a place: Ring Canyon, level 27, level 28, level 29, level 30, fur: gold, hat: crown, a garden: Moonfall night, level 31, a place: Frost Hollow, level 32, level 33, level 34, hat: earmuffs, trail: snow, level 35, level 36, a place: Comet Garden, level 37, level 38, level 39, fur: coral, level 40, glow: moss |
| 20 | 94 | a garden: Berry rain, trail: hearts, hat: beanie, fur: snow, trail: bubbles, a garden: Dragon night, hat: lantern, a garden: Dandelion night, hat: snap, friend: pim, trail: rainbow, friend: dot, a garden: Windy night, hat: halo |
| 50 | 123 | glow: aurora, a garden: Night of rings, friend: zizz, friend: skim, a garden: Dancing blooms, fur: twilight, friend: lum, a garden: Big cap night, glow: galaxy, friend: flit, trail: moons, a garden: Comet road, friend: hoot, friend: wobble, a garden: Moon bounce night, friend: trundle, a garden: Fountain night, glow: candy, friend: pip, friend: fold, a garden: Dragons by moonlight, friend: mizzle, glow: sunset, friend: whirr, fur: peach, friend: curl, friend: bristle, trail: comets, friend: twink |
| 100 | 129 | fur: comet, trail: confetti, glow: ocean, fur: opal, hat: comet, glow: firework |

## Its sound

The score is `Moonvine` (`arcade/parts/music/scores/glowvine.ts`), played by the
arcade's music engine: a night garden on the harmonics of one low string, with
a system, a pace, instruments and a form of its own for each of the eight places
and for tonight's garden. It thickens with a run of sweet releases, thins after
a fall, and darkens low over the mist. Each catch plays the next step of a tune.
A sweet release slides up to a note that hangs in the air, and the next catch
answers it: that is the sound of this game. At the lantern the last nine
catches come back in the scale of the place they were played in.
`src/game/score.test.ts` holds what play says to it.

## The seam with AMP

- **Rounds**: a level, or a garden, is one round, and its score is the moon
  drops taken, one for the lantern and one more without a fall (up to 5). An endless run is one round, and its score is the metres flown.
- **Problems**: `chest` is the seed pod on the results card once three
  lanterns have been reached, and waits there until it is opened. `revive` is "Float back up" after a fall in endless. Neither
  is asked in the middle of a swing. Every outcome gets about a second of the
  game's own card, which a tap skips, and then play goes on: "A gift!",
  "Up you float!", "Next time!", "The pod sleeps", "No bubbles now". The
  card's picture shows what happened: Bobbin in a bubble only when Bobbin
  floats back up, otherwise Bobbin resting on a lily pad. A card never
  reopens with a choice that no longer works. When the host adds time, a
  "More time!" chip shows. The game names no amount.
- **Wallet**: the game reads prices from the host and spends through it. What
  is owned comes from the host's record when it has one (`ownedKnown`). A
  price shows only on what can be paid for now. With no wallet, each item shows
  what play earns it.
- **Saves**: one small JSON document, version 2; a version 1 save loads with all
  it had. It is read defensively and merged field
  by field when another device saved first (`src/save.ts`).
- **Reports**: `level-finished`, `endless-run`, `tonight`, `offer`.
- **Playing itself**: `settings.pilot` taps the bright button and flies: a steady
  child twice, then a learning one, both with an eye for moon drops.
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
    load, and it plays for scripted checks. `steady`, `learner` and `young` give it a
    child's timing: late by a sixth or a quarter of a second, and a new idea
    each swing of when to let go.
  - `exact.ts`: sine, angle and length by sums, the same on every machine; no
    other file here may ask `Math` for them.
  - `tape.ts`: a run as button run-lengths, and its replay.
- `src/sim/tonight.ts`: the garden of a day.
- `src/levels.ts`: the 40 levels, written as beats along the way. A beat is a
  bloom so many metres on, a cap below the gap, berries on the flight, a drop
  over the top. `src/levels/replays.json` holds the proofs.
- `src/save.ts`, `src/wardrobe.ts`: the save, and what is earned and how.
- `src/game/`: what is seen and heard. `app.ts` holds the screens, `run.ts` a
  run (fixed step, events into particles and sound, Bobbin's pose and
  squash), `render.ts` the canvas, `backdrop.ts` the land behind, `calls.ts`
  what is called out, `sound.ts` what is heard, `score.ts` what the
  score is told of play (states, and each action with its pitch), and
  `seam.ts` the save, rounds, offers and the shop (tested against a fake
  `Arcade` in `seam.test.ts`).
- `tools/plain.ts`: simulated children who guess at the swing, for the proofs that
  looking pays (`src/fair.test.ts`).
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
| `SWEET_*`, `PERFECT_*` | the window for a sweet release (angle, least speed) and its push; the best of them |
| `QUICK`, `REGROW` | a vine let go of sooner than this never swung, and takes this long to grow again |
| `FLING_*`, `DRAFT_*`, `MOON_GRAVITY`, `HOOP_*` | snapdragons, rising air, moonlight, rings of light |
| `HELP_EVERY` | falls from one pad between kindnesses |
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

    npm test          physics, levels (replayed, timed), fairness, the career, tonight, endless, camera, save, wardrobe, seam, calls
    npm run accept    the arcade check's rules, then tools/layout.ts
    npm run --silent career
    npm run --silent full-save    a save with every field in use, for the check's `reload`

`tools/layout.ts` walks every screen at seven frame sizes, from 568x276 to
1280x800, and checks that each control fits, is at least 44 px and overlaps
nothing. The screens are the title, the levels, each wardrobe shelf, a run, a
paused run, the menu, the results card with the seed pod, the moment after a
problem, the revive card, the endless summary and the end card. For a script
to reach a level's end, `window.glowvineAutopilot = true` in the game's frame
lets the pilot fly; a number (a seed) flies it with a steady child's timing.
