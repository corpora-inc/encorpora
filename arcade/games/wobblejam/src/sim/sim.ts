// The round: a pure, fixed-step model of the arena.
//
//   createRound(config, seed) → State        plain JSON, nothing else
//   step(state, inputs) → events             one tick, 60 a second
//
// The state is changed only by `step`, and `step` reads nothing but the state
// and one input per critter: a stick (x, y in the unit disc) and whether the
// bonk button is held. Same seed, same config, same inputs: the same round,
// tick for tick (sim.test.ts). Who makes an input (the child's thumb, a bot,
// one day a player in another room) is not the model's business: see
// match.ts. Drawing reads the state and never writes it.
//
// The rule of the game: every critter carries a wobbling tower of jellies on
// a tray. Walk over a jelly to stack it. Hold the button to wind up a bonk,
// let go to dash; a bonk that lands spills jellies off the other tower, more
// for a bigger wind-up, nearly twice as many when the tower is pinned against
// a wall, a stump, a bumper or another critter, and then the bonker keeps them all. The tallest tower when the
// bell rings wins. A tall tower is slower, heavier and wobblier: worth more,
// and a bigger target.

import { type Arena, type ArenaId, type Layout, arenaFor, edgeDistance, edgeNormal, spoonDistance } from "./arenas.ts"
import { bodyOf, type CastId } from "./cast.ts"
import { int, range, rand, type Stream } from "./rng.ts"

export const TICK_HZ = 60
export const DT = 1 / TICK_HZ

/** The count-in before a round: 3, 2, 1, go. */
export const COUNT_TICKS = 150
export const BASE_SPEED = 5
export const ACCEL = 15
export const ICE_ACCEL = 2.4
/** Ticks of winding up for a full-power bonk. */
export const CHARGE_FULL = 36
/** A press this long before the rest after a bonk ends is remembered. */
export const EARLY_TICKS = 12
/** Two bonks that hit nothing this close together: the tower is still swinging from the first, and its top slides off. */
export const SLIP_TICKS = 160
const SLIP_JELLIES = 2
/** Speed while winding up. */
export const CHARGE_SLOW = 0.55
export const OUT_TICKS = 120
export const SHIELD_TICKS = 120
export const GOLD_VALUE = 3
export const GOLD = 9
/** The big golden jelly that falls once in a round (a happening): worth five. */
export const STAR = 10
export const STAR_VALUE = 5
/** Kinds of jelly (colours); GOLD is worth three. */
export const KINDS = 6
/** A puddle of Gloop's jam: how long it lasts and how wide it is. */
export const JAM_TICKS = 6 * 60
export const JAM_R = 1.35
/** How long a jelly a critter spilled stays out of its own reach. */
export const SPILL_LOCK = 40
/** A grudge's memory of who bonked whom: ticks a hit counts towards a splash. */
const CREDIT_TICKS = 150
/** Once the child is out of Splash Out, the round has at most this long left. */
export const GHOST_LEFT = 25 * 60
/** How far a bubble's puff reaches. */
export const PUFF_R = 2.6

export type Perk = "sticky" | "bigbonk" | "zoomies" | "magnet" | "bouncy" | "quick"
export const PERKS: readonly Perk[] = ["sticky", "zoomies", "bigbonk", "magnet", "quick", "bouncy"]

/** `tiny` and `moon` come late in the career: small quick critters; everything floats and flies further. */
export type Modifier = "gold" | "slick" | "giant" | "rain" | "quick" | "steady" | "breezy" | "tiny" | "moon"

/**
 * Something that happens part-way through a round, announced two seconds
 * ahead: a shower of jellies, one big golden jelly everyone sees fall, the
 * field closing in for the last half minute.
 */
export type Happening = { readonly kind: "rain" | "star" | "squeeze"; readonly at: number }

export type Mode = "first" | "scramble" | "buddies" | "boss" | "splash"

export type Input = { readonly x: number; readonly y: number; readonly charge: boolean }
export const IDLE: Input = { x: 0, y: 0, charge: false }

export type CritterConfig = {
  readonly cast: CastId
  readonly team: number
  readonly perk: Perk | null
  /** Jellies on the tray at the start (Big Wob's head start; the stress load). */
  readonly start?: number
  /** The rival's own trick (it has learned it): see `TRICKS`. */
  readonly trick?: boolean
  /** Out of Splash Out, it floats on as a bubble that can puff (the child). */
  readonly ghost?: boolean
  /** Its starting jellies are gold ones (Big Wob's golden tower). */
  readonly gold?: boolean
}

export type RoundConfig = {
  readonly arena: ArenaId
  readonly mode: Mode
  readonly seconds: number
  readonly critters: readonly CritterConfig[]
  readonly modifiers: readonly Modifier[]
  /** Hearts each, in Splash Out. */
  readonly hearts?: number
  /**
   * A thumb on the scale nobody can see: a new jelly lands near this critter
   * with this chance while it is not leading. The quiet help a young child
   * gets (career.ts sets it from how the child has been doing). It is for a
   * child who tries the bonk: it begins with the first that lands, or at once
   * where `always` is set (the first rounds).
   */
  readonly favour?: { readonly id: number; readonly chance: number; readonly grip?: number; readonly always?: boolean } | null
  /** The stress load: no clock. */
  readonly endless?: boolean
  /** Happenings, by second of play. */
  readonly happenings?: readonly Happening[]
  /** The arena's second layout. */
  readonly layout?: Layout
  /** Night: only the look changes (lanterns, fireflies). */
  readonly night?: boolean
  /** Big Wob gets cross at half time and changes form. */
  readonly wob2?: boolean
}

export type Stats = {
  bonks: number
  pins: number
  hits: number
  grabs: number
  golds: number
  steals: number
  best: number
  splashes: number
  splashed: number
  clashes: number
  bumps: number
  lead: number
}

export type Critter = {
  id: number
  cast: CastId
  team: number
  perk: Perk | null
  r: number
  mass: number
  speed: number
  grip: number
  boss: boolean
  x: number
  y: number
  vx: number
  vy: number
  /** Facing, a unit vector: where a bonk goes. */
  fx: number
  fy: number
  /** The jellies, bottom first. */
  stack: number[]
  /** The tower's lean and its rate. */
  lx: number
  ly: number
  lvx: number
  lvy: number
  /** Ticks the button has been held for a bonk; 0 when not winding up. */
  charge: number
  held: boolean
  cool: number
  dash: number
  pow: number
  dizzy: number
  shield: number
  /** Ticks until back in after a splash; 0 when in. */
  out: number
  /** Out of Splash Out for good. */
  gone: boolean
  hearts: number
  hx: number
  hy: number
  hitBy: number
  hitAge: number
  /** Ticks since the last bonk landed or was taken (the tower settles). */
  calm: number
  /** Has its trick, and the trick's own clock (a hop, a second bonk, a bank). */
  trick: boolean
  tt: number
  /** The tick it went out of Splash Out for good (0: it has not): the later, the better its place. */
  goneAt: number
  /** Ticks since a dash of its own hit nothing. */
  miss: number
  /** The button was pressed a moment before the rest ended: the bonk comes as soon as it does. */
  early: boolean
  ghost: boolean
  /** The tower it held when it last splashed, and the jellies that tower became: what a second chance gives back. */
  had: number[]
  hadIds: number[]
  st: Stats
}

export type Piece = {
  id: number
  k: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** Who spilled it, or -1 for one that fell from the sky. */
  from: number
  lock: number
  /** Ticks until a jelly lost to the water or the clouds comes back; drawn only at 0. */
  wash: number
}

export type State = {
  v: 1
  tick: number
  rng: Stream
  cfg: RoundConfig
  phase: "count" | "play" | "done"
  count: number
  left: number
  cs: Critter[]
  ps: Piece[]
  nextId: number
  spawnIn: number
  wind: { phase: 0 | 1 | 2; t: number; x: number; y: number }
  spoon: { a: number; w: number; flipIn: number; shake: number }
  shrink: number
  rush: boolean
  /** The next happening, and what is under way: ticks of jelly rain left, the field's squeeze. */
  hap: { next: number; warned: number; rain: number; squeeze: number; x: number; y: number }
  jam: { x: number; y: number; t: number; by: number }[]
  /** Big Wob's second form. */
  angry: boolean
}

