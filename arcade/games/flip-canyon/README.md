# Flip Canyon

A side-view stunt buggy game. Two buttons: gas on the right, back on the left.
On the ground they drive and brake; in the air back turns the buggy over, and
gas does nothing. Clean flips and perfect landings pay in boost. Reach the
flag; stars come from the time.

24 levels in three worlds of eight:

| World | Look | New things |
|---|---|---|
| Red Rock Canyon | mesas, cactus, sunset | ramps and gaps, springs, boost pads |
| Snowcap Peaks | pines, snow, aurora | ice, crumbling bridges, loops |
| Moon Base | craters, domes, a ringed planet | low gravity, moving platforms (ferries and lifts), seesaws |

Each world brings its things in one at a time, then mixes them. Six buggies
unlock with stars (handling differs a little; none is bought), each with its own driver: Pip,
Boing, Bruno, Kit, Moss and Nova: a fox, a frog, a bear, a hawk, a mammoth and
someone from the moon, each with a face that shows how it is going and a way of
sitting (`headAt` in `src/game/art.ts`).

After three levels the **wild canyons** open: a new level every time, without
end. Each is built from its number by a seed out of its world's own stretches
(`src/wild.ts`), and kept only if holding gas finishes it without a crash with its gate open, so
wild canyon 12 is the same place for every child. When every level is finished,
Play goes to the next one. The stars won there bring new paints, one after another,
and every dozen canyons or so finds something no level has: a place with its own
colours, a stretch (spring stairs, a triple loop, a geyser), a second gate and a
third (`FINDS`). It is named on the card, is there in the next canyon, and stays in the mix.

The game is whole with points or problems turned off. Every paint and wheel
set is earned by stars or wild canyons, and every sticker by levels finished or stunts landed.
Where the host has a wallet, points buy a paint or wheel set sooner; a chest
(a problem solved) gives the next sticker sooner. With no wallet there are no
prices: each item shows what play earns it.

- `src/wild.ts`: the wild canyons. `src/sim/driver.ts`: the simulated drivers.
- `src/sim/guide.ts`: the buggy that shows how to flip. `src/game/lesson.ts`: when the hand is on a pad, and which.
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
| `NEARLY`, `ROUND`, `STEADY` | sim.ts | how a flip that has been made comes round by itself: from how near, how fast, how soon it steadies |
| `ROLL_ON` | sim.ts | how long the wheels drive on after gas is let go |
| `FLIP_SLACK` | sim.ts | how far short of a whole turn still is one: a buggy leaves a ramp nose up and lands on a slope nose down |
| `RESPAWN_TICKS`, `STUCK_TICKS` | sim.ts | crash to checkpoint; seconds stopped before it counts as stuck |

The air control has two rules worth knowing. Only back leans, and held when the
wheels leave the ground it does not lean until it is pressed again. Gas in the
air does nothing, held, let go or pressed again: small children press it in
bursts, and until physics 8 a press in the air threw them on their roof. So
level 1 is won by gas, however it is pressed (`bursts` in `src/sim/driver.ts`,
held on every level by `src/fair.test.ts`), and pressing back, with gas still
down or not, flips.

On the ground a thumb that lifts and presses again keeps its speed: gas let go for
less than `ROLL_ON` (0.6 s) still drives. Back ends it at once.

And one press of back is one flip, however long it is held: the lean stops
where the spin will carry the buggy round to its wheels, and it steadies there
(`leaning`, `rounding`). Pressing again goes round again. A press let go half
way is half a flip, on the roof. One held on more than about a third of a second
past the turn leans too far back and comes down on its tail: no crash, but a
thump that costs speed and pays no boost (`LET_GO`, `HARD_LANDING`). So the turn
is the child's to judge, and so is where there is room for one; in the first
lessons the hand on the pad lifts when it is time (`src/game/press.test.ts`).
On the ground back is the brake: held with the gas for more than a quarter of a second it
wastes a stunt's boost and slows the buggy on open road, never on the way to a
jump, a loop or a climb.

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

