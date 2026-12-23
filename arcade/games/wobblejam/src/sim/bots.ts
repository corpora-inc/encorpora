// The rivals' minds. A bot is an input source like any other (match.ts): it
// reads the round's state and moves a stick and a button, nothing more. It
// cannot touch the state, see the future or move faster than its body.
//
// What makes them fun to play against:
//   * Each one wants different things (cast.ts): Gobbo grabs, Fizz runs and
//     steals spills, Bonko charges whoever bumped him, Zigzag comes round the
//     side to pin you on a wall, Gloop shoves, Snoot shadows the leader,
//     Clank bonks back.
//   * Intent shows. A bonk is wound up before it lands, and bots wind up
//     longer than a child needs to: the crouch and the arrow on the floor are
//     the tell. A bot that picks a target turns its eyes to it (`intent`).
//   * They make mistakes: they react late, aim a little off, misjudge a
//     dash, dawdle, and (the young ones) run off the ice.
//   * They hold grudges: bonk Bonko and he comes for you.
//   * The quiet help (`assist`, 0 to 1, from career.ts): with more of it they
//     react later to the child, aim worse at the child, wind up longer
//     against the child, chase the child less and pick jellies less well. No
//     bot hunts the child in a round's first 20 seconds, or while the child
//     has almost nothing to lose (in Splash Out there is always a heart to
//     lose). The help is for a child who tries the bonk: after forty seconds
//     without one landed, the rivals come for its tower. Their bodies never
//     change.

import { type Arena, edgeDistance, edgeNormal, spoonDistance } from "./arenas.ts"
import { type Personality, RIVALS, type CastId } from "./cast.ts"
import type { InputSource } from "./match.ts"
import { range, rand, type Stream } from "./rng.ts"
import {
  AGAIN_COOL,
  AGAIN_WINDOW,
  arenaOf,
  CHARGE_FULL,
  type Critter,
  IDLE,
  type Input,
  inPlay,
  massOf,
  type Piece,
  score,
  solidBehind,
  spillCount,
  type State,
  standings,
  TICK_HZ,
  windy,
  worth,
} from "./sim.ts"

/** How well a mind plays: separate from what it wants. */
export type Skill = {
  /** Ticks between fresh looks at the arena. */
  readonly think: number
  /** Ticks to notice a charge coming. */
  readonly react: number
  /** Aim error, radians either way. */
  readonly aim: number
  /** How much its steering wanders. */
  readonly jitter: number
  /** 0: walks off edges; 1: never. */
  readonly edgeCare: number
  /** Lines towers up against walls before a bonk. */
  readonly walls: boolean
  /** Extra ticks of wind-up beyond its nature. */
  readonly tell: number
  /** Plays the last seconds well: guards a lead, goes for the leader when behind. 0 to 1. */
  readonly clutch?: number
}

/** A rival's skill at its rank: 1 when first met, 3 at its smartest. */
export function rivalSkill(level: number): Skill {
  if (level >= 3) return { think: 9, react: 9, aim: 0.1, jitter: 0.12, edgeCare: 1, walls: true, tell: 4, clutch: 0.5 }
  if (level === 2) return { think: 14, react: 14, aim: 0.2, jitter: 0.22, edgeCare: 0.85, walls: true, tell: 9, clutch: 0.2 }
  return { think: 20, react: 21, aim: 0.32, jitter: 0.35, edgeCare: 0.6, walls: false, tell: 14, clutch: 0 }
}

type Goal =
  | { kind: "roam"; x: number; y: number }
  | { kind: "grab"; piece: number }
  | { kind: "hunt"; target: number; charge: number }
  | { kind: "flee"; from: number }
  | { kind: "guard"; friend: number }

export type BotMemory = {
  rng: Stream
  goal: Goal
  think: number
  grudge: number[]
  hits: number
  /** A threat seen, and the ticks before it is acted on. */
  seen: number
  seenIn: number
  aimErr: number
  wander: number
  /** Ticks on the current target (the "!" shows when it is fresh). */
  locked: number
  /** This dash will be a fumble: released early or off line. */
  fumble: boolean
  /** Stomp plan, for Big Wob. */
  stomping: boolean
  /** Ticks of being content to collect after a dash. */
  rest: number
  /** Bonks landed, to see a new one. */
  bonks: number
  /** A trick under way: ticks left of it, and its heading (Fizz's hop, Gobbo's slurp). */
  trick: number
  tx: number
  ty: number
  /** Zigzag means to bank this dash off a wall. */
  bank: boolean
}

