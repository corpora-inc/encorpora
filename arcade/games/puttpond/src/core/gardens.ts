// The snail's gardens: nine holes each, by day and then again by lantern,
// every one chosen from many (tools/grow.ts) and kept with the strokes that
// prove it. After them the wild gardens, made as they are come to, and one
// hole for each day.

import { dailySeed, hashSeed, stream } from "../../../../parts/rng/index.ts"
import GROWN from "./holes.json" with { type: "json" }
import { makeHole, type Plan, type Thing } from "./maker.ts"
import { CHILDREN, nudgeAfter, playHole, type Proof, proving } from "./mind.ts"
import type { Hole } from "./sim.ts"

export const NINE = 9
/** Holes in a round. */
export const ROUND = 3
export type Garden = { readonly id: string; readonly name: string; /** What is new in it. */ readonly has: Thing; readonly lantern: boolean; /** Small cups to go into first; a log to lay. */ readonly relay: boolean; readonly log: boolean; readonly first?: string }
const DAY: readonly (readonly [string, string, Thing])[] = [
  ["moss", "Moss Steps", "stone"],
  ["sand", "Sandy Nook", "sand"],
  ["brook", "Brook Bend", "stream"],
  ["lily", "Lily Turn", "lily"],
  ["frog", "Frog Landing", "frog"],
  ["mill", "Mill Row", "gate"],
  ["ring", "Toadstool Ring", "toadstool"],
  ["roots", "Old Roots", "stone"],
]
/** Past the lanterns: two new ways to play, first alone and then together. The id marks where each is first met. */
const [R1, L1] = [[true, false], [false, true]] as const
const FAR: readonly (readonly [id: string, relay: boolean, log: boolean, lantern: boolean])[] = [
  ["relay", ...R1, false], ["", ...R1, false], ["", ...R1, false],
  ["log", ...L1, false], ["", ...L1, false], ["", ...R1, false], ["", ...L1, false],
  ["relay-night", ...R1, true], ["", ...L1, false], ["", ...R1, false], ["", ...R1, true],
  ["log-night", ...L1, true], ["", ...R1, false], ["", ...L1, false], ["", ...L1, true],
  ["both", true, true, false], ["", ...R1, true], ["", ...L1, true], ["", true, true, false], ["", ...R1, false],
  ["both-night", true, true, true], ["", ...L1, false], ["", true, true, false], ["", true, true, true],
]
export const WAYS = { relay: "Three cups", log: "Lay a log", "relay-night": "Three cups, by lantern", "log-night": "A log, by lantern", both: "Three cups and a log", "both-night": "All of it, by lantern" } as const
export type WayId = keyof typeof WAYS
/** The ways to play met by the time a child has come so far. */
export const waysMet = (way: number): WayId[] => (Object.keys(WAYS) as WayId[]).filter((id) => GARDENS.findIndex((g) => g.first === id) <= Math.floor(way / NINE))

const ALL: readonly Thing[] = ["stone", "sand", "stream", "lily", "frog", "gate", "toadstool"]
/** Two words, the same each time it is come to. */
const FIRST = ["Mossy", "Misty", "Hidden", "Crooked", "Quiet", "Windy", "Dewy", "Tangled", "Golden", "Sleepy", "Silver"]
const SECOND = ["Hollow", "Bank", "Corner", "Dell", "Shallows", "Patch", "Thicket", "Ledge", "Meadow", "Bower", "Reeds", "Burrow", "Glade"]
const wildName = (k: number): string => `${FIRST[k % FIRST.length]} ${SECOND[k % SECOND.length]}`

export const GARDENS: readonly Garden[] = [
  ...DAY.map(([id, name, has]) => ({ id, name, has, lantern: false, relay: false, log: false })),
  ...DAY.map(([id, name, has]) => ({ id: `${id}-night`, name: `${name}, by lantern`, has, lantern: true, relay: false, log: false })),
  ...FAR.map(([id, relay, log, lantern], k) => ({ id: `far-${k + 1}`, name: wildName(k), has: ALL[k % ALL.length] as Thing, lantern, relay, log, ...(id ? { first: id } : {}) })),
]
/** Holes in the gardens; past them it is wild. */
export const GROWN_HOLES = GARDENS.length * NINE

/** What a hole of a garden is made with. `n` counts from the first hole of all. */
export function planFor(n: number, seed: number): Plan {
  const rng = stream(seed, "puttpond plan")
  const g = Math.floor(n / NINE)
  const i = n % NINE
  const garden: Omit<Garden, "id" | "name" | "has"> & { readonly has?: Thing } = GARDENS[g] ?? { lantern: rng.chance(0.4), relay: rng.chance(0.5), log: rng.chance(0.3) }
  const own = garden.has ?? rng.pick(ALL)
  const others = ALL.filter((t) => t !== own && (t !== "gate" || own !== "gate"))
  // The first gardens show one new thing; then each brings back one met before.
  const known = others.filter((t) => g >= DAY.length || DAY.findIndex(([, , has]) => has === t) < g)
  const things: Thing[] = n === 0 ? [] : [own]
  if (i >= 3 && known.length > 0) things.push(rng.pick(known))
  if (i >= 6 && own !== "gate") things.push(own)
  if (g >= DAY.length - 1 && i >= 3) things.push(rng.pick(known))
  // Two gates in one hole would be a wait upon a wait.
  const once = things.filter((t, k) => t !== "gate" || things.indexOf(t) === k)
  const hard = Math.min(3, Math.floor(i / 3) + (g > 3 ? 1 : 0) + (garden.lantern ? 1 : 0))
  const far = garden.relay || garden.log
  // Night is another game: the cup is a bud until its lanterns are lit.
  const more = { lamps: garden.lantern ? (i >= 5 && !garden.relay ? 2 : 1) : 0, cups: garden.relay ? 2 : 0, log: garden.log }
  if (n < 3) return { cols: 2, rows: 3, long: n === 0 ? 3 : 4, things: once, rooms: 0, ...more }
  // Enough to do already: one or two of the garden's things, and a way as long as it needs.
  if (far) return { cols: 3, rows: 4, long: (garden.log ? 7 : 6) + rng.int(3), things: once.slice(0, 1 + (i >= 6 ? 1 : 0)), rooms: garden.log ? 0 : 0.3, ...more }
  const [cols, rows, lo, hi] = ([[2, 3, 3, 4], [2, 4, 4, 5], [3, 4, 5, 7], [3, 4, 6, 9]] as const)[hard] as readonly [2 | 3, 3 | 4, number, number]
  return { cols, rows, long: lo + rng.int(hi - lo + 1), things: once, rooms: 0.45, ...more }
}

