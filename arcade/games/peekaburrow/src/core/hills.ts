// The hills: six worlds of eight, each bringing one thing in and then mixing
// it with what came before; two more past the last moonlit one, with a rule
// and a picture set of their own; all of them again by moonlight, harder;
// the lantern walk, which has no end; and today's hill, made from the date.

import { Game, type Setup, type Twists } from "./game.ts"
import { familyOf, FOLK, type Near, type SetId, setOf, shadowKinds, sizeOf } from "./pictures.ts"
import { hashSeed, Rng } from "../../../../parts/rng/index.ts"

export type Look = "meadow" | "bramble" | "ridge" | "hollow" | "terrace" | "moor" | "fell" | "crest"
export type World = { readonly name: string; readonly look: Look }

export const WORLDS: readonly World[] = [
  { name: "Dandelion Down", look: "meadow" },
  { name: "Bramble Bank", look: "bramble" },
  { name: "Breezy Ridge", look: "ridge" },
  { name: "Lantern Hollow", look: "hollow" },
  { name: "Triplet Terrace", look: "terrace" },
  { name: "Muddle Moor", look: "moor" },
  { name: "Shadow Fell", look: "fell" },
  { name: "Kite Crest", look: "crest" },
]
export const PER_WORLD = 8
/** Worlds open to anyone who climbs; the ones after are found past the last hill by moonlight. */
export const NEAR_WORLDS = 6

type Row = readonly [name: string, cells: number, set: SetId, near: Near, twists?: Twists, hello?: number]
const swap = (every: number, size: 2 | 3 = 2) => ({ swap: { every, size } })
const night = { night: true } as const
const shadow = { shadow: true } as const

const ROWS: readonly (readonly Row[])[] = [
  [
    ["Good Morning", 6, "folk", 0, {}, 2.2],
    ["Breakfast", 6, "pantry", 0, {}, 1.6],
    ["Four Up, Two Down", 8, "folk", 0, {}, 2],
    ["The Attic", 12, "attic", 0, {}, 2.4],
    ["Washing Day", 12, "socks", 0],
    ["New Neighbors", 12, "folk", 0],
    ["Picnic", 16, "pantry", 0, {}, 2.6],
    ["Dandelion Clocks", 16, "folk", 0],
  ],
  [
    ["Snail Mail", 12, "snails", 0],
    ["Kettle On", 12, "tea", 1],
    ["Hat Day", 12, "hats", 1],
    ["Blackberries", 16, "pantry", 0],
    ["Toadstool Ring", 16, "caps", 1],
    ["Same Mole, New Hat", 16, "hats", 2],
    ["Odd Socks", 20, "socks", 1],
    ["Bramble Fair", 20, "attic", 0],
  ],
  [
    ["First Gust", 12, "attic", 0, { gust: 2 }],
    ["Trading Places", 12, "folk", 0, swap(3)],
    ["Kite Weather", 16, "attic", 0, { gust: 3 }],
    ["Moth and Breeze", 16, "moths", 1, swap(4)],
    ["Round and Round", 16, "folk", 0, swap(4, 3)],
    ["Post in the Wind", 20, "snails", 1, { gust: 3 }],
    ["Door to Door", 20, "pantry", 0, swap(3)],
    ["The Big Gust", 24, "folk", 0, { ...swap(4, 3), gust: 5 }],
  ],
  [
    ["Lights Out", 12, "folk", 0, night],
    ["Moth Lamp", 12, "moths", 1, night],
    ["Midnight Feast", 16, "pantry", 0, night],
    ["Mole Moods", 16, "moods", 1],
    ["Glow Caps", 16, "caps", 2, night],
    ["Night Tea", 20, "tea", 1, night],
    ["Sleepwalkers", 20, "folk", 0, { ...night, ...swap(4) }],
    ["Long Dark Hill", 24, "attic", 0, night],
  ],
  [
    ["Three of a Kind", 9, "folk", 0, {}, 2.4],
    ["Three Cherries", 9, "pantry", 0, {}, 2.2],
    ["Three Drums", 12, "attic", 0, {}, 2.6],
    ["Third Sock", 12, "socks", 0],
    ["Triple Hats", 15, "hats", 0],
    ["Three Bears", 15, "folk", 0, { gust: 3 }],
    ["Tea for Three", 18, "tea", 1, { gust: 4 }],
    ["Full Terrace", 18, "folk", 0, swap(5)],
  ],
  [
    ["Near Twins", 20, "socks", 3],
    ["Whose Hat?", 24, "hats", 3],
    ["Misty Moths", 24, "moths", 2, swap(4)],
    ["Which Mole?", 24, "moods", 2],
    ["Marsh Lights", 30, "caps", 1, night],
    ["Snail Parade", 30, "snails", 2, { gust: 4 }],
    ["Whole Village", 36, "folk", 0, swap(5)],
    ["The Great Muddle", 36, "hats", 2, { ...swap(4, 3), gust: 6 }],
  ],
  [
    ["Who Casts That?", 12, "folk", 0, shadow, 2.6],
    ["Pantry Wall", 12, "pantry", 0, shadow],
    ["Toy Theater", 16, "attic", 0, shadow],
    ["Long Afternoon", 16, "folk", 0, { ...shadow, gust: 3 }],
    ["Shadow Supper", 20, "pantry", 0, shadow],
    ["Tiptoe", 20, "folk", 0, { ...shadow, ...swap(4) }],
    ["Curtain Call", 24, "attic", 0, shadow],
    ["Last Light", 24, "folk", 0, { ...shadow, ...swap(5), gust: 6 }],
  ],
  [
    ["First Flight", 12, "kites", 0, {}, 2.4],
    ["Tangled Tails", 16, "kites", 1],
    ["Sky Full", 20, "kites", 1, { gust: 3 }],
    ["Kite Shadows", 24, "folk", 0, { ...shadow, gust: 4 }],
    ["Night Flyers", 20, "kites", 2, night],
    ["Side Wind", 24, "kites", 2, { ...swap(4, 3), gust: 5 }],
    ["The Long String", 30, "kites", 2, swap(5)],
    ["Top of the World", 30, "attic", 0, { ...shadow, ...swap(5) }],
  ],
]