export type Event =
  | { t: "count"; n: number }
  | { t: "go" }
  | { t: "rush" }
  | { t: "end" }
  | { t: "charge"; c: number }
  | { t: "dash"; c: number; pow: number }
  | { t: "bonk"; a: number; v: number; k: number; snatched: number; pinned: boolean; pow: number; x: number; y: number; nx: number; ny: number }
  | { t: "clash"; a: number; b: number; x: number; y: number }
  | { t: "shrug"; a: number; v: number; x: number; y: number }
  | { t: "grab"; c: number; k: number; steal: boolean; n: number }
  | { t: "topple"; c: number }
  | { t: "splash"; c: number; by: number; x: number; y: number; lost: number }
  | { t: "back"; c: number }
  | { t: "gone"; c: number }
  | { t: "bump"; c: number; x: number; y: number; k: number }
  | { t: "stomp"; c: number; x: number; y: number }
  | { t: "whomp"; c: number; x: number; y: number }
  | { t: "thud"; c: number; x: number; y: number }
  | { t: "gust"; phase: 0 | 1 | 2 }
  | { t: "flip" }
  | { t: "land"; k: number; x: number; y: number }
  | { t: "soon"; kind: Happening["kind"]; x: number; y: number }
  | { t: "happen"; kind: Happening["kind"]; x: number; y: number }
  | { t: "hop"; c: number }
  | { t: "again"; c: number }
  | { t: "block"; a: number; v: number; x: number; y: number }
  | { t: "bank"; c: number; x: number; y: number }
  | { t: "jam"; c: number; x: number; y: number }
  | { t: "slurp"; c: number }
  | { t: "angry"; c: number }
  | { t: "puff"; c: number; x: number; y: number; pow: number; n: number }

// ─── Making a round ──────────────────────────────────────────────────────────

const freshStats = (): Stats => ({ bonks: 0, pins: 0, hits: 0, grabs: 0, golds: 0, steals: 0, best: 0, splashes: 0, splashed: 0, clashes: 0, bumps: 0, lead: 0 })

export function arenaOf(state: State): Arena {
  return arenaFor(state.cfg.arena, state.cfg.layout ?? 0)
}

export function createRound(cfg: RoundConfig, seed: number): State {
  const arena = arenaFor(cfg.arena, cfg.layout ?? 0)
  const size = cfg.modifiers.includes("giant") ? 1.3 : cfg.modifiers.includes("tiny") ? 0.78 : 1
  const homes = homeOrder(arena, cfg.critters.length)
  const cs: Critter[] = cfg.critters.map((c, id) => {
    const b = bodyOf(c.cast)
    const [hx, hy] = homes[id] as readonly [number, number]
    const len = Math.hypot(hx, hy) || 1
    return {
      id,
      cast: c.cast,
      team: c.team,
      perk: c.perk,
      r: b.r * size,
      mass: b.mass,
      speed: b.speed * (cfg.modifiers.includes("tiny") ? 1.12 : 1),
      grip: b.grip,
      boss: c.cast === "wob",
      x: hx,
      y: hy,
      vx: 0,
      vy: 0,
      fx: -hx / len,
      fy: -hy / len,
      stack: Array.from({ length: c.start ?? 0 }, (_, i) => (c.gold ? GOLD : (i * 5 + id) % KINDS)),
      lx: 0,
      ly: 0,
      lvx: 0,
      lvy: 0,
      charge: 0,
      held: false,
      cool: 0,
      dash: 0,
      pow: 0,
      dizzy: 0,
      shield: 0,
      out: 0,
      gone: false,
      hearts: cfg.hearts ?? 0,
      hx,
      hy,
      hitBy: -1,
      hitAge: 0,
      calm: 999,
      trick: c.trick === true,
      tt: 0,
      goneAt: 0,
      miss: 999,
      early: false,
      ghost: c.ghost === true,
      had: [],
      hadIds: [],
      st: freshStats(),
    }
  })
  const state: State = {
    v: 1,
    tick: 0,
    rng: { s: seed | 0 },
    cfg,
    phase: "count",
    count: COUNT_TICKS,
    left: Math.round(cfg.seconds * TICK_HZ),
    cs,
    ps: [],
    nextId: 1,
    spawnIn: 0,
    wind: { phase: 0, t: 6 * TICK_HZ, x: 1, y: 0 },
    spoon: { a: 0, w: arena.spoon > 0 ? 0.62 : 0, flipIn: 11 * TICK_HZ, shake: 0 },
    shrink: 1,
    rush: false,
    hap: { next: 0, warned: -1, rain: 0, squeeze: 0, x: 0, y: 0 },
    jam: [],
    angry: false,
  }
  // A few jellies already on the grass, so the first seconds are about grabbing.
  const opening = 4 + cs.length * 2
  for (let i = 0; i < opening; i++) spawnPiece(state, true)
  return state
}

/** Homes for n critters: spread round the ring, the child's first. */
function homeOrder(arena: Arena, n: number): (readonly [number, number])[] {
  const all = arena.homes
  if (n <= 1) return [all[0] as readonly [number, number]]
  const out: (readonly [number, number])[] = []
  for (let i = 0; i < n; i++) out.push(all[Math.round((i * all.length) / n) % all.length] as readonly [number, number])
  return out
}

// ─── Reading a round ─────────────────────────────────────────────────────────

export const worth = (k: number) => (k === GOLD ? GOLD_VALUE : k === STAR ? STAR_VALUE : 1)

export function score(c: Critter): number {
  let n = 0
  for (const k of c.stack) n += worth(k)
  return n
}

export const inPlay = (c: Critter) => c.out === 0 && !c.gone

/**
 * Critters by standing: highest score first; ties to more bonks, then to the
 * lower id. In Splash Out those still in come first, by hearts; then those
 * who are out, the last to go first.
 */
export function standings(state: State): Critter[] {
  return [...state.cs].sort((a, b) => {
    if (state.cfg.mode === "splash" && a.gone !== b.gone) return a.gone ? 1 : -1
    if (state.cfg.mode === "splash" && a.goneAt !== b.goneAt) return b.goneAt - a.goneAt
    if (state.cfg.mode === "splash" && a.hearts !== b.hearts) return b.hearts - a.hearts
    return score(b) - score(a) || b.st.bonks - a.st.bonks || a.id - b.id
  })
}

/** Team totals, for the team modes: team → score. */
export function teamScores(state: State): Map<number, number> {
  const m = new Map<number, number>()
  for (const c of state.cs) m.set(c.team, (m.get(c.team) ?? 0) + score(c))
  return m
}

/** The child's place, 1 first. In team modes, 1 if the child's team leads. */
export function placeOf(state: State, id: number): number {
  const me = state.cs[id] as Critter
  if (state.cfg.mode === "boss") {
    // The giant against each tower on the other side, one by one.
    if (me.boss) return state.cs.some((c) => c.team !== me.team && score(c) > score(me)) ? 2 : 1
    const boss = state.cs.find((c) => c.boss)
    return boss && score(boss) >= score(me) ? 2 : 1
  }
  if (state.cfg.mode === "buddies") {
    const teams = teamScores(state)
    const mine = teams.get(me.team) ?? 0
    let place = 1
    for (const [team, s] of teams) if (team !== me.team && s >= mine) place += 1
    return place
  }
  return standings(state).findIndex((c) => c.id === id) + 1
}

/**
 * Who has the round, for the bell: everyone who came first, or, in the team
 * modes, their whole side. Teams level at the top have it together.
 */
