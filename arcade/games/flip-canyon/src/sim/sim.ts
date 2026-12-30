// The buggy's physics: a chassis and two wheels as rigid bodies, the wheels on
// sprung suspension, tyres that grip, on a track of line segments.
//
// One tick is 1/120 s, in two substeps. Each substep: forces (gravity, the
// springs, air control, boost) change velocities; contacts are found; a
// sequential-impulse solver (8 passes) enforces the suspension's slide and
// stops, the motors, and every contact with friction; then positions move.
// Same inputs, same run, on every device: see dmath.ts for why.
//
// No allocation in a tick after the first: contacts come from a pool.

import { TAU } from "./dmath.ts"
import { CELL, type Segment, SURFACE, type Surface, type Track } from "./track.ts"
import type { Vehicle } from "./vehicles.ts"

export const TICK_HZ = 120
export const TICK = 1 / TICK_HZ
const SUBSTEPS = 2
const H = TICK / SUBSTEPS
const ITERATIONS = 8

/** Input bits: gas (right half, →, D) and back (left half, ←, A). */
export const GAS = 1
export const BACK = 2
export type Input = number

/** How the stunts pay, in seconds of boost. */
export const PERFECT_BOOST = 0.25
export const FLIP_BOOST = 1.3
const MAX_BOOST_TICKS = 4 * TICK_HZ
/** How long back may stay down after a landing before it wastes the boost. */
const BRAKE_TICKS = 0.25 * TICK_HZ
/** With both pedals down on open road: the speed it eases to, how fast (m/s, m/s²), and how far off (m) the next thing to be fast for must be. */
const BRAKED_SPEED = 11
const BRAKED_DRAG = 20
const OPEN_ROAD = 34
/** How much faster than top speed the motor drives while boosting. */
const BOOST_SPEED = 1.6
/** Air time that counts as a jump, and that a perfect landing needs. */
const JUMP_TICKS = 36
const PERFECT_AIR_TICKS = 66
/** After touching down: how long both wheels have to land, and a crash still cancels the stunt. */
const LANDING_TICKS = 22
/** A flip is a turn short of a full one by at most this much: it leaves a ramp nose up and lands on a slope nose down, and has gone right round. */
const FLIP_SLACK = 1.7
/** The fastest a spring lets the buggy go forward as it throws it up. */
const SPRING_MAX_VX = 16
const RESPAWN_TICKS = 26
const STUCK_TICKS = 2 * TICK_HZ
/** A pedal held this long while the buggy stays within STUCK_REACH metres: it is caught on an edge. */
const HELD_TICKS = 2 * TICK_HZ
const STUCK_REACH = 0.6
/** Gas held this long in all without new ground: a slope it will never climb. */
const NO_GAIN_TICKS = 8 * TICK_HZ
const MAX_SPEED = 38
/** How fast a buggy over its top speed slows back to it with gas held (m/s²). */
const OVER_DRAG = 25

const SLOP = 0.008
const BAUMGARTE = 0.25
const MAX_PUSH = 4
const ICE_GRIP = 0.12
const HULL_GRIP = 0.55
/** How fast a flip that has been made goes on round until the nose is near the way it flies (1/s). */
const ROUND = 3
/** And how much sooner than any other turn it steadies there. */
const STEADY = 3
/** A flip made, back has this long (ticks) to come up. */
export const LET_GO = 0.3 * TICK_HZ
/** Held longer, the nose goes this much higher than the way it flies (radians, as a sine), and the landing takes this share of the speed. */
const OVER_LEAN = 0.4
const HARD_LANDING = 0.22
/** Let go this near (radians) to where a lean stops by itself, a flip is made all the same. */
const NEARLY = 1.2
/** Gas let go for less than this (ticks) still drives, on the ground: a small thumb that lifts and presses again keeps its speed. The brake ends it at once. */
const ROLL_ON = 0.6 * TICK_HZ
/** Slower than this (m/s) with gas up, a boost pad does not send the buggy off. */
const AT_REST = 2
/** How hard the nose turns toward the flight path when nobody leans (1/s per radian). */
const AIM = 2.2

export type Body = {
  x: number
  y: number
  /** Orientation as a unit vector: no angle, so no trig in the solver. */
  c: number
  s: number
  vx: number
  vy: number
  w: number
  /** Accumulated turning, radians (wheels: for drawing; chassis: for flips). */
  spin: number
  readonly im: number
  readonly ii: number
}

export type SimEvent =
  | { readonly kind: "land"; readonly impact: number; readonly air: number }
  | { readonly kind: "stunt"; readonly flips: number; readonly back: boolean; readonly perfect: boolean; readonly air: number; readonly boost: number }
  | { readonly kind: "crash"; readonly why: "roof" | "fall" | "stuck" | "gate" }
  | { readonly kind: "gate"; readonly index: number; /** What opened it: a flip, a try, or nothing the child did. */ readonly by: "flip" | "try" | "itself" }
  | { readonly kind: "respawn" }
  /** Back held too long after a flip: down on the tail. */
  | { readonly kind: "hard" }
  | { readonly kind: "spring"; readonly index: number }
  | { readonly kind: "boost-pad" }
  | { readonly kind: "plank"; readonly index: number }
  | { readonly kind: "checkpoint"; readonly index: number }
  | { readonly kind: "finish" }

export type Status = "ready" | "running" | "crashed" | "finished"

export type Sim = {
  readonly track: Track
  readonly vehicle: Vehicle
  /** Ticks since the run started (the first input). */
  tick: number
  status: Status
  readonly chassis: Body
  readonly wheels: readonly [Body, Body]
  layer: 1 | 2
  /** Ticks of boost left; and how many of them a pad on the road gave, not a stunt. */
  boost: number
  padBoost: number
  /** Ticks back has been held with a wheel on the ground. */
  braking: number
  slowing: boolean
  /** Ticks since all wheels and hull last touched something. */
  air: number
  airTurn: number
  /** Ticks since a wheel last touched (for the lean control's grace). */
  wheelAir: number
  /** Ticks since gas was last down (`ROLL_ON` and more: it is up). */
  gasUp: number
  /** Back held since the wheels left the ground: it does not lean until pressed again. */
  backHeld: boolean
  /**
   * One press of back, one flip: a lean held on stops by itself where the turn
   * goes round to the wheels. Whether a press leans now (1 or 0), and the turn it
   * stops at. Pressing again goes round again. Gas never leans: small children
   * press it in bursts, and going on driving is not asking for a flip.
   */
  leaning: number
  leanUntil: number
  /** A flip just made: it comes round to the wheels by itself, pressed or not. */
  rounding: boolean
  /** Ticks back has stayed down since the flip was made: past `LET_GO`, the buggy leans too far back and comes down hard. */
  over: number
  /** A touchdown being judged: -1, or ticks since it started. */
  landing: number
  landingFlips: number
  landingAir: number
  landingWheelsFirst: boolean
  landingWheels: number
  landingHull: boolean
  landingImpact: number
  landingBack: boolean
  landingHard: boolean
  /** Contacts this tick: bit 1 rear wheel, 2 front wheel, 4 hull. */
  touching: number
  /** Strongest closing speed into the ground this tick. */
  impact: number
  checkpoint: number
  /** Flip gates open so far; whether a flip, or a try at one, has been made since the last; and times turned back at this one. */
  gatesOpen: number
  gateFlip: boolean
  gateTry: number
  gateMisses: number
  /** How far along the last flip landed, and times sent back to the flag it is at now. */
  gateFlipX: number
  again: number
  crashTick: number
  roofed: boolean
  stuck: number
  /** Ticks a pedal has been held near `heldX`, and ticks of gas since `farX`, the furthest it has been, grew. */
  held: number
  heldX: number
  noGain: number
  farX: number
  finishTick: number
  planks: Float64Array
  /** Per moving platform: how far through its trip it is (0 to 1), or -1 while it waits to be touched. */
  movers: Float64Array
  /** Per moving platform: how fast it went this tick (1, or RIDE_BOOST while a boosting buggy rides it). */
  moverPace: Float64Array
  /** The platform both wheels stood on last substep, or -1: its deck holds the buggy while it moves. */
  onMover: number
  /** Per seesaw: c, s, w. */
  seesaws: Float64Array
  springCool: Float64Array
  onBoostPad: boolean
  /** Per wheel, last tick: slip speed at the contact (dust, sound). */
  readonly slip: [number, number]
  /** Per wheel, last tick: the contact normal (0, 0 in the air) and its surface. */
  readonly ground: [number, number, number, number]
  readonly groundSurface: [Surface, Surface]
  readonly stats: { flips: number; perfects: number; bestAir: number; crashes: number }
  readonly events: SimEvent[]
  readonly options: SimOptions
}

