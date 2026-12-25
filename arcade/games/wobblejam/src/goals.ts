// Goals for one round, three at a time, each worth a star; and the log of a
// round they are judged from. The log is built from the model's events, so
// the game and the simulated players (tools/players.ts) judge them alike.

import { type ArenaId, ARENAS } from "./sim/arenas.ts"
import { type CastId, RIVALS } from "./sim/cast.ts"
import { int, type Stream } from "./sim/rng.ts"
import { type Critter, type Event, type Mode, placeOf, STAR, type State, TICK_HZ } from "./sim/sim.ts"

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
          // Whoever had the tallest tower just before the bonk, however tall: that is all the words say.
          if (e.led) this.toppled += 1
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
      return `Finish top ${g.n}`
    case "win":
      return "Win the round"
    case "splash":
      return ARENAS[arena].edge === "cloud" ? "Bonk one off" : "Splash a rival"
    case "dry":
      return ARENAS[arena].edge === "cloud" ? "Stay on the clouds" : "Stay dry"
    case "lead":
      return "Hold the lead"
    case "wob":
      return g.n === 1 ? "Bonk Big Wob" : `Bonk Big Wob ${g.n} times`
    case "star":
      return "Catch the big gold"
    case "rush":
      return `Grab ${g.n} in the rush`
  }
}

/** The number a goal's picture carries, or null where the picture says it all. */
export function goalNumber(g: Goal): number | null {
  if (g.kind === "carry" || g.kind === "snatch" || g.kind === "rush" || g.kind === "lead") return g.n
  return (g.kind === "bonks" || g.kind === "pins" || g.kind === "golds" || g.kind === "wob") && g.n > 1 ? g.n : null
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

/**
 * What a seasoned child (the fifth tier) is asked for, by the way the round is
 * played: towers against Big Wob grow twice as tall, and in Splash Out half.
 * From forty rounds of each, played by the simulated middle child
 * (tools/players.ts): each is met in a half to four fifths of them.
 */
const ASKS = {
  scramble: { carry: 40, bonks: 7, snatch: 28, golds: 5, lead: 42, rush: 13, pins: 1, wob: 1 },
  buddies: { carry: 45, bonks: 5, snatch: 23, golds: 4, lead: 42, rush: 15, pins: 1, wob: 1 },
  boss: { carry: 70, bonks: 2, snatch: 52, golds: 5, lead: 42, rush: 23, pins: 1, wob: 1 },
  splash: { carry: 23, bonks: 9, snatch: 22, golds: 2, lead: 42, rush: 9, pins: 2, wob: 1 },
} as const
/** The least it is ever asked for, and how much of the full ask each tier is. */
const LEAST = { carry: 8, bonks: 2, snatch: 3, golds: 1, lead: 10, rush: 3, pins: 1, wob: 1 } as const
const SHARE = [0.18, 0.4, 0.6, 0.8, 1] as const

/** Three goals for a round, of three different kinds, fit for its mode and arena. */
export function pickGoals(ctx: GoalContext, rng: Stream): Goal[] {
  const t = Math.max(0, Math.min(4, ctx.tier))
  const team = ctx.mode === "buddies" || ctx.mode === "boss"
  const ask = (k: keyof typeof LEAST) => Math.max(LEAST[k], Math.round(ASKS[ctx.mode === "first" ? "scramble" : ctx.mode][k] * (SHARE[t] as number)))
  const wet = ARENAS[ctx.arena].edge !== "wall"
  // Against one gentle rival, whom a new child leads from the start, a pin, a snatch and a leader to
  // topple hardly come: eight simulated children met them 4, 32 and 3 times in some 120 each.
  const lesson = ctx.mode === "first"
  const pool: Goal[] = [
    { kind: "carry", n: ask("carry") },
    { kind: "bonks", n: ask("bonks") },
    ...(lesson ? [] : [{ kind: "snatch", n: ask("snatch") } as const]),
    { kind: "golds", n: ask("golds") },
  ]
  // With friends about, a pin is luck: it is asked for only where the child fights alone.
  if (!team && !lesson && (ARENAS[ctx.arena].edge === "wall" || ARENAS[ctx.arena].obstacles.length > 0)) pool.push({ kind: "pins", n: ask("pins") })
  // Against the giant, whom to bonk is the point.
  if (ctx.mode === "boss") pool.splice(1, 1)
  if (ctx.mode === "boss") pool.push({ kind: "wob", n: ask("wob") }, { kind: "wob", n: ask("wob") })
  else if (ctx.against.length > 0) {
    const target = ctx.against[int(rng, ctx.against.length)] as CastId
    pool.push({ kind: "rival", n: 1, target })
  }
  if (!team && ctx.mode !== "splash") pool.push(...(lesson ? [] : [{ kind: "topple", n: 1 } as const]), { kind: "lead", n: ask("lead") })
  if (!team && ctx.critters >= 5) pool.push({ kind: "top3", n: t >= 3 ? 2 : 3 })
  if (t >= 2 && !team) pool.push({ kind: "win", n: 1 })
  if (ctx.mode !== "first" && ctx.mode !== "splash") pool.push({ kind: "rush", n: ask("rush") })
  if (ctx.star) pool.push({ kind: "star", n: 1 })
  // Staying dry is a feat in Splash Out, and in the first rounds on the ice; later it asks nothing.
  if (wet && (ctx.mode === "splash" || t <= 1)) pool.push({ kind: "dry", n: 1 })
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
      return placeOf(state, log.child) <= g.n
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

/** The number as it stands in play: how long the lead is still to be held counts down; every other stays. */
export function goalLeft(g: Goal, state: State, log: RoundLog): number | null {
  if (g.kind !== "lead") return goalNumber(g)
  return Math.max(0, Math.ceil(g.n - (state.cs[log.child] as Critter).st.lead / TICK_HZ))
}

/** How far along a goal is, 0 to 1, for the ring round its picture. What only the bell can say stays empty till then. */
export function goalProgress(g: Goal, state: State, log: RoundLog): number {
  const me = state.cs[log.child] as Critter
  const done = state.phase === "done"
  const share = (n: number) => Math.max(0, Math.min(1, n / Math.max(1, g.n)))
  switch (g.kind) {
    case "carry":
      return share(me.st.best)
    case "bonks":
      return share(me.st.bonks)
    case "pins":
      return share(me.st.pins)
    case "golds":
      return share(me.st.golds)
    case "snatch":
      return share(me.st.steals)
    case "rush":
      return share(log.rushGrabs)
    case "lead":
      return share(me.st.lead / TICK_HZ)
    case "wob":
      return share(state.cs.reduce((n, c, i) => (c.boss ? n + (log.bonksOn[i] ?? 0) : n), 0))
    case "top3":
    case "win":
    case "dry":
      return done && goalMet(g, state, log) ? 1 : 0
    default:
      return goalMet(g, state, log) ? 1 : 0
  }
}
