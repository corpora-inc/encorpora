# Flip Canyon

A side-view stunt buggy game. Two buttons: gas on the right, back on the left.
On the ground they drive and brake; in the air they lean the buggy, so the same
two buttons do flips. Clean flips and perfect landings pay in boost. Reach the
flag; stars come from the time.

24 levels in three worlds of eight:

| World | Look | New things |
|---|---|---|
| Red Rock Canyon | mesas, cactus, sunset | ramps and gaps, springs, boost pads |
| Snowcap Peaks | pines, snow, aurora | ice, crumbling bridges, loops |
| Moon Base | craters, domes, a ringed planet | low gravity, moving platforms (ferries and lifts), seesaws |

Each world brings its things in one at a time, then mixes them. Six buggies
unlock with stars (handling differs a little; none is bought), each with its own driver: Pip,
Boing, Bruno, Kit, Moss and Nova.

After three levels the **wild canyons** open: a new level every time, without
end. Each is built from its number by a seed out of its world's own stretches
(`src/wild.ts`), and kept only if holding gas finishes it without a crash with its gate open, so
wild canyon 12 is the same place for every child. When every level is finished,
Play goes to the next one. The stars won there bring new paints, one after another.

The game is whole with points or problems turned off. Every paint and wheel
set is earned by stars or wild canyons, and every sticker by levels finished or stunts landed.
Where the host has a wallet, points buy a paint or wheel set sooner; a chest
(a problem solved) gives the next sticker sooner. With no wallet there are no
prices: each item shows what play earns it.

- `src/wild.ts`: the wild canyons. `src/sim/driver.ts`: the simulated drivers.
- `src/sim/`: the physics and the track. Pure, deterministic, no DOM.
  - `dmath.ts`: the only maths the simulation may use (see Determinism).
  - `track.ts`: level data → segments, planks, platforms, seesaws, springs.
  - `sim.ts`: the buggy and one tick of the world.
  - `tape.ts`: inputs recorded per tick, run-length encoded; replays.
  - `vehicles.ts`: the six buggies' numbers.
- `src/levels/*.json`: the levels, one file per world; `replays.json`: the proofs.
- `src/levels.ts`, `src/progress.ts`, `src/save.ts`: level loading, stars and unlocks, the save.
- `src/game/`: everything you see and hear. `app.ts` holds the screens; `seam.ts` the save and
  its store, rounds, offers and the shop, tested against a fake `Arcade` in `seam.test.ts`.
- `tools/`: the solver, a level inspector and the level formatter.

