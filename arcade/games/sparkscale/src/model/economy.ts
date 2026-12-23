// The numbers of the springs: what each station and geyser costs, pays and
// does. Pure data and pure functions; `state.ts` holds a place and moves it on.
//
// How the bathhouse earns: every dragon goes down the whole line (Soak, Scrub,
// Rinse, Fluff, Shine) and pays each station it passes. So
//
//     pearls a second = dragons a second × pearls a dragon
//
// where dragons a second is the slowest station's speed (otters make a
// station faster: the line queues in front of the slowest) and pearls a
// dragon is the sum of the stations' prices (levels make a station pay more).
//
// Which one to buy is the game. Some work is slow (brushing, drying) and needs
// two or three otters where the pool needs one, and every otter hired makes
// the next one dearer wherever it works: an otter where the dragons wait
// speeds the whole line, and one where nobody waits does little.

export type StationDef = {
  readonly id: string
  readonly name: string
  /** Pearls to open it (the first is open from the start). */
  readonly open: number
  /** Pearls a dragon pays it at level 1. */
  readonly value: number
  /** Pearls for level 1 → 2; each level after costs LEVEL_GROWTH times the last. */
  readonly levelCost: number
  /** Dragons a second one otter washes. */
  readonly cap: number
  /** Pearls for the first otter bought; each after costs more (`OTTER_GROWTH`), wherever it works. */
  readonly otterCost: number
  /** How slow its work is: a line that keeps pace has this many otters here for each at the Soak Pool. */
  readonly need: number
}

export const STATIONS: readonly StationDef[] = [
  { id: "soak", name: "Soak Pool", open: 0, value: 1, levelCost: 6, cap: 0.4, otterCost: 10, need: 1 },
  { id: "scrub", name: "Scrub Brushes", open: 400, value: 8, levelCost: 480, cap: 0.4 / 2, otterCost: 10, need: 2 },
  { id: "rinse", name: "Rinse Falls", open: 40e3, value: 90, levelCost: 22e3, cap: 0.4, otterCost: 10, need: 1 },
  { id: "fluff", name: "Fluff Fans", open: 8e6, value: 1100, levelCost: 1e6, cap: 0.4 / 3, otterCost: 10, need: 3 },
  { id: "shine", name: "Shine Bench", open: 1.2e9, value: 15e3, levelCost: 45e6, cap: 0.4 / 2, otterCost: 10, need: 2 },
]

export const LEVEL_GROWTH = 1.17
export const OTTER_GROWTH = 2.2

export type GeyserDef = {
  readonly id: string
  readonly name: string
  readonly open: number
  /** Seconds to fill and burst at level 1. */
  readonly period: number
  /** Pearls a burst gives at level 1. */
  readonly lump: number
  readonly levelCost: number
  /** Seconds of rush a burst sends to the bathhouse. */
  readonly rush: number
}

export const GEYSERS: readonly GeyserDef[] = [
  { id: "pebble", name: "Pebble Geyser", open: 1e6, period: 20, lump: 20e3, levelCost: 400e3, rush: 7 },
  { id: "kettle", name: "Kettle Geyser", open: 1e9, period: 30, lump: 15e6, levelCost: 4e8, rush: 10 },
  { id: "thunder", name: "Thunder Geyser", open: 1e12, period: 42, lump: 1e10, levelCost: 4e11, rush: 14 },
]

export const GEYSER_GROWTH = 1.15
/** A rush: the bathhouse pays this many times as much while it lasts. */
export const RUSH_MULT = 2
/** Rush seconds stack up to this. */
export const RUSH_CAP = 40

/** A tap on a geyser fills it this much. */
export const GEYSER_TAP = 0.06

/** A tap's splash: the hurry gauge rises by this, and falls by HURRY_FALL a second. */
export const HURRY_TAP = 0.15
export const HURRY_FALL = 0.35
/** A full gauge makes the place this much faster (×1.5), before perks. */
export const HURRY_BONUS = 0.5
/** Before the first otter, a tap washes this share of a dragon. */
export const TAP_WORK = 0.25

/** The levels where a station takes a new look in the scene: a bigger basin, fittings, steam, gold, a canopy. */
export const STATION_TIERS = [10, 25, 40, 55, 75] as const
/** How many new looks a station of this level has had (0 to 5). */
export const stationTier = (level: number): number => STATION_TIERS.filter((m) => level >= m).length

/** Levels where a station's price doubles: 10, 25, 50, 75, 100, then every LATE_MILESTONE. */
export function levelMilestones(level: number): number {
  const fixed = [10, 25, 50, 75, 100]
  let n = 0
  for (const m of fixed) if (level >= m) n++
  if (level >= 125) n += Math.floor((level - 100) / LATE_MILESTONE)
  return n
}