export type Hill = {
  /** 0 to 63; `moon`: the same hill by moonlight. */
  readonly index: number
  readonly moon: boolean
  readonly number: number
  readonly world: number
  readonly name: string
  readonly setup: Setup
}

/** What a hill is named for: it is on the hill's own door, and among those who live there. */
const NAMED: Readonly<Record<string, readonly [SetId, string, string?]>> = {
  Breakfast: ["pantry", "egg"],
  "The Attic": ["attic", "key"],
  Picnic: ["pantry", "pie"],
  Blackberries: ["pantry", "cherries"],
  "Hat Day": ["hats", "rabbit", "top"],
  "Same Mole, New Hat": ["hats", "mole", "straw"],
  "Bramble Fair": ["attic", "balloon"],
  "First Gust": ["attic", "umbrella"],
  "Kite Weather": ["attic", "kite"],
  "Midnight Feast": ["pantry", "cheese"],
  "Long Dark Hill": ["attic", "candle"],
  "Three Cherries": ["pantry", "cherries"],
  "Three Drums": ["attic", "drum"],
  "Three Bears": ["folk", "bear"],
  "Whose Hat?": ["hats", "fox", "party"],
}
const starOf = (name: string): number | undefined => {
  const named = NAMED[name]
  if (!named) return undefined
  const set = setOf(named[0])
  return set.a.indexOf(named[1]) * set.b.length + (named[2] ? set.b.indexOf(named[2]) : 0)
}

const BIGGER: Record<number, number> = { 6: 12, 8: 12, 9: 12, 12: 16, 15: 18, 16: 20, 18: 24, 20: 24, 24: 30, 30: 36, 36: 36 }

function make(index: number, moon: boolean): Hill {
  const world = Math.floor(index / PER_WORLD)
  const [name, cells, set, near, twists = {}, hello = 0] = (ROWS[world] as readonly Row[])[index % PER_WORLD] as Row
  const group = world === 4 ? 3 : 2
  const star = starOf(name)
  const seed = hashSeed(`${moon ? "moon" : "hill"} ${index}`)
  let setup: Setup = { cells, group, set, near, twists, hello, seed, lanterns: null, versus: false, ...(star === undefined ? {} : { star }) }
  if (moon) {
    // By moonlight: more doors, nearer twins, and one more thing going on.
    let big = BIGGER[cells] ?? cells
    if (group === 3) big = cells + 3
    if (twists.shadow) while (big > shadowKinds(set) * 2) big -= big > 30 ? 6 : 2
    const extra: Twists = twists.night ? (twists.swap ? { gust: 4 } : swap(5)) : index % 3 === 2 && !twists.swap ? swap(4) : night
    setup = { ...setup, cells: big, near: Math.min(3, near + 1) as Near, twists: { ...twists, ...extra }, hello: 0, strict: true }
  }
  return { index, moon, number: index + 1, world, name, setup }
}