export type SimOptions = {
  /** Seconds of boost at the start (a chest's start boost). */
  readonly startBoost?: number
  /** Every flip gate stands open: to measure a road by gas alone. */
  readonly openGates?: boolean
  /** Times turned back at a gate before this run began (an earlier try, or yesterday): the help goes on from there. */
  readonly gateMisses?: number
}

// ─── Making a sim ────────────────────────────────────────────────────────────

const body = (x: number, y: number, mass: number, inertia: number): Body => ({
  x,
  y,
  c: 1,
  s: 0,
  vx: 0,
  vy: 0,
  w: 0,
  spin: 0,
  im: 1 / mass,
  ii: 1 / inertia,
})

export function createSim(track: Track, vehicle: Vehicle, options: SimOptions = {}): Sim {
  const v = vehicle
  const restY = Math.max(v.wheelRadius[0], v.wheelRadius[1]) + v.rest - 0.12 - v.mounts[0][1]
  const cx = track.start.x
  const cy = track.start.y + restY
  const chassis = body(cx, cy, v.chassisMass, v.chassisInertia)
  const wheel = (i: 0 | 1) => {
    const [mx, my] = v.mounts[i]
    const r = v.wheelRadius[i]
    return body(cx + mx, cy + my - v.rest + 0.12, v.wheelMass, 0.5 * v.wheelMass * r * r)
  }
  const sim: Sim = {
    track,
    vehicle,
    tick: 0,
    status: "ready",
    chassis,
    wheels: [wheel(0), wheel(1)],
    layer: 1,
    boost: Math.round((options.startBoost ?? 0) * TICK_HZ),
    padBoost: 0,
    braking: 0,
    slowing: false,
    air: 0,
    airTurn: 0,
    wheelAir: 0,
    gasUp: ROLL_ON,
    backHeld: false,
    leaning: 0,
    leanUntil: 0,
    rounding: false,
    over: 0,
    landing: -1,
    landingFlips: 0,
    landingAir: 0,
    landingWheelsFirst: false,
    landingWheels: 0,
    landingHull: false,
    landingImpact: 0,
    landingBack: false,
    landingHard: false,
    touching: 0,
    impact: 0,
    checkpoint: -1,
    gatesOpen: 0,
    gateFlip: false,
    gateTry: 0,
    gateMisses: Math.max(0, options.gateMisses ?? 0),
    gateFlipX: 0,
    again: 0,
    crashTick: -1,
    roofed: false,
    stuck: 0,
    held: 0,
    heldX: cx,
    noGain: 0,
    farX: cx,
    finishTick: -1,
    planks: new Float64Array(track.planks.length).fill(-1),
    movers: new Float64Array(track.movers.length).fill(-1),
    moverPace: new Float64Array(track.movers.length).fill(1),
    onMover: -1,
    seesaws: seesawState(track),
    springCool: new Float64Array(track.springs.length),
    onBoostPad: false,
    slip: [0, 0],
    ground: [0, 0, 0, 0],
    groundSurface: [SURFACE.ground, SURFACE.ground],
    stats: { flips: 0, perfects: 0, bestAir: 0, crashes: 0 },
    events: [],
    options,
  }
  // Let the suspension settle before anyone sees it.
  for (let i = 0; i < 90; i++) physicsTick(sim, 0, false)
  sim.events.length = 0
  sim.air = 0
  sim.airTurn = 0
  sim.chassis.spin = 0
  return sim
}

function seesawState(track: Track): Float64Array {
  const state = new Float64Array(track.seesaws.length * 3)
  track.seesaws.forEach((saw, i) => {
    state[i * 3] = Math.sqrt(1 - saw.limit * saw.limit)
    state[i * 3 + 1] = saw.limit
    state[i * 3 + 2] = 0
  })
  return state
}

/** A deep copy of everything that changes, sharing the track and vehicle. */
export function cloneSim(sim: Sim): Sim {
  const copyBody = (b: Body): Body => ({ ...b })
  return {
    ...sim,
    chassis: copyBody(sim.chassis),
    wheels: [copyBody(sim.wheels[0]), copyBody(sim.wheels[1])],
    planks: sim.planks.slice(),
    movers: sim.movers.slice(),
    moverPace: sim.moverPace.slice(),
    seesaws: sim.seesaws.slice(),
    springCool: sim.springCool.slice(),
    slip: [sim.slip[0], sim.slip[1]],
    ground: [sim.ground[0], sim.ground[1], sim.ground[2], sim.ground[3]],
    groundSurface: [sim.groundSurface[0], sim.groundSurface[1]],
    stats: { ...sim.stats },
    events: [],
  }
}

// ─── One tick ────────────────────────────────────────────────────────────────

/**
 * Advance one tick with this input. Before the first input the buggy waits
 * and no time passes; a run's ticks count from the first input.
 */
export function step(sim: Sim, input: Input): void {
  if (sim.status === "finished") return
  if (sim.status === "ready") {
    if (input === 0) return
    sim.status = "running"
  }
  if (sim.status === "crashed") {
    // Tumble on for a moment, then back to the checkpoint if there is one.
    physicsTick(sim, 0, true)
    sim.tick += 1
    if (sim.checkpoint >= 0 && sim.tick - sim.crashTick >= RESPAWN_TICKS) respawn(sim)
    return
  }
  physicsTick(sim, input, true)
  sim.tick += 1
  judge(sim, input)
}

