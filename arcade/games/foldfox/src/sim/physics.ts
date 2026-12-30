// The runner's body and how it moves: lanes, jumps, slides, and what it may
// touch. Pure and deterministic, no DOM: the world, the solver that proves
// every track can be run, and the autopilot all step the same code.
//
// Axes, in metres: x across (lanes at -2, 0, 2), y up, z forward. The runner
// moves forward by itself at a speed set by how far it has come.

/** Lane centres, left to right. */
export const LANE_W = 2
export const LANES = 3
export const laneX = (lane: number): number => (lane - 1) * LANE_W

/** One tick of the simulation. Everything steps at this rate. */
export const TICK = 1 / 120

// ─── Speed: kind at the start, thrilling later ───────────────────────────────

export const V0 = 10.5
export const VMAX = 23.5
/** Metres over which the speed closes most of its way to the top. */
export const VD = 2600

/**
 * The pace at a distance. `ease`, 0 to 1, is the quiet help a child gets whose
 * runs have been short: a gentler start and a slower climb.
 */
export function speedAt(distance: number, ease = 0): number {
  const from = V0 - 1.6 * ease
  return from + (VMAX - from) * (1 - Math.exp(-Math.max(0, distance) / (VD * (1 + 1.4 * ease))))
}

/** How much quicker every move is at this speed: jumps and slides shorten as the run speeds up. */
export function tempo(speed: number): number {
  return Math.sqrt(speed / V0)
}

// ─── The body ────────────────────────────────────────────────────────────────

export const HALF_W = 0.3
export const HALF_D = 0.3
export const STAND_H = 1.5
export const SLIDE_H = 0.6
/** How high a jump goes, at every speed. */
export const JUMP_H = 1.38
/** A jump's time in the air at the starting speed. */
export const JUMP_T = 0.7
const G0 = (8 * JUMP_H) / (JUMP_T * JUMP_T)
/** A slide's length at the starting speed. */
export const SLIDE_T = 0.62
/** Sideways speed of a lane change, metres a second. */
export const LANE_SPEED = 16
/**
 * A ledge this much above the feet is stepped up onto; more is a wall. Less
 * than a jump's height under a block's top: blocks are climbed by their ramps.
 */
export const STEP = 0.2
/** Seconds after running off an edge in which a jump still takes. */
export const COYOTE = 0.12
/** How fast a slide pulls the runner down out of the air. */
const DROP_SPEED = 15

export const gravity = (speed: number): number => G0 * tempo(speed)
export const jumpSpeed = (speed: number): number => Math.sqrt(2 * gravity(speed) * JUMP_H)
export const airTime = (speed: number): number => (2 * jumpSpeed(speed)) / gravity(speed)
export const slideTime = (speed: number): number => SLIDE_T / tempo(speed)

// ─── What is on the track ────────────────────────────────────────────────────

/**
 * hedge: low, jump it. arch: a beam overhead, slide under it. wall: tall,
 * go round it. cart: rolls towards you, go round it. block: a long box to
 * run along the top of, reached by its ramp.
 */
export type Kind = "hedge" | "arch" | "wall" | "cart" | "block"

export type Obstacle = {
  readonly id: number
  readonly kind: Kind
  readonly lane: number
  /** Front face (for a cart: where it meets a runner who stays in its lane). */
  readonly z: number
  readonly len: number
  /** Ramp length at the front of a block; 0 for none. */
  readonly ramp: number
  /** Taught by play: the first of its kind in a run slows time until the right move. */
  readonly teach: Move | null
  /** Smashed by a crane's guard: no longer solid. */
  broken: boolean
}

export type Move = "jump" | "slide" | "lane" | "ramp"

/** Half the width of anything in a lane. */
export const OBST_HALF_W = 0.85
export const HEDGE_H = 0.75
export const ARCH_LOW = 1.0
export const ARCH_HIGH = 3.0
export const WALL_H = 3.2
export const CART_H = 1.45
export const BLOCK_H = 1.65
/** How much faster than the runner a cart closes, as a share of the runner's speed. */
export const CART_CLOSE = 0.55

/** A block's surface height at z, or 0 off it. */
export function blockSurface(o: Obstacle, z: number): number {
  if (z < o.z || z > o.z + o.len) return 0
  if (o.ramp > 0 && z < o.z + o.ramp) return (BLOCK_H * (z - o.z)) / o.ramp
  return BLOCK_H
}

/** The solid height range [lo, hi] of an obstacle where the runner's front meets it. */
export function solidRange(o: Obstacle, frontZ: number): readonly [number, number] {
  switch (o.kind) {
    case "hedge":
      return [0, HEDGE_H]
    case "arch":
      return [ARCH_LOW, ARCH_HIGH]
    case "wall":
      return [0, WALL_H]
    case "cart":
      return [0, CART_H]
    case "block":
      return [0, blockSurface(o, Math.min(Math.max(frontZ, o.z), o.z + o.len))]
  }
}

/** Where a cart is drawn, for a runner at z: it rolls towards the runner and meets it at `o.z`. */
export function cartZ(o: Obstacle, runnerZ: number): number {
  return o.z + (o.z - runnerZ) * CART_CLOSE
}

// ─── The runner ──────────────────────────────────────────────────────────────

export type Runner = {
  z: number
  x: number
  y: number
  vy: number
  /** The lane it is in or moving to. */
  lane: number
  /** The lane it last left, for a bump back. */
  from: number
  /** On something (ground or a block's top). */
  grounded: boolean
  /** Seconds of slide left. */
  slide: number
  /** A slide asked for in the air: it starts on landing. */
  slideOnLand: boolean
  /** Height of what it stands on (0 ground, or a block top). */
  support: number
  /** Seconds left in which a jump still takes, after running off an edge. */
  coyote: number
}