export const HILLS: readonly Hill[] = Array.from({ length: WORLDS.length * PER_WORLD }, (_, i) => make(i, false))
export const MOON_HILLS: readonly Hill[] = HILLS.map((h) => make(h.index, true))
export const hillAt = (index: number, moon: boolean) => (moon ? MOON_HILLS : HILLS)[index]

/** A hill is dealt anew each time it is played; its pictures and doings stay its own. */
export const dealt = (setup: Setup, seed: number): Setup => ({ ...setup, seed })

// Where doors trade places, luck does more on a large hill, and those stay smallest.
const fewer = ({ cells, group, twists }: Setup) => (group === 3 ? 9 : cells >= 24 && !twists.swap ? 16 : cells >= 16 ? 12 : cells)
/** Slips let by for two daisies on a hill dealt so, by its doors: a young child wins two on a third of them or more, a hand with no thought in it hardly ever (players.test.ts). */
const EASED_TWO: Readonly<Record<number, number>> = { 9: 4, 12: 5, 16: 8 }
/** The same hill with fewer doors and less alike behind them, and more slips let by, for a child finding hills long. */
export const gentler = (setup: Setup): Setup => (setup.cells >= 9 ? { ...setup, cells: fewer(setup), near: Math.max(0, setup.near - 1) as Near, eased: true } : setup)

/**
 * How hills were dealt smaller until 23 December 2026. A hill left half done
 * then is kept in a save by its seed alone, so it must be dealt so for good:
 * with other doors it could not be gone on with (kept.test.ts).
 */
const gentlerAtFirst = (setup: Setup): Setup => {
  const { cells, group, near } = setup
  if (group !== 2 || cells < 20) return setup
  return { ...setup, cells: cells >= 32 ? 24 : cells >= 26 ? 20 : 16, near: Math.max(0, near - 1) as Near }
}
/** The mark a hill dealt gently has in the save: 2 now, `true` for the first way. Another way of dealing needs another mark. */
export type Gentle = true | 2
export const GENTLE = 2 satisfies Gentle
/** A hill as it is to be dealt, from what a save keeps of it. */
export const setupFor = (hill: Hill, seed: number, gentle?: Gentle): Setup =>
  dealt(gentle === undefined ? hill.setup : gentle === true ? gentlerAtFirst(hill.setup) : gentler(hill.setup), seed)

/**
 * A seed for a fresh hill that has this animal on it, where the hill could
 * have it: tried from `seed` on, so how any seed is dealt stays as it is
 * (kept.test.ts). A hill of things has a host instead (`helpNext`, save.ts).
 */
export function seedWith(who: number | null, seed: number, deal: (seed: number) => Setup): number {
  const { set } = deal(seed)
  if (who === null || !Array.from({ length: sizeOf(setOf(set)) }, (_, i) => familyOf({ set, i, tone: 0 })).includes(who)) return seed
  // On the smallest hill one seed in seven has it: this many never all miss.
  for (let i = 0; i < 2000; i++) if (new Game(deal(seed + i)).pics.some((p) => familyOf(p) === who)) return seed + i
  return seed
}