From level 4 on, and at least once in every wild canyon, a striped bar stands across the
road after a big jump. A flip landed since the last gate opens it. With none,
the bar turns the buggy back to the flag before the jump: a few seconds, no
crash. The gate waits for the landing before it judges, and neither a later
flag nor the finish is given past a shut one. From every flag, in every buggy,
a careless child can go on: after a crash every plank is whole, and holds longer
each time.

A gate is a lesson, never a wall, and the lesson has no words:

- Turned back once, a hand presses the left pad in the air, and a second buggy
  leaves the flag beside the child's own and turns over in the jump
  (`Guide`: it drives ahead in secret, a little each frame, to find when to press).
- Turned back twice, any press of back in the air is enough.
- Turned back four times, the bar goes up by itself.

How often is kept in the save (`miss`), so the help goes on where it was, on the
next try and the next day. A flip takes it back to none; a bar that went up by
itself leaves the next gate two turns nearer to it.

Ten simulated children of each kind, one start each: how many get to the flag,
their stars on average (0 for not getting there), and the middle one's time
(`node tools/gates.ts`; held by `src/fair.test.ts`: on every level the careful
one's stars beat everyone's, and a learning child's, who flips one jump in three,
beat every one of ten ways of not thinking, a start and a minute).
The shared `thinkingPays` is not used: its careless child takes a random pedal
nearly half the time, on the road too, and no child drives like that.