export type BotOptions = {
  readonly mind: Personality
  readonly skill: Skill
  readonly seed: number
  /** The child's critter, or -1 (the title's attract round). */
  readonly child: number
  /** The quiet help for the child, 0 to 1. */
  readonly assist: number
  /** The first round's rival: never starts it, and winds up for ages. */
  readonly gentle?: boolean
  /** How far it pushes the stick, 0 to 1 (a young child's pilot pushes less). */
  readonly pace?: number
  /** How readily it uses its trick, 0 to 1 (rank 3: always). 0 or absent: it has none. */
  readonly trick?: number
}

export type Intent = { readonly target: number; readonly kind: Goal["kind"]; readonly fresh: boolean }

/** Till this tick of play a child who has landed no bonk is let off like any other. */
const UNFOUGHT = 40 * TICK_HZ
/** No bot hunts the child before this tick of play. */
export const SAFE_START = 20 * TICK_HZ

export class Bot implements InputSource {
  readonly options: BotOptions
  memory: BotMemory

  constructor(options: BotOptions, memory?: BotMemory) {
    this.options = options
    this.memory = memory ?? {
      rng: { s: options.seed | 0 },
      goal: { kind: "roam", x: 0, y: 0 },
      think: 0,
      grudge: [],
      hits: 0,
      seen: -1,
      seenIn: 0,
      aimErr: 0,
      wander: 0,
      locked: 0,
      fumble: false,
      stomping: false,
      rest: 0,
      bonks: 0,
      trick: 0,
      tx: 0,
      ty: 0,
      bank: false,
    }
    this.memory.trick ??= 0
    this.memory.tx ??= 0
    this.memory.ty ??= 0
    this.memory.bank ??= false
  }

  static forRival(cast: CastId, level: number, seed: number, child: number, assist: number, gentle = false, trick = false): Bot {
    const rival = RIVALS[cast as Exclude<CastId, "you">]
    if (!rival) throw new Error(`no rival called ${cast}`)
    // The first round's rival ambles: the child should win it, and learn.
    return new Bot({ mind: rival.mind, skill: rivalSkill(level), seed, child, assist, gentle, ...(gentle ? { pace: 0.55 } : {}), ...(trick ? { trick: trickUse(level) } : {}) })
  }

  save(): unknown {
    return this.memory
  }

  intent(): Intent {
    const g = this.memory.goal
    const target = g.kind === "hunt" ? g.target : g.kind === "flee" ? g.from : g.kind === "guard" ? g.friend : -1
    return { target, kind: g.kind, fresh: g.kind === "hunt" && this.memory.locked < 40 }
  }

