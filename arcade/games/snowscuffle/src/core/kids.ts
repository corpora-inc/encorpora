// Children, simulated: they press, aim and duck through the same calls a hand
// makes. For the tests, the career, and the game playing itself.

import { Rng } from "../../../../parts/rng/index.ts"
import { armed, bodyOf, CHILD_X, DT, GIVE, HAND, lob, type Rival, type Scuffle, SPOTS, there, type V, YARD_W } from "./sim.ts"

export type Kid = {
  /** Seconds from seeing to doing, about. */
  readonly slow: number
  /** How far an aim is off, in yards of ours. */
  readonly off: number
  /** Of the balls that come, the share it ducks from. */
  readonly ducks: number
  /** Pulls to aim; taps, as a finger or as a mouse that lies dead still; or keys, a stand at a time. */
  readonly by: "pull" | "tap" | "mouse" | "keys"
  /** Sees that somebody has gone again, and keeps the snow. */
  readonly waits: boolean
  /** How often it packs a bigger ball. */
  readonly packs: number
  /** The same throw at the same place, every time. Else each goes its own way through the air. */
  readonly habit: boolean
  /** Throws at anybody in view, laughing under snow or not. */
  readonly any?: boolean
}
export const KIDS = {
  /** Five years old: taps at whoever it sees, and forgets to duck. */
  tapper: { slow: 1.1, off: 4, ducks: 0.08, by: "tap", waits: false, packs: 0, habit: false },
  careless: { slow: 1.1, off: 7.5, ducks: 0.2, by: "pull", waits: false, packs: 0.2, habit: false },
  middling: { slow: 0.8, off: 5, ducks: 0.5, by: "pull", waits: false, packs: 0.3, habit: false },
  careful: { slow: 0.55, off: 2.4, ducks: 0.85, by: "pull", waits: true, packs: 0.5, habit: false },
  /** Has found the pull that hits, and does it again. */
  steady: { slow: 0.9, off: 0.6, ducks: 0.4, by: "pull", waits: true, packs: 0, habit: true },
  /** The same, by a hand that shakes. */
  shaky: { slow: 0.9, off: 5, ducks: 0.4, by: "pull", waits: true, packs: 0, habit: true },
  /** Left and right to somebody, then Space. */
  keys: { slow: 0.9, off: 0, ducks: 0.4, by: "keys", waits: true, packs: 0, habit: true },
  /** Puts the mouse on somebody, and clicks when they are there. */
  mouse: { slow: 0.9, off: 0, ducks: 0.4, by: "mouse", waits: true, packs: 0, habit: true },
} as const satisfies Record<string, Kid>
/** More, for the tests: what ducking is worth, and what a loose arm meets. */
export const OTHERS = {
  /** The careful one, who never ducks; and who ducks from every ball. */
  stands: { ...KIDS.careful, ducks: 0 },
  ducks: { ...KIDS.careful, ducks: 1 },
  /** Slow and wide, and never thinks of the wall. */
  wild: { slow: 1.5, off: 10, ducks: 0, by: "pull", waits: false, packs: 0.2, habit: false },
  /** A tap a second at anybody who can be seen. */
  viewer: { slow: 0.75, off: 4, ducks: 0.2, by: "tap", waits: false, packs: 0, habit: false, any: true },
} as const satisfies Record<string, Kid>
export type KidId = keyof typeof KIDS

/** What the arrow keys go to: a throw at each stand over there, as high as somebody stands. */
export const standAim = (i: number, wind: number): V => lob(HAND, { x: (SPOTS[i] as V).x, y: (SPOTS[i] as V).y + 11.5 }, 1.2, wind)