Commands: [`../README.md`](../README.md#commands), and `npm run solve`.

## The physics

Three rigid bodies: a chassis and two wheels. Each wheel hangs on a spring and
damper along the chassis's down axis and slides on a prismatic joint; stops
limit its travel. A motor drives each wheel against the chassis, with a share
of the reaction turning the chassis (wheelies). Wheels and hull circles touch
the track's line segments with friction; the hull's roof circles touching
anything is a crash.

Gas drives the wheels up to the buggy's top speed and never brakes them
(braking a front wheel at speed would tip a light buggy onto its nose). Over
its top speed on the ground with gas held, the buggy eases back to it: every
body slows alike (`OVER_DRAG`), so nothing pitches. Every buggy has the same
top speed; they differ in how they get there and how they fly.

One tick is 1/120 s in two substeps. Each substep applies forces (gravity,
springs, air control, boost), finds contacts (speculative, so nothing
tunnels), runs eight passes of sequential impulses over the joints, motors,
stops and contacts, then moves the bodies.

No physics library. A 3-body vehicle on a line-segment track is a few hundred
lines; a general engine (Rapier's WebAssembly build is about 430 KB
compressed) would cost a third of the load budget, and its determinism across
browsers would be its promise rather than ours.

### Determinism

The same inputs give the same run on every device, bit for bit. The
simulation uses only `+ - * /`, `Math.sqrt`, `abs`, `min`, `max`, `floor` and
`round`, which IEEE 754 defines exactly. It never calls `Math.sin`, `cos`,
`atan2` or `pow`, whose results may differ between engines: the chassis keeps
its angle as a unit vector (cos, sin) and turns it by multiplying, and the
track builder uses `dsin`/`dcos` from `dmath.ts` (Taylor series, also exact
arithmetic). Ticks are fixed; inputs are sampled once per tick and recorded.
Order of operations is fixed: no hash maps, no sorting by float keys.

That is what makes ghosts, replays and the solver's proofs possible.

### Tuning

The handling lives in `src/sim/vehicles.ts` (per buggy) and at the top of
`src/sim/sim.ts`:

| Constant | Where | What it does |
|---|---|---|
| `topSpeed`, `drive`, `brake` | vehicle | speed under power, torque per wheel, braking |
| `stiffness`, `damping`, `rest`, `min`, `max` | vehicle | the suspension |
| `grip` | vehicle | tyre friction; ice multiplies it by `ICE_GRIP` (0.12) |
| `airAccel`, `airSpin`, `airSettle` | vehicle | lean in the air: how fast it starts, top spin rate, how fast spin settles with no input |
| `reaction` | vehicle | share of motor torque that tips the chassis |
| `boost`, `stuntBoost` | vehicle | boost thrust (m/s²); multiplier on stunt rewards |
| `PERFECT_BOOST`, `FLIP_BOOST` | sim.ts | seconds of boost for a perfect landing, per flip |
| `BOOST_SPEED` | sim.ts | how far over top speed the motor drives while boosting |
| `OVER_DRAG` | sim.ts | how fast a buggy over its top speed slows back to it (m/s²) |
| `RIDE_BOOST` | sim.ts | how much faster a platform travels when the buggy arrives on it boosting |
| `JUMP_TICKS`, `PERFECT_AIR_TICKS` | sim.ts | air time that counts as a jump, that a perfect landing needs |
| `AIM` | sim.ts | how hard the nose turns toward the flight path when nobody leans |
| `RESPAWN_TICKS`, `STUCK_TICKS` | sim.ts | crash to checkpoint; seconds stopped before it counts as stuck |

The air control has one rule worth knowing: a button already held when the
wheels leave the ground does not lean until it is pressed again. Holding gas
over a jump sails straight, so level 1 is won by holding gas; pressing again
in the air (or pressing back) flips.

A change to anything in `src/sim/` that changes a run must bump
`PHYSICS_VERSION` in `tape.ts` and re-run `npm run solve -- --write`: saved ghosts from
the old physics are dropped, never replayed wrong, and a best time carries the
physics it was driven under, so the first finish under new physics is the new
best (its stars stay).

## The level format

A world file:

```json
{
  "id": "canyon", "name": "Red Rock Canyon", "look": "canyon", "gravity": 1,
  "levels": [
    { "name": "First Flight", "stars": [15.5, 23], "track": [["flat", 4], ["down", 28, 8], ["finish"]] }
  ]
}
```

`stars` are the times in seconds for three and for two stars; any finish
earns one. `gravity` multiplies 20 m/s² (a level may set its own too).
`look` is `canyon`, `frost` or `moon`.

A track is pieces laid left to right from (0, 0), metres, y up. Each piece
starts where the last ended, at its slope:

| Piece | Arguments | What it makes |
|---|---|---|
| `["flat", length, opts?]` | | level ground |
| `["up", length, height, opts?]`, `["down", ...]` | | a smooth climb or descent, flat at both ends |
| `["curve", length, dy, endDegrees, opts?]` | | ends at a given slope |
| `["hill", length, height, opts?]`, `["dip", ...]` | | a hump or a hollow |
| `["bumps", length, height, count, opts?]` | | a row of round bumps |
| `["kicker", length, height, degrees]` | | a ramp that ends steep: a jump's lip |
| `["gap", length, dy, landingDegrees?]` | | a chasm; the far side starts `dy` higher or lower, at that slope, behind a rounded lip |
| `["loop", radius]` | | a loop-the-loop with its own boost |
| `["bridge", length, delay?]` | | planks over a chasm that fall `delay` s after a wheel touches them |
| `["ferry", gap, width, period]` | | a platform across a chasm: it waits until both wheels are on it, then carries the buggy over in `period` s (as little as two fifths of that if the buggy arrives boosting) |
| `["lift", width, rise, period]` | | the same, upward: a shaft `width` wide up to ground `rise` higher |
| `["seesaw", length]` | | a plank on a pivot over a chasm |
| `["spring", length, power]` | | a spring pad that throws the buggy up at `power` m/s (and slows it to 16 m/s forward, so the arc is the same however fast it came) |
| `["boost", length]` | | a boost pad |
| `["flipgate"]` | | a bar across the road that a flip opens (below); a checkpoint must come before it |
| `["checkpoint"]` | | crashes after here restart here |
| `["finish"]` | | the flag, then a run-out and a wall |

`opts` is `{ "ice": true }` or `{ "boost": true }`.

Every landing across a gap has a lip that leans back into the chasm
(`LIP_RUN` by `LIP_DROP` in `track.ts`): a buggy that comes up a little short
rolls up and over it, or drops into the gap, and is never thrown backwards off
a sharp corner. `sim.test.ts` lands short on each kind of gap with every buggy.

Moving platforms have lips at both ends while they travel (the front one
also while they wait), and their deck holds the buggy to its own speed until
it arrives, so a child who keeps holding gas is carried across rather than
thrown off. A buggy that arrives boosting sets the platform off faster, on
jets: each second of boost left adds one to its pace, up to two and a half
times (`RIDE_BOOST`). The boost goes into
the platform, not into the lips. So a flip just before a ferry or a lift is
where speed pays on the moon.

A crash sends the buggy back to the last checkpoint and sets what lies ahead
back as it was: bridges whole, platforms waiting.

Gaps want long landing ramps: a buggy that has earned boost from flips flies
further than one holding gas, and a stunt should never be punished by landing
on a wall. `tools/inspect.ts` draws each run's path over the track.

## Adding a level, and proving it

1. Add it to a world file; `node tools/format-levels.ts` lays the file out.
2. `node tools/inspect.ts 9` prints what holding gas does on level 9 (jumps,
   stunts, crashes) and writes `.check/levels/level-9.svg` with the paths
   drawn over the track.
3. `npm run solve -- 9` prints what the two drivers make of it; with `--write`
   it also keeps their runs in `src/levels/replays.json` as the proofs and sets
   the level's star times.
4. `npm test` replays every level's two runs: one must finish, the other must
   earn three stars. It also holds gas through every level with every buggy, gates open:
   each must finish, with two respawns at most. A level without passing
   replays cannot ship.

### Flip gates

From level 4 on, and once in every wild canyon, a striped bar stands across the
road after a big jump. A flip landed since the last gate opens it. With none,
the bar turns the buggy back to the flag before the jump: a few seconds, no
crash. The gate waits for the landing before it judges, and neither a later
flag nor the finish is given past a shut one. From every flag, in every buggy,
a careless child can go on: after a crash every plank is whole, and holds longer
each time. The pads light up in the air on the way, and after being turned back
twice any lean in the air is enough, so the gate asks for a try and never for
perfection. Holding gas and nothing else never opens one.

Ten simulated children of each kind, each given four starts: how many finish, and
how long the middle one took (`node tools/gates.ts`; held by `src/gates.test.ts`).

| Level | Gates | Gas alone | Careless | Careful |
|---|---|---|---|---|
| 1 First Flight | 0 | yes | 100%, 20 s | 100%, 16 s |
| 2 Big Drop | 0 | yes | 100%, 28 s | 100%, 20 s |
| 3 Spring Fling | 0 | yes | 100%, 39 s | 100%, 70 s |
| 4 Bounce Bridge | 1 | no | 80%, 62 s | 100%, 25 s |
| 5 Rocket Road | 1 | no | 100%, 57 s | 100%, 25 s |
| 6 Flip Flop | 1 | no | 100%, 68 s | 100%, 26 s |
| 7 Mesa Hopper | 1 | no | 100%, 60 s | 100%, 36 s |
| 8 Grand Canyon | 1 | no | 100%, 89 s | 100%, 51 s |
| 9 Slippy Slopes | 1 | no | 100%, 53 s | 100%, 24 s |
| 10 Ice Rink | 1 | no | 100%, 69 s | 100%, 31 s |
| 11 Crumble Crossing | 1 | no | 100%, 61 s | 100%, 34 s |
| 12 Shaky Planks | 1 | no | 100%, 53 s | 100%, 28 s |
| 13 Loop-de-Loop | 1 | no | 100%, 78 s | 100%, 42 s |
| 14 Double Twist | 1 | no | 100%, 59 s | 100%, 32 s |
| 15 Avalanche Run | 1 | no | 100%, 56 s | 100%, 31 s |
| 16 Summit | 1 | no | 100%, 71 s | 100%, 43 s |
| 17 Moonwalk | 1 | no | 100%, 66 s | 100%, 17 s |
| 18 Crater Hop | 1 | no | 100%, 58 s | 100%, 25 s |
| 19 Space Ferry | 1 | no | 100%, 75 s | 100%, 33 s |
| 20 Going Up | 1 | no | 100%, 72 s | 100%, 31 s |
| 21 Tip Top | 1 | no | 100%, 72 s | 100%, 23 s |
| 22 Rocket Garden | 1 | no | 100%, 68 s | 100%, 25 s |
| 23 Star Bridge | 1 | no | 100%, 62 s | 100%, 33 s |
| 24 Moon Grand Prix | 1 | no | 100%, 79 s | 100%, 31 s |

### Star times

Two simulated drivers play each level through the real physics
(`src/sim/driver.ts`). One only holds gas, with the flip gates standing open. The other holds gas on the ground
and, in each jump, picks one lean (which way, how long) that should land, with
its timing up to 90 ms off.

- **Three stars**: the flipping driver's third best of eight runs and 0.3 s,
  rounded up to the half second; and two seconds or more under two stars.
- **Two stars**: on the first three levels, the gas-only run with a quarter to
  spare. From level 4, just under the gas-only run: a flip or two earns it.

So flipping is what wins. Every run is seeded, so the same commit always gives the
same proofs and star times.

## Feel and finish

Drawn in code on a 2D canvas: a pre-rendered sky and three parallax strips per
world, terrain with strata and a crust, props seeded per level. The buggy,
wheels, pickups and props come from `src/game/art.ts` behind the `Art`
interface, baked once into sprites; a sprite atlas can replace them without
touching the game. The music and every sound of
the hand are one score, "Red Rock Reel"
([`arcade/parts/music`](../../parts/music/README.md)): a string band with more
players on board the faster the wheels turn, a mode of its own for the snow,
the moon and the wild canyons, and a string slid up to the fifth for every
flip. Each clean landing in a row rings a step higher. `src/game/sound.ts` tells
the score where play is, how fast and what happened; the engine, tyres and wind
are the game's own, quiet under the band, the engine's idle in key.

The camera leads the buggy and pulls back as speed builds. Before a gap, a
ferry or a lift it pulls back and leads until the far side is on screen, so a
child sees where a platform goes, and where to land, before committing; on an
upright phone too. Platforms are thick decks in the world's own rock, with
chevrons at their ends and a shadow under them.

Reduced motion: no screen shake, no flashes, a calmer camera. Sound off is
silence. Light and dark schemes for every world.

A stop on the edge of a jump, or on ice too steep to climb, is not the end: a
pedal held two seconds with nothing moving, or gas held eight seconds without
new ground, sends the buggy back to its checkpoint (`src/deadends.test.ts` stops it near every edge
and along the ice). The camera never lets the buggy leave the frame.

Until the first flip the two pads light up in the air. Calls after a stunt come
from decks of a dozen or more, none again until the others are used
(`src/game/calls.ts`); small clean landings are heard, not called. Behind the
title the child's own buggy drives the next level.

## The simulated career

`npm run career -- --table`: a session is two minutes, one a day, with no
points and no problems. Each cell is levels finished, stars, wild canyons, and
new things so far (a level, a world, a buggy, a paint, wheels, a sticker).

| Session | Presses anything in the air | Flips one jump in three | Flips wherever one fits |
|---|---|---|---|
| 1 | 3, 5★, 0, 9 | 4, 8★, 0, 11 | 4, 11★, 0, 13 |
| 5 | 8, 10★, 0, 18 | 12, 20★, 0, 27 | 13, 33★, 0, 31 |
| 10 | 16, 18★, 0, 30 | 21, 31★, 0, 39 | 24, 55★, 4, 49 |
| 20 | 24, 26★, 11, 45 | 24, 35★, 21, 50 | 24, 55★, 35, 55 |
| 50 | 24, 26★, 101, 53 | 24, 35★, 111, 57 | 24, 55★, 125, 62 |
| 100 | 24, 26★, 251, 58 | 24, 35★, 261, 63 | 24, 55★, 275, 68 |

The first eight sessions each bring something new, and never ten in a row
bring nothing (the longest is nine, late on), not counting that every
wild canyon is a new level. Held by `src/career.test.ts`. The simulated child
takes the first stars it gets and moves on; going back for more is not counted.

## Rooms

With `multiplayer: optional`, the game joins the narrowest room the adults
allow that is not solo (class, then school, then everyone) and sends its position ten times a second as five numbers: level, x, y and
the chassis's angle as (cos, sin). Others on the same level appear as faint
buggies with a coloured marker, half a beat behind so they move smoothly.
Nobody collides. A peer's level must be a real level and its position is
clamped, so a bad message draws nothing strange.

## The seam with the host

- A purchase is never lost: after a spend the save is stored again and again
  until it is kept, and no spend is offered while it is not, before the save
  has loaded, or where saves are not kept. Ownership is read through one
  function, `Seam.owned()`, ready to take the host's own list.
- Nothing is stored before the load resolves, and the save's revision never
  goes down.
- Offers come only between levels. One not answered goes quietly; nothing is
  reported after time-up; a `declined` or `unavailable` answer gives the offer
  back. On return the results card says what the answer meant, popping in
  once: the sticker or start boost, the time the host added (`+1:00 more
  time`), or, for a wrong answer, "The chest stays shut" (or "The clock runs on
  as it was") where the offer was.
- A run that has passed a checkpoint is kept there (its inputs, replayed), so
  when time runs out or the page closes, Play goes on from that flag.
- A finish is saved, reported and its round ended on the tick the flag is
  crossed; the flourish and the card follow. The card ignores presses for a
  moment, so a thumb still driving does not answer it (`src/game/guard.ts`).
- The game names no amount of time or points of its own: added time is the
  host's `secondsAdded` with a clock; prices and the balance are the host's
  bare numbers beside the coin.
- The game draws no play clock: the host's bar always shows the time left.
  The game reacts to the warnings and to time-up only.
- The levels map and the garage open over home and close with one ✕ in the
  top corner, or Escape. Behind them, and behind the results and end cards,
  the level is drawn alone and dimmed, so nothing in it reads as content.
  Rows wrap into grids: every item is on screen; where the smallest screens
  cannot hold a whole overlay it scrolls, with a fade at the bottom.
- `"stress": false`. Flip Canyon has no heavier scene than play: the load
  never grows as a level goes on. Each frame steps one buggy (its ghost and
  any room peers beside it) and draws only the stretch of track on screen over
  pre-rendered sky strips. Particles come from a fixed pool of a few hundred.
  No level adds creatures or effects over time.
- Ownership: where the host keeps a record of bought skus
  (`wallet.ownedKnown`), the garage shows that record; where it keeps none,
  the save. Both are read through `Seam.owned()`.
- Every screen fits every frame, a phone held sideways included. The screens
  share one way of fitting: an overlay's header holds what the child has, its
  tabs and its ✕; under 460 px tall the header is one row and each screen's
  parts sit side by side (the logo beside Play, the buggy beside its shelf,
  the run's time beside what to do next, the menu's buttons in a row). The
  garage shows one shelf at a time (Buggy, Paint, Wheels, Stickers).
  `npm run layout` (also run by `npm run accept`) mounts the built game in the
  development host and walks every screen (title, levels, each garage shelf, a
  run, a run under the host's pause, the menu, results with an offer, the end
  card) at 832x340, 667x331, 568x276, 384x788, 320x524, 1280x756 and 768x980.
  It fails if a control is cut off or under 44 px, if two controls overlap,
  or if text leaves the frame or the control it belongs to. Screenshots land
  in `.check/layout/`.
- Hosts own pause and closing. The in-level menu offers Restart and Levels and
  hushes the engine while open; Escape on the home screen does nothing.