function physicsTick(sim: Sim, input: Input, live: boolean): void {
  sim.touching = 0
  sim.impact = 0
  sim.slip[0] = sim.slip[1] = 0
  sim.ground[0] = sim.ground[1] = sim.ground[2] = sim.ground[3] = 0
  sim.onBoostPad = false
  sim.gasUp = (input & GAS) !== 0 ? 0 : (input & BACK) !== 0 || !live ? ROLL_ON : Math.min(ROLL_ON, sim.gasUp + 1)
  for (let i = 0; i < SUBSTEPS; i++) substep(sim, input, live)
  // Platforms on their way travel on, at the pace they set off with.
  for (let i = 0; i < sim.movers.length; i++) {
    const u = sim.movers[i] as number
    if (u < 0 || u >= 1) continue
    sim.movers[i] = Math.min(1, u + (sim.moverPace[i] as number) / ((sim.track.movers[i] as Track["movers"][number]).period * TICK_HZ))
  }
  // Contacts are judged over the whole tick.
  const touchingWheel = (sim.touching & 3) !== 0
  sim.wheelAir = touchingWheel ? 0 : sim.wheelAir + 1
  // A lean held on after its flip is made.
  if (!touchingWheel && leanCaught(sim) && (input & BACK) !== 0) sim.over += 1
  if (touchingWheel) {
    sim.leaning = 0
    sim.rounding = false
    sim.backHeld = (input & BACK) !== 0
  } else {
    if ((input & BACK) === 0) sim.backHeld = false
  }
}

/** The press going on now has made its flip: let go, or press again for another. */
export const leanCaught = (sim: Sim): boolean => sim.leaning > 0 && sim.airTurn >= sim.leanUntil

// ─── Contacts ────────────────────────────────────────────────────────────────

const Kind = { Static: 0, Plank: 1, Mover: 2, Seesaw: 3 } as const
type Kind = (typeof Kind)[keyof typeof Kind]

type Contact = {
  /** 0 chassis, 1 rear wheel, 2 front wheel. */
  who: number
  roof: boolean
  kind: Kind
  ref: number
  nx: number
  ny: number
  /** From the body's centre to the contact point. */
  rx: number
  ry: number
  /** From a seesaw's pivot to the contact point. */
  px: number
  py: number
  /** Surface velocity. */
  sx: number
  sy: number
  gap: number
  grip: number
  surface: Surface
  pad: number
  massN: number
  massT: number
  target: number
  ln: number
  lt: number
}

const pool: Contact[] = []
let used = 0

function nextContact(): Contact {
  let c = pool[used]
  if (!c) {
    c = {
      who: 0,
      roof: false,
      kind: Kind.Static,
      ref: 0,
      nx: 0,
      ny: 0,
      rx: 0,
      ry: 0,
      px: 0,
      py: 0,
      sx: 0,
      sy: 0,
      gap: 0,
      grip: 0,
      surface: SURFACE.ground,
      pad: -1,
      massN: 0,
      massT: 0,
      target: 0,
      ln: 0,
      lt: 0,
    }
    pool[used] = c
  }
  used += 1
  return c
}

// The best two candidates for one circle, found segment by segment.
let bestGap = 0
let bestNx = 0
let bestNy = 0
let bestKind: Kind = Kind.Static
let bestRef = 0
let bestSurface: Surface = SURFACE.ground
let bestPad = -1
let bestVx = 0
let bestVy = 0
let found = 0
let secondGap = 0
let secondNx = 0
let secondNy = 0
let secondKind: Kind = Kind.Static
let secondRef = 0
let secondSurface: Surface = SURFACE.ground
let secondPad = -1
let secondVx = 0
let secondVy = 0

const MARGIN = 0.04

function consider(
  cx: number,
  cy: number,
  r: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  kind: Kind,
  ref: number,
  surface: Surface,
  pad: number,
  vx: number,
  vy: number,
): void {
  const ex = bx - ax
  const ey = by - ay
  const len2 = ex * ex + ey * ey
  let t = len2 > 0 ? ((cx - ax) * ex + (cy - ay) * ey) / len2 : 0
  if (t < 0) t = 0
  else if (t > 1) t = 1
  const qx = ax + ex * t
  const qy = ay + ey * t
  const dx = cx - qx
  const dy = cy - qy
  const d2 = dx * dx + dy * dy
  const reach = r + MARGIN
  if (d2 > reach * reach) return
  const d = Math.sqrt(d2)
  let nx: number
  let ny: number
  if (d > 1e-9) {
    nx = dx / d
    ny = dy / d
  } else {
    // Centre exactly on the line: push to the segment's left (up for ground).
    const l = Math.sqrt(len2) || 1
    nx = -ey / l
    ny = ex / l
  }
  const gap = d - r
  if (found === 0 || gap < bestGap) {
    // The old best may still be a distinct second contact.
    if (found > 0 && nx * bestNx + ny * bestNy < 0.8) {
      secondGap = bestGap
      secondNx = bestNx
      secondNy = bestNy
      secondKind = bestKind
      secondRef = bestRef
      secondSurface = bestSurface
      secondPad = bestPad
      secondVx = bestVx
      secondVy = bestVy
      found = 2
    } else if (found === 0) found = 1
    bestGap = gap
    bestNx = nx
    bestNy = ny
    bestKind = kind
    bestRef = ref
    bestSurface = surface
    bestPad = pad
    bestVx = vx
    bestVy = vy
  } else if (nx * bestNx + ny * bestNy < 0.8 && (found < 2 || gap < secondGap)) {
    secondGap = gap
    secondNx = nx
    secondNy = ny
    secondKind = kind
    secondRef = ref
    secondSurface = surface
    secondPad = pad
    secondVx = vx
    secondVy = vy
    found = 2
  }
}

/** How long plank `i` holds once touched, in seconds: longer each time the buggy starts again from the flag before it. */
export function plankDelay(sim: Sim, i: number): number {
  return (sim.track.planks[i] as Track["planks"][number]).delay + Math.min(4, sim.again) * 0.5
}

