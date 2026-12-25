// A place and how it moves on: earning, buying, geysers, rushes, visitors,
// crates, goals, the move to a new mountain. Pure and deterministic (its
// random numbers come from a seed in the state), with no DOM and no clock of
// its own: the game passes the seconds in, the tests and the simulated
// players pass them in faster.

import { commonsAt, friendship, guestsOf, perkPower, raresAt, type Species, SPECIES, sparkleProgress, sparkling, speciesById } from "./dragons.ts"
import {
  AWAY_HOURS,
  AWAY_SECONDS,
  charmChoices,
  climb,
  GEYSER_TAP,
  GEYSERS,
  geyserLevelCost,
  geyserLump,
  geyserPeriod,
  HURRY_BONUS,
  HURRY_FALL,
  HURRY_TAP,
  leastScales,
  levelCost,
  mountainPay,
  moveNeed,
  nestRooms,
  otterCost,
  priceScale,
  RUSH_CAP,
  RUSH_MULT,
  SCALE_BONUS,
  STATIONS,
  scalesFor,
  stationCap,
  stationValue,
  TAP_WORK,
} from "./economy.ts"
import { emptyCounts, GOAL_SETS, type Goal, goalBegun, goalDone, makeGoals, renewGoals, type SessionCounts } from "./goals.ts"
import { type Card, cardFor } from "./cards.ts"
import { placeAt, partsLoose, SCRUBS, SLEEPER_PARTS, type Twist } from "./places.ts"
import {
  FESTIVAL_SECONDS,
  festivalEvery,
  fireworksFor,
  found,
  kitchenMult,
  poolGuests,
  poolShare,
  roofMult,
  shopMult,
  teaMult,
  WING_COUNT,
  WINGS,
  wingCost,
  wishEvery,
} from "./wings.ts"

export const STATION_COUNT = STATIONS.length

/** How sharply the slowest station holds the line back: flow = (mean of cap^-k)^(-1/k). */
export const LINE_SHAPE = 3
export const GEYSER_COUNT = GEYSERS.length

/** One run on one mountain: everything a move starts over. */
export type Run = {
  pearls: number
  /** Pearls earned on this mountain, all told (for golden scales). */
  earned: number
  /** Station levels; 0 is not open yet. */
  lv: number[]
  /** Otters at each station. */
  ot: number[]
  /** Otters bought at each station (the gifted ones are free and do not raise the price). */
  bought: number[]
  /** Geyser levels; 0 is not built. */
  gl: number[]
  /** Geyser fill, 0..1. */
  gf: number[]
  /** Seconds of rush left. */
  rush: number
  /** The splash gauge, 0..1. */
  hurry: number
  /** Garden places' levels on this mountain; 0 is not open (or not found). */
  wl: number[]
  /** What everything costs here on top of the mountain's own prices, weighed when the springs moved in (`tollFor`). */
  toll: number
  /** Seconds played on this mountain, and the part of the toll that makes the next one easier after a slow one (never above 1). */
  played: number
  pace: number
  /** Begun before the third version: until the next move, friends who help in the same way multiply here, as they did. */
  once: boolean
}

export type Visitor = { readonly species: string }

export type State = {
  v: 1
  run: Run
  /** Moves made: 0 is Ember Peak. */
  mountain: number
  /** Golden scales, kept for good. */
  scales: number
  /** Charms taken, by id: how many times. */
  charms: Record<string, number>
  /** The dragon friend in each nest, by species id ("" empty). */
  nests: string[]
  /** Visits by species: baths for commons (fractions add up), greetings for rares. */
  book: Record<string, number>
  life: { earned: number; dragons: number; goals: number; visitors: number; crates: number; eruptions: number; best: number }
  visitor: Visitor | null
  /** Seconds of play until the next visitor. */
  visitorIn: number
  /** A crate waiting on the dock. */
  crate: boolean
  crateIn: number
  /** Seconds of festival night left, seconds until the next, and fireworks left to catch. */
  festival: number
  festivalIn: number
  fireworks: number
  /** A wish waiting at the Wishing Well, and seconds until the next. */
  wish: boolean
  wishIn: number
  /** The Great Sleeper: parts scrubbed clean, splashes on the next, and the mountain that is the Moon (0: not yet). */
  great: number
  scrub: number
  moon: number
  goals: Goal[]
  counts: SessionCounts
  /** The random seed. */
  seed: number
}

export const newRun = (): Run => ({
  pearls: 0,
  earned: 0,
  lv: [1, 0, 0, 0, 0],
  ot: [0, 0, 0, 0, 0],
  bought: [0, 0, 0, 0, 0],
  gl: [0, 0, 0],
  gf: [0, 0, 0],
  rush: 0,
  hurry: 0,
  wl: WINGS.map(() => 0),
  toll: 1,
  played: 0,
  pace: 1,
  once: false,
})

export function newState(seed = 1): State {
  const s: State = {
    v: 1,
    run: newRun(),
    mountain: 0,
    scales: 0,
    charms: {},
    nests: [],
    book: {},
    life: { earned: 0, dragons: 0, goals: 0, visitors: 0, crates: 0, eruptions: 0, best: 0 },
    visitor: null,
    visitorIn: 75,
    crate: false,
    crateIn: 120,
    festival: 0,
    festivalIn: 60,
    fireworks: 0,
    wish: false,
    wishIn: 60,
    great: 0,
    scrub: 0,
    moon: 0,
    goals: [],
    counts: emptyCounts(),
    seed: seed >>> 0 || 1,
  }
  s.goals = makeGoals(s)
  return s
}

// ─── Random numbers: mulberry32 over the state's seed ─────────────────────────

