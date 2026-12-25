// Where Bobbin would fly, let go of now: for the dotted line that teaches a
// child to aim at a moon drop, and for the simulated children who aim.

import { atan2, hypot } from "./exact.ts"
import { DT, type Sim, DRAFT_LIFT, DRAFT_TOP, DROP_REACH, GRAVITY, MOON_GRAVITY, SWEET_MAX_DEG, SWEET_MIN_DEG, SWEET_MIN_SPEED, SWEET_PUSH } from "./sim.ts"
import type { Drop, World } from "./world.ts"

export type Moving = { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number }

const STEP = 1 / 40
/** A drop this far past the bloom, or less, can be flown to from it. */
const NEAR = 14.5

/** The flight from a release now, a point every fortieth of a second, until it is low or `seconds` have gone. */
export function flight(from: Moving, world: Pick<World, "zones">, seconds = 1.6): { x: number; y: number }[] {
  let { x, y, vx, vy } = from
  const speed = hypot(vx, vy)
  const deg = (atan2(vy, vx) * 180) / Math.PI
  if (vx > 0 && speed >= SWEET_MIN_SPEED && deg >= SWEET_MIN_DEG && deg <= SWEET_MAX_DEG) {
    vx += (vx / speed) * SWEET_PUSH
    vy += (vy / speed) * SWEET_PUSH
  }
  const out: { x: number; y: number }[] = []
  for (let t = 0; t < seconds && y > 1; t += STEP) {
    let gravity = GRAVITY
    for (const z of world.zones) {
      const dx = (x - z.x) / z.rx
      const dy = (y - z.y) / z.ry
      if (z.kind === "moon" ? dx * dx + dy * dy < 1 : Math.abs(dx) < 1 && Math.abs(dy) < 1) {
        if (z.kind === "moon") gravity = GRAVITY * MOON_GRAVITY
        else if (vy < DRAFT_TOP) gravity = GRAVITY - DRAFT_LIFT
      }
    }
    vy -= gravity * STEP
    x += vx * STEP
    y += vy * STEP
    out.push({ x, y })
  }
  return out
}

/** How near the flight comes to the drop, in metres. */
export function missOf(path: readonly { readonly x: number; readonly y: number }[], drop: Pick<Drop, "x" | "y">): number {
  let best = Number.POSITIVE_INFINITY
  for (const p of path) best = Math.min(best, hypot(p.x - drop.x, p.y - drop.y))
  return best
}

/** The moon drop to fly for from the bloom at `bloom`: the first ahead that is not taken, if it is near enough. */
export function dropAhead(world: Pick<World, "drops">, bloom: number): Drop | null {
  let best: Drop | null = null
  for (const d of world.drops) if (!d.taken && !d.owned && d.x > bloom + 1 && d.x < bloom + NEAR && (!best || d.x < best.x)) best = d
  return best
}

export const HIT = DROP_REACH * 0.9

/** When to let go for the drop ahead. */
export type Moment = {
  /** World time (`Sim.t`): the sign to let go begins, and ends. */
  readonly from: number
  readonly to: number
  /** The very middle of the true moment: the ring touches the drop here. */
  readonly best: number
  /** The swing until then, a point every few hundredths of a second. */
  readonly swing: readonly { readonly x: number; readonly y: number; readonly t: number }[]
  /** The flight from there, up to the drop. */
  readonly path: readonly { readonly x: number; readonly y: number }[]
  readonly drop: number
}

/** A child lets go about this long after the sign. */
export const REACTION = 0.25
/** The sign is never shorter than this. */
export const SIGN = 0.36
/** The least of true moments worth a sign. */
const LEAST = 0.09
const LOOK = 2.2
/** How long a flight is tried for, to see that it has the drop. */
const TRY = Math.round(1.7 / DT)
/** Letting go is tried this often, in seconds. */
const EVERY = 0.04

/** Steps of thought taken before the frame may go on. */
export const STEPS_AT_ONCE = 2000

/** A flight in thought: the sim runs ahead, and is put back as it was whenever the frame goes on. */
class Thought {
  private spent = 0
  private readonly sim: Sim
  constructor(sim: Sim) {
    this.sim = sim
  }
  step(hold: boolean): void {
    this.spent += 1
    this.sim.step(hold)
  }
  /** Time for the frame to go on. */
  get tired(): boolean {
    return this.spent >= STEPS_AT_ONCE
  }
  /** Leave the sim to the child for a frame. `now`: as the child has it. Returns that, afterwards. */
  *rest(now: number[]): Generator<undefined, number[]> {
    const mine = this.sim.snapshot()
    this.sim.restore(now)
    this.sim.events.length = 0
    yield
    this.spent = 0
    const next = this.sim.snapshot()
    this.sim.restore(mine)
    return next
  }
}

/**
 * Swing on in thought, holding, and find when letting go flies to the drop.
 * The sign begins early enough that a child who answers it a quarter of a
 * second later answers it in time. `prove`: the flights are tried out, not
 * only summed. It rests between slices, and at every rest, and at the end, the
 * sim is as the child has it; it is good for as long as the child holds on.
 */