/** Past level 100, a station's price doubles every this many levels. */
export const LATE_MILESTONE = 25

/** The next level where a station's price doubles. */
export function nextLevelMilestone(level: number): number {
  for (const m of [10, 25, 50, 75, 100]) if (level < m) return m
  return 100 + LATE_MILESTONE * (Math.floor((level - 100) / LATE_MILESTONE) + 1)
}

/** Otter counts where a station's crew works twice as fast. */
export function otterMilestones(otters: number): number {
  const fixed = [10, 25, 50, 100]
  let n = 0
  for (const m of fixed) if (otters >= m) n++
  if (otters >= 150) n += Math.floor((otters - 100) / 50)
  return n
}

export function nextOtterMilestone(otters: number): number {
  for (const m of [10, 25, 50, 100]) if (otters < m) return m
  return 100 + 50 * (Math.floor((otters - 100) / 50) + 1)
}

/** Past STEEP_FROM each level costs this much more again: a place grows fast, then has to be saved for. */
export const STEEP_FROM = 25
export const STEEP = 1.1
export const steep = (level: number): number => STEEP ** Math.max(0, level - STEEP_FROM)

/** Pearls to go from `level` to `level + 1`. */
export const levelCost = (s: StationDef, level: number): number => s.levelCost * LEVEL_GROWTH ** (level - 1) * steep(level)

/** Pearls for the next otter at a station that has `otters`. */
export const otterCost = (s: StationDef, otters: number): number => s.otterCost * OTTER_GROWTH ** otters

/** Pearls a dragon pays a station at a level, before multipliers. */
export const stationValue = (s: StationDef, level: number): number => (level <= 0 ? 0 : s.value * level * 2 ** levelMilestones(level))

/** Dragons a second a station's crew washes, before multipliers. */
export const stationCap = (s: StationDef, otters: number): number => (otters <= 0 ? 0 : s.cap * otters * 2 ** otterMilestones(otters))

export const geyserLevelCost = (g: GeyserDef, level: number): number => g.levelCost * GEYSER_GROWTH ** (level - 1) * steep(level)
export const geyserLump = (g: GeyserDef, level: number): number => (level <= 0 ? 0 : g.lump * level * 2 ** levelMilestones(level))
/** A geyser bursts faster at its milestones too: a quarter faster each. */
export const geyserPeriod = (g: GeyserDef, level: number): number => g.period / 1.25 ** Math.min(4, levelMilestones(level))

// ─── Moving to a new mountain ─────────────────────────────────────────────────

/** Each golden scale: everything pays this much more. */
export const SCALE_BONUS = 0.1
/** The first move brings three scales; each later one, MOVE_GROW times what the way here brings at least. */
export const MOVE_MIN_SCALES = 3
export const MOVE_GROW = 20
/** Each mountain pays this many times more than the last. */
export const MOUNTAIN_PAY = 40
/** Mountains past this one pay and cost the same as it (numbers have an end, the mountains do not). */
export const LADDER_TOP = 80

const rung = (mountain: number): number => Math.max(0, Math.min(LADDER_TOP, mountain))

/** Everything pays this much more on a mountain: the mountains' riches. */
export const mountainPay = (mountain: number): number => MOUNTAIN_PAY ** rung(mountain)

/** The golden scales anyone who has come this far has at least: 0, 3, 63, 1323... */
export const leastScales = (mountain: number): number => (mountain <= 0 ? 0 : MOVE_MIN_SCALES * (MOVE_GROW + 1) ** (rung(mountain) - 1))

/**
 * Everything costs this much more on a mountain. It keeps pace with what the
 * mountain and the scales anyone has by then make it pay, so on the fiftieth
 * mountain, as on the first, there is something worth saving for. (What a
 * child brings beyond that is weighed at each move: `toll` in state.ts.)
 */
export const priceScale = (mountain: number): number => mountainPay(mountain) * (1 + SCALE_BONUS * leastScales(mountain))

/**
 * What each mountain asks on top of `priceScale`, the same for every child, so
 * that each is about twenty minutes of play for a middling one (the first few are quicker): more where
 * friends, a garden place or the mountain's own gift make the springs pay
 * more, less where they do not. Measured, not guessed: `players.ts` played
 * each mountain and the numbers were moved until the minutes were even
 * (`journey.test.ts` holds them). After the last, all alike.
 */