export function random(s: State): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0
  let t = s.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function pickWeighted<T>(s: State, items: readonly T[], weight: (t: T) => number): T {
  let total = 0
  for (const i of items) total += weight(i)
  let r = random(s) * total
  for (const i of items) {
    r -= weight(i)
    if (r <= 0) return i
  }
  return items[items.length - 1] as T
}

// ─── Perks, charms and multipliers ───────────────────────────────────────────

const charm = (s: State, id: string) => s.charms[id] ?? 0

/** The friends in the nests, with their friendship level. */
export function friends(s: State): { species: Species; k: number }[] {
  const out: { species: Species; k: number }[] = []
  for (const id of s.nests) {
    const sp = id ? speciesById(id) : null
    if (!sp) continue
    const k = friendship(sp, s.book[id] ?? 0)
    if (k >= 0) out.push({ species: sp, k })
  }
  return out
}

/** The ways a friend helps: one for each station it lifts, or its one way. */
const waysOf = (sp: Species): string[] => (sp.perk.kind === "value" ? sp.perk.stations.map((i) => `value ${i}`) : [sp.perk.kind])

/** Whether a friend not in a nest would help in a way none of the nests' friends does yet, the one it might take the place of among them. */
export function newHelp(s: State, sp: Species): boolean {
  if (s.nests.includes(sp.id)) return false
  const had = new Set(s.nests.flatMap((id) => (id ? waysOf(speciesById(id) as Species) : [])))
  return waysOf(sp).some((way) => !had.has(way))
}

/** Whether an empty nest is worth a look: a friend met would bring a new way to help. */
export const nestCalls = (s: State): boolean => s.nests.slice(0, roomCount(s)).includes("") && metSpecies(s).some((sp) => newHelp(s, sp))

/**
 * What the friends in the nests do together, by way of helping: the best of a
 * kind helps in full, a second of the same kind two thirds as much, a third half,
 * and different ways multiply. So a mix of friends does most, and there is a
 * choice to make at every nest. `once` is what they did in the versions where
 * every one multiplied, and still do on a mountain begun then (`run.once`).
 */
function friendsHelp(s: State): Map<string, { now: number; once: number }> {
  const extras = new Map<string, number[]>()
  for (const { species, k } of friends(s)) {
    const p = species.perk
    for (const key of waysOf(species)) extras.set(key, [...(extras.get(key) ?? []), perkPower(p, k) - 1])
  }
  const out = new Map<string, { now: number; once: number }>()
  for (const [key, all] of extras) {
    all.sort((x, y) => y - x)
    out.set(key, { now: 1 + all.reduce((n, x, i) => n + x / (1 + i / 2), 0), once: all.reduce((n, x) => n * (1 + x), 1) })
  }
  return out
}

/** Every number the place's speed and prices are multiplied by, from scales, charms and friends. */
export type Mults = {
  all: number
  station: number[]
  otters: number
  geyserSpeed: number
  geyserLump: number
  rushLength: number
  splash: number
  away: number
  awayHours: number
  visitors: number
  /** The Tea House's tips: the baths pay this many times as much. */
  tea: number
}

/** Seconds on one mountain after which the springs quietly begin to pay more, twice as much with each HELP_DOUBLES: nobody is stuck on one. */
export const HELP_AFTER = 1500
export const HELP_DOUBLES = 200
export const helpAfter = (played: number): number => 2 ** Math.min(200, Math.max(0, played - HELP_AFTER) / HELP_DOUBLES)

/** What is different about the mountain the springs are on. */
export const twistOf = (s: State): Twist => placeAt(s.mountain, s.moon).twist

export function mults(s: State): Mults {
  const t = twistOf(s)
  const m: Mults = {
    all: (1 + SCALE_BONUS * s.scales) * 2 ** charm(s, "soap") * mountainPay(s.mountain) * (t.all ?? 1),
    station: t.station ? [...t.station] : [1, 1, 1, 1, 1],
    otters: 1.5 ** charm(s, "paws"),
    geyserSpeed: 1.5 ** charm(s, "rocks") * (t.geyserSpeed ?? 1),
    geyserLump: 2 ** charm(s, "rocks") * (t.geyserLump ?? 1),
    rushLength: 1.5 ** charm(s, "rush") * (t.rush ?? 1),
    splash: 2 ** charm(s, "splash") * (t.splash ?? 1),
    away: t.away ?? 1,
    awayHours: AWAY_HOURS + 3 * charm(s, "warm"),
    visitors: 2 ** charm(s, "lantern") * (t.visitors ?? 1),
    tea: 1,
  }
  m.all *= helpAfter(s.run.played)
  // The garden's places on this mountain.
  const wl = s.run.wl
  for (let w = 0; w < WING_COUNT; w++) {
    const lv = wl[w] ?? 0
    if (lv <= 0) continue
    const def = WINGS[w] as (typeof WINGS)[number]
    if (def.kind === "tea") m.tea *= teaMult(lv)
    else if (def.kind === "roof") m.all *= roofMult(lv)
    else if (def.kind === "kitchen") m.otters *= kitchenMult(lv)
    else if (def.kind === "shop") m.all *= shopMult(lv, collection(s))
  }
  const help = friendsHelp(s)
  const of = (kind: string) => help.get(kind)?.[s.run.once ? "once" : "now"] ?? 1
  m.station = m.station.map((x, i) => x * of(`value ${i}`))
  m.otters *= of("otters")
  m.geyserSpeed *= of("geyserSpeed")
  m.geyserLump *= of("geyserLump")
  m.rushLength *= of("rush")
  m.splash *= of("splash")
  m.away *= of("away")
  m.all *= of("all")
  m.visitors *= of("visitors")
  return m
}