function collideCircle(sim: Sim, cx: number, cy: number, r: number, who: number, roof: boolean, grip: number): void {
  const track = sim.track
  found = 0
  const layer = sim.layer
  const lo = Math.floor((cx - r - MARGIN) / CELL) - track.cellBase
  const hi = Math.floor((cx + r + MARGIN) / CELL) - track.cellBase
  for (let c = lo; c <= hi; c++) {
    const cell = track.cells[c]
    if (!cell || cy - r - MARGIN > (track.cellTops[c] as number)) continue
    for (let k = 0; k < cell.length; k++) {
      const index = cell[k] as number
      const s = track.segments[index] as Segment
      if (s.layer !== 0 && s.layer !== layer) continue
      consider(cx, cy, r, s.ax, s.ay, s.bx, s.by, Kind.Static, index, s.surface, s.pad, 0, 0)
    }
  }
  // Planks still standing.
  const planks = track.planks
  for (let i = 0; i < planks.length; i++) {
    const p = planks[i] as Track["planks"][number]
    if (cx + r < p.ax - 0.1 || cx - r > p.bx + 0.1) continue
    const touched = sim.planks[i] as number
    if (touched >= 0 && sim.tick - touched >= plankDelay(sim, i) * TICK_HZ) continue
    consider(cx, cy, r, p.ax, p.y, p.bx, p.y, Kind.Plank, i, SURFACE.ground, -1, 0, 0)
  }
  // Moving platforms: the deck, its sides, and lips that hold the buggy on
  // while it travels (the front lip also stops it when it drives on).
  const movers = track.movers
  for (let i = 0; i < movers.length; i++) {
    const m = movers[i] as Track["movers"][number]
    // Nowhere on its way.
    if (cx + r < Math.min(m.x, m.x + m.dx) - 0.2 || cx - r > Math.max(m.x, m.x + m.dx) + m.width + 0.2) continue
    const at = moverAt(sim, i)
    const x0 = at.x
    const y0 = at.y
    if (cx + r < x0 - 0.2 || cx - r > x0 + m.width + 0.2) continue
    consider(cx, cy, r, x0, y0, x0 + m.width, y0, Kind.Mover, i, SURFACE.ground, -1, at.vx, at.vy)
    consider(cx, cy, r, x0, y0 - 0.7, x0, y0, Kind.Mover, i, SURFACE.ground, -1, at.vx, at.vy)
    consider(cx, cy, r, x0 + m.width, y0, x0 + m.width, y0 - 0.7, Kind.Mover, i, SURFACE.ground, -1, at.vx, at.vy)
    if (at.f < 1) consider(cx, cy, r, x0 + m.width, y0 + LIP, x0 + m.width, y0, Kind.Mover, i, SURFACE.ground, -1, at.vx, at.vy)
    if (at.f > 0 && at.f < 1) consider(cx, cy, r, x0, y0, x0, y0 + LIP, Kind.Mover, i, SURFACE.ground, -1, at.vx, at.vy)
  }
  // Seesaws.
  const saws = track.seesaws
  for (let i = 0; i < saws.length; i++) {
    const saw = saws[i] as Track["seesaws"][number]
    if (cx + r < saw.px - saw.half - 0.2 || cx - r > saw.px + saw.half + 0.2) continue
    const c = sim.seesaws[i * 3] as number
    const s = sim.seesaws[i * 3 + 1] as number
    consider(cx, cy, r, saw.px - saw.half * c, saw.py - saw.half * s, saw.px + saw.half * c, saw.py + saw.half * s, Kind.Seesaw, i, SURFACE.ground, -1, 0, 0)
  }
  if (found >= 1) emit(sim, cx, cy, r, who, roof, grip, bestGap, bestNx, bestNy, bestKind, bestRef, bestSurface, bestPad, bestVx, bestVy)
  if (found >= 2) emit(sim, cx, cy, r, who, roof, grip, secondGap, secondNx, secondNy, secondKind, secondRef, secondSurface, secondPad, secondVx, secondVy)
}

function emit(
  sim: Sim,
  cx: number,
  cy: number,
  r: number,
  who: number,
  roof: boolean,
  grip: number,
  gap: number,
  nx: number,
  ny: number,
  kind: Kind,
  ref: number,
  surface: Surface,
  pad: number,
  vx: number,
  vy: number,
): void {
  const c = nextContact()
  const b = who === 0 ? sim.chassis : (sim.wheels[who - 1] as Body)
  c.who = who
  c.roof = roof
  c.kind = kind
  c.ref = ref
  c.nx = nx
  c.ny = ny
  // The contact point is on the circle's surface, toward the ground.
  const qx = cx - nx * r
  const qy = cy - ny * r
  c.rx = qx - b.x
  c.ry = qy - b.y
  c.sx = vx
  c.sy = vy
  c.px = 0
  c.py = 0
  if (kind === Kind.Seesaw) {
    const saw = sim.track.seesaws[ref] as Track["seesaws"][number]
    c.px = qx - saw.px
    c.py = qy - saw.py
  }
  c.gap = gap
  c.surface = surface
  c.pad = pad
  c.grip = surface === SURFACE.ice ? grip * ICE_GRIP : grip
  c.ln = 0
  c.lt = 0
}

// ─── The substep ─────────────────────────────────────────────────────────────

/** Accumulated impulses of the suspension stops, per wheel. */
const stopImpulse = [0, 0]
const motorImpulse = [0, 0]