| Level | Holds gas | Best with no thought | Careless | Learning | Careful |
|---|---|---|---|---|---|
| 1 First Flight | 10, 2.0★, 20 s | holds gas: 10, 2.0★, 20 s | 9, 1.8★, 21 s | 10, 2.2★, 18 s | 10, 3.0★, 16 s |
| 2 Big Drop | 10, 2.0★, 28 s | holds gas, back in every jump to the ground: 9, 2.6★, 24 s | 10, 1.8★, 28 s | 10, 2.6★, 25 s | 10, 2.9★, 26 s |
| 3 Spring Fling | 10, 2.0★, 34 s | holds gas: 10, 2.0★, 34 s | 10, 1.5★, 49 s | 10, 2.0★, 34 s | 10, 2.3★, 31 s |
| 4 Bounce Bridge | 10, 1.0★, 53 s | holds gas: 10, 1.0★, 53 s | 9, 0.9★, 53 s | 10, 2.0★, 29 s | 10, 2.6★, 25 s |
| 5 Rocket Road | 10, 1.0★, 50 s | holds gas: 10, 1.0★, 50 s | 9, 0.9★, 47 s | 10, 1.5★, 33 s | 10, 2.1★, 25 s |
| 6 Flip Flop | 10, 1.0★, 58 s | holds gas: 10, 1.0★, 58 s | 10, 1.0★, 59 s | 10, 1.8★, 31 s | 10, 2.6★, 26 s |
| 7 Mesa Hopper | 10, 1.0★, 60 s | holds gas: 10, 1.0★, 60 s | 9, 0.9★, 69 s | 10, 1.5★, 37 s | 10, 2.6★, 29 s |
| 8 Grand Canyon | 10, 1.0★, 82 s | holds gas: 10, 1.0★, 82 s | 9, 0.9★, 83 s | 10, 2.0★, 42 s | 10, 2.8★, 37 s |
| 9 Slippy Slopes | 10, 1.0★, 63 s | holds gas: 10, 1.0★, 63 s | 10, 1.0★, 56 s | 10, 1.4★, 36 s | 10, 2.5★, 23 s |
| 10 Ice Rink | 10, 1.0★, 64 s | holds gas: 10, 1.0★, 64 s | 9, 0.9★, 64 s | 10, 1.5★, 38 s | 10, 2.7★, 26 s |
| 11 Crumble Crossing | 10, 1.0★, 73 s | holds gas: 10, 1.0★, 73 s | 10, 1.0★, 68 s | 10, 1.6★, 53 s | 10, 3.0★, 34 s |
| 12 Shaky Planks | 10, 1.0★, 53 s | holds gas: 10, 1.0★, 53 s | 9, 0.9★, 52 s | 10, 1.7★, 29 s | 10, 2.9★, 26 s |
| 13 Loop-de-Loop | 10, 1.0★, 65 s | holds gas, back a second on and a second off: 10, 1.2★, 59 s | 10, 1.0★, 66 s | 10, 1.5★, 45 s | 10, 2.5★, 38 s |
| 14 Double Twist | 10, 1.0★, 61 s | holds gas, back a second on and a second off: 10, 1.4★, 39 s | 10, 1.0★, 61 s | 10, 1.7★, 34 s | 10, 2.2★, 32 s |
| 15 Avalanche Run | 10, 1.0★, 55 s | holds gas, back a second and a half on and off: 10, 1.1★, 33 s | 9, 0.9★, 55 s | 10, 1.9★, 31 s | 10, 2.4★, 30 s |
| 16 Summit | 10, 1.0★, 68 s | holds gas: 10, 1.0★, 68 s | 10, 1.0★, 69 s | 10, 1.7★, 40 s | 10, 2.9★, 36 s |
| 17 Moonwalk | 10, 1.0★, 60 s | holds gas, back a second on and a second off: 9, 1.1★, 34 s | 10, 1.0★, 61 s | 10, 1.4★, 32 s | 10, 2.9★, 19 s |
| 18 Crater Hop | 10, 1.0★, 61 s | holds gas, back a second on and a second off: 10, 1.1★, 66 s | 10, 1.0★, 72 s | 10, 1.4★, 49 s | 10, 2.4★, 27 s |
| 19 Space Ferry | 10, 1.0★, 70 s | holds gas: 10, 1.0★, 70 s | 10, 1.0★, 71 s | 10, 1.5★, 47 s | 10, 2.4★, 42 s |
| 20 Going Up | 10, 1.0★, 67 s | holds gas, back a second and a half on and off: 10, 1.1★, 72 s | 10, 1.0★, 73 s | 10, 1.4★, 44 s | 10, 2.8★, 32 s |
| 21 Tip Top | 10, 1.0★, 68 s | holds gas, back a second on and a second off: 10, 1.3★, 36 s | 10, 1.0★, 63 s | 10, 2.0★, 32 s | 10, 2.4★, 26 s |
| 22 Rocket Garden | 10, 1.0★, 58 s | holds gas: 10, 1.0★, 58 s | 10, 1.0★, 58 s | 10, 1.3★, 40 s | 10, 2.3★, 27 s |
| 23 Star Bridge | 10, 1.0★, 79 s | holds gas, back a second on and a second off: 10, 1.4★, 53 s | 10, 1.0★, 71 s | 10, 1.9★, 42 s | 10, 2.8★, 35 s |
| 24 Moon Grand Prix | 10, 1.0★, 71 s | holds gas: 10, 1.0★, 71 s | 10, 1.0★, 72 s | 10, 1.5★, 49 s | 10, 2.7★, 31 s |
| 1 Rumble Mesa | 10, 1.0★, 46 s | holds gas: 10, 1.0★, 46 s | 9, 0.9★, 44 s | 10, 1.6★, 20 s | 10, 2.2★, 19 s |
| 2 Thunder Drop | 10, 1.0★, 51 s | holds gas, back a second and a half on and off: 10, 1.1★, 27 s | 10, 1.0★, 51 s | 10, 2.3★, 22 s | 10, 2.9★, 20 s |
| 3 Tumble Run | 10, 1.0★, 68 s | holds gas, taps back: 10, 1.4★, 45 s | 9, 0.9★, 68 s | 10, 1.7★, 30 s | 9, 2.5★, 28 s |
| 4 Sleepy Pass | 10, 1.0★, 54 s | holds gas, back a second on and a second off: 10, 1.1★, 41 s | 10, 1.0★, 54 s | 10, 1.8★, 27 s | 10, 3.0★, 23 s |
| 5 Wobbly Bend | 10, 1.0★, 48 s | holds gas, back a second on and a second off: 10, 1.1★, 27 s | 10, 1.0★, 48 s | 10, 2.1★, 20 s | 10, 2.6★, 17 s |
| 6 Whistling Lookout | 10, 1.0★, 70 s | holds gas: 10, 1.0★, 70 s | 9, 0.9★, 70 s | 10, 1.8★, 42 s | 9, 2.3★, 25 s |