const ASKS: readonly number[] = [1, 1.3, 4.5, 11, 11, 21, 10, 13, 14, 16, 20, 16, 48, 42, 44, 74, 108, 60, 32, 34, 37, 48, 48, 40, 68, 120, 72, 34, 37, 30, 45, 36, 30, 29]
export const climb = (mountain: number): number => ASKS[Math.max(0, Math.min(ASKS.length - 1, Math.floor(mountain)))] as number

/** Pearls the first mountain must earn before the springs can move. */
export const MOVE_PEARLS = 1.2e10
/** Later mountains ask more, as the charms, the friends and the garden make them pay more. */
export const moveEffort = (mountain: number): number => 1 + EFFORT * Math.min(40, mountain)
export const EFFORT = 3
/** Staying on to earn eight times as much brings twice the scales. */
export const SCALE_POWER = 1 / 3

/** Golden scales a move from a mountain must bring. */
export const moveNeed = (mountain: number): number => (mountain <= 0 ? MOVE_MIN_SCALES : MOVE_GROW * leastScales(mountain))

/** Pearls that must be earned on a mountain before the springs can move on. */
export const moveEarned = (mountain: number, toll = 1): number => MOVE_PEARLS * priceScale(mountain) * toll * moveEffort(mountain)

/** Golden scales a mountain's pearls earn, all told. */
export function scalesFor(mountain: number, runEarned: number, toll = 1): number {
  if (!(runEarned > 0)) return 0
  return Math.floor(moveNeed(mountain) * (runEarned / moveEarned(mountain, toll)) ** SCALE_POWER * (1 + 1e-12) + 1e-9)
}

/** Pearls a mountain must earn for `scales` scales. */
export const earnedForScales = (mountain: number, scales: number, toll = 1): number => moveEarned(mountain, toll) * (scales / moveNeed(mountain)) ** (1 / SCALE_POWER)

export type CharmDef = { readonly id: string; readonly name: string; readonly text: string }

/** One charm is chosen at each move and kept for good; taking one again makes it stronger. */
export const CHARMS: readonly CharmDef[] = [
  { id: "soap", name: "Golden Soap", text: "Every dragon pays double" },
  { id: "otters", name: "Otter School", text: "New stations open with 3 more otters" },
  { id: "rocks", name: "Hot Rocks", text: "Geysers fill faster and burst bigger" },
  { id: "lantern", name: "Lucky Lantern", text: "Visitors come twice as often" },
  { id: "rush", name: "Rush Hour", text: "Rushes last half as long again" },
  { id: "paws", name: "Quick Paws", text: "Otters wash half as fast again" },
  { id: "warm", name: "Warm Welcome", text: "Otters wash longer while you are away" },
  { id: "nest", name: "Cozy Nest", text: "One more nest for a dragon friend" },
  { id: "splash", name: "Big Splash", text: "Taps speed things up twice as much" },
]

/** A charm can be taken this many times. */
export const CHARM_MAX = 3

/** Up to three charms offered at a move: ones taken least first, in an order set by the mountain. None once all are full. */
export function charmChoices(mountain: number, taken: Readonly<Record<string, number>>): CharmDef[] {
  const order = CHARMS.filter((c) => (taken[c.id] ?? 0) < CHARM_MAX).map((c) => ({ c, key: ((CHARMS.indexOf(c) + 1) * 7919 + mountain * 104729) % 997 }))
  order.sort((a, b) => (taken[a.c.id] ?? 0) - (taken[b.c.id] ?? 0) || a.key - b.key)
  const out = order.slice(0, 3).map((o) => o.c)
  // Golden Soap is always offered at the first move: the clearest gain to understand.
  if (mountain === 0 && out.length > 0 && (taken["soap"] ?? 0) < CHARM_MAX && !out.some((c) => c.id === "soap")) out[out.length - 1] = CHARMS[0] as CharmDef
  return out
}

/** The most nest rooms there can be. */
export const NEST_MAX = 9

/** Nest rooms at a mountain: none on the first, one more with each move up to six, and a Cozy Nest each. */
export const nestRooms = (mountain: number, cozy: number): number => (mountain <= 0 ? 0 : Math.min(NEST_MAX, Math.min(6, mountain) + cozy))

/** Away time is counted up to this many hours (a charm adds more). */
export const AWAY_HOURS = 2
/**
 * While the child is away the otters take turns, so two hours away bring about
 * one visit's pearls (this many seconds of the springs' rate), and four times
 * as long twice as much: a good start to a visit, never the whole of it.
 */
export const AWAY_SECONDS = 480
/** Shorter than this is not "away": no card. */
export const AWAY_MIN_SECONDS = 60