function substep(sim: Sim, input: Input, live: boolean): void {
  const v = sim.vehicle
  const ch = sim.chassis
  const g = sim.track.gravity
  const gas = (input & GAS) !== 0 || (sim.wheelAir === 0 && sim.gasUp < ROLL_ON)
  const back = (input & BACK) !== 0

  // Gravity.
  ch.vy -= g * H
  for (const w of sim.wheels) w.vy -= g * H

  // Suspension springs, explicit: wheel along the chassis's down axis.
  const dx = ch.s
  const dy = -ch.c
  for (let i = 0; i < 2; i++) {
    const w = sim.wheels[i] as Body
    const [mx, my] = v.mounts[i] as readonly [number, number]
    const ox = ch.c * mx - ch.s * my
    const oy = ch.s * mx + ch.c * my
    const pvx = ch.vx - ch.w * oy
    const pvy = ch.vy + ch.w * ox
    const length = (w.x - (ch.x + ox)) * dx + (w.y - (ch.y + oy)) * dy
    const rate = (w.vx - pvx) * dx + (w.vy - pvy) * dy
    const force = v.stiffness * (v.rest - length) - v.damping * rate
    const impulse = force * H
    w.vx += w.im * impulse * dx
    w.vy += w.im * impulse * dy
    ch.vx -= ch.im * impulse * dx
    ch.vy -= ch.im * impulse * dy
    ch.w -= ch.ii * impulse * (ox * dy - oy * dx)
  }

  // Air control: back leans the buggy back once no wheel touches. Held when
  // the wheels left the ground, it does not lean until it is pressed again.
  // Gas does nothing here, held, let go or pressed again, so a child driving
  // in bursts sails straight; with no lean, the nose eases toward the
  // direction of flight, which is what makes landings forgiving. A press held
  // on and on makes one flip and no more (see `leaning`).
  if (live && sim.wheelAir > 2 && sim.status === "running") {
    // Let go when the turn is nearly made, it is made.
    const leansBack = back && !sim.backHeld
    if (!leansBack && sim.leaning > 0 && sim.airTurn > sim.leanUntil - NEARLY) sim.rounding = true
    const pressed = leansBack ? 1 : 0
    if (pressed !== sim.leaning) {
      if (pressed !== 0) {
        sim.rounding = false
        sim.over = 0
        // Short of a whole turn by what the spin still carries.
        let until = TAU - v.airSpin / v.airSettle
        while (until <= sim.airTurn + 0.4) until += TAU
        sim.leanUntil = until
      }
      sim.leaning = pressed
    }
    if (leanCaught(sim)) sim.rounding = true
    const lean = leanCaught(sim) ? 0 : pressed
    if (lean !== 0) sim.gateTry += 1
    if (lean > 0 && ch.w < v.airSpin) ch.w = Math.min(v.airSpin, ch.w + v.airAccel * H)
    else if (lean === 0) {
      const speed = Math.sqrt(ch.vx * ch.vx + ch.vy * ch.vy)
      let target = 0
      let caught = false
      if (speed > 4) {
        const ux = ch.vx / speed
        const uy = ch.vy / speed
        const along = ch.c * ux + ch.s * uy
        caught = sim.rounding && along > 0.2
        if (along > 0.2) target = AIM * (ch.c * uy - ch.s * ux + (sim.over > LET_GO ? OVER_LEAN : 0))
        // A flip just made: on round to the way it flies, and back to it if it went past.
        else if (sim.rounding) target = sim.airTurn < sim.leanUntil + 1.6 ? ROUND : -ROUND
      }
      ch.w += (target - ch.w) * v.airSettle * (caught ? STEADY : 1) * H
    }
  }

  // A platform's deck holds the buggy (a magnet, as far as a child can tell)
  // from the moment it is on until the platform arrives: along the deck, and
  // down onto it when the platform slows under it.
  if (sim.onMover >= 0) {
    const at = moverAt(sim, sim.onMover)
    if (at.f < 1) {
      const k = Math.min(1, MAGNET * H)
      for (const b of [ch, sim.wheels[0], sim.wheels[1]]) {
        b.vx += (at.vx - b.vx) * k
        if (b.vy > at.vy) b.vy += (at.vy - b.vy) * k
      }
      for (const w of sim.wheels) w.w -= w.w * k
    }
  }

  // Boost: thrust along the chassis; on a moving platform the boost drives
  // the platform instead (see RIDE_BOOST), so nothing climbs its lips.
  const riding = sim.onMover >= 0 && moverAt(sim, sim.onMover).f < 1
  if (sim.boost > 0 && !riding) {
    const thrust = v.boost * H
    ch.vx += ch.c * thrust
    ch.vy += ch.s * thrust
  }

  // Contacts.
  used = 0
  const wheelGrip = v.grip
  for (let i = 0; i < 2; i++) {
    const w = sim.wheels[i] as Body
    collideCircle(sim, w.x, w.y, v.wheelRadius[i] as number, i + 1, false, wheelGrip)
  }
  for (const h of v.hull) {
    const hx = ch.x + ch.c * h.x - ch.s * h.y
    const hy = ch.y + ch.s * h.x + ch.c * h.y
    collideCircle(sim, hx, hy, h.r, 0, h.roof, HULL_GRIP)
  }
  prepare(sim)

  // Motor targets.
  const forward = ch.vx * ch.c + ch.vy * ch.s
  const boosting = sim.boost > 0 && !riding
  for (let i = 0; i < 2; i++) {
    motorImpulse[i] = 0
    stopImpulse[i] = 0
  }
  let target = 0
  let torque = v.drive * 0.05
  if (live && sim.status === "running") {
    if (gas) {
      target = -(v.topSpeed * (boosting ? BOOST_SPEED : 1)) / (v.wheelRadius[0] as number)
      torque = v.drive * (boosting ? 1.5 : 1)
    } else if (back) {
      if (forward > 1) {
        target = 0
        torque = v.brake
      } else {
        target = v.reverseSpeed / (v.wheelRadius[0] as number)
        torque = v.drive * 0.7
      }
    }
  } else if (!live) {
    torque = v.brake
  }
  const maxMotor = torque * H
  // Gas drives the wheels and never brakes them: braking a front wheel at
  // speed tips a light buggy onto its nose.
  const driving = live && sim.status === "running" && gas
  const lo = -maxMotor
  const hi = driving ? 0 : maxMotor

  // The solver.
  for (let it = 0; it < ITERATIONS; it++) {
    for (let i = 0; i < 2; i++) {
      solveSuspension(sim, i)
      solveMotor(sim, i, target, lo, hi)
    }
    for (let k = 0; k < used; k++) solveContact(sim, pool[k] as Contact)
  }

  // Above its top speed on the ground with gas held, the buggy eases back to
  // it: every body slows alike, so nothing pitches.
  if (driving && sim.wheelAir === 0) {
    const top = v.topSpeed * (boosting ? BOOST_SPEED : 1)
    const now = Math.sqrt(ch.vx * ch.vx + ch.vy * ch.vy)
    if (now > top) {
      const f = Math.max(top, now - OVER_DRAG * H) / now
      for (const b of [ch, sim.wheels[0], sim.wheels[1]]) {
        b.vx *= f
        b.vy *= f
      }
    }
  }

  if (sim.slowing && sim.wheelAir === 0) {
    const now = Math.sqrt(ch.vx * ch.vx + ch.vy * ch.vy)
    if (now > BRAKED_SPEED) {
      const f = Math.max(BRAKED_SPEED, now - BRAKED_DRAG * H) / now
      for (const b of [ch, sim.wheels[0], sim.wheels[1]]) {
        b.vx *= f
        b.vy *= f
      }
    }
  }

  // Integrate.
  const speed2 = ch.vx * ch.vx + ch.vy * ch.vy
  if (speed2 > MAX_SPEED * MAX_SPEED) {
    const f = MAX_SPEED / Math.sqrt(speed2)
    ch.vx *= f
    ch.vy *= f
  }
  ch.x += ch.vx * H
  ch.y += ch.vy * H
  const turn = ch.w * H
  const c = ch.c - ch.s * turn
  const s = ch.s + ch.c * turn
  const n = Math.sqrt(c * c + s * s)
  ch.c = c / n
  ch.s = s / n
  ch.spin += turn
  for (const w of sim.wheels) {
    w.x += w.vx * H
    w.y += w.vy * H
    w.spin += w.w * H
  }

  // Seesaws: their own weight leans them back to the start until something heavier tips them.
  for (let i = 0; i < sim.track.seesaws.length; i++) {
    const saw = sim.track.seesaws[i] as Track["seesaws"][number]
    let c2 = sim.seesaws[i * 3] as number
    let s2 = sim.seesaws[i * 3 + 1] as number
    let w2 = sim.seesaws[i * 3 + 2] as number
    w2 += 1.2 * H
    w2 -= w2 * 3 * H
    const t2 = w2 * H
    const nc = c2 - s2 * t2
    const ns = s2 + c2 * t2
    const nn = Math.sqrt(nc * nc + ns * ns)
    c2 = nc / nn
    s2 = ns / nn
    if (s2 > saw.limit) {
      s2 = saw.limit
      c2 = Math.sqrt(1 - s2 * s2)
      if (w2 > 0) w2 = 0
    } else if (s2 < -saw.limit) {
      s2 = -saw.limit
      c2 = Math.sqrt(1 - s2 * s2)
      if (w2 < 0) w2 = 0
    }
    sim.seesaws[i * 3] = c2
    sim.seesaws[i * 3 + 1] = s2
    sim.seesaws[i * 3 + 2] = w2
  }

  // What touched what.
  for (let i = 0; i < moverTouch.length; i++) moverTouch[i] = 0
  for (let k = 0; k < used; k++) {
    const contact = pool[k] as Contact
    if (contact.gap > 0.01) continue
    if (contact.who === 0) {
      if (contact.roof) {
        if (live && sim.status === "running" && contact.gap < 0.004) crash(sim, "roof")
        continue
      }
      sim.touching |= 4
    } else {
      const i = contact.who - 1
      sim.touching |= contact.who
      const w = sim.wheels[i] as Body
      const r = v.wheelRadius[i] as number
      // Slip: the tyre's speed over the ground at the contact.
      const tx = contact.ny
      const ty = -contact.nx
      const slip = Math.abs((w.vx - contact.sx) * tx + (w.vy - contact.sy) * ty + w.w * r)
      sim.slip[i] = Math.max(sim.slip[i] as number, slip)
      sim.ground[i * 2] = contact.nx
      sim.ground[i * 2 + 1] = contact.ny
      sim.groundSurface[i] = contact.surface
      if (contact.surface === SURFACE.boost) sim.onBoostPad = true
      if (live && contact.surface === SURFACE.spring && contact.pad >= 0 && (sim.springCool[contact.pad] as number) <= 0) {
        launch(sim, contact.pad)
      }
    }
    if (contact.kind === Kind.Mover && contact.who > 0 && contact.ny > 0.7) moverTouch[contact.ref] = (moverTouch[contact.ref] ?? 0) | contact.who
    if (live && contact.kind === Kind.Plank && (sim.planks[contact.ref] as number) < 0) {
      sim.planks[contact.ref] = sim.tick
      sim.events.push({ kind: "plank", index: contact.ref })
    }
  }
  // A platform sets off once both wheels are on its deck, up to twice as
  // fast if the buggy arrives boosting. The buggy rides it until it arrives, unless
  // it leaves the deck: off its ends, or a body's length above it.
  if (sim.onMover >= 0) {
    const at = moverAt(sim, sim.onMover)
    const m = sim.track.movers[sim.onMover] as Track["movers"][number]
    if (at.f >= 1 || ch.x < at.x - 0.5 || ch.x > at.x + m.width + 0.5 || ch.y > at.y + 2.5) sim.onMover = -1
  }
  for (let i = 0; i < sim.movers.length; i++) {
    if (moverTouch[i] !== 3) continue
    sim.onMover = i
    if (live && (sim.movers[i] as number) < 0) {
      sim.movers[i] = 0
      // Each second of boost left adds one to the pace, up to RIDE_BOOST.
      sim.moverPace[i] = 1 + Math.min(RIDE_BOOST - 1, sim.boost / TICK_HZ)
    }
  }
  for (let i = 0; i < sim.springCool.length; i++) {
    if ((sim.springCool[i] as number) > 0) sim.springCool[i] = (sim.springCool[i] as number) - H
  }
}