export const PETALS = 9
/** Slips allowed for three daisies and for two. Finishing is always worth one. */
export function allowance(setup: Setup): { three: number; two: number } {
  const pairs = setup.cells / setup.group
  const busy = (setup.twists.swap ? 1.35 : 1) * (setup.twists.night ? 1.15 : 1) * (setup.group === 3 ? 2.6 : 1) * (setup.near >= 2 ? 1.2 : 1) * (setup.twists.shadow ? 1.3 : 1) * (setup.strict ? 0.52 : 1)
  // Small hills are held in mind whole; the count to hold grows faster than the hill.
  // Never more than a daisy has petals to show for it.
  const three = Math.min(PETALS - 1, Math.max(1, Math.round((pairs * pairs * busy) / 55 + pairs * (setup.strict ? 0.04 : 0.1))))
  return { three, two: Math.max(three + 2, Math.round(three * 2.4), setup.eased ? (EASED_TWO[setup.cells] ?? 0) : 0) }
}
/** Petals left on each of the three daisies, of nine: a slip pulls them from the last one still whole. */
export function petalsLeft(setup: Setup, slips: number): [number, number, number] {
  const a = allowance(setup)
  const left = (share: number) => Math.ceil(Math.max(0, Math.min(1, share)) * PETALS - 0.001)
  return [PETALS, left(1 - (slips - a.three) / (a.two - a.three + 1)), left(1 - slips / (a.three + 1))]
}
export function daisiesFor(setup: Setup, slips: number): 1 | 2 | 3 {
  const a = allowance(setup)
  return slips <= a.three ? 3 : slips <= a.two ? 2 : 1
}

// ─── The lantern walk ────────────────────────────────────────────────────────

export const LANTERNS = 5
const WALK_CELLS = [6, 8, 12, 12, 16, 16, 20, 20, 24, 24, 30, 30, 36] as const

/** The hill at this step of a walk. `lanterns`: how many are still lit. */
export function walkSetup(seed: number, stage: number, lanterns: number): Setup {
  const rng = new Rng((seed ^ Math.imul(stage + 1, 0x9e3779b1)) >>> 0)
  const cells = WALK_CELLS[Math.min(stage, WALK_CELLS.length - 1)] as number
  const easy: SetId[] = ["folk", "pantry", "attic"]
  const all: SetId[] = ["folk", "pantry", "attic", "snails", "moths", "socks", "caps", "tea", "hats", "moods"]
  const set = rng.pick(stage < 2 ? easy : all)
  const near = Math.min(3, Math.floor(stage / 3)) as Near
  let twists: Twists = {}
  if (stage >= 2) {
    const roll = rng.int(stage >= 7 ? 5 : 4)
    twists = roll === 0 ? {} : roll === 1 ? swap(4) : roll === 2 ? night : roll === 3 ? { gust: 3 } : { ...night, ...swap(5, 3) }
  }
  return { cells, group: 2, set, near, twists, hello: 0, seed: rng.int(0xffffffff), lanterns, versus: false }
}

// ─── Today's hill ────────────────────────────────────────────────────────────

const DAYS = ["Quiet Sunday", "Market Monday", "Triplet Tuesday", "Windy Wednesday", "Twin Thursday", "Night-light Friday", "Swap Saturday"] as const

/** One hill for everyone on that date. The day of the week sets what it is about. */
export function dailyHill(date: string): { name: string; look: Look; setup: Setup; host: number } {
  const seed = hashSeed(`today ${date}`)
  const rng = new Rng(seed)
  const [y, m, d] = date.split("-").map(Number) as [number, number, number]
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const pick = (...sets: SetId[]) => rng.pick(sets)
  const base = { hello: 0, seed: rng.int(0xffffffff), lanterns: null, versus: false } as const
  const kinds: (() => Setup)[] = [
    () => ({ ...base, cells: 16, group: 2, set: pick("folk", "pantry", "attic"), near: 0, twists: {}, hello: 2 }),
    () => ({ ...base, cells: 20, group: 2, set: pick("pantry", "tea", "snails"), near: 1, twists: {} }),
    () => ({ ...base, cells: 18, group: 3, set: pick("folk", "attic", "socks", "hats"), near: 1, twists: {} }),
    () => ({ ...base, cells: 20, group: 2, set: pick("folk", "moths", "attic"), near: 1, twists: { gust: 3 } }),
    () => ({ ...base, cells: 20, group: 2, set: pick("socks", "hats", "moods", "caps", "tea"), near: 3, twists: {} }),
    () => ({ ...base, cells: 20, group: 2, set: pick("folk", "caps", "moths", "pantry"), near: 1, twists: night }),
    () => ({ ...base, cells: 20, group: 2, set: pick("folk", "snails", "attic", "pantry"), near: 1, twists: swap(3, rng.int(2) === 0 ? 2 : 3) }),
  ]
  const looks: Look[] = ["meadow", "bramble", "terrace", "ridge", "moor", "hollow", "ridge"]
  return { name: DAYS[day] as string, look: looks[day] as Look, setup: (kinds[day] as () => Setup)(), host: rng.int(FOLK.length) }
}