// ─── What the place earns ────────────────────────────────────────────────────

export type Rates = {
  /** Dragons a second each station could wash. */
  caps: number[]
  /** Dragons a second down the line: held back most by the slowest open station (LINE_SHAPE). */
  flow: number
  /** The slowest open station (the one with the queue), or -1 before any otter. */
  slowest: number
  /** Pearls a dragon pays, multipliers included (not rush or splash). */
  perDragon: number
  /** Pearls a second from the bathhouse, without rush or splash (the garden's pools included). */
  baths: number
  /** Of that, pearls a second from the garden's pools. */
  pools: number
  /** Pearls a second from the geysers' bursts, on average. */
  geysers: number
  /** The share of the time a rush is on, on average. */
  rushShare: number
  /** Pearls a second on average with nobody tapping: what away time earns at. */
  average: number
  /** How many times over the line pays now because it runs smoothly: 1 to 1 + SMOOTH_PAY. For whoever plays: what comes while away, and the gifts, do not count it. */
  smooth: number
  mults: Mults
}

/**
 * A line with nobody held up is worth more: the dragons tip, up to as much
 * again when every station keeps up with every other. By the square of how
 * near the slowest comes to the whole line's pace: that is the steepest it can
 * be with no purchase ever paying less than nothing, for the pay is then
 * flow + slowest² / flow, and that never falls as either grows.
 */
export const SMOOTH_PAY = 1
/** From here on the line is said to be smooth; under it, that the dragons wait, and where. */
export const SMOOTH_ENOUGH = 1.5
export function smoothPay(caps: readonly number[], flow: number): number {
  const open = caps.filter((c) => c > 0)
  if (open.length < 2 || flow <= 0) return 1
  return 1 + SMOOTH_PAY * Math.min(1, Math.min(...open) / flow) ** 2
}

export function rates(s: State, m: Mults = mults(s)): Rates {
  const r = s.run
  const caps: number[] = []
  let least = Number.POSITIVE_INFINITY
  let slowest = -1
  let inverse = 0
  let open = 0
  let perDragon = 0
  for (let i = 0; i < STATION_COUNT; i++) {
    const lv = r.lv[i] as number
    if (lv <= 0) {
      caps.push(0)
      continue
    }
    const def = STATIONS[i] as (typeof STATIONS)[number]
    const cap = stationCap(def, r.ot[i] as number) * m.otters
    caps.push(cap)
    if (cap < least) {
      least = cap
      slowest = i
    }
    inverse += cap > 0 ? cap ** -LINE_SHAPE : Number.POSITIVE_INFINITY
    open += 1
    perDragon += stationValue(def, lv) * (m.station[i] as number)
  }
  // The line goes as fast as its stations together allow, held back most by
  // the slowest: a power mean leaning to the minimum, so every otter hired
  // helps and help at the queue helps most.
  const flow = open > 0 && Number.isFinite(inverse) ? (inverse / open) ** (-1 / LINE_SHAPE) : 0
  perDragon *= m.all * m.tea
  const line = flow * perDragon
  // The garden's pools: their own guests, beside the main line.
  let share = 0
  for (let w = 0; w < WING_COUNT; w++) if ((WINGS[w] as (typeof WINGS)[number]).kind === "pool") share += poolShare(r.wl[w] ?? 0)
  const pools = line * share
  const baths = line + pools
  let geysers = 0
  let rushPerSecond = 0
  for (let g = 0; g < GEYSER_COUNT; g++) {
    const lv = r.gl[g] as number
    if (lv <= 0) continue
    const def = GEYSERS[g] as (typeof GEYSERS)[number]
    const period = geyserPeriod(def, lv) / m.geyserSpeed
    geysers += (geyserLump(def, lv) * m.geyserLump * m.all) / period
    rushPerSecond += (def.rush * m.rushLength) / period
  }
  // Festival nights are a rush too.
  const fest = WINGS.findIndex((w) => w.kind === "festival")
  const festLv = r.wl[fest] ?? 0
  if (festLv > 0) rushPerSecond += FESTIVAL_SECONDS / festivalEvery(festLv)
  const rushShare = Math.min(1, rushPerSecond)
  const average = baths * (1 + (RUSH_MULT - 1) * rushShare) + geysers
  return { caps, flow, slowest: flow > 0 ? slowest : -1, perDragon, baths, pools, geysers, rushShare, average, smooth: flow > 0 ? smoothPay(caps, flow) : 1, mults: m }
}

/** Pearls a second on average for whoever plays, nobody tapping: `average`, and what a smooth line adds to it. */
export const playPay = (rt: Rates): number => rt.average + rt.baths * (rt.smooth - 1) * (1 + (RUSH_MULT - 1) * rt.rushShare)

/** How much faster a full splash gauge makes the place: charms and friends lift it, each a little less than the last. */
export const hurryBonus = (m: Mults): number => HURRY_BONUS * Math.sqrt(m.splash)

/** Pearls a second right now: rush and splash included. */
export function incomeNow(s: State, rt: Rates = rates(s)): number {
  const r = s.run
  return rt.baths * rt.smooth * (r.rush > 0 ? RUSH_MULT : 1) * (1 + hurryBonus(rt.mults) * r.hurry)
}

// ─── Moving on ───────────────────────────────────────────────────────────────

export type TickEvent =
  | { readonly kind: "burst"; readonly geyser: number; readonly pearls: number }
  | { readonly kind: "visitor"; readonly species: string }
  | { readonly kind: "crate" }
  | { readonly kind: "goal"; readonly index: number; readonly pearls: number }
  | { readonly kind: "goals" }
  | { readonly kind: "met"; readonly species: string }
  | { readonly kind: "sparkle"; readonly species: string }
  | { readonly kind: "festival" }
  | { readonly kind: "wish" }