  next(state: Readonly<State>, id: number): Input {
    const me = state.cs[id] as Critter
    const m = this.memory
    const o = this.options
    if (!inPlay(me) || state.phase !== "play") {
      // Face the middle while waiting.
      return state.phase === "count" ? { x: -me.x * 0.01, y: -me.y * 0.01, charge: false } : IDLE
    }
    const arena = arenaOf(state as State)
    const played = state.cfg.seconds * TICK_HZ - state.left

    // Grudges: a bonk taken is remembered, and fades.
    while (m.grudge.length < state.cs.length) m.grudge.push(0)
    if (me.st.hits > m.hits) {
      m.hits = me.st.hits
      if (me.hitBy >= 0) {
        m.grudge[me.hitBy] = (m.grudge[me.hitBy] ?? 0) + o.mind.grudge * 2
        m.think = Math.min(m.think, 6)
      }
    }
    // A bonk landed on the one it had a grudge against: even now.
    if (me.st.bonks > m.bonks) {
      m.bonks = me.st.bonks
      const again = me.trick && me.cast === "bonko" && me.tt > AGAIN_COOL - 10 && m.goal.kind === "hunt" && rand(m.rng) < (o.trick ?? 0)
      if (again && m.goal.kind === "hunt") {
        // Bonko's trick: straight back in for a second bonk.
        m.goal = { kind: "hunt", target: m.goal.target, charge: 10 }
        m.rest = 0
        m.locked = 0
        m.think = AGAIN_WINDOW
      } else if (m.goal.kind === "hunt") m.grudge[m.goal.target] = (m.grudge[m.goal.target] ?? 0) * 0.2
    }
    const fade = Math.exp(-1 / (o.mind.memory * TICK_HZ))
    for (let i = 0; i < m.grudge.length; i++) m.grudge[i] = (m.grudge[i] as number) * fade
    m.wander += range(m.rng, -0.12, 0.12)
    m.wander *= 0.985
    m.locked += 1
    if (m.rest > 0) m.rest -= 1

    // A charge coming this way: noticed after a moment, then dodged or answered.
    const threat = this.threat(state as State, me)
    if (threat >= 0 && m.seen !== threat) {
      m.seen = threat
      const childAttack = threat === o.child
      m.seenIn = Math.max(4, o.skill.react + (childAttack ? Math.round(o.assist * 18) : 0) + Math.round(range(m.rng, 0, 6)))
    } else if (threat < 0) m.seen = -1
    if (m.seen >= 0 && m.seenIn > 0) m.seenIn -= 1
    if (m.seen >= 0 && m.seenIn === 0 && me.trick && me.cast === "fizz" && me.tt === 0 && me.cool === 0 && me.charge === 0 && rand(m.rng) < (o.trick ?? 0)) {
      // Fizz's trick: a hop sideways, out of the line of the charge.
      const f = state.cs[m.seen] as Critter
      const side = f.fx * (me.y - f.y) - f.fy * (me.x - f.x) >= 0 ? 1 : -1
      m.tx = -f.fy * side
      m.ty = f.fx * side
      m.trick = 2
      m.seenIn = -1
    }
    if (m.seen >= 0 && m.seenIn === 0 && m.goal.kind !== "flee" && !(m.goal.kind === "hunt" && m.goal.target === m.seen && me.charge > 0)) {
      if (me.trick && me.cast === "clank" && me.cool === 0 && rand(m.rng) < (o.trick ?? 0)) {
        // Clank's trick: shell up, facing the charge, and hold it until the bonk comes.
        m.goal = { kind: "hunt", target: m.seen, charge: CHARGE_FULL + 6 }
        m.locked = 0
      } else if (rand(m.rng) < o.mind.counter * 0.6 && me.cool === 0 && !o.gentle) {
        m.goal = { kind: "hunt", target: m.seen, charge: 6 + Math.round(range(m.rng, 0, 6)) }
        m.locked = 0
      } else if (o.mind.fear + 0.3 + (state.left < 15 * TICK_HZ && standings(state)[0]?.id === me.id ? (o.skill.clutch ?? 0) : 0) > rand(m.rng) * 1.6) {
        m.goal = { kind: "flee", from: m.seen }
      }
      m.seenIn = -1
    }

    m.think -= 1
    if (m.think <= 0) {
      m.think = o.skill.think + Math.round(range(m.rng, 0, o.skill.think * 0.6))
      if (!(m.goal.kind === "hunt" && me.charge > 0) && !(m.stomping && me.charge > 0)) this.choose(state as State, me, arena, played)
    }
    return this.act(state as State, me, arena, played)
  }

  /** Who is winding up or dashing at me, nearest first; -1 for nobody. */
  private threat(state: State, me: Critter): number {
    let best = -1
    let bestD = 7
    for (const c of state.cs) {
      if (c === me || !inPlay(c) || c.team === me.team) continue
      if (c.charge === 0 && c.dash === 0) continue
      const dx = me.x - c.x
      const dy = me.y - c.y
      const d = Math.hypot(dx, dy)
      if (d > bestD || d < 0.01) continue
      const facing = (c.fx * dx + c.fy * dy) / d
      if (facing > 0.8) {
        best = c.id
        bestD = d
      }
    }
    return best
  }

  private childHuntFactor(state: State, target: Critter, played: number): number {
    const o = this.options
    if (target.id !== o.child) return 1
    if (played < SAFE_START || target.shield > 0 || (score(target) <= 2 && state.cfg.mode !== "splash")) return 0
    if (o.gentle && target.st.bonks === 0 && played < 40 * TICK_HZ) return 0
    // Behind the leader, the child is left alone more.
    const top = standings(state)[0]
    // A tower nobody fights for is the one to go after: a child who has landed no bonk is not left alone for ever.
    if (target.st.bonks === 0 && !o.gentle && state.cfg.favour && !state.cfg.favour.always && played > UNFOUGHT) return 1.5
    const behind = top && top.id !== target.id ? Math.min(1, (score(top) - score(target)) / 10) : 0
    return Math.max(0, 1 - 0.75 * o.assist - 0.4 * behind * Math.max(0, o.assist))
  }

