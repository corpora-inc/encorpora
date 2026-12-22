// Goals for one round, three at a time, each worth a star; and the log of a
// round they are judged from. The log is built from the model's events, so
// the game and the simulated players (tools/players.ts) judge them alike.

import { type ArenaId, ARENAS } from "./sim/arenas.ts"
import { type CastId, RIVALS } from "./sim/cast.ts"
import { int, type Stream } from "./sim/rng.ts"
import { type Critter, type Event, type Mode, placeOf, score, STAR, type State, standings, TICK_HZ } from "./sim/sim.ts"

/** What happened in a round that the goals and the career read. */
export class RoundLog {
  readonly child: number
  /** Bonks the child landed, by victim id. */
  readonly bonksOn: number[]
  readonly pinsOn: number[]
  readonly splashedOn: number[]
  /** Bonks the child took, by attacker id. */
  readonly bonkedBy: number[]
  /** The child bonked the leader while it carried this many or more. */
  toppled = 0
  /** The child's place at the half-way bell. */
  halfPlace = 0
  halfOf = 0
  /** Big gold jellies the child caught, and jellies grabbed in the last rush. */
  stars = 0
  rushGrabs = 0
  private half = -1

  constructor(state: State, child: number) {
    this.child = child
    const n = state.cs.length
    this.bonksOn = Array(n).fill(0)
    this.pinsOn = Array(n).fill(0)
    this.splashedOn = Array(n).fill(0)
    this.bonkedBy = Array(n).fill(0)
    this.half = Math.round((state.cfg.seconds * TICK_HZ) / 2)
  }

  /** Read one tick's events (after `step`). */
  add(state: State, events: readonly Event[]): void {
    for (const e of events) {
      if (e.t === "bonk" && e.k > 0) {
        if (e.a === this.child) {
          this.bonksOn[e.v] = (this.bonksOn[e.v] ?? 0) + 1
          if (e.pinned) this.pinsOn[e.v] = (this.pinsOn[e.v] ?? 0) + 1
          const top = standings(state)[0]
          const victim = state.cs[e.v] as Critter
          // Was it the leader just before the bonk?
          if (top && (top.id === e.v || score(victim) + e.k >= score(top)) && score(victim) + e.k >= 10) this.toppled += 1
        }
        if (e.v === this.child) this.bonkedBy[e.a] = (this.bonkedBy[e.a] ?? 0) + 1
      } else if (e.t === "grab" && e.c === this.child) {
        if (e.k === STAR) this.stars += 1
        if (state.rush) this.rushGrabs += 1
      } else if (e.t === "splash" && e.by === this.child) this.splashedOn[e.c] = (this.splashedOn[e.c] ?? 0) + 1
    }
    if (this.halfPlace === 0 && state.phase === "play" && state.left <= this.half) {
      this.halfPlace = placeOf(state, this.child)
      this.halfOf = state.cfg.mode === "buddies" || state.cfg.mode === "boss" ? 2 : state.cs.length
    }
  }
}

export type GoalKind = "carry" | "bonks" | "pins" | "golds" | "snatch" | "rival" | "topple" | "top3" | "win" | "splash" | "dry" | "lead" | "wob" | "star" | "rush"

export type Goal = { readonly kind: GoalKind; readonly n: number; readonly target?: CastId }

/** The words on a goal: short, plain, the number in them. */
export function goalText(g: Goal, arena: ArenaId): string {
  switch (g.kind) {
    case "carry":
      return `Carry ${g.n}`
    case "bonks":
      return `Bonk ${g.n} times`
    case "pins":
      return g.n === 1 ? "Pin a tower" : `Pin ${g.n} towers`
    case "golds":
      return g.n === 1 ? "Grab a gold jelly" : `Grab ${g.n} golds`
    case "snatch":
      return `Snatch ${g.n} jellies`
    case "rival":
      return `Bonk ${g.target ? RIVALS[g.target as Exclude<CastId, "you">].name : "a rival"}`
    case "topple":
      return "Topple the leader"
    case "top3":
      return "Finish top 3"
    case "win":
      return "Win the round"
    case "splash":
      return ARENAS[arena].edge === "cloud" ? "Bonk one off" : "Splash a rival"
    case "dry":
      return ARENAS[arena].edge === "cloud" ? "Stay on the clouds" : "Stay dry"
    case "lead":
      return `Lead ${g.n} seconds`
    case "wob":
      return g.n === 1 ? "Bonk Big Wob" : `Bonk Big Wob ${g.n} times`
    case "star":
      return "Catch the big gold"
    case "rush":
      return `Grab ${g.n} in the rush`
  }
}