export function winnersOf(state: State): number[] {
  if (state.cfg.mode === "buddies") {
    const teams = teamScores(state)
    const best = Math.max(...teams.values())
    return state.cs.filter((c) => teams.get(c.team) === best).map((c) => c.id)
  }
  if (state.cfg.mode === "boss") {
    const boss = state.cs.find((c) => c.boss)
    const side = state.cs.filter((c) => !c.boss)
    const best = Math.max(...side.map(score))
    const giant = boss ? score(boss) : 0
    return [...(best >= giant ? side.filter((c) => score(c) >= giant).map((c) => c.id) : []), ...(boss && giant >= best ? [boss.id] : [])]
  }
  return standings(state).slice(0, 1).map((c) => c.id)
}

/** The number the count-in shows: 3, 2, 1, or 0 once play is on. `step` says each on the tick it changes. */
export const countOf = (state: Pick<State, "phase" | "count">): number => (state.phase === "count" ? Math.ceil(state.count / (COUNT_TICKS / 3)) : 0)

/** Gusts blow here: the clouds always, any arena on a breezy day. */
export const windy = (state: State) => arenaOf(state).wind || state.cfg.modifiers.includes("breezy")

/** Standing in a puddle of Gloop's jam (not its own). */
export function inJam(state: State, c: Critter): boolean {
  for (const j of state.jam) if (j.by !== c.id && Math.hypot(c.x - j.x, c.y - j.y) < JAM_R + c.r * 0.3) return true
  return false
}

export function maxSpeed(c: Critter, state: State): number {
  let s = BASE_SPEED * c.speed * (1 - Math.min(0.3, c.stack.length * 0.011))
  if (c.perk === "zoomies") s *= 1.15
  if (c.charge > 0) s *= CHARGE_SLOW
  if (c.boss && state.angry) s *= 1.25
  if (state.jam.length > 0 && inJam(state, c)) s *= 0.45
  return s
}

/** Fizz's trick: a quick tap is a hop sideways, and a hop cannot be bonked. */
export const hopping = (c: Critter) => c.trick && c.cast === "fizz" && c.tt > HOP_COOL - HOP_TICKS
export const HOP_COOL = 110
export const HOP_TICKS = 12
/** Bonko's trick: a second bonk straight after the first, harder. */
export const AGAIN_COOL = 4 * 60
export const AGAIN_WINDOW = 80

export function massOf(c: Critter): number {
  return c.mass + c.stack.length * 0.025
}

/** How far a tower may lean before its top jelly slides off. */
export function leanLimit(c: Critter, state: State): number {
  const n = c.stack.length
  if (n < 12 || state.cfg.modifiers.includes("steady") || c.boss) return Number.POSITIVE_INFINITY
  return Math.max(0.3, 0.62 - (n - 12) * 0.012)
}

/** A bonk's power from ticks wound up: a tap is 0.25, a full wind-up 1. */
export function powerOf(charge: number, perk: Perk | null): number {
  const full = perk === "bigbonk" ? CHARGE_FULL * 1.2 : CHARGE_FULL
  return 0.25 + 0.75 * Math.min(1, charge / full)
}

// ─── One tick ────────────────────────────────────────────────────────────────

/** Any input, made safe: a stick in the unit disc on a 1/64 grid, a boolean. */
export function sanitize(input: Input | undefined): Input {
  if (!input) return IDLE
  let x = Number.isFinite(input.x) ? input.x : 0
  let y = Number.isFinite(input.y) ? input.y : 0
  const len = Math.hypot(x, y)
  if (len > 1) {
    x /= len
    y /= len
  }
  // `+ 0` turns -0 into 0: a tape or a network message cannot tell them apart, so the model must not either.
  // Toward zero, so the result is never longer than 1 and sanitizing twice changes nothing.
  return { x: Math.trunc(x * 64) / 64 + 0, y: Math.trunc(y * 64) / 64 + 0, charge: input.charge === true }
}

export function step(state: State, rawInputs: readonly (Input | undefined)[]): Event[] {
  const events: Event[] = []
  if (state.phase === "done") return events
  state.tick += 1
  if (state.phase === "count") {
    const was = state.count === COUNT_TICKS ? 0 : countOf(state)
    state.count -= 1
    if (state.count > 0 && countOf(state) !== was) events.push({ t: "count", n: countOf(state) })
    if (state.count <= 0) {
      state.phase = "play"
      events.push({ t: "go" })
    }
    // Critters can turn to face where they will go, nothing else.
    for (const c of state.cs) {
      const input = sanitize(rawInputs[c.id])
      const len = Math.hypot(input.x, input.y)
      if (len > 0.15) {
        c.fx = input.x / len
        c.fy = input.y / len
      }
    }
    return events
  }

  const arena = arenaOf(state)
  const inputs = state.cs.map((c) => sanitize(rawInputs[c.id]))
  environment(state, arena, events)
  for (const c of state.cs) {
    if (inPlay(c)) move(state, arena, c, inputs[c.id] as Input, events)
    else if (c.gone && c.ghost) float(state, arena, c, inputs[c.id] as Input, events)
  }
  collide(state, events)
  for (const c of state.cs) if (inPlay(c)) bounds(state, arena, c, events)
  for (const c of state.cs) if (inPlay(c)) wobble(state, c, events)
  pieces(state, arena, events)
  spawn(state, arena)
  timers(state, arena, events)

  if (!state.cfg.endless) {
    state.left -= 1
    if (!state.rush && state.left <= 20 * TICK_HZ && state.cfg.mode !== "first") {
      state.rush = true
      events.push({ t: "rush" })
    }
    const standing = state.cfg.mode === "splash" ? new Set(state.cs.filter((c) => !c.gone).map((c) => c.team)).size : 2
    if (state.left <= 0 || standing <= 1) {
      state.phase = "done"
      for (const c of state.cs) {
        c.charge = 0
        c.dash = 0
      }
      events.push({ t: "end" })
    }
  }
  return events
}

// ─── The arena's own motion: wind, the spoon, the closing edge ──────────────

function environment(state: State, arena: Arena, events: Event[]): void {
  happenings(state, arena, events)
  if (windy(state)) {
    const w = state.wind
    w.t -= 1
    if (w.t <= 0) {
      if (w.phase === 0) {
        // A tell first: streamers show which way it will blow.
        const angle = range(state.rng, 0, Math.PI * 2)
        w.x = Math.cos(angle)
        w.y = Math.sin(angle)
        w.phase = 1
        w.t = Math.round(1.7 * TICK_HZ)
      } else if (w.phase === 1) {
        w.phase = 2
        w.t = Math.round(2.6 * TICK_HZ)
      } else {
        w.phase = 0
        w.t = Math.round(range(state.rng, 6.5, 9.5) * TICK_HZ)
      }
      events.push({ t: "gust", phase: w.phase })
    }
  }
  if (arena.spoon > 0) {
    const s = state.spoon
    s.flipIn -= 1
    if (s.shake > 0) {
      s.shake -= 1
      if (s.shake === 0) {
        s.w = -s.w
        events.push({ t: "flip" })
      }
    } else if (s.flipIn <= 0) {
      // It shakes for a second before it turns the other way.
      s.shake = 70
      s.flipIn = Math.round(range(state.rng, 9, 14) * TICK_HZ)
    }
    if (s.shake === 0) s.a += s.w * DT
  }
  if (state.cfg.mode === "splash") {
    const total = state.cfg.seconds * TICK_HZ
    const played = total - state.left
    const startAt = 25 * TICK_HZ
    const want = played < startAt ? 1 : Math.max(0.58, 1 - (0.42 * (played - startAt)) / Math.max(1, total - startAt - 20 * TICK_HZ))
    // The clock may jump (the child is out, or time ran out): the edge still closes at a walk.
    state.shrink = Math.max(want, state.shrink - 0.0016)
  } else if (state.hap.squeeze > 0) {
    // The squeeze: the edge closes in over ten seconds, then holds.
    state.hap.squeeze += 1
    state.shrink = 1 - 0.27 * Math.min(1, state.hap.squeeze / (10 * TICK_HZ))
  }
  if (state.cfg.wob2 && !state.angry && state.cfg.mode === "boss") {
    const boss = state.cs.find((c) => c.boss)
    if (boss && state.cfg.seconds * TICK_HZ - state.left >= (state.cfg.seconds * TICK_HZ) / 2) {
      state.angry = true
      boss.cool = 0
      events.push({ t: "angry", c: boss.id })
    }
  }
}