  private choose(state: State, me: Critter, arena: Arena, played: number): void {
    const m = this.memory
    const o = this.options
    const mind = o.mind
    const mine = score(me)
    const splash = state.cfg.mode === "splash"
    let best: Goal = m.goal.kind === "roam" ? m.goal : { kind: "roam", x: range(m.rng, -arena.w * 0.3, arena.w * 0.3), y: range(m.rng, -arena.d * 0.3, arena.d * 0.3) }
    let bestU = 0.05

    // Jellies: near, valuable, just spilled, and not about to be someone else's.
    const sloppy = (rand(m.rng) < Math.max(0, o.assist) * 0.3 && o.child >= 0) || o.gentle === true
    for (const p of state.ps) {
      if (p.wash > 0 || (p.lock > 0 && p.from === me.id) || splash) continue
      const d = Math.hypot(p.x - me.x, p.y - me.y)
      if (d > 14) continue
      if (o.skill.edgeCare > 0.7 && arena.edge !== "wall" && edgeDistance(arena, p.x, p.y, state.shrink) > -0.9) continue
      let u = (mind.greed * worth(p.k)) / (d + 1.5)
      // The child's helpers against the giant leave the jellies to the child.
      if (state.cfg.mode === "boss" && !me.boss && o.child >= 0 && me.team === state.cs[o.child]?.team) u *= 0.35
      if (p.from >= 0 && p.from !== me.id) u *= 1 + mind.scavenge
      // Someone much nearer will get it first.
      for (const c of state.cs) {
        if (c === me || !inPlay(c)) continue
        if (Math.hypot(p.x - c.x, p.y - c.y) < d * 0.5) {
          u *= c.team === me.team ? 0.3 : 0.55
          break
        }
      }
      if (sloppy) u *= range(m.rng, 0.3, 1)
      // The first round's rival tidies up far away and leaves the jellies near the child to the child.
      if (o.gentle && o.child >= 0) {
        const child = state.cs[o.child]
        if (child && Math.hypot(p.x - child.x, p.y - child.y) < 4.5) continue
      }
      if (u > bestU) {
        bestU = u
        best = { kind: "grab", piece: p.id }
      }
    }

    // Towers to topple.
    const leader = standings(state)[0]
    const clutch = (o.skill.clutch ?? 0) * (state.left < 15 * TICK_HZ && !splash ? 1 : 0)
    const leading = leader?.id === me.id
    for (const c of state.cs) {
      if (c === me || !inPlay(c) || c.team === me.team || c.shield > 0) continue
      const d = Math.hypot(c.x - me.x, c.y - me.y)
      const theirs = score(c)
      const gain = splash ? 1 + massOf(me) / massOf(c) : spillCount(c.stack.length, 0.8, false, c.grip, false)
      let u = (0.65 * mind.aggression * (gain + 0.4)) / (d + 3)
      u += Math.min(3, m.grudge[c.id] ?? 0) * 0.12
      if (leader && leader.id === c.id && theirs > mine + 4) u += Math.min(0.8, 0.05 * (theirs - mine)) * (mind.aggression + mind.shadow)
      // Snoot's habit: the tallest tower is the one to topple.
      if (mind.shadow > 0) {
        if (leader?.id === c.id && theirs > mine) u += 0.3 * mind.shadow
        else u *= 1 / (1 + 0.4 * mind.shadow)
      }
      if ((o.skill.walls || mind.cunning >= 1.2) && (solidNear(state, c) || (arena.edge !== "wall" && edgeDistance(arena, c.x, c.y, state.shrink) > -2.5))) u += 0.45 * mind.cunning
      if (splash && arena.edge !== "wall") u += (edgeDistance(arena, c.x, c.y, state.shrink) + 4) * 0.08 * mind.cunning
      // A big tower of my own: careful.
      u *= 1 / (1 + mine * 0.02 * (1 + mind.fear))
      // The last seconds: guard a lead; go for the leader when it can still be caught.
      if (clutch > 0) {
        if (leading) u *= 1 - 0.7 * clutch
        else if (leader?.id === c.id && theirs - mine < theirs * 0.5 + 4) u += 1.2 * clutch
      }
      u *= this.childHuntFactor(state, c, played)
      if (m.rest > 0 && (m.grudge[c.id] ?? 0) < 2.5) u *= 0.12
      if (o.gentle && c.id === o.child) u *= 0.6
      if (c.boss && o.child >= 0 && me.team === state.cs[o.child]?.team) u *= 1.2
      if (u > bestU) {
        bestU = u
        const wind = mind.windup
        let charge = Math.round(6 + wind * 30 + o.skill.tell + range(m.rng, -4, 6))
        if (c.id === o.child) charge += Math.round(Math.max(0, o.assist) * 14) + (o.gentle ? 20 : 0)
        best = { kind: "hunt", target: c.id, charge: Math.min(CHARGE_FULL + 30, charge) }
      }
    }

    // A friend in trouble (team modes).
    if (state.cfg.mode === "buddies" || state.cfg.mode === "boss") {
      for (const f of state.cs) {
        if (f === me || f.team !== me.team || !inPlay(f)) continue
        for (const c of state.cs) {
          if (c.team === me.team || !inPlay(c) || c.charge === 0) continue
          const d = Math.hypot(c.x - f.x, c.y - f.y)
          if (d < 5 && (c.fx * (f.x - c.x) + c.fy * (f.y - c.y)) / Math.max(0.01, d) > 0.7) {
            const u = (0.5 * (mind.aggression + 0.4) * (f.id === o.child ? 1.6 : 1)) / (Math.hypot(c.x - me.x, c.y - me.y) + 2)
            if (u > bestU) {
              bestU = u
              best = { kind: "hunt", target: c.id, charge: 8 }
            }
          }
        }
      }
    }

    // Big Wob: two towers near is worth a stomp.
    if (me.boss) {
      let near = 0
      for (const c of state.cs) if (c.team !== me.team && inPlay(c) && Math.hypot(c.x - me.x, c.y - me.y) - c.r - me.r < 2.8) near += c.stack.length >= 3 ? 1 : 0
      // Not in the first seconds: the stomp reaches all round, and a new child may walk into it.
      m.stomping = (near >= 2 || (near === 1 && rand(m.rng) < (state.angry ? 0.55 : 0.2))) && (o.child < 0 || played >= SAFE_START)
    }

    // Snoot's habit: with nothing better on, keep close behind the tallest tower.
    if (mind.shadow > 0 && leader && leader.id !== me.id && leader.team !== me.team && inPlay(leader) && best.kind !== "hunt" && bestU < 0.22 * mind.shadow) {
      if (Math.hypot(leader.x - me.x, leader.y - me.y) > 3) best = { kind: "roam", x: leader.x - leader.fx * 2.4, y: leader.y - leader.fy * 2.4 }
    }

    if (best.kind === "hunt" && (m.goal.kind !== "hunt" || m.goal.target !== best.target)) {
      m.locked = 0
      m.bank = me.trick && me.cast === "zigzag" && rand(m.rng) < 0.6 * (o.trick ?? 0)
      const childTarget = best.target === o.child
      m.aimErr = range(m.rng, -1, 1) * Math.max(0.03, o.skill.aim + (childTarget ? o.assist * 0.3 : 0))
      m.fumble = rand(m.rng) < (childTarget ? Math.max(0.03, 0.12 + o.assist * 0.25) : 0.1)
    }
    if (m.goal.kind === "flee") {
      const f = state.cs[m.goal.from]
      if (f && inPlay(f) && (f.charge > 0 || f.dash > 0) && Math.hypot(f.x - me.x, f.y - me.y) < 7) return
    }
    m.goal = best
  }