Two simulated drivers play each level through the real physics
(`src/sim/driver.ts`). One only holds gas, with the flip gates standing open. The other holds gas on the ground
and, in each jump, picks one lean (which way, how long) that should land, with
its timing up to 90 ms off.

- **Three stars**: the flipping driver's fourth best of eight runs and 0.3 s,
  rounded up to the half second; and two seconds or more under two stars.
- **Two stars**: on the first three levels, the gas-only run with a quarter to
  spare. From level 4, and in every wild canyon, just under the gas-only run with
  its gates open: a flip or two earns it, and holding gas never does.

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

Clean landings in a row grow a ribbon behind the buggy, a colour each and two for each turn
of a flip, up to seven (`src/game/ribbon.ts`): it pays nothing, a crash or a hard landing lets it go,
and the bell climbs with it.

The camera leads the buggy and pulls back as speed builds. In the air it
looks down to where the buggy comes down, so there is time to judge a flip
(`landingAt`; `src/game/camera.test.ts` holds every long jump to it at six sizes). Before a gap, a
ferry or a lift it pulls back and leads toward the far side, so a child sees
where a platform goes, and where to land. It never pulls back so far that the
buggy is a speck, and held sideways the buggy always keeps to the right of the
menu button (`src/deadends.test.ts`): 56 px long at least on an upright screen, where the far side
of a wide gap comes into view in the air (`src/game/camera.test.ts`). At the
flag it rests on the arch, and the buggy slides to a stop beside it. Platforms are thick decks in the world's own rock, with
chevrons at their ends and a shadow under them.

Reduced motion: no screen shake, no flashes, a calmer camera. Sound off is
silence. Light and dark schemes for every world.

A stop on the edge of a jump, or on ice too steep to climb, is not the end: a
pedal held two seconds with nothing moving, or gas held eight seconds without
new ground, sends the buggy back to its checkpoint (`src/deadends.test.ts` stops it near every edge
and along the ice). The camera never lets the buggy leave the frame.

Until the first flip a hand presses the pad the thumb is not on, in every jump
with time to turn over, and lifts when the flip is made: a child who does just
what it shows flips in the first level's first jump (`src/game/lesson.test.ts`).
Calls after a stunt, at a flag, at a gate and at the end come from bags of a
dozen or more, none again until the others are used (`src/game/calls.ts`);
small clean landings are heard, not called. Crashes, gates that open, gates
that stay shut and finishes each look a dozen ways (`src/game/shows.ts`). Behind the
title the child's own buggy drives the next level.

## The simulated career

`npm run career -- --table`: a session is two minutes, one a day, with no
points and no problems, Play and Next and nothing else. Every run is really
driven, the canyons too, and every session opens the game again on the save the
last one stored (`simulateVisits`). "New since" leaves out stars and canyons.

presses anything in the air

| Session | level | world | buggy | wild canyons | place | stretch | gates | paint | wheels | sticker | star | canyon | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 1 | 2 | 1 | 0 | 0 | 0 | 3 | 1 | 3 | 5 | 0 | 8 |
| 5 | 10 | 2 | 3 | 1 | 0 | 0 | 0 | 4 | 2 | 5 | 12 | 0 | 13 |
| 10 | 20 | 3 | 4 | 1 | 0 | 0 | 0 | 5 | 3 | 6 | 22 | 0 | 15 |
| 20 | 24 | 3 | 4 | 1 | 1 | 2 | 0 | 10 | 3 | 6 | 26 | 17 | 12 |
| 50 | 24 | 3 | 4 | 1 | 3 | 4 | 1 | 14 | 3 | 6 | 26 | 62 | 9 |
| 100 | 24 | 3 | 4 | 1 | 6 | 6 | 2 | 18 | 3 | 6 | 26 | 127 | 10 |

The longest wait for something new: 8 sessions.

tries a flip in one jump in three