/** The round's happenings: warned two seconds ahead, then under way. */
function happenings(state: State, arena: Arena, events: Event[]): void {
  const list = state.cfg.happenings
  if (!list || state.cfg.endless) return
  const h = state.hap
  if (h.rain > 0) h.rain -= 1
  const next = list[h.next]
  if (!next) return
  const played = state.cfg.seconds * TICK_HZ - state.left
  const at = Math.round(next.at * TICK_HZ)
  if (h.warned < h.next && played >= at - 2 * TICK_HZ) {
    h.warned = h.next
    if (next.kind === "star") {
      // Where it will land: open floor, away from everyone, the same for all to see.
      let x = 0
      let y = 0
      let best = -1
      for (let tries = 0; tries < 24; tries++) {
        const px = range(state.rng, -arena.w * 0.36, arena.w * 0.36)
        const py = range(state.rng, -arena.d * 0.34, arena.d * 0.34)
        if (edgeDistance(arena, px, py, state.shrink) > -2.5) continue
        if (arena.obstacles.some((o) => Math.hypot(px - o.x, py - o.y) < o.r + 1)) continue
        if (arena.spoon > 0 && Math.hypot(px, py) < arena.spoon + 0.8) continue
        let near = 99
        for (const c of state.cs) if (inPlay(c)) near = Math.min(near, Math.hypot(px - c.x, py - c.y))
        if (near > best) {
          best = near
          x = px
          y = py
        }
      }
      h.x = x
      h.y = y
    }
    events.push({ t: "soon", kind: next.kind, x: h.x, y: h.y })
  }
  if (played < at) return
  h.next += 1
  if (next.kind === "rain") h.rain = 8 * TICK_HZ
  else if (next.kind === "squeeze" && state.cfg.mode !== "splash") h.squeeze = 1
  else if (next.kind === "star") state.ps.push({ id: state.nextId++, k: STAR, x: h.x, y: h.y, z: 15, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 })
  events.push({ t: "happen", kind: next.kind, x: h.x, y: h.y })
}

/** Wind and belts carry what stands on them. */
function carried(state: State, arena: Arena, x: number, y: number, c: Critter | null): [number, number] {
  let cx = 0
  let cy = 0
  if (state.wind.phase === 2 && windy(state)) {
    const s = c ? (0.7 + Math.min(40, c.stack.length) * 0.03) / Math.sqrt(massOf(c)) : 1.2
    const strength = c?.boss ? 0.6 : 2.3 * s
    cx += state.wind.x * strength
    cy += state.wind.y * strength
  }
  for (const b of arena.belts) {
    if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.d / 2) {
      cx += b.vx
      cy += b.vy
    }
  }
  return [cx, cy]
}

// ─── A bubble: the child, out of Splash Out, still at play ───────────────────

/**
 * Out for good, the child floats over the arena in a bubble. It touches
 * nothing and nothing touches it. Letting go of the button puffs: whoever is
 * near slides away from it. It cannot win; it can meddle.
 */
function float(state: State, arena: Arena, c: Critter, input: Input, events: Event[]): void {
  if (state.tick - c.goneAt < OUT_TICKS) return
  c.vx += (input.x * 6.5 - c.vx) * 4 * DT
  c.vy += (input.y * 6.5 - c.vy) * 4 * DT
  c.x = Math.max(-arena.w / 2, Math.min(arena.w / 2, c.x + c.vx * DT))
  c.y = Math.max(-arena.d / 2, Math.min(arena.d / 2, c.y + c.vy * DT))
  if (input.charge && c.cool === 0) c.charge = Math.min(CHARGE_FULL, c.charge + 1)
  else if (!input.charge && c.charge > 0) {
    const pow = powerOf(c.charge, null)
    let n = 0
    for (const o of state.cs) {
      if (!inPlay(o) || o.shield > 0) continue
      const dx = o.x - c.x
      const dy = o.y - c.y
      const d = Math.hypot(dx, dy)
      if (d > PUFF_R + o.r) continue
      const k = ((3 + 5 * pow) * (1 - (0.6 * d) / (PUFF_R + o.r))) / Math.sqrt(massOf(o))
      o.vx += (d > 1e-6 ? dx / d : 1) * k
      o.vy += (d > 1e-6 ? dy / d : 0) * k
      n += 1
    }
    c.charge = 0
    c.cool = 45
    events.push({ t: "puff", c: c.id, x: c.x, y: c.y, pow, n })
  }
}

// ─── A critter's own motion ──────────────────────────────────────────────────

function move(state: State, arena: Arena, c: Critter, input: Input, events: Event[]): void {
  const slick = arena.ice || state.cfg.modifiers.includes("slick")
  const len = Math.hypot(input.x, input.y)
  const control = c.dizzy === 0 && state.phase === "play"
  if (control && len > 0.15 && c.dash === 0) {
    c.fx = input.x / len
    c.fy = input.y / len
  }

  // The bonk: hold to wind up, let go to dash. A tap made a moment too soon waits for the rest to end.
  if (input.charge && !c.held && c.cool > 0 && c.cool <= EARLY_TICKS) c.early = true
  if (c.early && !control) c.early = false
  if (control && c.dash === 0) {
    if (input.charge && c.cool === 0) {
      if (c.charge === 0) events.push({ t: "charge", c: c.id })
      c.charge += 1
      c.early = false
    } else if (!input.charge && c.charge > 0) {
      release(state, c, events)
    } else if (c.early && c.cool === 0) {
      c.early = false
      c.charge = 6
      release(state, c, events)
    }
  } else if (c.charge > 0 && !control) c.charge = 0
  c.held = input.charge

  const vx0 = c.vx
  const vy0 = c.vy
  if (c.dash > 0) {
    // A dash keeps its line; a little steering.
    const rate = 1.2 * DT
    c.vx += (input.x * maxSpeed(c, state) - c.vx) * rate * 0.3
    c.vy += (input.y * maxSpeed(c, state) - c.vy) * rate * 0.3
  } else {
    const top = maxSpeed(c, state)
    const tx = control ? input.x * top : 0
    const ty = control ? input.y * top : 0
    const base = slick ? ICE_ACCEL : ACCEL
    // Knocked dizzy on ice, a critter still digs its feet in a little.
    const rate = Math.min(1, (control ? base : slick ? 5 : base * 0.5) * DT)
    c.vx += (tx - c.vx) * rate
    c.vy += (ty - c.vy) * rate
  }
  const [cx, cy] = carried(state, arena, c.x, c.y, c)
  c.x += (c.vx + cx) * DT
  c.y += (c.vy + cy) * DT

  // The tower leans against the change in speed, springs back, and settles.
  const ax = Math.max(-120, Math.min(120, (c.vx - vx0) / DT))
  const ay = Math.max(-120, Math.min(120, (c.vy - vy0) / DT))
  const n = c.stack.length
  const give = 0.16 * (1 + n / 25) * (c.perk === "zoomies" ? 1.4 : 1)
  c.lvx += (-ax * give - c.lx * 38 - c.lvx * 6.5) * DT
  c.lvy += (-ay * give - c.ly * 38 - c.lvy * 6.5) * DT
  c.lx += c.lvx * DT
  c.ly += c.lvy * DT
}