  private act(state: State, me: Critter, arena: Arena, played: number): Input {
    const m = this.memory
    const o = this.options
    let tx = 0
    let ty = 0
    let charge = false
    let pace = 1
    const g = m.goal

    if (m.trick > 0) {
      m.trick -= 1
      if (me.cast === "fizz") return { x: m.tx, y: m.ty, charge: m.trick > 0 }
      // Gobbo's slurp: stand and breathe in, then let go toward the nearest jelly.
      const p = nearestLoose(state, me)
      if (m.trick === 0 || this.threat(state, me) >= 0) {
        m.trick = 0
        return { x: p ? (p.x - me.x) * 0.3 : 0, y: p ? (p.y - me.y) * 0.3 : 0, charge: false }
      }
      return { x: p ? (p.x - me.x) * 0.05 : 0, y: p ? (p.y - me.y) * 0.05 : 0, charge: true }
    }
    if (me.trick && me.cast === "gobbo" && played >= SAFE_START && me.cool === 0 && me.charge === 0 && (g.kind === "grab" || g.kind === "roam") && rand(m.rng) < 0.04 * (o.trick ?? 0) && looseNear(state, me, 3.2) >= 3) {
      m.trick = Math.round(range(m.rng, 45, 70))
      return { x: 0, y: 0, charge: true }
    }

    if (me.boss && m.stomping && me.cool === 0) {
      // Rise up and stomp: a long, plain tell.
      if (me.charge < CHARGE_FULL + 8) return { x: 0, y: 0, charge: true }
      m.stomping = false
      return { x: 0, y: 0, charge: false }
    }

    if (g.kind === "grab") {
      const p = state.ps.find((q) => q.id === g.piece)
      if (!p || p.wash > 0) {
        m.think = 0
      } else {
        tx = p.x - me.x
        ty = p.y - me.y
        pace = Math.hypot(tx, ty) < 1 ? 0.7 : 1
        if (o.child >= 0 && o.assist > 0.4 && rand(m.rng) < 0.02) pace = 0.6
      }
    } else if (g.kind === "roam") {
      tx = g.x - me.x
      ty = g.y - me.y
      if (Math.hypot(tx, ty) < 1) m.think = 0
      pace = 0.6
    } else if (g.kind === "flee") {
      const f = state.cs[g.from]
      if (!f || !inPlay(f)) m.think = 0
      else {
        // Out of the line of the charge, sideways.
        const dx = me.x - f.x
        const dy = me.y - f.y
        const side = f.fx * dy - f.fy * dx >= 0 ? 1 : -1
        tx = -f.fy * side + dx * 0.25
        ty = f.fx * side + dy * 0.25
        if (f.charge === 0 && f.dash === 0) m.think = Math.min(m.think, 4)
      }
    } else if (g.kind === "hunt") {
      const c = state.cs[g.target]
      if (!c || !inPlay(c) || c.shield > 0 || this.childHuntFactor(state, c, played) === 0) {
        m.think = 0
        if (me.charge > 0) charge = false
      } else {
        const range0 = dashRange(me, g.charge)
        const d = Math.hypot(c.x - me.x, c.y - me.y)
        const lead = Math.min(0.5, d / 14)
        let ax = c.x + c.vx * lead - me.x
        let ay = c.y + c.vy * lead - me.y
        // Come at it from the side away from a wall, to pin it (the cunning ones).
        const pinner = o.mind.cunning >= 1.2 || (o.skill.walls && o.mind.cunning >= 0.35)
        if (pinner && me.charge === 0 && d > 2.2) {
          const solid = solidDirection(state, c)
          if (solid) {
            const px = c.x - solid[0] * 2.4
            const py = c.y - solid[1] * 2.4
            ax = px - me.x
            ay = py - me.y
          }
        }
        const err = m.aimErr
        const cos = Math.cos(err)
        const sin = Math.sin(err)
        let gx = c.x + c.vx * lead
        let gy = c.y + c.vy * lead
        // Zigzag's trick: aim at the target's reflection in a wall, and bank the dash off it.
        const banked = m.bank ? bankPoint(state, arena, me, gx, gy, range0) : null
        if (banked) {
          gx = banked[0]
          gy = banked[1]
        }
        const aimX = (gx - me.x) * cos - (gy - me.y) * sin
        const aimY = (gx - me.x) * sin + (gy - me.y) * cos
        if (me.charge > 0) {
          // Winding up: face the target, creep on, let go at the planned moment.
          tx = aimX
          ty = aimY
          pace = 0.5
          const ready = me.charge >= g.charge || (m.fumble && me.charge >= g.charge * 0.5)
          const inRange = (banked ? Math.hypot(gx - me.x, gy - me.y) : d) < range0 * 0.95 + c.r
          const giveUp = d > range0 * 2.2 + 2 || me.charge > g.charge + 50
          const safe = this.lineSafe(state, me, aimX, aimY, played, g.target, range0)
          charge = !((ready && inRange && safe) || giveUp)
          if (!charge) {
            m.think = Math.round(range(m.rng, 4, 14))
            m.rest = Math.round(Math.max(2.4, 6.5 - o.mind.aggression * 2.6) * TICK_HZ * range(m.rng, 0.7, 1.3))
          }
        } else if (me.cool === 0 && d < range0 * 0.9 + c.r + 0.8 && me.dash === 0 && (o.mind.cunning < 1.2 || m.locked > 4 * TICK_HZ || solidBehind(state, c, (aimX / Math.max(0.01, d)) * 1.5, (aimY / Math.max(0.01, d)) * 1.5, me.id))) {
          charge = true
          tx = aimX
          ty = aimY
          pace = 0.5
        } else {
          tx = ax
          ty = ay
        }
      }
    }

    // Steering: away from edges, round obstacles, against the wind, off friends.
    let len = Math.hypot(tx, ty)
    if (len > 1e-6) {
      tx /= len
      ty /= len
    }
    const turn = m.wander * o.skill.jitter * 2
    const c0 = Math.cos(turn)
    const s0 = Math.sin(turn)
    ;[tx, ty] = [tx * c0 - ty * s0, tx * s0 + ty * c0]
    const care = o.skill.edgeCare
    const e = edgeDistance(arena, me.x, me.y, state.shrink)
    if (arena.edge !== "wall") {
      const zone = 1.2 + 2.2 * care
      if (e > -zone) {
        const [nx, ny] = edgeNormal(arena, me.x, me.y, state.shrink)
        const w = ((zone + e) / zone) * (0.6 + 1.6 * care)
        tx -= nx * w
        ty -= ny * w
      }
    } else if (e > -1.1 && me.charge === 0) {
      const [nx, ny] = edgeNormal(arena, me.x, me.y, state.shrink)
      tx -= nx * 0.6 * (1.1 + e)
      ty -= ny * 0.6 * (1.1 + e)
    }
    for (const ob of arena.obstacles) {
      const dx = me.x - ob.x
      const dy = me.y - ob.y
      const d = Math.hypot(dx, dy)
      const near = ob.r + me.r + (ob.kind === "bumper" ? 0.9 : 0.5)
      if (d < near && d > 0.01) {
        tx += (dx / d) * ((near - d) / near) * 1.5
        ty += (dy / d) * ((near - d) / near) * 1.5
      }
    }
    if (arena.spoon > 0) {
      const s = spoonDistance(arena.spoon, state.spoon.a, me.x, me.y)
      if (s.dist < me.r + 1.1 && Math.abs(s.t) < arena.spoon) {
        tx += s.nx * 1.2 * care
        ty += s.ny * 1.2 * care
      }
    }
    if (state.wind.phase > 0 && arena.edge !== "wall" && e > -5 && windy(state)) {
      tx -= state.wind.x * (0.6 + care) * (state.wind.phase === 2 ? 1.2 : 0.5)
      ty -= state.wind.y * (0.6 + care) * (state.wind.phase === 2 ? 1.2 : 0.5)
    }
    for (const f of state.cs) {
      if (f === me || !inPlay(f) || f.team !== me.team) continue
      const dx = me.x - f.x
      const dy = me.y - f.y
      const d = Math.hypot(dx, dy)
      if (d < 1.6 && d > 0.01) {
        tx += (dx / d) * 0.5
        ty += (dy / d) * 0.5
      }
    }
    len = Math.hypot(tx, ty)
    // Letting go dashes along the facing (the stick turns it first): never at
    // the child in the first seconds, never off the edge on purpose. Turn
    // away first, then let go.
    const fx = len * Math.min(1, pace * (o.pace ?? 1)) > 0.15 ? tx / len : me.fx
    const fy = len * Math.min(1, pace * (o.pace ?? 1)) > 0.15 ? ty / len : me.fy
    if (me.charge > 0 && !charge && !this.lineSafe(state, me, fx, fy, played, -2, dashRange(me, me.charge))) {
      const away = this.safeHeading(state, me, played)
      return { x: away[0] * 0.3, y: away[1] * 0.3, charge: true }
    }
    // In the first seconds, no wind-up at all with the child close by.
    if (charge && me.charge === 0 && o.child >= 0 && played < SAFE_START) {
      const child = state.cs[o.child]
      if (child && inPlay(child) && Math.hypot(child.x - me.x, child.y - me.y) < dashRange(me, CHARGE_FULL) + 2.5) charge = false
    }
    if (len < 1e-6) return { x: 0, y: 0, charge }
    // The first round's rival dawdles while it is ahead: the child still learning catches up.
    if (o.gentle && o.child >= 0) {
      const child = state.cs[o.child]
      if (child && score(me) + 1 >= score(child)) pace *= 0.3
    }
    const mag = Math.min(1, pace * (o.pace ?? 1))
    return { x: (tx / len) * mag, y: (ty / len) * mag, charge }
  }