export function newRunner(z = 0, lane = 1): Runner {
  return { z, x: laneX(lane), y: 0, vy: 0, lane, from: lane, grounded: true, slide: 0, slideOnLand: false, support: 0, coyote: 0 }
}

export const cloneRunner = (r: Runner): Runner => ({ ...r })

export const runnerHeight = (r: Runner): number => (r.slide > 0 ? SLIDE_H : STAND_H)

export type Action = "left" | "right" | "jump" | "slide"

/**
 * Apply one move now. Whether it took (a jump in the air does not; the caller
 * may hold it a moment). `spring` makes a jump this many times as quick.
 */
export function act(r: Runner, action: Action, speed: number, spring = 1): boolean {
  switch (action) {
    case "left":
    case "right": {
      const to = r.lane + (action === "left" ? -1 : 1)
      if (to < 0 || to >= LANES) return false
      r.from = r.lane
      r.lane = to
      return true
    }
    case "jump":
      if (!r.grounded && r.coyote <= 0) return false
      r.vy = jumpSpeed(speed) * spring
      r.grounded = false
      r.coyote = 0
      r.slide = 0
      r.slideOnLand = false
      return true
    case "slide":
      if (r.grounded) {
        r.slide = slideTime(speed)
        return true
      }
      // In the air, a slide pulls down hard and slides on landing.
      r.vy = Math.min(r.vy, -DROP_SPEED)
      r.slideOnLand = true
      return true
  }
}

/** What a step did. */
export type StepResult = {
  /** Something solid hit from the front: the run ends (unless guarded). */
  crash: Obstacle | null
  /** Moved sideways into something: pushed back to the lane it left. */
  bump: Obstacle | null
  landed: boolean
}

const NONE: StepResult = { crash: null, bump: null, landed: false }

/** The obstacles near z, for one step. The world and the solver keep their own index. */
export type Near = (zMin: number, zMax: number) => readonly Obstacle[]

/** The height of whatever is under the runner at (x, z): ground or a block's top. */
export function supportAt(near: Near, x: number, z: number): number {
  let s = 0
  for (const o of near(z - 1, z + 1)) {
    if (o.kind !== "block" || o.broken) continue
    if (Math.abs(x - laneX(o.lane)) > OBST_HALF_W) continue
    s = Math.max(s, blockSurface(o, z))
  }
  return s
}

/**
 * One tick. `ghost`: nothing is solid (a plane landing, a revive's moment of safety).
 * `flying`: held up by a paper plane at `flyY`.
 */
export function step(r: Runner, near: Near, dt: number, speed: number, ghost = false, flying: number | null = null): StepResult {
  const prevZ = r.z
  const prevX = r.x
  r.z += speed * dt

  // Sideways towards the lane.
  const tx = laneX(r.lane)
  const dx = tx - r.x
  const move = LANE_SPEED * dt
  r.x = Math.abs(dx) <= move ? tx : r.x + Math.sign(dx) * move

  // Up and down.
  let landed = false
  if (flying !== null) {
    r.grounded = false
    r.slide = 0
    r.vy = 0
    r.y += (flying - r.y) * Math.min(1, dt * 6)
  } else {
    const support = supportAt(near, r.x, r.z)
    if (r.grounded) {
      if (support < r.y - 0.05) {
        // Walked off the end of a block, or sideways off its top.
        r.grounded = false
        r.vy = 0
        r.coyote = COYOTE
      } else if (support <= r.y + STEP) {
        r.y = support
      }
    }
    if (!r.grounded) {
      r.coyote = Math.max(0, r.coyote - dt)
      r.vy -= gravity(speed) * dt
      r.y += r.vy * dt
      if (r.y <= support && r.vy <= 0) {
        r.y = support
        r.vy = 0
        r.grounded = true
        landed = true
        if (r.slideOnLand) {
          r.slideOnLand = false
          r.slide = slideTime(speed)
        }
      }
    }
    r.support = support
    if (r.slide > 0) r.slide = Math.max(0, r.slide - dt)
  }

  if (ghost || flying !== null) return landed ? { ...NONE, landed } : NONE

  // What it touches now.
  const h = runnerHeight(r)
  const front = r.z + HALF_D
  for (const o of near(r.z - 4, r.z + 4)) {
    if (o.broken) continue
    if (Math.abs(r.x - laneX(o.lane)) >= HALF_W + OBST_HALF_W) continue
    const back = r.z - HALF_D
    if (front <= o.z || back >= o.z + o.len) continue
    const [lo, hi] = solidRange(o, front)
    if (o.kind === "block") {
      // A ledge within a step is climbed (ramps, and a jump that reaches the top).
      if (hi <= r.y + STEP) {
        if (r.y < hi && r.vy <= 0) {
          r.y = hi
          r.vy = 0
          if (!r.grounded) landed = true
          r.grounded = true
        }
        continue
      }
    } else if (r.y >= hi || r.y + h <= lo) continue
    // Touching. From the side if it was already alongside before this step.
    const wasAlongside = prevZ + HALF_D > o.z && prevZ - HALF_D < o.z + o.len && Math.abs(prevX - laneX(o.lane)) >= HALF_W + OBST_HALF_W
    if (wasAlongside) {
      r.x = prevX
      r.lane = r.from
      return { crash: null, bump: o, landed }
    }
    return { crash: o, bump: null, landed }
  }
  return landed ? { ...NONE, landed } : NONE
}