/** Per platform, this substep: which wheels stand on its deck (bits 1 and 2). Scratch, reset every substep. */
const moverTouch: number[] = []

/** How high a moving platform's lips stand: more than a wheel can climb. */
const LIP = 0.75
/** How hard a moving deck holds the buggy to its own speed (1/s). */
const MAGNET = 10
/** The most a platform's pace can be: the buggy arrived with a second and a half or more of boost left. */
export const RIDE_BOOST = 2.5

/**
 * Where a moving platform is: it waits at its start until a wheel touches it,
 * then travels to its end in its period (eased; faster while a boosting
 * buggy rides it), and stays there.
 */
export function moverAt(sim: Sim, index: number): { x: number; y: number; vx: number; vy: number; f: number } {
  const m = sim.track.movers[index] as Track["movers"][number]
  const u = sim.movers[index] as number
  if (u < 0) return { x: m.x, y: m.y, vx: 0, vy: 0, f: 0 }
  const f = u * u * (3 - 2 * u)
  const rate = (6 * u * (1 - u) * (sim.moverPace[index] as number)) / m.period
  return { x: m.x + m.dx * f, y: m.y + m.dy * f, vx: m.dx * rate, vy: m.dy * rate, f }
}

function launch(sim: Sim, pad: number): void {
  const spring = sim.track.springs[pad] as Track["springs"][number]
  sim.springCool[pad] = 0.5
  // A spring throws the buggy up and soaks up extra speed, so a launch is
  // much the same arc however fast it arrives: the ledge it serves is reachable.
  for (const b of [sim.chassis, sim.wheels[0], sim.wheels[1]]) {
    if (b.vy < spring.power) b.vy = spring.power
    if (b.vx > SPRING_MAX_VX) b.vx = SPRING_MAX_VX
  }
  sim.events.push({ kind: "spring", index: pad })
}

function prepare(sim: Sim): void {
  for (let k = 0; k < used; k++) {
    const c = pool[k] as Contact
    const b = c.who === 0 ? sim.chassis : (sim.wheels[c.who - 1] as Body)
    const rn = c.rx * c.ny - c.ry * c.nx
    const tx = c.ny
    const ty = -c.nx
    const rt = c.rx * ty - c.ry * tx
    let kn = b.im + b.ii * rn * rn
    let kt = b.im + b.ii * rt * rt
    if (c.kind === Kind.Seesaw) {
      const pn = c.px * c.ny - c.py * c.nx
      const pt = c.px * ty - c.py * tx
      kn += SEESAW_II * pn * pn
      kt += SEESAW_II * pt * pt
    }
    c.massN = 1 / kn
    c.massT = 1 / kt
    // Speculative when apart: close the gap this substep and no more.
    // Pushing out when in: a fraction of the overlap past a small slop.
    c.target = c.gap > 0 ? -c.gap / H : Math.min(MAX_PUSH, (BAUMGARTE * Math.max(0, -c.gap - SLOP)) / H)
    // How hard it is arriving, for thumps and judging landings.
    const vn = relativeNormal(sim, c, b)
    if (c.gap < 0.02 && -vn > sim.impact) sim.impact = -vn
  }
}

const SEESAW_II = 1 / (0.9 * 4.5)

function seesawVelocity(sim: Sim, c: Contact): number {
  return sim.seesaws[c.ref * 3 + 2] as number
}

function relativeNormal(sim: Sim, c: Contact, b: Body): number {
  let vx = b.vx - b.w * c.ry - c.sx
  let vy = b.vy + b.w * c.rx - c.sy
  if (c.kind === Kind.Seesaw) {
    const w = seesawVelocity(sim, c)
    vx += w * c.py
    vy -= w * c.px
  }
  return vx * c.nx + vy * c.ny
}

function solveContact(sim: Sim, c: Contact): void {
  const b = c.who === 0 ? sim.chassis : (sim.wheels[c.who - 1] as Body)
  const saw = c.kind === Kind.Seesaw
  const sawW = saw ? seesawVelocity(sim, c) : 0
  // Relative velocity at the contact.
  let vx = b.vx - b.w * c.ry - c.sx
  let vy = b.vy + b.w * c.rx - c.sy
  if (saw) {
    vx += sawW * c.py
    vy -= sawW * c.px
  }
  // Normal.
  const vn = vx * c.nx + vy * c.ny
  let lambda = (c.target - vn) * c.massN
  const old = c.ln
  c.ln = Math.max(0, old + lambda)
  lambda = c.ln - old
  applyImpulse(sim, c, b, lambda * c.nx, lambda * c.ny)
  // Friction, bounded by the normal impulse so far.
  const tx = c.ny
  const ty = -c.nx
  let wx = b.vx - b.w * c.ry - c.sx
  let wy = b.vy + b.w * c.rx - c.sy
  if (saw) {
    const w = seesawVelocity(sim, c)
    wx += w * c.py
    wy -= w * c.px
  }
  const vt = wx * tx + wy * ty
  let mu = -vt * c.massT
  const limit = c.grip * c.ln
  const before = c.lt
  c.lt = Math.max(-limit, Math.min(limit, before + mu))
  mu = c.lt - before
  applyImpulse(sim, c, b, mu * tx, mu * ty)
}

function applyImpulse(sim: Sim, c: Contact, b: Body, px: number, py: number): void {
  b.vx += b.im * px
  b.vy += b.im * py
  b.w += b.ii * (c.rx * py - c.ry * px)
  if (c.kind === Kind.Seesaw) {
    const i = c.ref * 3 + 2
    sim.seesaws[i] = (sim.seesaws[i] as number) - SEESAW_II * (c.px * py - c.py * px)
  }
}