export type TickInput = {
  /** Taps on the place this step (each a splash). */
  taps?: number
  /** Taps on each geyser this step. */
  geyserTaps?: readonly number[]
  /** Whether a crate may come (problems can be asked). */
  crates?: boolean
}

/** Where pearls stop: far past any mountain's, and short of where numbers break. */
export const MOST_PEARLS = 1e290

function earn(s: State, pearls: number): void {
  if (!(pearls > 0)) return
  s.run.pearls = Math.min(MOST_PEARLS, s.run.pearls + pearls)
  s.run.earned = Math.min(MOST_PEARLS, s.run.earned + pearls)
  s.life.earned = Math.min(MOST_PEARLS, s.life.earned + pearls)
  s.counts.earned = Math.min(MOST_PEARLS, s.counts.earned + pearls)
}

/** Move the place on by `dt` seconds of play. Returns what happened worth showing. */
export function tick(s: State, dt: number, input: TickInput = {}, rt: Rates = rates(s)): TickEvent[] {
  const events: TickEvent[] = []
  const r = s.run
  const taps = input.taps ?? 0
  // Until the move is ready: staying on costs nothing and earns no easier mountain.
  if (!canMove(s)) r.played += dt
  const m = rt.mults

  // Taps: before the first otter a tap washes; after, it splashes.
  let dragons = rt.flow * dt
  if (taps > 0) {
    s.counts.taps += taps
    if (rt.flow <= 0) dragons += taps * TAP_WORK
    r.hurry = Math.min(1, r.hurry + HURRY_TAP * taps)
  }
  const now = rt.flow * (r.rush > 0 ? RUSH_MULT : 1) * (1 + hurryBonus(m) * r.hurry)
  const bathDragons = rt.flow > 0 ? now * dt : dragons
  // The splash lifts the line's speed; a rush brings more dragons.
  // The garden's pools pay beside the line, as the number on the screen says (`incomeNow`).
  const beside = rt.baths > rt.pools ? rt.baths / (rt.baths - rt.pools) : 1
  earn(s, bathDragons * rt.perDragon * rt.smooth * beside)
  countVisits(s, bathDragons, events)
  r.hurry = Math.max(0, r.hurry - HURRY_FALL * dt)
  r.rush = Math.max(0, r.rush - dt)

  // Geysers fill and burst.
  for (let g = 0; g < GEYSER_COUNT; g++) {
    const lv = r.gl[g] as number
    if (lv <= 0) continue
    const def = GEYSERS[g] as (typeof GEYSERS)[number]
    const period = geyserPeriod(def, lv) / m.geyserSpeed
    let fill = (r.gf[g] as number) + dt / period + GEYSER_TAP * (input.geyserTaps?.[g] ?? 0)
    while (fill >= 1) {
      fill -= 1
      const pearls = geyserLump(def, lv) * m.geyserLump * m.all
      earn(s, pearls)
      r.rush = Math.min(RUSH_CAP, r.rush + def.rush * m.rushLength)
      s.life.eruptions += 1
      s.counts.bursts += 1
      events.push({ kind: "burst", geyser: g, pearls })
    }
    r.gf[g] = fill
  }

  // A special visitor, now and then: it waits at the gate to be greeted.
  if (!s.visitor) {
    s.visitorIn -= dt
    if (s.visitorIn <= 0) {
      const pool = raresAt(s.mountain)
      const sp = pickWeighted(s, pool, (x) => x.weight * ((s.book[x.id] ?? 0) < 1 ? 2 : 1))
      s.visitor = { species: sp.id }
      events.push({ kind: "visitor", species: sp.id })
    }
  }

  // A crate on the dock, when a problem could open it.
  if (input.crates && !s.crate) {
    s.crateIn -= dt
    if (s.crateIn <= 0) {
      s.crate = true
      events.push({ kind: "crate" })
    }
  }

  // The garden: pool guests, festival nights, wishes.
  for (let w = 0; w < WING_COUNT; w++) {
    const def = WINGS[w] as (typeof WINGS)[number]
    const lv = r.wl[w] ?? 0
    if (lv <= 0) continue
    if (def.kind === "pool") countGuests(s, def.id, poolGuests(lv) * dt, events)
    else if (def.kind === "festival") {
      if (s.festival > 0) {
        s.festival = Math.max(0, s.festival - dt)
        r.rush = Math.max(r.rush, Math.min(RUSH_CAP, s.festival))
        if (s.festival <= 0) s.fireworks = 0
      } else {
        s.festivalIn -= dt
        if (s.festivalIn <= 0) {
          s.festival = FESTIVAL_SECONDS
          s.festivalIn = festivalEvery(lv)
          s.fireworks = fireworksFor(lv)
          r.rush = Math.max(r.rush, FESTIVAL_SECONDS)
          events.push({ kind: "festival" })
        }
      }
    } else if (def.kind === "well" && !s.wish) {
      s.wishIn -= dt
      if (s.wishIn <= 0) {
        s.wish = true
        events.push({ kind: "wish" })
      }
    }
  }

  checkGoals(s, events)
  if (rt.average > s.life.best) s.life.best = rt.average
  return events
}

/** A pool's guests bathed: into the book, each kind by its weight. */
function countGuests(s: State, pool: string, guests: number, events: TickEvent[]): void {
  if (!(guests > 0)) return
  s.life.dragons += guests
  s.counts.dragons += guests
  const kinds = guestsOf(pool)
  let total = 0
  for (const sp of kinds) total += sp.weight
  for (const sp of kinds) addVisits(s, sp, (guests * sp.weight) / total, events)
}

