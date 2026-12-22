// The snail's gardens: nine holes each, by day and then again by lantern,
// every one chosen from many (tools/grow.ts) and kept with the strokes that
// prove it. After them the wild gardens, made as they are come to, and one
// hole for each day.

import { dailySeed, hashSeed, stream } from "../../../../parts/rng/index.ts"
import GROWN from "./holes.json" with { type: "json" }
import { makeHole, type Plan, type Thing } from "./maker.ts"
import { type Proof, proveQuickly } from "./mind.ts"
import type { Hole } from "./sim.ts"

export const NINE = 9
/** Holes in a round. */
export const ROUND = 3
export type Garden = { readonly id: string; readonly name: string; /** What is new in it. */ readonly has: Thing; readonly lantern: boolean }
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
export const GARDENS: readonly Garden[] = [
  ...DAY.map(([id, name, has]) => ({ id, name, has, lantern: false })),
  ...DAY.map(([id, name, has]) => ({ id: `${id}-night`, name: `${name}, by lantern`, has, lantern: true })),
]
/** Holes in the gardens; past them it is wild. */
export const GROWN_HOLES = GARDENS.length * NINE

const ALL: readonly Thing[] = ["stone", "sand", "stream", "lily", "frog", "gate", "toadstool"]
/** What a hole of a garden is made with. `n` counts from the first hole of all. */
export function planFor(n: number, seed: number): Plan {
  const rng = stream(seed, "puttpond plan")
  const g = Math.floor(n / NINE)
  const i = n % NINE
  const garden = GARDENS[g]
  const own = garden?.has ?? rng.pick(ALL)
  const others = ALL.filter((t) => t !== own && (t !== "gate" || own !== "gate"))
  // The first gardens show one new thing; then each brings back one met before.
  const known = others.filter((t) => g >= DAY.length || DAY.findIndex(([, , has]) => has === t) < g)
  const things: Thing[] = n === 0 ? [] : [own]
  if (i >= 3 && known.length > 0) things.push(rng.pick(known))
  if (i >= 6 && own !== "gate") things.push(own)
  if (g >= DAY.length - 1 && i >= 3) things.push(rng.pick(known))
  // Two gates in one hole would be a wait upon a wait.
  const once = things.filter((t, k) => t !== "gate" || things.indexOf(t) === k)
  const hard = Math.min(3, Math.floor(i / 3) + (g > 3 ? 1 : 0) + (g >= DAY.length ? 1 : 0))
  if (n < 3) return { cols: 2, rows: 3, long: 3, things: once, rooms: 0 }
  const [cols, rows, lo, hi] = ([[2, 3, 3, 4], [2, 4, 4, 5], [3, 4, 5, 7], [3, 4, 6, 9]] as const)[hard] as readonly [2 | 3, 3 | 4, number, number]
  return { cols, rows, long: lo + rng.int(hi - lo + 1), things: once, rooms: 0.45 }
}

export type Played = { readonly hole: Hole; /** The fewest strokes known. */ readonly best: number; readonly par: number; readonly proof: Proof }
/** One more than the best known, and never under two: a child who aims makes it, and need not be perfect. */
export const parOf = (best: number): number => Math.max(2, best + 1)
const played = (hole: Hole, proof: Proof): Played => ({ hole, proof, best: proof.length, par: parOf(proof.length) })

type Row = readonly [seed: number, proof: readonly (readonly number[])[]]
const ROWS = GROWN as unknown as readonly Row[]
/** The first seed from this one on that can be proved. */
function find(n: number, from: string): Played {
  for (let k = 0; k < 60; k++) {
    const seed = hashSeed(`${from}:${k}`)
    const hole = makeHole(seed, planFor(n, seed))
    const proof = proveQuickly(hole)
    if (proof) return played(hole, proof)
  }
  // Sixty in a row that careful play cannot finish does not happen (gardens.test.ts); a grown one stands in.
  return holeAt(n % GROWN_HOLES)
}
const made = new Map<string, Played>()
function once(key: string, make: () => Played): Played {
  const had = made.get(key)
  if (had) return had
  if (made.size > 30) made.clear()
  const one = make()
  made.set(key, one)
  return one
}
/** The `n`-th hole of the way, from 0, for ever. */
export function holeAt(n: number): Played {
  return once(`n${n}`, () => {
    const row = ROWS[n]
    if (!row) return find(n, `puttpond wild ${n}`)
    return played(makeHole(row[0], planFor(n, row[0])), row[1].map(([angle = 0, power = 0, tick = 0]) => ({ angle, power, tick })))
  })
}
/** The day's hole: the same for everyone who plays that day. */
export const holeOf = (day: string): Played => once(day, () => find(GROWN_HOLES, `${dailySeed("puttpond", day)}`))

export const gardenOf = (n: number): number => Math.floor(n / NINE)
/** Wild gardens have a name made of two words, the same each time it is come to. */
const FIRST = ["Mossy", "Misty", "Hidden", "Crooked", "Quiet", "Windy", "Dewy", "Tangled", "Golden", "Sleepy", "Silver"]
const SECOND = ["Hollow", "Bank", "Corner", "Dell", "Shallows", "Patch", "Thicket", "Ledge", "Meadow", "Bower", "Reeds", "Burrow", "Glade"]
export function gardenName(g: number): string {
  const wild = g - GARDENS.length
  return GARDENS[g]?.name ?? `${FIRST[wild % FIRST.length]} ${SECOND[wild % SECOND.length]}`
}