export type GoalContext = {
  readonly mode: Mode
  readonly arena: ArenaId
  readonly critters: number
  /** Rivals against the child. */
  readonly against: readonly CastId[]
  /** 0 (new) to 4 (seasoned). */
  readonly tier: number
  /** The big gold jelly falls in this round. */
  readonly star?: boolean
}

const TIERS = {
  carry: [8, 14, 20, 28, 38],
  bonks: [2, 3, 4, 5, 6],
  snatch: [3, 6, 10, 16, 24],
  lead: [10, 15, 20, 30, 40],
  golds: [1, 1, 2, 3, 4],
  pins: [1, 1, 1, 1, 1],
  wob: [1, 1, 2, 2, 2],
  rush: [3, 4, 5, 6, 8],
} as const

/** Three goals for a round, of three different kinds, fit for its mode and arena. */
export function pickGoals(ctx: GoalContext, rng: Stream): Goal[] {
  const t = Math.max(0, Math.min(4, ctx.tier))
  const team = ctx.mode === "buddies" || ctx.mode === "boss"
  const wet = ARENAS[ctx.arena].edge !== "wall"
  const pool: Goal[] = [
    { kind: "carry", n: TIERS.carry[t] as number },
    { kind: "bonks", n: TIERS.bonks[t] as number },
    { kind: "snatch", n: TIERS.snatch[t] as number },
    { kind: "golds", n: TIERS.golds[t] as number },
  ]
  if (ARENAS[ctx.arena].edge === "wall" || ARENAS[ctx.arena].obstacles.length > 0) pool.push({ kind: "pins", n: TIERS.pins[t] as number })
  if (ctx.mode === "boss") pool.push({ kind: "wob", n: TIERS.wob[t] as number }, { kind: "wob", n: TIERS.wob[t] as number })
  else if (ctx.against.length > 0) {
    const target = ctx.against[int(rng, ctx.against.length)] as CastId
    pool.push({ kind: "rival", n: 1, target })
  }
  if (!team && ctx.mode !== "splash") pool.push({ kind: "topple", n: 1 }, { kind: "lead", n: TIERS.lead[t] as number })
  if (!team && ctx.critters >= 5) pool.push({ kind: "top3", n: 3 })
  if (t >= 2 && !team) pool.push({ kind: "win", n: 1 })
  if (ctx.mode !== "first" && ctx.mode !== "splash") pool.push({ kind: "rush", n: TIERS.rush[t] as number })
  if (ctx.star) pool.push({ kind: "star", n: 1 })
  if (wet) pool.push({ kind: "dry", n: 1 })
  // Knocking someone off takes trying: asked only where that is the game.
  if (wet && ctx.mode === "splash") pool.push({ kind: "splash", n: 1 })
  const out: Goal[] = []
  while (out.length < 3 && pool.length > 0) {
    const g = pool.splice(int(rng, pool.length), 1)[0] as Goal
    if (out.some((o) => o.kind === g.kind)) continue
    out.push(g)
  }
  return out
}

/** Whether the child met a goal, from the round's end state and its log. */
export function goalMet(g: Goal, state: State, log: RoundLog): boolean {
  const me = state.cs[log.child] as Critter
  const total = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
  switch (g.kind) {
    case "carry":
      return me.st.best >= g.n
    case "bonks":
      return me.st.bonks >= g.n
    case "pins":
      return me.st.pins >= g.n
    case "golds":
      return me.st.golds >= g.n
    case "snatch":
      return me.st.steals >= g.n
    case "rival":
      return state.cs.some((c, i) => c.cast === g.target && (log.bonksOn[i] ?? 0) > 0)
    case "topple":
      return log.toppled > 0
    case "top3":
      return placeOf(state, log.child) <= 3
    case "win":
      return placeOf(state, log.child) === 1
    case "splash":
      return total(log.splashedOn) >= g.n
    case "dry":
      return me.st.splashes === 0
    case "lead":
      return me.st.lead >= g.n * TICK_HZ
    case "star":
      return log.stars > 0
    case "rush":
      return log.rushGrabs >= g.n
    case "wob":
      return state.cs.some((c, i) => c.boss && (log.bonksOn[i] ?? 0) >= g.n)
  }
}