/** Visits to a kind: met at one, sparkling at its mark. */
function addVisits(s: State, sp: Species, visits: number, events: TickEvent[]): void {
  const before = s.book[sp.id] ?? 0
  const after = before + visits
  s.book[sp.id] = after
  if (before < 1 && after >= 1) events.push({ kind: "met", species: sp.id })
  if (!sparkling(sp, before) && sparkling(sp, after)) events.push({ kind: "sparkle", species: sp.id })
}

/** Kinds in the book, a sparkling kind counting twice: what the Gift Shop sells. */
export function collection(s: State): number {
  let n = 0
  for (const sp of SPECIES) {
    const v = s.book[sp.id] ?? 0
    if (v >= 1) n += sparkling(sp, v) ? 2 : 1
  }
  return n
}

/** The kinds that sparkle. */
export const sparklingSpecies = (s: State): Species[] => SPECIES.filter((sp) => sparkling(sp, s.book[sp.id] ?? 0))

function countVisits(s: State, dragons: number, events: TickEvent[]): void {
  if (!(dragons > 0)) return
  s.life.dragons += dragons
  s.counts.dragons += dragons
  const pool = commonsAt(s.mountain)
  let total = 0
  for (const sp of pool) total += sp.weight
  for (const sp of pool) addVisits(s, sp, (dragons * sp.weight) / total, events)
}

// ─── Goals ───────────────────────────────────────────────────────────────────

function checkGoals(s: State, events: TickEvent[]): void {
  let all = s.goals.length > 0
  for (let i = 0; i < s.goals.length; i++) {
    const g = s.goals[i] as Goal
    if (!g.done && goalDone(s, g)) {
      g.done = true
      const pearls = g.reward
      earn(s, pearls)
      s.life.goals += 1
      events.push({ kind: "goal", index: i, pearls })
    }
    if (!g.done) all = false
  }
  if (all && s.counts.sets < GOAL_SETS) {
    s.counts.sets += 1
    s.goals = makeGoals(s)
    events.push({ kind: "goals" })
  }
}

// ─── Buying ──────────────────────────────────────────────────────────────────

export type BuyId =
  | { readonly kind: "level"; readonly station: number }
  | { readonly kind: "otter"; readonly station: number }
  | { readonly kind: "open"; readonly station: number }
  | { readonly kind: "geyser"; readonly geyser: number }
  | { readonly kind: "wing"; readonly wing: number }

export const buyKey = (b: BuyId): string => (b.kind === "geyser" ? `geyser:${b.geyser}` : b.kind === "wing" ? `wing:${b.wing}` : `${b.kind}:${b.station}`)

/**
 * One tap buys as much as is sensible: one level, or a bundle of five, ten or
 * twenty-five when that is still a small part of the purse. So a full purse is
 * spent in a few big taps, and what a child is short of is pearls, not taps:
 * there is soon a choice again.
 */
export const BUNDLES = [5, 10, 25] as const
export const BUNDLE_SHARE = 0.2

/** How many of it one tap buys now. */
export function bundleOf(s: State, b: BuyId): number {
  if (b.kind === "open" || countOf(s, b) <= 0) return 1
  const most = s.run.pearls * BUNDLE_SHARE
  let n = 1
  for (const more of BUNDLES) {
    if (costOf(s, b, more) > most) break
    n = more
  }
  return n
}

/** The price of what a tap buys now (`bundleOf`), or null when it cannot be bought (not open yet, or already open). */
export function priceOf(s: State, b: BuyId): number | null {
  if (!onSale(s, b)) return null
  return costOf(s, b, bundleOf(s, b))
}

/** How many there are of what a purchase adds to. */
function countOf(s: State, b: BuyId): number {
  const r = s.run
  switch (b.kind) {
    case "level":
    case "open":
      return r.lv[b.station] ?? 0
    case "otter":
      return r.ot[b.station] ?? 0
    case "geyser":
      return r.gl[b.geyser] ?? 0
    case "wing":
      return r.wl[b.wing] ?? 0
  }
}

/** Whether it is for sale: stations and geysers in order, each once the one before is open; garden places once found. */
function onSale(s: State, b: BuyId): boolean {
  const r = s.run
  switch (b.kind) {
    case "level":
    case "otter":
      return (r.lv[b.station] ?? 0) > 0
    case "open":
      return r.lv[b.station] === 0 && (b.station === 0 || (r.lv[b.station - 1] as number) > 0)
    case "geyser":
      return GEYSERS[b.geyser] !== undefined && ((r.gl[b.geyser] as number) > 0 || b.geyser === 0 || (r.gl[b.geyser - 1] as number) > 0)
    case "wing": {
      const def = WINGS[b.wing]
      return def !== undefined && found(def, s.mountain)
    }
  }
}

/** The price of the next `n` of it. */
function costOf(s: State, b: BuyId, n: number): number {
  const t = twistOf(s)
  const twist = (b.kind === "level" ? t.levelPrice : b.kind === "otter" ? t.otterPrice : b.kind === "wing" ? t.wingPrice : 1) ?? 1
  if (b.kind === "otter") {
    const { crew, each } = crewOf(s)
    let sum = 0
    for (let k = 0; k < n; k++) sum += Math.ceil(otterCost(STATIONS[b.station] as (typeof STATIONS)[number], crew + k * each) * twist)
    return sum * priceScale(s.mountain) * s.run.toll ** Math.min(1, crew / 12)
  }
  return sumOf(b, countOf(s, b), n, twist) * priceScale(s.mountain) * s.run.toll ** tollShare(b, countOf(s, b))
}