/** The wheel slides only along the chassis's down axis, between its stops. */
function solveSuspension(sim: Sim, i: number): void {
  const v = sim.vehicle
  const ch = sim.chassis
  const w = sim.wheels[i] as Body
  const [mx, my] = v.mounts[i] as readonly [number, number]
  const ox = ch.c * mx - ch.s * my
  const oy = ch.s * mx + ch.c * my
  const ex = w.x - (ch.x + ox)
  const ey = w.y - (ch.y + oy)
  // Lever from the chassis centre to the wheel centre.
  const lx = w.x - ch.x
  const ly = w.y - ch.y

  // Sideways: none.
  {
    const nx = ch.c
    const ny = ch.s
    const error = ex * nx + ey * ny
    const ln = lx * ny - ly * nx
    const rate = (w.vx - ch.vx) * nx + (w.vy - ch.vy) * ny - ch.w * ln
    const k = w.im + ch.im + ch.ii * ln * ln
    const lambda = (-(BAUMGARTE * error) / H - rate) / k
    w.vx += w.im * lambda * nx
    w.vy += w.im * lambda * ny
    ch.vx -= ch.im * lambda * nx
    ch.vy -= ch.im * lambda * ny
    ch.w -= ch.ii * lambda * ln
  }

  // Along the axis: the stops.
  {
    const dx = ch.s
    const dy = -ch.c
    const length = ex * dx + ey * dy
    const ld = lx * dy - ly * dx
    const rate = (w.vx - ch.vx) * dx + (w.vy - ch.vy) * dy - ch.w * ld
    const k = w.im + ch.im + ch.ii * ld * ld
    let lambda = 0
    if (length < v.min) {
      // Bottomed out: push the wheel down (and the chassis up), never pull.
      const target = (BAUMGARTE * (v.min - length)) / H
      lambda = (target - rate) / k
      const old = stopImpulse[i] as number
      stopImpulse[i] = Math.max(0, old + lambda)
      lambda = (stopImpulse[i] as number) - old
    } else if (length > v.max) {
      const target = (BAUMGARTE * (v.max - length)) / H
      lambda = (target - rate) / k
      const old = stopImpulse[i] as number
      stopImpulse[i] = Math.min(0, old + lambda)
      lambda = (stopImpulse[i] as number) - old
    } else return
    w.vx += w.im * lambda * dx
    w.vy += w.im * lambda * dy
    ch.vx -= ch.im * lambda * dx
    ch.vy -= ch.im * lambda * dy
    ch.w -= ch.ii * lambda * ld
  }
}

/** The motor drives the wheel's spin against the chassis, up to its torque. */
function solveMotor(sim: Sim, i: number, target: number, lo: number, hi: number): void {
  const ch = sim.chassis
  const w = sim.wheels[i] as Body
  const reaction = sim.vehicle.reaction
  const rate = w.w - ch.w
  const k = w.ii + ch.ii * reaction
  let lambda = (target - rate) / k
  const old = motorImpulse[i] as number
  motorImpulse[i] = Math.max(lo, Math.min(hi, old + lambda))
  lambda = (motorImpulse[i] as number) - old
  w.w += w.ii * lambda
  ch.w -= ch.ii * reaction * lambda
}

// ─── Judging: crashes, landings, stunts, checkpoints, the finish ─────────────

/** How far ahead of its middle the buggy meets a gate. */
const GATE_REACH = 2
/** Times turned back before a try is enough, and how long a try is (substeps of lean). */
export const GATE_HELP = 2
const GATE_TRY = 24
/** Times turned back before the bar goes up by itself: a gate is a lesson, never a wall. */
export const GATE_RISE = 4

/** Whether the next flip gate will open. */
export function gateReady(sim: Sim): boolean {
  return sim.gateFlip || sim.gateMisses >= GATE_RISE || (sim.gateMisses >= GATE_HELP && sim.gateTry >= GATE_TRY)
}

function crash(sim: Sim, why: "roof" | "fall" | "stuck" | "gate"): void {
  if (sim.status !== "running") return
  sim.status = "crashed"
  sim.crashTick = sim.tick
  sim.roofed = why === "roof"
  sim.landing = -1
  sim.boost = 0
  // Turned back at a gate is no crash.
  if (why !== "gate") sim.stats.crashes += 1
  // A try at a flip that ends on the roof is a try: it counts toward the help.
  if (why === "roof" && sim.gateTry >= GATE_TRY) sim.gateMisses += 1
  sim.events.push({ kind: "crash", why })
}

function respawn(sim: Sim): void {
  const point = sim.track.checkpoints[sim.checkpoint]
  if (!point) return
  const v = sim.vehicle
  const ch = sim.chassis
  const restY = Math.max(v.wheelRadius[0], v.wheelRadius[1]) + v.rest - 0.1 - v.mounts[0][1]
  ch.x = point.x
  ch.y = point.y + restY
  ch.c = 1
  ch.s = 0
  ch.vx = ch.vy = ch.w = 0
  for (let i = 0; i < 2; i++) {
    const w = sim.wheels[i] as Body
    const [mx, my] = v.mounts[i] as readonly [number, number]
    w.x = ch.x + mx
    w.y = ch.y + my - v.rest + 0.1
    w.vx = w.vy = w.w = 0
  }
  // What lies ahead is set back as it was: planks whole, platforms waiting.
  const planks = sim.track.planks
  for (let i = 0; i < planks.length; i++) sim.planks[i] = -1
  const movers = sim.track.movers
  for (let i = 0; i < movers.length; i++) if ((movers[i] as Track["movers"][number]).x > point.x) sim.movers[i] = -1
  sim.moverPace.fill(1)
  sim.onMover = -1
  sim.layer = 1
  sim.status = "running"
  sim.gasUp = ROLL_ON
  sim.air = 0
  sim.airTurn = 0
  sim.wheelAir = 0
  sim.landing = -1
  sim.over = 0
  sim.again += 1
  // A flip landed before this flag still counts; a try counts again only if it ended on the roof.
  if (sim.gateFlipX > point.x) sim.gateFlip = false
  if (!sim.roofed) sim.gateTry = 0
  sim.stuck = 0
  sim.held = 0
  sim.heldX = ch.x
  sim.noGain = 0
  sim.farX = ch.x
  sim.events.push({ kind: "respawn" })
}