| Session | level | world | buggy | wild canyons | place | stretch | gates | paint | wheels | sticker | star | canyon | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3 | 1 | 2 | 1 | 0 | 0 | 0 | 3 | 1 | 3 | 7 | 0 | 8 |
| 5 | 14 | 3 | 4 | 1 | 0 | 0 | 0 | 6 | 3 | 6 | 28 | 0 | 23 |
| 10 | 24 | 3 | 5 | 1 | 0 | 1 | 0 | 9 | 3 | 6 | 45 | 3 | 15 |
| 20 | 24 | 3 | 5 | 1 | 1 | 2 | 1 | 15 | 3 | 6 | 45 | 25 | 9 |
| 50 | 24 | 3 | 5 | 1 | 4 | 5 | 1 | 20 | 3 | 6 | 45 | 82 | 11 |
| 100 | 24 | 3 | 5 | 1 | 8 | 7 | 2 | 24 | 3 | 6 | 45 | 166 | 11 |

The longest wait for something new: 9 sessions.

flips wherever there is room

| Session | level | world | buggy | wild canyons | place | stretch | gates | paint | wheels | sticker | star | canyon | New since |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 4 | 2 | 2 | 1 | 0 | 0 | 0 | 4 | 2 | 4 | 11 | 0 | 13 |
| 5 | 16 | 3 | 5 | 1 | 0 | 0 | 0 | 7 | 3 | 6 | 38 | 0 | 22 |
| 10 | 24 | 3 | 6 | 1 | 0 | 1 | 0 | 12 | 4 | 6 | 56 | 8 | 16 |
| 20 | 24 | 3 | 6 | 1 | 2 | 3 | 1 | 18 | 4 | 6 | 56 | 38 | 11 |
| 50 | 24 | 3 | 6 | 1 | 6 | 6 | 2 | 24 | 4 | 6 | 56 | 118 | 14 |
| 100 | 24 | 3 | 6 | 1 | 8 | 7 | 2 | 30 | 4 | 6 | 56 | 242 | 9 |

The longest wait for something new: 8 sessions.

Something new in each of the first ten sessions, and to the fiftieth never ten in a
row without, nor ten with nothing but paint, for all three. Held by
`src/career.test.ts`. The simulated child takes the first stars it gets and
moves on; going back for more is not counted.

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
  goes down. The save is a `defineSave` of the shared part: what a visit has not
  touched follows the kept save (`src/save.test.ts` runs every field through two
  visits, a refused store and a failed load).
- What was won and not yet shown (a sticker from the tenth stunt, in the middle
  of a run) waits in the save, `news`, until a card has named it.
- Offers come only between levels. One not answered goes quietly; nothing is
  reported after time-up; a `declined` or `unavailable` answer gives the offer
  back. On return the results card says what the answer meant, popping in
  once: the sticker or start boost, the time the host added (`+1:00 more
  time`), or, for a wrong answer, "The chest stays shut" (or "The clock runs on
  as it was") where the offer was.
- A run that has passed a checkpoint is kept there (its inputs, replayed), so
  when time runs out or the page closes, Play goes on from that flag. One kept
  under the physics before this one is driven again on the new road: if it still
  takes a flag on its very last tick it goes on from there; if not, the road
  starts afresh, with a sign at its start that shows a road just made.
- A finish is saved, reported and its round ended on the tick the flag is
  crossed; the flourish and the card follow. The card ignores presses for a
  moment, so a thumb still driving does not answer it (`src/game/guard.ts`). On
  every other screen the second tap of a double tap does nothing (`Settle`, a shared part).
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
  garage shows one shelf at a time (Buggy, Paint, Wheels, Stickers), and the
  paints, over fifty in the end, a page at a time.
  `npm run layout` (also run by `npm run accept`) mounts the built game in the
  development host and walks every screen (title, levels, each garage shelf, a
  run, a run under the host's pause, the menu, results with an offer, the end
  card) at 832x340, 667x331, 568x276, 384x788, 320x524, 1280x756 and 768x980,
  with a new child's save, one from after a first session and one with
  everything won. It fails if a control is cut off or under 44 px, if two
  controls overlap, or if text is cut short, or leaves the frame or the control
  it belongs to. Then it taps every button twice at five sizes, watches the
  hand on the way to a shut gate, and holds the six buggies' outlines against
  each other. Screenshots land in `.check/layout/`.
- Hosts own pause and closing. The in-level menu offers Restart and Levels and
  hushes the engine while open; Escape on the home screen does nothing.