/**
 * The whole place's crew, as if it were shared out just as the line needs, and
 * how much one more otter adds to it. Every otter costs by this, wherever it
 * goes to work: so the price never says where, and one hired where nobody
 * waits makes the next one dearer all the same.
 */
export function crewOf(s: State): { crew: number; each: number } {
  let otters = 0
  let need = 0
  for (let i = 0; i < STATION_COUNT; i++) {
    if ((s.run.lv[i] ?? 0) <= 0) continue
    otters += s.run.ot[i] ?? 0
    need += (STATIONS[i] as (typeof STATIONS)[number]).need
  }
  return { crew: otters / Math.max(1, need), each: 1 / Math.max(1, need) }
}

/** How much of the toll a purchase carries: none for the first of anything, all of it once the place is half grown, so rebuilding is quick. */
function tollShare(b: BuyId, have: number): number {
  switch (b.kind) {
    case "open":
      return b.station / STATION_COUNT
    case "otter":
      return Math.min(1, have / 12)
    case "level":
      return Math.min(1, (have + b.station * 8) / 40)
    case "geyser":
      return Math.min(1, (have + 5 + b.geyser * 5) / 20)
    case "wing":
      return Math.min(1, (have + 8 + b.wing) / 20)
  }
}

/** Sums already worked out: a price is asked for many times a second, and never changes. */
const sums = new Map<string, number>()
function sumOf(b: BuyId, from: number, n: number, twist: number): number {
  const key = `${buyKey(b)}:${from}:${n}:${twist}`
  let sum = sums.get(key)
  if (sum === undefined) {
    sum = 0
    for (let k = 0; k < n; k++) sum += Math.ceil(basePrice(b, from + k) * twist)
    if (sums.size > 20_000) sums.clear()
    sums.set(key, sum)
  }
  return sum
}

/** The price of one more, with `have` already there, as it is on the first mountain. */
function basePrice(b: BuyId, have: number): number {
  switch (b.kind) {
    case "level":
      return levelCost(STATIONS[b.station] as (typeof STATIONS)[number], have)
    case "otter":
      return otterCost(STATIONS[b.station] as (typeof STATIONS)[number], have)
    case "open":
      return (STATIONS[b.station] as (typeof STATIONS)[number]).open
    case "geyser": {
      const def = GEYSERS[b.geyser] as (typeof GEYSERS)[number]
      return have <= 0 ? def.open : geyserLevelCost(def, have)
    }
    case "wing":
      return wingCost(WINGS[b.wing] as (typeof WINGS)[number], have)
  }
}

/** Every purchase there is now, with its price. */
export function purchases(s: State): { id: BuyId; price: number }[] {
  const out: { id: BuyId; price: number }[] = []
  const add = (id: BuyId) => {
    const price = priceOf(s, id)
    if (price !== null) out.push({ id, price })
  }
  for (let i = 0; i < STATION_COUNT; i++) {
    add({ kind: "open", station: i })
    add({ kind: "level", station: i })
    add({ kind: "otter", station: i })
  }
  for (let g = 0; g < GEYSER_COUNT; g++) add({ kind: "geyser", geyser: g })
  for (let w = 0; w < WING_COUNT; w++) add({ kind: "wing", wing: w })
  return out
}

/** Buy it if the pearls are there. Whether it was bought. */
export function buy(s: State, b: BuyId): boolean {
  const price = priceOf(s, b)
  if (price === null || s.run.pearls < price) return false
  const n = bundleOf(s, b)
  const r = s.run
  r.pearls -= price
  switch (b.kind) {
    case "level":
      r.lv[b.station] = (r.lv[b.station] as number) + n
      s.counts.levels += n
      break
    case "otter":
      r.ot[b.station] = (r.ot[b.station] as number) + n
      r.bought[b.station] = (r.bought[b.station] as number) + n
      s.counts.otters += n
      break
    case "open":
      openStation(s, b.station)
      s.counts.opened += 1
      break
    case "geyser":
      if ((r.gl[b.geyser] as number) <= 0) s.counts.opened += 1
      else s.counts.levels += n
      r.gl[b.geyser] = (r.gl[b.geyser] as number) + n
      break
    case "wing":
      if ((r.wl[b.wing] ?? 0) <= 0) s.counts.opened += 1
      else s.counts.levels += n
      r.wl[b.wing] = (r.wl[b.wing] ?? 0) + n
      break
  }
  return true
}

/**
 * A new station opens with a crew as fast as the line already is, so the line
 * keeps its speed and every dragon pays more at once: opening always helps.
 * Otters cost the same everywhere, by how many a station has.
 */
function openStation(s: State, i: number): void {
  const r = s.run
  const before = rates(s)
  r.lv[i] = 1
  const def = STATIONS[i] as (typeof STATIONS)[number]
  let crew = 1
  while (stationCap(def, crew) * before.mults.otters < before.flow && crew < 1000) crew++
  r.ot[i] = crew + 3 * charm(s, "otters")
}

// ─── Visitors and crates ─────────────────────────────────────────────────────

/** Seconds a visitor's gift is worth, and seconds between visitors. */
export const VISITOR_GIFT_SECONDS = 60
export const VISITOR_EVERY = [120, 200] as const