  /** A heading whose dash hits nobody it should not and stays on the floor. */
  private safeHeading(state: State, me: Critter, played: number): [number, number] {
    let best: [number, number] = [-me.fx, -me.fy]
    let bestE = Number.POSITIVE_INFINITY
    const arena = arenaOf(state)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const ux = Math.cos(a)
      const uy = Math.sin(a)
      if (!this.lineSafe(state, me, ux, uy, played, -2, dashRange(me, me.charge), true)) continue
      const e = edgeDistance(arena, me.x + ux * 3, me.y + uy * 3, state.shrink)
      if (e < bestE) {
        bestE = e
        best = [ux, uy]
      }
    }
    return best
  }

  /** Before letting go: would this dash run off the edge, or (in the first seconds) hit the child by accident? */
  private lineSafe(state: State, me: Critter, ax: number, ay: number, played: number, target: number, reach: number, sure = false): boolean {
    const o = this.options
    const len = Math.hypot(ax, ay) || 1
    const ux = ax / len
    const uy = ay / len
    const arena = arenaOf(state)
    if (arena.edge !== "wall" && (sure || target === -2 ? o.skill.edgeCare > 0.5 : rand(this.memory.rng) < o.skill.edgeCare)) {
      const ex = me.x + ux * reach * 1.15
      const ey = me.y + uy * reach * 1.15
      if (edgeDistance(arena, ex, ey, state.shrink) > -0.3) return false
    }
    const early = played < SAFE_START + 2 * TICK_HZ
    if (o.child >= 0 && (early || (target !== o.child && target !== -2))) {
      const child = state.cs[o.child]
      if (child && inPlay(child)) {
        const cx = child.x - me.x
        const cy = child.y - me.y
        const along = cx * ux + cy * uy
        const off = Math.abs(cx * uy - cy * ux)
        const margin = early ? 1.6 : 0.6
        if (along > -0.5 && along < reach + (early ? 3 : 1.5) && off < child.r + me.r + margin) return false
      }
    }
    return true
  }
}