function release(state: State, c: Critter, events: Event[]): void {
  let pow = powerOf(c.charge, c.perk)
  const full = c.charge >= CHARGE_FULL
  const tap = c.charge <= 4
  c.charge = 0
  if (c.boss && full) {
    stomp(state, c, events)
    c.cool = Math.round((state.angry ? 3.2 : 4.5) * TICK_HZ)
    return
  }
  if (c.trick && c.cast === "fizz" && tap && c.tt === 0) {
    // Fizz's hop: a quick tap jumps it sideways, out of the way of anything.
    c.vx = c.fx * 11
    c.vy = c.fy * 11
    c.tt = HOP_COOL
    c.cool = 20
    events.push({ t: "hop", c: c.id })
    return
  }
  // Bonko's second bonk, straight after a first that landed, comes in harder.
  if (c.trick && c.cast === "bonko" && c.tt > AGAIN_COOL - AGAIN_WINDOW) pow = Math.min(1, pow + 0.3)
  // Zigzag's bank: each dash may glance off one wall and carry on.
  if (c.trick && c.cast === "zigzag") c.tt = 0
  const speed = (8.5 + 7.5 * pow) * (c.boss ? 0.75 : 1)
  c.vx = c.fx * speed
  c.vy = c.fy * speed
  c.dash = Math.round(9 + 9 * pow)
  c.pow = pow
  c.cool = Math.round((0.4 + 0.5 * pow) * TICK_HZ * (c.perk === "quick" || state.cfg.modifiers.includes("quick") ? 0.6 : 1))
  // A dash leans the tower back.
  c.lvx -= c.fx * 1.6
  c.lvy -= c.fy * 1.6
  events.push({ t: "dash", c: c.id, pow })
}

/** Big Wob's full wind-up: the ground shakes and every tower near spills. */
function stomp(state: State, boss: Critter, events: Event[]): void {
  events.push({ t: "stomp", c: boss.id, x: boss.x, y: boss.y })
  for (const c of state.cs) {
    if (c === boss || !inPlay(c) || c.team === boss.team) continue
    const dx = c.x - boss.x
    const dy = c.y - boss.y
    const d = Math.hypot(dx, dy)
    if (d - c.r - boss.r > (state.angry ? 4.4 : 3.6)) continue
    const nx = d > 1e-6 ? dx / d : 1
    const ny = d > 1e-6 ? dy / d : 0
    c.vx = nx * 7
    c.vy = ny * 7
    c.dizzy = 22
    c.calm = 0
    c.lvx += nx * 3
    c.lvy += ny * 3
    if (c.shield === 0 && c.stack.length > 0) {
      // The giant slurps one straight onto its own tower; two more fly.
      const kind = c.stack.pop() as number
      boss.stack.push(kind)
      spill(state, c, Math.min(c.stack.length, 2), nx, ny, 1.8)
    }
    c.hitBy = boss.id
    c.hitAge = 0
  }
}

// ─── Bumping into each other ─────────────────────────────────────────────────

function collide(state: State, events: Event[]): void {
  const cs = state.cs
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i] as Critter
    if (!inPlay(a)) continue
    for (let j = i + 1; j < cs.length; j++) {
      const b = cs[j] as Critter
      if (!inPlay(b)) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.hypot(dx, dy)
      const min = a.r + b.r
      if (d >= min) continue
      const nx = d > 1e-6 ? dx / d : 1
      const ny = d > 1e-6 ? dy / d : 0
      const ma = massOf(a)
      const mb = massOf(b)
      const friends = a.team === b.team
      const aHits = !friends && a.dash > 0 && a.vx * nx + a.vy * ny > 3 && !hopping(b)
      const bHits = !friends && b.dash > 0 && -(b.vx * nx + b.vy * ny) > 3 && !hopping(a)
      if (aHits && bHits) clash(a, b, nx, ny, state, events)
      else if (aHits) bonk(state, a, b, nx, ny, events)
      else if (bHits) bonk(state, b, a, -nx, -ny, events)
      else {
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (rv < 0) {
          const imp = (-(1 + 0.2) * rv) / (1 / ma + 1 / mb)
          a.vx -= (imp / ma) * nx
          a.vy -= (imp / ma) * ny
          b.vx += (imp / mb) * nx
          b.vy += (imp / mb) * ny
        }
      }
      const overlap = min - d
      a.x -= nx * overlap * (mb / (ma + mb))
      a.y -= ny * overlap * (mb / (ma + mb))
      b.x += nx * overlap * (ma / (ma + mb))
      b.y += ny * overlap * (ma / (ma + mb))
    }
  }
}