/** Greet the visitor at the gate: its gift, into the book. The pearls given. */
export function greet(s: State): { species: string; pearls: number; first: boolean; sparkled: boolean; card: Card | null } | null {
  const v = s.visitor
  if (!v) return null
  const rt = rates(s)
  const pearls = Math.max(25, rt.average * VISITOR_GIFT_SECONDS * (1 + charm(s, "lantern")))
  const greeted = s.book[v.species] ?? 0
  const first = greeted < 1
  const sp = speciesById(v.species)
  const events: TickEvent[] = []
  if (sp) addVisits(s, sp, 1, events)
  else s.book[v.species] = (s.book[v.species] ?? 0) + 1
  earn(s, pearls)
  s.life.visitors += 1
  s.counts.greeted += 1
  s.visitor = null
  const [lo, hi] = VISITOR_EVERY
  s.visitorIn = (lo + random(s) * (hi - lo)) / rt.mults.visitors
  return { species: v.species, pearls, first, sparkled: events.some((e) => e.kind === "sparkle"), card: cardFor(v.species, greeted, s.book[v.species] ?? 0) }
}

/** Seconds of pearls a crate opened by a right answer holds, and seconds between crates. */
export const CRATE_SECONDS = 150
export const CRATE_EVERY = [150, 210] as const

/** A crate's answer: a right one opens it; any answer sends the next crate later. Pearls given. */
export function openCrate(s: State, correct: boolean): number {
  if (!s.crate) return 0
  s.crate = false
  const [lo, hi] = CRATE_EVERY
  s.crateIn = lo + random(s) * (hi - lo)
  if (!correct) return 0
  const pearls = Math.max(50, rates(s).average * CRATE_SECONDS)
  earn(s, pearls)
  s.life.crates += 1
  return pearls
}

// ─── The garden ──────────────────────────────────────────────────────────────

/** Seconds of pearls a caught firework holds. */
export const FIREWORK_SECONDS = 6

/** A firework caught in a festival night: its pearls, or 0 when none are left. */
export function catchFirework(s: State): number {
  if (s.festival <= 0 || s.fireworks <= 0) return 0
  s.fireworks -= 1
  s.counts.fireworks += 1
  const pearls = Math.max(10, rates(s).average * FIREWORK_SECONDS)
  earn(s, pearls)
  return pearls
}

export type Wish = { readonly kind: "sparkle"; readonly species: string; readonly sparkled: boolean; readonly card: Card | null } | { readonly kind: "pearls"; readonly pearls: number }

/** Seconds of pearls a wish gives when no kind is left to sparkle. */
export const WISH_SECONDS = 90
/** A wish brings the kind nearest to sparkling this much nearer: its visits times this. */
export const WISH_BOOST = 1.2

/**
 * The wish at the well: the met kind nearest to sparkling comes nearer (and
 * sparkles when that is enough); with none left to sparkle, pearls.
 */
export function makeWish(s: State): Wish | null {
  if (!s.wish) return null
  s.wish = false
  s.counts.wishes += 1
  const well = WINGS.findIndex((w) => w.kind === "well")
  s.wishIn = wishEvery(s.run.wl[well] ?? 1)
  let pick: Species | null = null
  let nearest = -1
  for (const sp of SPECIES) {
    const v = s.book[sp.id] ?? 0
    if (v < 1 || sparkling(sp, v)) continue
    const k = sparkleProgress(sp, v)
    if (k > nearest) {
      nearest = k
      pick = sp
    }
  }
  if (pick) {
    const events: TickEvent[] = []
    const v = s.book[pick.id] ?? 0
    addVisits(s, pick, Math.max(1, v * (WISH_BOOST - 1)), events)
    return { kind: "sparkle", species: pick.id, sparkled: events.some((e) => e.kind === "sparkle"), card: cardFor(pick.id, v, s.book[pick.id] ?? 0) }
  }
  const pearls = Math.max(25, rates(s).average * WISH_SECONDS)
  earn(s, pearls)
  return { kind: "pearls", pearls }
}

// ─── The Great Sleeper ───────────────────────────────────────────────────────

/** The part of the Sleeper whose soot is loose now, or -1: not here yet, scrubbed for now, or awake. */
export const loosePart = (s: State): number => (s.great < partsLoose(s.mountain) ? s.great : -1)

/** Whether the Sleeper is clean, and awake for good. */
export const awake = (s: State): boolean => s.great >= SLEEPER_PARTS.length

/** Seconds of pearls a clean part of the Sleeper leaves. */
export const SLEEPER_SECONDS = 75

/** One splash on the Sleeper's loose soot. When the part is clean: its pearls; and when it was the last, it wakes, and the next move is to the Moon. */
export function scrubSleeper(s: State): { part: number; clean: boolean; woke: boolean; pearls: number } | null {
  const part = loosePart(s)
  if (part < 0) return null
  s.scrub += 1
  s.counts.scrubs += 1
  if (s.scrub < SCRUBS) return { part, clean: false, woke: false, pearls: 0 }
  s.scrub = 0
  s.great += 1
  const pearls = Math.max(25, rates(s).average * SLEEPER_SECONDS)
  earn(s, pearls)
  const woke = awake(s)
  if (woke) s.moon = s.mountain + 1
  return { part, clean: true, woke, pearls }
}

// ─── Nests ───────────────────────────────────────────────────────────────────

export const roomCount = (s: State): number => nestRooms(s.mountain, charm(s, "nest"))

/** Put a dragon friend (one met) in a nest; "" empties it. A friend lives in one nest at a time. */
export function setNest(s: State, room: number, species: string): boolean {
  if (room < 0 || room >= roomCount(s)) return false
  if (species !== "" && (s.book[species] ?? 0) < 1) return false
  while (s.nests.length < roomCount(s)) s.nests.push("")
  if (species !== "") {
    const other = s.nests.indexOf(species)
    if (other >= 0) s.nests[other] = ""
  }
  s.nests[room] = species
  if (species !== "") s.counts.nested += 1
  return true
}

