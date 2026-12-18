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
unlock with stars (handling differs a little; none is bought). Paints and
wheel sets are bought with the kit's wallet; stickers come from chests.

- `src/sim/`: the physics and the track. Pure, deterministic, no DOM.
  - `dmath.ts`: the only maths the simulation may use (see Determinism).
  - `track.ts`: level data → segments, planks, platforms, seesaws, springs.
  - `sim.ts`: the buggy and one tick of the world.
  - `tape.ts`: inputs recorded per tick, run-length encoded; replays.
  - `vehicles.ts`: the six buggies' numbers.
- `src/levels/*.json`: the levels, one file per world; `replays.json`: the proofs.
- `src/levels.ts`, `src/progress.ts`, `src/save.ts`: level loading, stars and unlocks, the save.
- `src/game/`: everything you see and hear. `app.ts` holds the screens and every call to the kit.
- `tools/`: the solver, a level inspector and the level formatter.

Commands: [`../README.md`](../README.md#commands), and `npm run solve`.

## The physics

Three rigid bodies: a chassis and two wheels. Each wheel hangs on a spring and
damper along the chassis's down axis and slides on a prismatic joint; stops
limit its travel. A motor drives each wheel against the chassis, with a share
of the reaction turning the chassis (wheelies). Wheels and hull circles touch
the track's line segments with friction; the hull's roof circles touching
anything is a crash.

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
| `JUMP_TICKS`, `PERFECT_AIR_TICKS` | sim.ts | air time that counts as a jump, that a perfect landing needs |
| `AIM` | sim.ts | how hard the nose turns toward the flight path when nobody leans |
| `RESPAWN_TICKS`, `STUCK_TICKS` | sim.ts | crash to checkpoint; seconds stopped before it counts as stuck |

The air control has one rule worth knowing: a button already held when the
wheels leave the ground does not lean until it is pressed again. Holding gas
over a jump sails straight, so level 1 is won by holding gas; pressing again
in the air (or pressing back) flips.

A change to anything in `src/sim/` that changes a run must bump
`PHYSICS_VERSION` in `tape.ts` and re-run `npm run solve`: saved ghosts from
the old physics are dropped, never replayed wrong.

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
| `["gap", length, dy, landingDegrees?]` | | a chasm; the far side starts `dy` higher or lower, at that slope |
| `["loop", radius]` | | a loop-the-loop with its own boost |
| `["bridge", length, delay?]` | | planks over a chasm that fall `delay` s after a wheel touches them |
| `["ferry", gap, width, period]` | | a platform across a chasm: it waits until both wheels are on it, then carries the buggy over in `period` s |
| `["lift", width, rise, period]` | | the same, upward: a shaft `width` wide up to ground `rise` higher |
| `["seesaw", length]` | | a plank on a pivot over a chasm |
| `["spring", length, power]` | | a spring pad that throws the buggy up at `power` m/s (and slows it to 16 m/s forward, so the arc is the same however fast it came) |
| `["boost", length]` | | a boost pad |
| `["checkpoint"]` | | crashes after here restart here |
| `["finish"]` | | the flag, then a run-out and a wall |

`opts` is `{ "ice": true }` or `{ "boost": true }`.

Moving platforms have lips at both ends while they travel (the front one
also while they wait), and their deck holds the buggy to its own speed until
it arrives, so a child who keeps holding gas is carried across rather than
thrown off. A crash sends the buggy back to the last checkpoint and sets what
lies ahead back as it was: bridges whole, platforms waiting.

Gaps want long landing ramps: a buggy that has earned boost from flips flies
further than one holding gas, and a stunt should never be punished by landing
on a wall. `tools/inspect.ts` draws each run's path over the track.

## Adding a level, and proving it

1. Add it to a world file; `node tools/format-levels.ts` lays the file out.
2. `node tools/inspect.ts 9` prints what holding gas does on level 9 (jumps,
   stunts, crashes) and writes `.check/levels/level-9.svg` with the paths
   drawn over the track.
3. `npm run solve -- 9 --stars` searches for two runs through the real
   physics: a calm one (holding gas if that finishes, otherwise a beam search
   that judges each choice by what follows it) and a fast one (a finer beam
   search, then hundreds of small seeded changes kept when faster). They are
   written to `src/levels/replays.json`; `--stars` also sets the level's star
   times from them (three stars: most of the way from the calm run to the fast
   one; two: the calm run with room to spare). One level per run, two minutes
   at most (`--budget 60` for one): a run starts from the replays already
   kept, so running it again only makes the fast run faster. A level that
   will not solve in a few short runs needs a simpler level.
4. `npm test` replays every level's two runs: one must finish, the other must
   earn three stars. A level without passing replays cannot ship.

Every level is the same each time: the solver is seeded, and so is everything
else.

## Feel and finish

Drawn in code on a 2D canvas: a pre-rendered sky and three parallax strips per
world, terrain with strata and a crust, props seeded per level. The buggy,
wheels, pickups and props come from `src/game/art.ts` behind the `Art`
interface, baked once into sprites; a sprite atlas can replace them without
touching the game. Sound is synthesized (`src/game/sound.ts`): an engine whose
pitch follows the wheels, tyre hiss on slip, wind with speed, thumps, springs,
stunts, the finish.

Reduced motion: no screen shake, no flashes, a calmer camera. Sound off is
silence. Light and dark schemes for every world.

## Rooms

With `multiplayer: optional`, the game joins the class room (or the widest it
may) and sends its position ten times a second as five numbers: level, x, y and
the chassis's angle as (cos, sin). Others on the same level appear as faint
buggies with a coloured marker, half a beat behind so they move smoothly.
Nobody collides.