export type Played = { readonly hole: Hole; /** The fewest strokes known. */ readonly best: number; readonly par: number; readonly proof: Proof; /** Where the log lies in the proof; -1: none. */ readonly log: number }
/** One more than the best known, and never under two: a child who aims makes it, and need not be perfect. */
export const parOf = (best: number): number => Math.max(2, best + 1)
/** Three places for the log at most, each in a cell of its own: the one that saves a stroke, if one is known, among them and not marked. */
function threeLogs(hole: Hole, log: number): { readonly hole: Hole; readonly log: number } {
  if (hole.logs.length === 0) return { hole, log: -1 }
  const cells = Array.from({ length: hole.logs.length / 2 }, (_, c) => c)
  const own = log >> 1
  const kept = (log < 0 ? cells.slice(0, 3) : [own, ...cells.filter((c) => c !== own).slice(0, 2)]).sort((a, b) => a - b)
  const at = kept.map((c) => (c === own && log >= 0 ? log : c * 2 + ((hole.seed >> c) & 1)))
  return { hole: { ...hole, logs: at.map((k) => hole.logs[k] as (typeof hole.logs)[number]) }, log: at.indexOf(log) }
}
const played = (made: Hole, proof: Proof, saves = -1): Played => ({ ...threeLogs(made, saves), proof, best: proof.length, par: parOf(proof.length) })

type Row = readonly [seed: number, proof: readonly (readonly number[])[], log: number]
const ROWS = GROWN as unknown as readonly Row[]
/** Everything asked for found room. */
export const whole = (hole: Hole, plan: Plan): boolean => hole.stops.length === plan.lamps + plan.cups && (!plan.log || hole.logs.length > 0)
/** A middling child is in before the snail need offer, all but once in sixteen. */
function* kind(hole: Hole): Generator<void, boolean> {
  let late = 0
  for (let i = 0; i < 16 && late < 2; i++) {
    late += Number(!playHole(hole, CHILDREN.middling, hole.seed + 100 + i, { most: nudgeAfter(hole) }).holed)
    yield
  }
  return late < 2
}
/** The first seed from this one on that can be proved. It rests after each try, so that it can be done a little at a time. */
function* find(n: number, from: string): Generator<void, Played> {
  for (let k = 0; k < 120; k++) {
    const seed = hashSeed(`${from}:${k}`)
    const plan = planFor(n, seed)
    const hole = makeHole(seed, plan)
    if (!whole(hole, plan)) continue
    const proof = yield* proving(hole)
    // As short as the gardens' own, so that par means the same out here.
    if (proof && proof.length <= 2 + hole.stops.length && (yield* kind(hole))) return played(hole, proof)
  }
  // A hundred and twenty in a row that careful play cannot finish does not happen (gardens.test.ts); a grown one stands in.
  return holeAt(n % GROWN_HOLES)
}
const made = new Map<string, Played>()
/** Begun and not yet found. */
const making = new Map<string, Generator<void, Played>>()
function keep(key: string, one: Played): Played {
  if (made.size > 30) made.clear()
  making.delete(key)
  made.set(key, one)
  return one
}
/** One try more toward it. True: it is there. */
function step(key: string, begin: () => Generator<void, Played>): boolean {
  if (made.has(key)) return true
  const on = making.get(key) ?? begin()
  making.set(key, on)
  const next = on.next()
  if (next.done) keep(key, next.value)
  return next.done === true
}
function whenFound(key: string, begin: () => Generator<void, Played>): Played {
  while (!step(key, begin));
  return made.get(key) as Played
}
const wild = (n: number) => () => find(n, `puttpond wild ${n}`)
const daily = (day: string) => () => find(GROWN_HOLES, `${dailySeed("puttpond", day)}`)
/** A little work toward a hole a child will come to soon, so that none is waited for. True: nothing left to do. */
export const readyHole = (n: number): boolean => ROWS[n] !== undefined || step(`n${n}`, wild(n))
export const readyDay = (day: string): boolean => step(day, daily(day))
/** The `n`-th hole of the way, from 0, for ever. */
export function holeAt(n: number): Played {
  const key = `n${n}`
  const row = ROWS[n]
  if (!row) return whenFound(key, wild(n))
  return (
    made.get(key) ??
    keep(key, played(makeHole(row[0], planFor(n, row[0])), row[1].map(([angle = 0, power = 0, tick = 0]) => ({ angle, power, tick })), row[2]))
  )
}
/** The day's hole: the same for everyone who plays that day. */
export const holeOf = (day: string): Played => whenFound(day, daily(day))

export const gardenOf = (n: number): number => Math.floor(n / NINE)
export const gardenName = (g: number): string => GARDENS[g]?.name ?? wildName(g - DAY.length * 2)