export function* looking(sim: Sim, least = LEAST, prove = true): Generator<undefined, Moment | null> {
  if (sim.mode !== "swing" || !sim.anchor) return null
  const drop = dropAhead(sim.world, sim.anchor.x)
  if (!drop) return null
  const near = Math.max(HIT, sim.call * 0.92)
  const kept = sim.snapshot()
  let now = kept
  const thought = new Thought(sim)
  const at = { x: drop.x, y: drop.y }
  const start = sim.t
  const stride = 3
  const swing: (Moving & { t: number })[] = []
  /** The windows of the swings ahead, first and last sample of each. */
  const windows: [number, number][] = []
  let open = false
  for (let i = 0; i < LOOK / DT; i++) {
    thought.step(true)
    // A puff gone, a snapdragon's throw, a bramble: no swing to let go of.
    if ((sim.mode as string) !== "swing") break
    if (i % stride !== 0) continue
    const p = { x: sim.x, y: sim.y, vx: sim.vx, vy: sim.vy, t: sim.t }
    swing.push(p)
    const good = p.vx > 0 && p.vy > (at.y < 7 ? -9 : -1) && missOf(flight(p, sim.world), at) < near
    if (good && open) (windows[windows.length - 1] as [number, number])[1] = swing.length - 1
    else if (good) windows.push([swing.length - 1, swing.length - 1])
    open = good
  }
  let found: Moment | null = null
  for (const [first, last] of windows) {
    let a = (swing[first] as Moving & { t: number }).t
    let b = (swing[last] as Moving & { t: number }).t
    if (prove) {
      // The sum is near the truth, not on it: hold until each time about it, let go, and see whether the drop is had.
      sim.restore(kept)
      const to = Math.min(b, a + 0.5) + 0.2
      let run: [number, number] | null = null
      let real: readonly [number, number] | null = null
      for (let time = Math.max(a - 0.12, start + DT); time <= to; time += EVERY) {
        while (sim.t < time && (sim.mode as string) === "swing") thought.step(true)
        const vine = (sim.mode as string) === "swing"
        const held = sim.snapshot()
        const { falls } = sim
        for (let i = 0; i < TRY && !drop.taken && sim.falls === falls && sim.x < drop.x + 6; i++) thought.step(false)
        const had = drop.taken
        sim.restore(held)
        if (had && run) run[1] = time
        else run = had ? [time, time] : null
        if (run && (!real || run[1] - run[0] > real[1] - real[0])) real = [run[0], run[1]]
        if (!vine) break
        if (thought.tired) now = yield* thought.rest(now)
      }
      if (!real) continue
      ;[a, b] = real
    }
    if (b - a + stride * DT < least) continue
    // The middle of it, or a quarter of a second in where it is long.
    const best = Math.min((a + b) / 2, a + REACTION)
    // Too soon to be answered, from where the child is by now (`Sim.snapshot`: the second number is the time).
    if (prove && best < (now[1] as number) + 0.2) continue
    // Long enough: the sign is the moment itself. Too short: it comes before, so that a child's answer falls in the middle.
    const from = Math.max(start, b - a >= SIGN ? a : Math.min(a, best - REACTION))
    const reached = swing.findIndex((p) => p.t >= best)
    const till = reached < 0 ? swing.length - 1 : reached
    const middle = swing[till] as Moving & { t: number }
    const path = flight(middle, sim.world, 1.6)
    let meet = 0
    for (let i = 1; i < path.length; i++) if (missOf([path[i] as Moving], at) < missOf([path[meet] as Moving], at)) meet = i
    found = { best, from, to: Math.max(b, from + SIGN), swing: swing.slice(0, till + 1), path: path.slice(0, meet + 1), drop: drop.index }
    break
  }
  sim.restore(now)
  sim.events.length = 0
  return found
}

/** The same, all at once. */
export function momentOf(sim: Sim, least = LEAST, prove = true): Moment | null {
  const look = looking(sim, least, prove)
  for (;;) {
    const next = look.next()
    if (next.done) return next.value
  }
}

export type Dot = { readonly x: number; readonly y: number; readonly part: "swing" | "flight" | "float" }

/** The whole way, in dots: the rest of the swing, the flight, and the last bit, which the drop comes by itself. */
export function wayOf(moment: Pick<Moment, "swing" | "path" | "best">, t: number, bobbin: Moving, world: Pick<World, "zones">, drop: { readonly x: number; readonly y: number }): Dot[] {
  const out: Dot[] = []
  let last: { x: number; y: number } = bobbin
  const put = (p: { readonly x: number; readonly y: number }, part: Dot["part"], every: number) => {
    if (hypot(p.x - last.x, p.y - last.y) < (out.length === 0 ? 0.4 : every)) return
    out.push({ x: p.x, y: p.y, part })
    last = p
  }
  let path = moment.path
  if (t < moment.best) for (const p of moment.swing) if (p.t > t) put(p, "swing", 0.8)
  if (t >= moment.best) {
    // Past the middle of the moment: from where Bobbin is.
    const now = flight(bobbin, world, 1.6)
    let meet = 0
    for (let i = 1; i < now.length; i++) if (missOf([now[i] as Moving], drop) < missOf([now[meet] as Moving], drop)) meet = i
    path = now.slice(0, meet + 1)
  }
  for (const p of path) put(p, "flight", 1.25)
  const end = last
  const gap = hypot(drop.x - end.x, drop.y - end.y)
  for (let k = 0.6; k < gap; k += 0.6) out.push({ x: end.x + ((drop.x - end.x) * k) / gap, y: end.y + ((drop.y - end.y) * k) / gap, part: "float" })
  const tail = out[out.length - 1]
  if (tail && hypot(tail.x - drop.x, tail.y - drop.y) > 0.4) out.push({ x: drop.x, y: drop.y, part: "float" })
  return out
}