/** How far a dash wound up for `charge` ticks carries. */
export function dashRange(me: Critter, charge: number): number {
  const pow = 0.25 + 0.75 * Math.min(1, charge / CHARGE_FULL)
  const speed = (8.5 + 7.5 * pow) * (me.boss ? 0.75 : 1)
  return (speed * (9 + 9 * pow)) / TICK_HZ + me.r
}

/** How readily a rival at a rank uses its trick. */
export function trickUse(level: number): number {
  return level >= 3 ? 1 : level === 2 ? 0.6 : 0.35
}

function nearestLoose(state: State, me: Critter): Piece | null {
  let best: Piece | null = null
  let bestD = 99
  for (const p of state.ps) {
    if (p.wash > 0 || p.z > 0.3) continue
    const d = Math.hypot(p.x - me.x, p.y - me.y)
    if (d < bestD) {
      bestD = d
      best = p
    }
  }
  return best
}

function looseNear(state: State, me: Critter, within: number): number {
  let n = 0
  for (const p of state.ps) if (p.wash === 0 && p.z < 0.3 && Math.hypot(p.x - me.x, p.y - me.y) < within) n += 1
  return n
}

/**
 * Where to aim to bank a dash off a straight wall into (gx, gy): the target
 * mirrored in the wall, when that path is within reach and the target is near
 * enough the wall for the glance to find it. Null when no wall serves.
 */
