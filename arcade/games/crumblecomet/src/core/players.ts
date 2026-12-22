// Children, simulated: where the hand goes. They see the comet a little late,
// guess where it will land, miss by some, and now and then look away.

import { Rng } from "../../../../parts/rng/index.ts"
import { type Block, CLOUD_Y, HZ, R, Round, type RoundSpec, W, WIDEST } from "./round.ts"

export type Child = {
  /** Seconds behind. */
  readonly late: number
  /** How far off the hand settles, in units of the sky. */
  readonly wander: number
  /** The chance, each second, of looking away for a moment. */
  readonly away: number
  /** Of the way to where it will land, how much is foreseen. */
  readonly sees: number
  /** How often it means to send the comet at a block, and does. */
  readonly aims: number
  /** Quickest the hand goes, units a second. */
  readonly quick: number
}
export const CHILDREN = {
  careless: { late: 0.3, wander: 9.5, away: 0.17, sees: 0.35, aims: 0, quick: 95 },
  middling: { late: 0.2, wander: 6, away: 0.06, sees: 0.65, aims: 0.4, quick: 130 },
  careful: { late: 0.13, wander: 3.6, away: 0.012, sees: 0.92, aims: 0.85, quick: 180 },
} as const satisfies Record<string, Child>

export interface Hand {
  update(round: Round, dt: number): void
}
export class Follower implements Hand {
  private readonly child: Child
  private readonly rng: Rng
  private readonly seen: { x: number; y: number; vx: number; vy: number }[] = []
  private off = 0
  private away = 0
  private at = W / 2
  private rally = -1
  private wait = 0.7
  private goal: Block | null = null
  constructor(child: Child, seed: number) {
    this.child = child
    this.rng = new Rng(seed)
  }
  update(round: Round, dt: number): void {
    const { child, rng } = this
    if (round.riding) {
      this.wait -= dt
      if (this.wait <= 0) {
        round.throw()
        this.wait = 0.4 + rng.next()
      }
    }
    // The one that lands first.
    const c = round.comets.filter((o) => o.how === "fly").sort((a, b) => b.y * Math.sign(b.vy) - a.y * Math.sign(a.vy))[0]
    if (!c) return
    this.seen.push({ x: c.x, y: c.y, vx: c.vx, vy: c.vy })
    while (this.seen.length > Math.max(1, child.late / dt)) this.seen.shift()
    const s = this.seen[0] as (typeof this.seen)[number]
    if (this.rally !== Math.sign(s.vy)) {
      this.rally = Math.sign(s.vy)
      this.off = rng.normal() * child.wander * 0.62
      this.goal = s.vy > 0 && rng.chance(child.aims) ? rng.pick(round.blocks.filter((b) => b.alive)) : null
    }
    this.away -= dt
    if (this.away < -0.5 && rng.chance(child.away * dt)) this.away = 0.9 + rng.next() * 0.8
    if (this.away > 0) return
    let land = s.x
    if (s.vy > 0) {
      let x = s.x + (s.vx * (CLOUD_Y - R - s.y)) / s.vy
      const span = W - 2 * R
      x = (((x - R) % (2 * span)) + 2 * span) % (2 * span)
      land = R + (x > span ? 2 * span - x : x)
    }
    const to = s.x + (land - s.x) * (s.vy > 0 ? child.sees : 0) + this.off - (this.goal ? Math.max(-0.7, Math.min(0.7, Math.atan2(this.goal.x + this.goal.w / 2 - land, CLOUD_Y - this.goal.y) / WIDEST)) * round.half : 0)
    const most = child.quick * dt
    this.at += Math.max(-most, Math.min(most, to - this.at))
    round.steer(this.at)
  }
}
/** Nobody there. */
export const STILL: Hand = { update: () => {} }
/** To and fro, tapping, with no look at the sky. */
export class Sweeper implements Hand {
  private t = 0
  update(round: Round, dt: number): void {
    this.t += dt
    round.steer(W / 2 + Math.sin(this.t * 1.7) * W * 0.42)
    round.throw()
  }
}

/** Play it to its end, or for `most` seconds. */
export function playOut(spec: RoundSpec, hand: Hand, most = 600, watch?: (round: Round) => void): Round {
  const round = new Round(spec)
  while (!round.over && round.time < most) {
    // A hand is as quick as a screen: sixty times a second.
    hand.update(round, 2 / HZ)
    round.step()
    if (!round.over) round.step()
    watch?.(round)
    round.told.length = 0
  }
  return round
}