/** Dragons met, for the book. */
export const metSpecies = (s: State): Species[] => SPECIES.filter((sp) => (s.book[sp.id] ?? 0) >= 1)

// ─── Moving to a new mountain ────────────────────────────────────────────────

/** Scales a move now would bring. */
export const scalesNow = (s: State): number => scalesFor(s.mountain, s.run.earned, s.run.toll)

/** Whether the move can be made now. */
export const canMove = (s: State): boolean => scalesNow(s) >= moveNeed(s.mountain)

export const moveChoices = (s: State) => charmChoices(s.mountain, s.charms)

/** Whether the game points at the move. */
export function moveReady(s: State): boolean {
  return canMove(s)
}

/** A bathhouse half grown, to weigh what a child brings to a mountain. */
const HALF_GROWN: Partial<Run> = { lv: [40, 30, 20, 10, 1], ot: [12, 11, 10, 9, 8], gl: [8, 3, 0] }

/**
 * What the springs earn more than plain ones would on the same mountain: from
 * charms, friends in the nests and scales from staying longer. Prices on the
 * next mountain take it in, so there is always something to save for, and the
 * charm picked at the move, weighed only at the one after, is a head start.
 */
export function tollFor(s: State): number {
  const at = (x: State) => {
    const rt = rates({ ...x, run: { ...newRun(), ...HALF_GROWN } })
    return rt.average * (1 + hurryBonus(rt.mults) * 0.4)
  }
  const mine = at(s)
  const plain = at({ ...s, charms: {}, nests: [], scales: leastScales(s.mountain) })
  const toll = mine / plain
  return Number.isFinite(toll) ? Math.max(1, toll) : 1
}

/** The least a mountain asks of a child who takes its time: a fifth. */
export const PACE_LEAST = 0.2

/** Seconds of play a mountain is meant to last: two or three visits. */
export const MOVE_SECONDS = 1150
/** A mountain that took longer than this makes the next one easier. */
export const SLOW_SECONDS = 1200

/** How much of what a child brings the next mountain's prices take in: the rest stays in the child's paws, mountain after mountain. */
export const TOLL_SHARE = 0.9

/** Move: a fresh run on the next mountain, keeping scales, charms, the book, friends and records. */
export function move(s: State, charmId: string): boolean {
  if (!canMove(s)) return false
  const choices = moveChoices(s)
  if (choices.length > 0 ? !choices.some((c) => c.id === charmId) : charmId !== "") return false
  s.scales += scalesNow(s)
  s.mountain += 1
  // Slow on this mountain: the next asks less. Quick: it asks what it asks of everyone, and never more.
  const pace = Math.max(PACE_LEAST, Math.min(1, s.run.pace * Math.max(1 / 30, Math.min(30, (SLOW_SECONDS / Math.max(60, s.run.played)) ** 1.1))))
  s.run = newRun()
  s.run.pace = pace
  // One otter comes along, so the new springs run from the first moment.
  s.run.ot[0] = 1
  s.run.toll = tollFor(s) ** TOLL_SHARE * climb(s.mountain) * pace
  if (charmId !== "") s.charms[charmId] = charm(s, charmId) + 1
  s.visitor = null
  s.visitorIn = 40
  s.crateIn = Math.min(s.crateIn, 90)
  s.festival = 0
  s.fireworks = 0
  s.scrub = 0
  while (s.nests.length < roomCount(s)) s.nests.push("")
  s.goals = makeGoals(s)
  return true
}

// ─── Away ────────────────────────────────────────────────────────────────────

/**
 * What the place earned while the child was away, from the device's clock:
 * `then` is when the save was last written, `now` is now (both ms). A clock
 * set backwards gives nothing and takes nothing; a clock set far forwards
 * gives no more than the cap. Nothing decays and nothing is missed.
 */
export function awayEarnings(s: State, then: number, now: number): { seconds: number; counted: number; pearls: number; dragons: number } {
  if (!Number.isFinite(then) || !Number.isFinite(now) || then <= 0 || now <= then) return { seconds: 0, counted: 0, pearls: 0, dragons: 0 }
  const seconds = (now - then) / 1000
  const rt = rates(s)
  const counted = Math.min(seconds, rt.mults.awayHours * 3600)
  // The otters take turns: seconds of the springs' rate, never more than went by.
  const worth = Math.min(counted, AWAY_SECONDS * Math.sqrt((counted * rt.mults.away) / (AWAY_HOURS * 3600)))
  const pearls = rt.average * worth
  const dragons = rt.flow * (1 + (RUSH_MULT - 1) * rt.rushShare) * worth
  return { seconds, counted, pearls, dragons }
}

/** Take the away pearls into the place (times `boost` for a problem answered on the welcome card). */
export function collectAway(s: State, away: { pearls: number; dragons: number }, boost = 1, events: TickEvent[] = []): number {
  const pearls = away.pearls * boost
  earn(s, pearls)
  countVisits(s, away.dragons, events)
  return pearls
}

/** A new session. The page opened again within a moment (`same`) is the same visit, and its goals are as they were. Else the goals a child has begun go on where they were, and new ones are dealt for the rest; with none begun, counts from zero too. */
export function startSession(s: State, same = false): void {
  if (s.goals.length > 0 && same) return
  if (s.goals.some((g) => !g.done && goalBegun(s, g))) {
    s.goals = renewGoals(s)
    // As many sets again as any visit has.
    s.counts.sets = 1
    return
  }
  s.counts = emptyCounts()
  s.goals = makeGoals(s)
}

export { charmChoices }