function clash(a: Critter, b: Critter, nx: number, ny: number, state: State, events: Event[]): void {
  for (const [c, s] of [
    [a, -1],
    [b, 1],
  ] as const) {
    c.vx = nx * s * 6
    c.vy = ny * s * 6
    c.dash = 0
    c.dizzy = 18
    c.calm = 0
    c.st.clashes += 1
    if (c.shield === 0) spill(state, c, Math.min(1, c.stack.length), nx * s, ny * s, 1)
  }
  events.push({ t: "clash", a: a.id, b: b.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
}

/** Is there something solid just behind `v`, pushed along (nx, ny)? Then the bonk pins it. */
export function solidBehind(state: State, v: Critter, nx: number, ny: number, except: number): boolean {
  const arena = arenaOf(state)
  const px = v.x + nx * (v.r + 0.5)
  const py = v.y + ny * (v.r + 0.5)
  if (arena.edge === "wall" && edgeDistance(arena, px, py, state.shrink) > 0) return true
  for (const o of arena.obstacles) if (Math.hypot(px - o.x, py - o.y) < o.r + 0.1) return true
  if (arena.spoon > 0) {
    const s = spoonDistance(arena.spoon, state.spoon.a, px, py)
    if (s.dist < 0.45) return true
  }
  for (const c of state.cs) {
    if (c === v || c.id === except || !inPlay(c)) continue
    if (Math.hypot(px - c.x, py - c.y) < c.r + 0.05) return true
  }
  return false
}

/** How many jellies a bonk of power `pow` spills off a tower of `n`. */
export function spillCount(n: number, pow: number, pinned: boolean, grip: number, bigbonk: boolean): number {
  if (n <= 0) return 0
  let k = Math.max(1, Math.round(n * (0.06 + 0.2 * pow) * (bigbonk ? 1.25 : 1)))
  if (pinned) k = Math.round(k * 1.7) + 1
  k = Math.max(1, Math.round(k * (1 - grip)))
  return Math.min(n, k)
}

/** Of `k` jellies a bonk knocks off, how many land straight on the bonker's tray: half, and off a pinned tower every one. */
export function snatchCount(k: number, pinned = false): number {
  return pinned ? k : k >= 1 ? Math.ceil(k / 2) : 0
}

function bonk(state: State, a: Critter, v: Critter, nx: number, ny: number, events: Event[]): void {
  const pow = a.pow
  a.miss = 999
  const ma = massOf(a)
  const mv = massOf(v)
  a.dash = 0
  a.calm = 0
  v.calm = 0
  if (v.trick && v.cast === "clank" && v.charge > 0 && -(v.fx * nx + v.fy * ny) > 0.3) {
    // Clank's shell: winding up, facing the bonk, it turns it back. Come at it from the side.
    a.vx = -nx * 7
    a.vy = -ny * 7
    a.dizzy = 30
    a.calm = 0
    a.lvx -= nx * 3
    a.lvy -= ny * 3
    if (a.shield === 0) spill(state, a, Math.min(1, a.stack.length), -nx, -ny, 1.2)
    a.hitBy = v.id
    a.hitAge = 0
    events.push({ t: "block", a: a.id, v: v.id, x: (a.x + v.x) / 2, y: (a.y + v.y) / 2 })
    return
  }
  if (v.shield > 0 || (v.boss && pow < (state.angry ? 0.55 : 0.7))) {
    // Just back in: a bubble, nothing spills. The giant shrugs off anything but a big wind-up.
    a.vx = -nx * 3
    a.vy = -ny * 3
    v.vx += nx * 3
    v.vy += ny * 3
    events.push({ t: "shrug", a: a.id, v: v.id, x: v.x, y: v.y })
    return
  }
  const pinned = solidBehind(state, v, nx, ny, a.id)
  const grip = Math.min(0.8, v.grip + (v.perk === "sticky" ? 0.4 : 0))
  let k = spillCount(v.stack.length, pow, pinned, grip, a.perk === "bigbonk")
  if (v.perk === "bouncy" && k > 1) k -= 1
  const push = (5.5 + 6 * pow) * Math.max(0.5, Math.min(1.6, (2 * ma) / (ma + mv))) * (v.perk === "bouncy" ? 1.35 : 1) * (state.cfg.modifiers.includes("moon") ? 1.3 : 1)
  if (pinned) {
    v.vx = nx * 1.2
    v.vy = ny * 1.2
    a.vx = -nx * 4.5
    a.vy = -ny * 4.5
  } else {
    v.vx = nx * push + v.vx * 0.2
    v.vy = ny * push + v.vy * 0.2
    a.vx = a.vx * 0.15 - nx * 2.5
    a.vy = a.vy * 0.15 - ny * 2.5
  }
  v.dizzy = v.perk === "bouncy" ? 10 : Math.round((0.3 + 0.3 * pow) * TICK_HZ)
  v.charge = 0
  v.hitBy = a.id
  v.hitAge = 0
  v.lvx += nx * (2 + 3 * pow)
  v.lvy += ny * (2 + 3 * pow)
  // The bonker snatches a share straight onto its own tray; the rest fly. A pin, and Snoot's swipe, take them all.
  const snatched = a.trick && a.cast === "snoot" ? k : snatchCount(k, pinned)
  for (let i = 0; i < snatched; i++) {
    const kind = v.stack.pop()
    if (kind === undefined) break
    a.stack.push(kind)
    a.st.steals += 1
    if (kind === GOLD || kind === STAR) a.st.golds += 1
  }
  a.st.best = Math.max(a.st.best, score(a))
  spill(state, v, k - snatched, nx, ny, 1 + pow)
  v.st.hits += 1
  if (k > 0) a.st.bonks += 1
  if (pinned) a.st.pins += 1
  if (a.trick && a.cast === "bonko" && k > 0 && a.tt === 0) {
    a.cool = 0
    a.tt = AGAIN_COOL
    events.push({ t: "again", c: a.id })
  }
  if (a.trick && a.cast === "gloop" && pow >= 0.75) {
    // Gloop's jam: a big shove leaves a sticky puddle where it landed.
    if (state.jam.length >= 3) state.jam.shift()
    state.jam.push({ x: v.x, y: v.y, t: JAM_TICKS, by: a.id })
    events.push({ t: "jam", c: a.id, x: v.x, y: v.y })
  }
  events.push({ t: "bonk", a: a.id, v: v.id, k, snatched, pinned, pow, x: (a.x + v.x) / 2, y: (a.y + v.y) / 2, nx, ny })
}

/** Jellies fly off the top of a tower, mostly the way it was pushed. */
function spill(state: State, c: Critter, k: number, nx: number, ny: number, force: number): void {
  const base = Math.atan2(ny, nx)
  for (let i = 0; i < k; i++) {
    const kind = c.stack.pop()
    if (kind === undefined) return
    const angle = base + range(state.rng, -1.9, 1.9)
    const speed = range(state.rng, 1.5, 3.1) * Math.min(1.5, force)
    state.ps.push({
      id: state.nextId++,
      k: kind,
      x: c.x,
      y: c.y,
      z: 1 + c.stack.length * 0.18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      vz: range(state.rng, 4.2, 6.4),
      from: c.id,
      lock: SPILL_LOCK,
      wash: 0,
    })
  }
}

// ─── The arena's edges and what stands in it ─────────────────────────────────

function bounds(state: State, arena: Arena, c: Critter, events: Event[]): void {
  const scale = state.shrink
  const e = edgeDistance(arena, c.x, c.y, scale)
  if (arena.edge === "wall") {
    if (e + c.r > 0) {
      const [nx, ny] = edgeNormal(arena, c.x, c.y, scale)
      const push = e + c.r
      c.x -= nx * push
      c.y -= ny * push
      const vn = c.vx * nx + c.vy * ny
      if (vn > 0) {
        if (bank(c, nx, ny, vn, events)) {
          // Zigzag glanced off and carries on.
        } else {
          if (c.dash > 0 && vn > 6) events.push({ t: "thud", c: c.id, x: c.x + nx * c.r, y: c.y + ny * c.r })
          const bounce = c.perk === "bouncy" ? 0.8 : 0.35
          c.vx -= (1 + bounce) * vn * nx
          c.vy -= (1 + bounce) * vn * ny
          if (c.dash > 0) c.dash = 0
        }
      }
    }
  } else {
    const grip = state.cfg.favour?.id === c.id ? (state.cfg.favour.grip ?? 0) : 0
    if (grip > 0 && e > -1.3 && c.dizzy === 0 && c.dash === 0 && c.hitAge > 45) {
      // The quiet help on a slippery edge: a young child's feet dig in a little before the water.
      const [nx, ny] = edgeNormal(arena, c.x, c.y, scale)
      const vn = c.vx * nx + c.vy * ny
      if (vn > 0) {
        const k = grip * (e > -0.5 ? 0.3 : 0.12)
        c.vx -= nx * vn * k
        c.vy -= ny * vn * k
      }
    }
    if (e > 0.12) {
      goOut(state, arena, c, events)
      return
    }
  }

  for (const o of arena.obstacles) {
    const dx = c.x - o.x
    const dy = c.y - o.y
    const d = Math.hypot(dx, dy)
    const min = o.r + c.r
    if (d >= min) continue
    const nx = d > 1e-6 ? dx / d : 1
    const ny = d > 1e-6 ? dy / d : 0
    c.x = o.x + nx * min
    c.y = o.y + ny * min
    const vn = c.vx * nx + c.vy * ny
    if (o.kind === "bumper") {
      // A bouncy mushroom: it throws you off, and shakes a jelly loose if you hit it hard.
      const hard = -vn > 4
      const out = c.perk === "bouncy" ? 10.5 : 9
      c.vx += (out - vn) * nx
      c.vy += (out - vn) * ny
      c.dash = 0
      c.charge = 0
      c.dizzy = Math.max(c.dizzy, c.perk === "bouncy" ? 0 : 10)
      c.calm = 0
      c.lvx += nx * 2.5
      c.lvy += ny * 2.5
      let k = 0
      if (hard && c.shield === 0 && c.stack.length > 0) {
        k = 1
        spill(state, c, 1, nx, ny, 1.2)
      }
      c.st.bumps += 1
      events.push({ t: "bump", c: c.id, x: o.x + nx * o.r, y: o.y + ny * o.r, k })
    } else if (vn < 0 && !bank(c, -nx, -ny, -vn, events)) {
      if (c.dash > 0 && -vn > 6) events.push({ t: "thud", c: c.id, x: o.x + nx * o.r, y: o.y + ny * o.r })
      c.vx -= 1.35 * vn * nx
      c.vy -= 1.35 * vn * ny
      c.dash = 0
    }
  }

  if (arena.spoon > 0) {
    const sp = state.spoon
    const s = spoonDistance(arena.spoon, sp.a, c.x, c.y)
    const thick = 0.38
    if (s.dist < c.r + thick) {
      c.x += s.nx * (c.r + thick - s.dist)
      c.y += s.ny * (c.r + thick - s.dist)
      // The blade's own speed where it touches.
      const bx = -Math.sin(sp.a) * sp.w * s.t
      const by = Math.cos(sp.a) * sp.w * s.t
      const bn = bx * s.nx + by * s.ny
      const vn = c.vx * s.nx + c.vy * s.ny
      if (vn < bn) {
        const hit = bn - vn
        c.vx += (bn - vn) * s.nx * 1.4
        c.vy += (bn - vn) * s.ny * 1.4
        if (hit > 2.4 && c.shield === 0 && c.stack.length > 0 && c.calm > 30) {
          spill(state, c, 1, s.nx, s.ny, 1)
          c.calm = 0
          events.push({ t: "whomp", c: c.id, x: c.x, y: c.y })
        }
        c.dash = 0
      }
    }
  }
}

/** Zigzag's bank: a dash meeting a wall (outward normal n, speed vn into it) glances off once and carries on. */
function bank(c: Critter, nx: number, ny: number, vn: number, events: Event[]): boolean {
  if (!c.trick || c.cast !== "zigzag" || c.dash === 0 || c.tt > 0) return false
  c.vx -= 2 * vn * nx
  c.vy -= 2 * vn * ny
  c.fx = c.vx / (Math.hypot(c.vx, c.vy) || 1)
  c.fy = c.vy / (Math.hypot(c.vx, c.vy) || 1)
  c.dash = Math.max(c.dash, 10)
  c.tt = 30
  events.push({ t: "bank", c: c.id, x: c.x + nx * c.r, y: c.y + ny * c.r })
  return true
}

function goOut(state: State, arena: Arena, c: Critter, events: Event[]): void {
  const lost = c.stack.length
  c.had = [...c.stack]
  c.hadIds = []
  const by = c.hitBy >= 0 && c.hitAge < CREDIT_TICKS ? c.hitBy : -1
  events.push({ t: "splash", c: c.id, by, x: c.x, y: c.y, lost })
  // The jellies float back to the shore (or drop back out of the clouds) a little later.
  for (const k of c.stack) {
    const [sx, sy] = shorePoint(state, arena)
    c.hadIds.push(state.nextId)
    state.ps.push({ id: state.nextId++, k, x: sx, y: sy, z: 4, vx: 0, vy: 0, vz: 0, from: c.id, lock: 0, wash: Math.round(range(state.rng, 0.8, 3.2) * TICK_HZ) })
  }
  c.stack = []
  c.out = OUT_TICKS
  c.charge = 0
  c.dash = 0
  c.dizzy = 0
  c.vx = 0
  c.vy = 0
  c.lx = c.ly = c.lvx = c.lvy = 0
  c.st.splashes += 1
  if (by >= 0) (state.cs[by] as Critter).st.splashed += 1
  if (state.cfg.mode === "splash") {
    c.hearts = Math.max(0, c.hearts - 1)
    if (c.hearts === 0) {
      c.gone = true
      c.goneAt = state.tick
      events.push({ t: "gone", c: c.id })
    }
  }
}

function shorePoint(state: State, arena: Arena): [number, number] {
  for (let tries = 0; tries < 20; tries++) {
    const angle = range(state.rng, 0, Math.PI * 2)
    const x = Math.cos(angle) * arena.w * 0.5
    const y = Math.sin(angle) * arena.d * 0.5
    // Walk in from the edge to a little inside it.
    for (let f = 1; f > 0.2; f -= 0.05) {
      if (edgeDistance(arena, x * f, y * f, state.shrink) < -1) return [x * f, y * f]
    }
  }
  return [0, 0]
}

/** The tower: too far a lean and the top jelly slides off. */
function wobble(state: State, c: Critter, events: Event[]): void {
  c.calm += 1
  const lean = Math.hypot(c.lx, c.ly)
  if (c.dizzy > 0 || c.calm < 20) return
  if (lean > leanLimit(c, state)) {
    const nx = c.lx / lean
    const ny = c.ly / lean
    spill(state, c, 1, nx, ny, 0.8)
    c.lx *= 0.55
    c.ly *= 0.55
    c.lvx *= 0.3
    c.lvy *= 0.3
    events.push({ t: "topple", c: c.id })
  }
}

// ─── Jellies ─────────────────────────────────────────────────────────────────

function pieces(state: State, arena: Arena, events: Event[]): void {
  const scale = state.shrink
  const cs = state.cs
  const keep: Piece[] = []
  for (const p of state.ps) {
    if (p.wash > 0) {
      p.wash -= 1
      keep.push(p)
      continue
    }
    if (p.lock > 0) p.lock -= 1
    // Flight and bounce.
    if (p.z > 0 || p.vz > 0) {
      // The big golden jelly floats down slowly, for everyone to see and race to.
      p.vz -= (p.k === STAR && p.from === -1 ? 4.2 : state.cfg.modifiers.includes("moon") ? 6 : 18) * DT
      p.z += p.vz * DT
      if (p.z <= 0) {
        p.z = 0
        if (p.vz < -3) events.push({ t: "land", k: p.k, x: p.x, y: p.y })
        p.vz = -p.vz * 0.32
        if (p.vz < 1.2) p.vz = 0
        p.vx *= 0.6
        p.vy *= 0.6
      }
    } else {
      const f = Math.max(0, 1 - 5 * DT)
      p.vx *= f
      p.vy *= f
      // Gobbo's slurp: winding up, it breathes in, and jellies near slide to it.
      for (const c of cs) {
        if (!c.trick || c.cast !== "gobbo" || c.charge < 8 || !inPlay(c)) continue
        const dx = c.x - p.x
        const dy = c.y - p.y
        const d = Math.hypot(dx, dy)
        if (d < 3.4 && d > 0.05 && !(p.lock > 0 && p.from === c.id)) {
          p.vx += (dx / d) * 16 * DT
          p.vy += (dy / d) * 16 * DT
        }
      }
    }
    const [cx, cy] = p.z === 0 ? carried(state, arena, p.x, p.y, null) : [0, 0]
    p.x += (p.vx + cx) * DT
    p.y += (p.vy + cy) * DT
    // Edges.
    const e = edgeDistance(arena, p.x, p.y, scale)
    if (arena.edge === "wall") {
      if (e + 0.22 > 0) {
        const [nx, ny] = edgeNormal(arena, p.x, p.y, scale)
        p.x -= nx * (e + 0.22)
        p.y -= ny * (e + 0.22)
        const vn = p.vx * nx + p.vy * ny
        if (vn > 0) {
          p.vx -= 1.5 * vn * nx
          p.vy -= 1.5 * vn * ny
        }
      }
    } else if (e > 0.1 && p.z < 0.3) {
      const [sx, sy] = shorePoint(state, arena)
      p.x = sx
      p.y = sy
      p.z = 4
      p.vx = p.vy = p.vz = 0
      p.wash = Math.round(range(state.rng, 1, 2.5) * TICK_HZ)
      keep.push(p)
      continue
    }
    for (const o of arena.obstacles) {
      const dx = p.x - o.x
      const dy = p.y - o.y
      const d = Math.hypot(dx, dy)
      if (d < o.r + 0.22 && p.z < 0.8) {
        const nx = d > 1e-6 ? dx / d : 1
        const ny = d > 1e-6 ? dy / d : 0
        p.x = o.x + nx * (o.r + 0.22)
        p.y = o.y + ny * (o.r + 0.22)
        const vn = p.vx * nx + p.vy * ny
        if (vn < 0) {
          p.vx -= 1.6 * vn * nx
          p.vy -= 1.6 * vn * ny
        }
      }
    }
    if (arena.spoon > 0 && p.z < 0.8) {
      const s = spoonDistance(arena.spoon, state.spoon.a, p.x, p.y)
      if (s.dist < 0.6) {
        p.x += s.nx * (0.6 - s.dist)
        p.y += s.ny * (0.6 - s.dist)
        const bx = -Math.sin(state.spoon.a) * state.spoon.w * s.t
        const by = Math.cos(state.spoon.a) * state.spoon.w * s.t
        p.vx = bx * 1.1
        p.vy = by * 1.1
      }
    }

    // Grabbed? Critters take turns at being first, so nobody always wins a tie.
    let taken = false
    if (p.z < 0.6 && state.phase === "play") {
      for (let n = 0; n < cs.length && !taken; n++) {
        const c = cs[(n + state.tick) % cs.length] as Critter
        if (!inPlay(c) || (p.lock > 0 && p.from === c.id) || c.dizzy > 0) continue
        const reach = c.r + 0.3 + (c.perk === "magnet" ? 0.55 : 0)
        const dx = p.x - c.x
        const dy = p.y - c.y
        const d = Math.hypot(dx, dy)
        if (c.perk === "magnet" && d < 2.4 && d > 0.01) {
          p.vx -= (dx / d) * 9 * DT
          p.vy -= (dy / d) * 9 * DT
        }
        if (d < reach) {
          c.stack.push(p.k)
          c.st.grabs += 1
          if (p.k === GOLD || p.k === STAR) c.st.golds += 1
          const steal = p.from >= 0 && p.from !== c.id
          if (steal) c.st.steals += 1
          c.st.best = Math.max(c.st.best, score(c))
          c.lvy -= 0.6
          events.push({ t: "grab", c: c.id, k: p.k, steal, n: c.stack.length })
          taken = true
        }
      }
    }
    if (!taken) keep.push(p)
  }
  state.ps = keep
}

/** Jellies to keep on the floor: more critters, more jellies. */
export function loosetarget(state: State): number {
  const n = state.cs.filter(inPlay).length
  let t = 4 + n * 1.6
  if (state.cfg.modifiers.includes("rain")) t *= 1.6
  return Math.round(t)
}

function spawn(state: State, arena: Arena): void {
  if (state.hap.rain > 0) {
    // Jelly rain: a jelly every few ticks, everywhere, until there are plenty.
    let loose = 0
    for (const p of state.ps) if (p.from === -1 && p.wash === 0) loose += 1
    if (state.hap.rain % 7 === 0 && loose < loosetarget(state) * 3) spawnPiece(state, false, true)
  }
  if (state.spawnIn > 0) {
    state.spawnIn -= 1
    return
  }
  let loose = 0
  for (const p of state.ps) if (p.from === -1 && p.wash === 0) loose += 1
  if (loose >= loosetarget(state)) return
  spawnPiece(state, false)
  // About a jelly every five seconds for each critter, quicker in the rush.
  const every = Math.round(300 / Math.max(4, state.cs.filter(inPlay).length))
  state.spawnIn = state.rush ? Math.round(every * 0.55) : every
  void arena
}

function spawnPiece(state: State, opening: boolean, anywhere = false): void {
  const arena = arenaOf(state)
  let goldChance = state.rush ? 0.22 : 0.05
  if (state.cfg.modifiers.includes("gold")) goldChance *= 3
  if (state.cfg.mode === "first") goldChance = 0.04
  const k = rand(state.rng) < goldChance ? GOLD : int(state.rng, KINDS)
  let x = 0
  let y = 0
  const favour = state.cfg.favour
  const near = favour && !opening ? (state.cs[favour.id] as Critter | undefined) : undefined
  const leader = standings(state)[0]
  const help = !anywhere && near && inPlay(near) && (favour?.always || near.st.bonks > 0) && leader && leader.id !== near.id && rand(state.rng) < (favour?.chance ?? 0)
  for (let tries = 0; tries < 30; tries++) {
    if (help && near) {
      const angle = range(state.rng, 0, Math.PI * 2)
      const d = range(state.rng, 1.6, 4)
      x = near.x + Math.cos(angle) * d
      y = near.y + Math.sin(angle) * d
    } else {
      x = range(state.rng, -arena.w / 2, arena.w / 2)
      y = range(state.rng, -arena.d / 2, arena.d / 2)
    }
    if (edgeDistance(arena, x, y, state.shrink) > -1.2) continue
    if (arena.obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + 0.6)) continue
    if (arena.spoon > 0 && Math.hypot(x, y) < 0.9) continue
    if (state.cs.some((c) => inPlay(c) && Math.hypot(x - c.x, y - c.y) < c.r + 0.5)) continue
    break
  }
  if (edgeDistance(arena, x, y, state.shrink) > -1) {
    x = 0
    y = 0
  }
  state.ps.push({ id: state.nextId++, k, x, y, z: opening ? 0 : 7, vx: 0, vy: 0, vz: 0, from: -1, lock: 0, wash: 0 })
}

// ─── Timers ──────────────────────────────────────────────────────────────────

function timers(state: State, arena: Arena, events: Event[]): void {
  let leader: Critter | null = null
  let top = 0
  for (const c of state.cs) {
    if (c.cool > 0) c.cool -= 1
    if (c.miss < 999) c.miss += 1
    if (c.dash > 0) {
      c.dash -= 1
      if (c.dash === 0) {
        // It hit nothing. Once is free; again straight after, and the top slides off. Not in a child's first rounds.
        if (c.miss < SLIP_TICKS && !state.cfg.favour?.always && c.stack.length > 3 && !c.boss) {
          spill(state, c, SLIP_JELLIES, -c.fx, -c.fy, 0.8)
          events.push({ t: "topple", c: c.id })
        }
        c.miss = 0
      }
    }
    if (c.dizzy > 0) c.dizzy -= 1
    if (c.shield > 0) c.shield -= 1
    if (c.tt > 0) c.tt -= 1
    if (c.hitAge < 10_000) c.hitAge += 1
    const s = score(c)
    if (s > top) {
      top = s
      leader = c
    }
    // The child is out for good, and no second chance came: the round does not keep it waiting.
    if (c.gone && c.ghost && state.tick - c.goneAt === OUT_TICKS) state.left = Math.min(state.left, GHOST_LEFT)
    if (c.out > 0 && !c.gone) {
      c.out -= 1
      if (c.out === 0) {
        const [hx, hy] = freeHome(state, arena, c)
        c.x = hx
        c.y = hy
        c.vx = c.vy = 0
        c.shield = SHIELD_TICKS
        c.hitBy = -1
        events.push({ t: "back", c: c.id })
      }
    }
  }
  if (leader) leader.st.lead += 1
  if (state.jam.length > 0) {
    for (const j of state.jam) j.t -= 1
    state.jam = state.jam.filter((j) => j.t > 0)
  }
}

function freeHome(state: State, arena: Arena, c: Critter): [number, number] {
  const candidates: (readonly [number, number])[] = [[c.hx, c.hy], ...arena.homes]
  for (const [x, y] of candidates) {
    const sx = x * Math.min(1, state.shrink * 0.95)
    const sy = y * Math.min(1, state.shrink * 0.95)
    if (state.cs.every((o) => o === c || !inPlay(o) || Math.hypot(o.x - sx, o.y - sy) > o.r + c.r + 0.4)) return [sx, sy]
  }
  return [c.hx * state.shrink * 0.9, c.hy * state.shrink * 0.9]
}

// ─── A second chance ─────────────────────────────────────────────────────────

/**
 * A critter just out of play gets a second chance (the child answered a
 * problem): the whole tower it held comes home to its tray (whatever washed
 * up meanwhile leaves the floor; what a rival already took, it keeps), it is
 * back in Splash Out with one heart, and it pops up next tick at its home
 * pad, shielded. Like an input, this is a change to the round from outside;
 * a rooms service would send it as one. False if there is nothing to do.
 */
export function revive(state: State, id: number): boolean {
  const c = state.cs[id]
  if (!c || state.phase !== "play" || c.out === 0) return false
  const ids = new Set(c.hadIds)
  c.stack = [...c.had]
  state.ps = state.ps.filter((p) => !ids.has(p.id))
  c.had = []
  c.hadIds = []
  if (c.gone) {
    c.gone = false
    c.goneAt = 0
    c.hearts = 1
  }
  c.out = 1
  return true
}

/**
 * The bell comes sooner: at most `seconds` left (the host's time ran out and
 * gave the open round a short grace). The rush starts as usual if it has not.
 */
export function hurry(state: State, seconds: number): void {
  if (state.cfg.endless || state.phase === "done") return
  state.left = Math.min(state.left, Math.round(seconds * TICK_HZ))
}

// ─── Saving and restoring a round ────────────────────────────────────────────

/** The whole round as text. */
export function serialise(state: State): string {
  return JSON.stringify(state)
}

/** A round back from text. Throws on anything that is not a round. */
export function restore(text: string): State {
  const state = JSON.parse(text) as State
  if (state?.v !== 1 || !Array.isArray(state.cs) || !Array.isArray(state.ps) || typeof state.rng?.s !== "number") throw new Error("not a Wobblejam round")
  // A round kept by an earlier version has none of these yet.
  state.hap ??= { next: 0, warned: -1, rain: 0, squeeze: 0, x: 0, y: 0 }
  state.jam ??= []
  state.angry ??= false
  for (const c of state.cs) {
    c.trick ??= false
    c.tt ??= 0
    c.goneAt ??= 0
    c.miss ??= 999
    c.early ??= false
    c.ghost ??= false
    c.had ??= []
    c.hadIds ??= []
  }
  return state
}

/** A short fingerprint of a round, for checking two runs agree. */
export function fingerprint(state: State): string {
  const text = serialise(state)
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}