function judge(sim: Sim, input: Input): void {
  const track = sim.track
  const ch = sim.chassis
  if (sim.status !== "running") return

  if (ch.y < track.killY) {
    crash(sim, "fall")
    return
  }

  // Gates set the layer (loops).
  for (const gate of track.gates) {
    if (ch.x >= gate.x0 && ch.x <= gate.x1 && ch.y >= gate.y0 && ch.y <= gate.y1) sim.layer = gate.layer
  }

  for (let i = sim.checkpoint + 1; i < track.checkpoints.length; i++) {
    const point = track.checkpoints[i] as Track["checkpoints"][number]
    // A flag past a shut gate is not taken.
    if (ch.x >= point.x && (sim.gatesOpen >= track.flipGates.length || point.x < (track.flipGates[sim.gatesOpen] as { x: number }).x || sim.options.openGates)) {
      sim.checkpoint = i
      sim.again = 0
      if (sim.gateMisses === 0) sim.gateTry = 0
      sim.events.push({ kind: "checkpoint", index: i })
    }
  }

  // A flip gate opens for a flip landed since the last one. Turned back twice,
  // a child only has to try: any press of back in the air opens it. Turned back four
  // times, the bar goes up by itself.
  const gate = track.flipGates[sim.gatesOpen]
  if (gate && ch.x + GATE_REACH >= gate.x) {
    if (sim.options.openGates || gateReady(sim)) {
      const by = sim.gateFlip || sim.options.openGates ? "flip" : sim.gateTry >= GATE_TRY ? "try" : "itself"
      sim.events.push({ kind: "gate", index: sim.gatesOpen, by })
      sim.gatesOpen += 1
      sim.gateFlip = false
      sim.gateTry = 0
      // A child who has been stuck starts the next one with some of the help still there.
      sim.gateMisses = by === "flip" ? 0 : by === "try" ? 1 : GATE_HELP
    } else if (sim.wheelAir > 0 || sim.air > 0 || sim.landing >= 0) {
      // Still flying, or just down: the flip is not judged yet, and the gate waits for it.
    } else {
      sim.gateMisses += 1
      crash(sim, "gate")
      return
    }
  }

  // Back is the brake: a thumb left on it wastes the boost a stunt gave, and on
  // open road slows the buggy a little. There is time to lift it after a
  // landing; and nothing is lost where speed is needed (what a pad gives, the
  // way to a jump or a loop, a climb, ice), so both pedals held get everywhere
  // that gas does.
  sim.braking = (input & BACK) !== 0 && sim.wheelAir === 0 ? sim.braking + 1 : 0
  if (sim.padBoost > 0) sim.padBoost -= 1
  // A buggy at rest on a pad (set back at a flag beside one) waits for the child.
  if (sim.gasUp >= ROLL_ON && Math.abs(ch.vx) < AT_REST) sim.onBoostPad = false
  if (sim.onBoostPad) sim.padBoost = Math.round(TICK_HZ * 0.7)
  if (sim.braking > BRAKE_TICKS && sim.boost > sim.padBoost) sim.boost = Math.max(sim.padBoost, sim.boost - 5)
  sim.slowing = sim.braking > BRAKE_TICKS && ch.vy < 0.5 && !sim.groundSurface.includes(SURFACE.ice) && !track.features.some((f) => f.x > ch.x - 8 && f.x < ch.x + OPEN_ROAD)
  if (sim.onBoostPad) {
    if (sim.boost < TICK_HZ * 0.5) sim.events.push({ kind: "boost-pad" })
    sim.boost = Math.max(sim.boost, Math.round(TICK_HZ * 0.7))
  } else if (sim.boost > 0) sim.boost -= 1

  // Stuck on its side or nose with no wheel down: start again.
  const speed = Math.abs(ch.vx) + Math.abs(ch.vy)
  if ((sim.touching & 3) === 0 && (sim.touching & 4) !== 0 && speed < 1) sim.stuck += 1
  else sim.stuck = 0
  // Caught on an edge with its wheels still touching, or on ice it cannot
  // climb: the pedals do nothing, so it goes back too. A ride on a platform is neither.
  // Gas just let go still drives, so it counts.
  const rolls = sim.gasUp < ROLL_ON
  if (sim.onMover >= 0 || Math.abs(ch.x - sim.heldX) > STUCK_REACH) {
    sim.held = 0
    sim.heldX = ch.x
  } else if (input !== 0 || rolls) sim.held += 1
  if (sim.onMover >= 0 || ch.x > sim.farX + 0.5) {
    sim.noGain = 0
    sim.farX = Math.max(sim.farX, ch.x)
  } else if (rolls) sim.noGain += 1
  if (sim.stuck > STUCK_TICKS || sim.held > HELD_TICKS || sim.noGain > NO_GAIN_TICKS) {
    crash(sim, "stuck")
    return
  }

  // Air, touchdown and stunts.
  const touching = sim.touching
  if (touching === 0) {
    sim.air += 1
    sim.airTurn += ch.w * TICK
    if (sim.landing >= 0) {
      sim.landing += 1
      if (sim.landing >= LANDING_TICKS) settleLanding(sim)
    }
  } else {
    if (sim.air >= JUMP_TICKS && sim.landing < 0) {
      sim.landing = 0
      sim.landingAir = sim.air
      sim.landingFlips = Math.floor((Math.abs(sim.airTurn) + FLIP_SLACK) / TAU)
      sim.landingWheelsFirst = (touching & 4) === 0
      sim.landingWheels = touching & 3
      sim.landingHull = (touching & 4) !== 0
      sim.landingImpact = sim.impact
      if (sim.air / TICK_HZ > sim.stats.bestAir) sim.stats.bestAir = sim.air / TICK_HZ
      sim.events.push({ kind: "land", impact: sim.impact, air: sim.air / TICK_HZ })
      sim.landingBack = sim.airTurn > 0
      // Leaned too far back: the tail slams down. It is no crash, and the flip is a flip; but it costs speed, and pays nothing.
      sim.landingHard = sim.over > LET_GO
      if (sim.landingHard) {
        for (const b of [ch, sim.wheels[0], sim.wheels[1]]) b.vx *= 1 - HARD_LANDING
        sim.events.push({ kind: "hard" })
      }
      sim.over = 0
    } else if (sim.air >= 8) {
      sim.events.push({ kind: "land", impact: sim.impact, air: sim.air / TICK_HZ })
    }
    sim.air = 0
    sim.airTurn = 0
    if (sim.landing >= 0) {
      sim.landingWheels |= touching & 3
      if (touching & 4) sim.landingHull = true
      sim.landing += 1
      if (sim.landing >= LANDING_TICKS) settleLanding(sim)
    }
  }

  if (ch.x >= track.finishX && sim.gatesOpen < track.flipGates.length && !sim.options.openGates) {
    // Flown over a shut gate: the flag at the end is not given either.
    if (sim.landing < 0 || ch.x >= track.finishX + 8) {
      sim.gateMisses += 1
      crash(sim, "gate")
    }
  } else if (ch.x >= track.finishX) {
    sim.status = "finished"
    sim.finishTick = sim.tick
    sim.events.push({ kind: "finish" })
  }
}

function settleLanding(sim: Sim): void {
  const perfect = !sim.landingHard && sim.landingWheelsFirst && sim.landingWheels === 3 && !sim.landingHull && sim.landingAir >= PERFECT_AIR_TICKS
  const flips = sim.landingFlips
  sim.landing = -1
  if (!perfect && flips === 0) return
  const seconds = sim.landingHard ? 0 : ((perfect ? PERFECT_BOOST : 0) + flips * FLIP_BOOST) * sim.vehicle.stuntBoost
  sim.boost = Math.min(MAX_BOOST_TICKS, sim.boost + Math.round(seconds * TICK_HZ))
  sim.stats.flips += flips
  if (flips > 0) {
    sim.gateFlip = true
    sim.gateFlipX = sim.chassis.x
  }
  if (perfect) sim.stats.perfects += 1
  sim.events.push({ kind: "stunt", flips, back: sim.landingBack, perfect, air: sim.landingAir / TICK_HZ, boost: seconds })
}

/** Seconds since the run started. */
export const seconds = (sim: Sim) => sim.tick / TICK_HZ

/** How hard the flourish brakes (m/s²): from top speed the buggy stops within sight of the arch. */
const FLOURISH_BRAKE = 60
/** After the finish: the buggy slides to a stop under the arch, for the flourish. No judging, no time. */
export function coast(sim: Sim): void {
  physicsTick(sim, 0, false)
  const ch = sim.chassis
  const speed = Math.abs(ch.vx)
  if (speed > 0.01) {
    // Every body slows alike, so nothing pitches.
    const f = Math.max(0, speed - FLOURISH_BRAKE * TICK) / speed
    for (const b of [ch, sim.wheels[0], sim.wheels[1]]) b.vx *= f
  }
  sim.events.length = 0
}