export class Player {
  private readonly kid: Kid
  private readonly rng: Rng
  private wait = 0.8
  private hold = 0
  private aim: V | null = null
  private who: Rival | null = null
  /** The stand the keys are set to. */
  private at = 0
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
          this.aim = this.who = null
          this.wait = 0.5
        } else this.duckIn = 0.02
      }
    }
    if (this.aim) {
      this.hold -= DT
      if (this.hold > 0) return this.aim
      // Gone while the arm was back: a child who sees it lets the snow stay in the mittens.
      if (kid.waits && this.who && !there(this.who)) s.drop()
      else s.hurl(s.bend(this.aim, kid.by === "keys" ? GIVE.keys : GIVE.pull))
      this.aim = this.who = null
      this.wait = 0.25
      return null
    }
    this.wait -= DT
    if (this.wait > 0 || s.ducking || s.over || s.pile < 1) return null
    // First it sees somebody; then, a moment later, the hand goes.
    if (!this.who) {
      const up = s.rivals.filter((r) => r.up > 0.5 && (there(r) || (kid.any === true && r.doing === "snowy")))
      if (up.length === 0) return null
      this.who = rng.pick(up)
      this.wait = kid.slow * rng.range(0.5, 1.3)
      if (kid.by === "keys") {
        this.wait += 0.2 * Math.abs(this.who.spot - this.at)
        this.at = this.who.spot
      }
      return null
    }
    const { who } = this
    // Gone again: a careful one waits for the next.
    if (kid.any ? who.up < 0.5 : !there(who) && kid.waits) {
      this.who = null
      return null
    }
    const body = bodyOf(who)
    const e = () => (rng.next() + rng.next() - 1) * kid.off * (s.setup.dark ? 1.3 : 1)
    const to = { x: body.x + e(), y: body.y + e() }
    s.pack()
    if (kid.by === "tap" || kid.by === "mouse") {
      s.toss(to)
      this.who = null
      this.wait = 0.25
      return null
    }
    this.aim = kid.by === "keys" ? standAim(who.spot, s.wind) : lob(HAND, to, kid.habit ? 1.2 : rng.range(1, 1.35), s.wind)
    this.hold = rng.chance(kid.packs) ? 0.95 : kid.by === "keys" ? 0.12 : 0.5
    return this.aim
  }
}

/**
 * Hands that do not look. `in turn`: a tap at each stand over there, one after
 * the other; `turn and duck`: every third beat behind the wall; `arms`: in
 * turn, and down whenever an arm goes back; `big at arms`: the same, with big
 * balls at the middle wall and nowhere else.
 */
export const MINDLESS = ["taps", "pulls", "one key", "two throws", "one place", "in turn", "turn and duck", "arms", "big ones", "big at arms"] as const
export type MindlessId = (typeof MINDLESS)[number]
/** Seconds from one press to the next: as fast as a hand goes, and at an easy pace. */
export const BEATS = [0.36, 0.9, 1.15, 1.5, 2.2] as const
export class Mindless {
  private readonly rng: Rng
  private readonly how: MindlessId
  private readonly beat: number
  private t = 0
  private n = 0
  constructor(how: MindlessId, seed: number, beat: number = BEATS[0]) {
    this.how = how
    this.beat = beat
    this.rng = new Rng(seed)
  }
  update(s: Scuffle): null {
    const { rng, how } = this
    const atArms = how === "arms" || how === "big at arms"
    if (atArms && !s.ducking && s.rivals.some((r) => armed(r) && r.whole - r.left > 0.4)) s.duck()
    this.t -= DT
    if (this.t > 0 || (atArms && s.ducking)) return null
    this.t = this.beat
    this.n += 1
    if (how === "turn and duck" ? this.n % 3 === 0 : (how === "taps" || how === "pulls") && rng.chance(0.15)) {
      s.duck()
      return null
    }
    const stand = (i: number) => ({ x: (SPOTS[i % 3] as V).x + rng.range(-4, 4), y: (SPOTS[i % 3] as V).y + 12 + rng.range(-4, 4) })
    if (how === "big ones" || how === "big at arms") {
      if (s.packing && s.packed < 1.15) {
        this.t = 0
        return null
      }
      if (s.packing && how === "big ones") s.toss(stand(this.n))
      // Space, held.
      else if (s.packing) s.hurl(s.bend(standAim(1, s.wind), GIVE.keys))
      s.pack()
      return null
    }
    s.pack()
    if (how === "taps") s.toss({ x: rng.range(25, YARD_W), y: rng.range(0, 60) })
    else if (how === "in turn" || how === "turn and duck" || how === "arms") s.toss(stand(this.n))
    // The mouse lies where somebody stood, and is clicked.
    else if (how === "one place") s.toss({ x: SPOTS[s.setup.rivals[0]?.spot ?? 0].x, y: SPOTS[s.setup.rivals[0]?.spot ?? 0].y + 12 })
    else if (how === "pulls") s.hurl(s.bend({ x: rng.range(6, 90), y: rng.range(-20, 80) }))
    // Two lobs in turn, at the lawn and at the first bank, whoever is there.
    else if (how === "two throws") s.hurl(standAim(this.n % 2, 0))
    else s.hurl(s.bend(standAim(s.setup.rivals[0]?.spot ?? 0, s.wind), GIVE.keys))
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
