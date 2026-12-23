// Children, simulated: they press, aim and duck through the same calls a hand
// makes. For the tests, the career, and the game playing itself.

import { Rng } from "../../../../parts/rng/index.ts"
import { bodyOf, CHILD_X, DT, HAND, lob, type Rival, type Scuffle, SPOTS, type V, YARD_W } from "./sim.ts"

export type Kid = {
  /** Seconds from seeing to doing, about. */
  readonly slow: number
  /** How far an aim is off, in yards of ours. */
  readonly off: number
  /** Of the balls that come, the share it ducks from. */
  readonly ducks: number
  /** Drags to aim; else only taps. */
  readonly aims: boolean
  /** Waits for somebody to be up. */
  readonly waits: boolean
  /** How long it packs, now and then. */
  readonly packs: number
}
export const KIDS = {
  /** Five years old: taps at whoever it sees, and forgets to duck. */
  tapper: { slow: 1.1, off: 4, ducks: 0.08, aims: false, waits: false, packs: 0 },
  careless: { slow: 1.1, off: 7.5, ducks: 0.2, aims: true, waits: false, packs: 0.2 },
  middling: { slow: 0.8, off: 5, ducks: 0.5, aims: true, waits: false, packs: 0.3 },
  careful: { slow: 0.55, off: 2.4, ducks: 0.85, aims: true, waits: true, packs: 0.5 },
} as const satisfies Record<string, Kid>
export type KidId = keyof typeof KIDS

export class Player {
  private readonly kid: Kid
  private readonly rng: Rng
  private wait = 0.8
  private hold = 0
  private aim: V | null = null
  private who: Rival | null = null
  private readonly seen = new Set<number>()
  private duckIn = -1
  constructor(kid: Kid, seed: number) {
    this.kid = kid
    this.rng = new Rng(seed)
  }
  /** Before every step. What it is aiming, for the screen. */
  update(s: Scuffle): V | null {
    const { kid, rng } = this
    for (const b of s.balls)
      if (!b.mine && !this.seen.has(b.id) && b.t > 0.25) {
        this.seen.add(b.id)
        if (rng.chance(kid.ducks)) this.duckIn = rng.range(0.15, 0.45)
      }
    if (this.duckIn >= 0) {
      this.duckIn -= DT
      const near = s.balls.some((b) => !b.mine && b.x - CHILD_X < 26)
      if (this.duckIn < 0) {
        if (near) {
          s.duck(1)
          this.aim = null
          this.wait = 0.5
        } else this.duckIn = 0.02
      }
    }
    if (this.aim) {
      this.hold -= DT
      if (this.hold <= 0) {
        if (kid.aims) s.hurl(s.bend(this.aim))
        this.aim = null
        this.wait = 0.25
        return null
      }
      return this.aim
    }
    this.wait -= DT
    if (this.wait > 0 || s.ducking || s.over || s.pile < 1) return null
    // First it sees somebody; then, a moment later, the hand goes.
    if (!this.who) {
      const up = s.rivals.filter((r) => r.up > 0.5 && r.doing !== "snowy")
      if (up.length === 0) return null
      this.who = rng.pick(up)
      this.wait = kid.slow * rng.range(0.5, 1.3)
      return null
    }
    const who = this.who
    this.who = null
    // Gone again: a careful one waits for the next.
    if (who.up < 0.5 && kid.waits) return null
    const body = bodyOf(who)
    const e = () => (rng.next() + rng.next() - 1) * kid.off * (s.setup.dark ? 1.3 : 1)
    const to = { x: body.x + e(), y: body.y + e() }
    s.pack()
    if (!kid.aims) {
      s.toss(to)
      this.wait = 0.25
      return null
    }
    this.aim = lob(HAND, to, rng.range(1, 1.35), s.wind)
    this.hold = rng.chance(kid.packs) ? 0.95 : 0.5
    return this.aim
  }
}

/** Hands that do not think, as fast as they go. `mash`: every stand over there in turn, and the wall now and then. */
export const MINDLESS = ["taps", "pulls", "one key", "two throws", "one place", "mash", "big ones"] as const
export type MindlessId = (typeof MINDLESS)[number]
export class Mindless {
  private readonly rng: Rng
  private readonly how: MindlessId
  private t = 0
  private n = 0
  constructor(how: MindlessId, seed: number) {
    this.how = how
    this.rng = new Rng(seed)
  }
  update(s: Scuffle): null {
    this.t -= DT
    if (this.t > 0) return null
    this.t = 0.36
    const { rng } = this
    this.n += 1
    if (this.how === "mash" ? this.n % 4 === 0 : (this.how === "taps" || this.how === "pulls") && rng.chance(0.15)) {
      s.duck()
      return null
    }
    const stand = (i: number) => ({ x: (SPOTS[i % 3] as V).x + rng.range(-4, 4), y: (SPOTS[i % 3] as V).y + 12 + rng.range(-4, 4) })
    if (this.how === "big ones") {
      if (s.packing && s.packed < 1.15) return null
      if (s.packing) s.toss(stand(this.n))
      s.pack()
      return null
    }
    s.pack()
    if (this.how === "taps") s.toss({ x: rng.range(25, YARD_W), y: rng.range(0, 60) })
    else if (this.how === "mash") s.toss(stand(this.n))
    // The mouse lies where somebody stood, and is clicked.
    else if (this.how === "one place") s.toss({ x: SPOTS[s.setup.rivals[0]?.spot ?? 0].x, y: SPOTS[s.setup.rivals[0]?.spot ?? 0].y + 12 })
    else if (this.how === "pulls") s.hurl(s.bend({ x: rng.range(6, 90), y: rng.range(-20, 80) }))
    // Two lobs in turn, at the lawn and at the first bank, whoever is there.
    else if (this.how === "two throws") s.hurl(this.n % 2 ? lob(HAND, { x: 75, y: 21 }, 1.2, 0) : lob(HAND, { x: 58, y: 12 }, 1.2, 0))
    else s.hurl({ x: 45, y: 36 })
    return null
  }
}

export function playOut(s: Scuffle, who: { update(s: Scuffle): unknown }, each?: (s: Scuffle) => void): Scuffle {
  while (s.over === null) {
    who.update(s)
    s.step()
    each?.(s)
  }
  return s
}
