// Children, simulated: where the hand goes. They see the comet a little late,
// guess where it will land, miss by some, and now and then look away.

import { Rng } from "../../../../parts/rng/index.ts"
import { type Block, CLOUD_Y, HZ, type Loose, R, Round, type RoundSpec, W, WIDEST } from "./round.ts"

export type Child = {
  /** Seconds behind. */
  readonly late: number
  /** How far off the hand settles, in units of the sky. */
  readonly wander: number
  /** The chance, each second, of looking away for a moment. */
  readonly away: number
  /** Of the way to where it will land, how much is foreseen. */
  readonly sees: number
  /** How often it means to send the comet at what the baker wishes for, and does. */
  readonly aims: number
  /** How often it goes for a piece that is falling, when there is time to be back for the comet. */
  readonly chases: number
  /** Quickest the hand goes, units a second. */
  readonly quick: number
}
export const CHILDREN = {
  careless: { late: 0.3, wander: 9.5, away: 0.17, sees: 0.35, aims: 0, chases: 0.4, quick: 95 },
  middling: { late: 0.2, wander: 6, away: 0.06, sees: 0.65, aims: 0.4, chases: 0.7, quick: 130 },
  careful: { late: 0.13, wander: 3.6, away: 0.012, sees: 0.92, aims: 0.85, chases: 0.95, quick: 180 },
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
  /** Pieces it has seen, and whether it goes for each. */
  private readonly pieces = new Map<Loose, boolean>()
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
    this.away -= dt
    if (this.away < -0.5 && rng.chance(child.away * dt)) this.away = 0.9 + rng.next() * 0.8
    const piece = this.away > 0 ? null : this.falling(round)
    if (piece && (!c || c.vy < 0)) {
      this.go(round, piece.x + this.off * 0.6, dt)
      return
    }
    if (!c) return
    this.seen.push({ x: c.x, y: c.y, vx: c.vx, vy: c.vy })
    while (this.seen.length > Math.max(1, child.late / dt)) this.seen.shift()
    const s = this.seen[0] as (typeof this.seen)[number]
    if (this.rally !== Math.sign(s.vy)) {
      this.rally = Math.sign(s.vy)
      this.off = rng.normal() * child.wander * 0.62
      this.goal = s.vy > 0 && rng.chance(child.aims) ? this.aim(round, s.x) : null
    }
    if (this.away > 0) return
    let land = s.x
    if (s.vy > 0) {
      let x = s.x + (s.vx * (CLOUD_Y - R - s.y)) / s.vy
      const span = W - 2 * R
      x = (((x - R) % (2 * span)) + 2 * span) % (2 * span)
      land = R + (x > span ? 2 * span - x : x)
    }
    // A piece first, if it lands first and there is time after it.
    if (piece && s.vy > 0) {
      const lands = (CLOUD_Y - R - s.y) / s.vy
      if (drops(piece) + Math.abs(piece.x - land) / child.quick < lands) {
        this.go(round, piece.x + this.off * 0.6, dt)
        return
      }
    }
    const to = s.x + (land - s.x) * (s.vy > 0 ? child.sees : 0) + this.off - (this.goal ? Math.max(-0.7, Math.min(0.7, Math.atan2(this.goal.x + this.goal.w / 2 - land, CLOUD_Y - this.goal.y) / WIDEST)) * round.half : 0)
    this.go(round, to, dt)
  }
  private go(round: Round, to: number, dt: number): void {
    const most = this.child.quick * dt
    this.at += Math.max(-most, Math.min(most, to - this.at))
    round.steer(this.at)
  }
  /** What the baker wishes for; else the nearest block in the open. */
  private aim(round: Round, x: number): Block | null {
    const far = (b: Block) => Math.abs(b.x + b.w / 2 - x)
    const open = (b: Block) => !round.blocks.some((o) => o.alive && o !== b && o.y > b.y && Math.abs(o.x - b.x) < 6)
    const list = round.wish.length > 0 ? [...round.wish] : round.blocks.filter((b) => b.alive && b.kind !== "T" && open(b))
    return list.sort((a, b) => far(a) - far(b))[0] ?? null
  }
  /** The next piece to land that this child goes for. */
  private falling(round: Round): Loose | null {
    for (const l of round.loose) if (!this.pieces.has(l)) this.pieces.set(l, this.rng.chance(this.child.chases))
    return round.loose.filter((l) => this.pieces.get(l) && Math.abs(l.x - round.cloud) - round.half < this.child.quick * drops(l)).sort((a, b) => drops(a) - drops(b))[0] ?? null
  }
}
/** Seconds until a piece is at the hat. */
const drops = (l: Loose): number => Math.max(0, CLOUD_Y - l.y) / Math.max(38, l.vy)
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