function bankPoint(state: State, arena: Arena, me: Critter, gx: number, gy: number, reach: number): [number, number] | null {
  if (arena.edge !== "wall") return null
  const hw = (arena.w / 2) * state.shrink - me.r
  const hd = (arena.d / 2) * state.shrink - me.r
  let best: [number, number] | null = null
  let bestD = reach * 1.05
  for (const [axis, wall] of [
    ["x", hw],
    ["x", -hw],
    ["y", hd],
    ["y", -hd],
  ] as const) {
    const near = axis === "x" ? Math.abs(wall - gx) : Math.abs(wall - gy)
    if (near > 3) continue
    const mx = axis === "x" ? 2 * wall - gx : gx
    const my = axis === "y" ? 2 * wall - gy : gy
    const d = Math.hypot(mx - me.x, my - me.y)
    if (d < bestD && d > 2) {
      bestD = d
      best = [mx, my]
    }
  }
  return best
}

function solidNear(state: State, c: Critter): boolean {
  return solidDirection(state, c) !== null
}

/** The direction from a critter to the nearest wall or obstacle within reach, if any. */
function solidDirection(state: State, c: Critter): [number, number] | null {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const nx = Math.cos(a)
    const ny = Math.sin(a)
    if (solidBehind(state, c, nx * 2.2, ny * 2.2, -1)) return [nx, ny]
  }
  return null
}

export type { Piece }
