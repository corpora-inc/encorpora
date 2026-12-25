// What sounds well together, and what makes a groove. A child who stacks two
// flowers to hear them ring has made something, and so has one who lays a beat
// that comes round again; flowers and drums strewn everywhere have not.

import { bedOf, type BedId, flowers, rowsIn, type Tune } from "./bed.ts"

/** Each bed's five rows, in cents over the lowest: the score's own tuning (a test holds the two together). */
export const CENTS: Readonly<Record<BedId, readonly [number, number, number, number, number]>> = {
  meadow: [0, 203.91, 386.31, 701.96, 968.83],
  bronze: [0, 231.17, 470.78, 701.96, 933.13],
  monsoon: [0, 203.91, 386.31, 701.96, 1088.27],
  lanterns: [0, 498, 702, 996, 1350],
  cave: [0, 266.87, 498.04, 701.96, 884.36],
}
/** Two strings whose lengths are as small whole numbers: the smaller the two, the sweeter. This is as far as it goes: 8 to 7. */
const SWEETEST = 60
const RATIOS = Array.from({ length: 9 }, (_, i) => i + 1).flatMap((q) => Array.from({ length: 16 }, (_, i) => i + q + 1).filter((p) => p * q <= SWEETEST).map((p) => 1200 * Math.log2(p / q)))
/** Two rows of a bed ring together: near enough to such a ratio that no beating is heard. */
export function sweet(bed: number, a: number, b: number): boolean {
  const cents = CENTS[bedOf(bed).id]
  const apart = Math.abs((cents[a] as number) - (cents[b] as number))
  return RATIOS.some((r) => Math.abs(r - apart) < 16)
}
/** Two or three flowers struck at once, and every two of them sweet. */
export function rings(bed: number, bits: number): boolean {
  const rows = rowsIn(bits)
  return rows.length > 1 && rows.length < 4 && rows.every((a, i) => rows.slice(i + 1).every((b) => sweet(bed, a, b)))
}
const ALL = Array.from({ length: 32 }, (_, bits) => bits)
const found = new Map<number, readonly number[]>()
/** The chords of a bed, as columns of flowers: twos, then threes. Kept in a save by their place in this list. */
export function chordsOf(bed: number): readonly number[] {
  const had = found.get(bed)
  if (had) return had
  const list = ALL.filter((bits) => rings(bed, bits)).sort((a, b) => rowsIn(a).length - rowsIn(b).length || a - b)
  found.set(bed, list)
  return list
}
// ─── Grooves ─────────────────────────────────────────────────────────────────

/** Which drums make it, the gourd first; or a phrase of drums said again. */
export const BEATS = ["gourd and mushroom", "gourd and pod", "mushroom and pod", "all three", "said twice"] as const
export type Beat = (typeof BEATS)[number]
/** The columns of a phrase that is said again, each time it is said: halves, or in a round of seven the first two of each beat. */
export const phrases = (cols: number): readonly (readonly number[])[] => (cols === 7 ? [[0, 1], [3, 4], [5, 6]] : [0, cols / 2].map((from) => Array.from({ length: cols / 2 }, (_, i) => from + i)))
/** Whether a phrase of a bed comes again, whole. */
export function comesAgain(row: Tune, cols: number): boolean {
  const all = phrases(cols)
  const first = all[0] as readonly number[]
  return all.every((p) => p.some((c) => (row[c] ?? 0) > 0) && p.every((c, i) => (row[c] ?? 0) === (row[first[i] as number] ?? 0)))
}
/** One drum keeps a pattern: on beats only, between them only, on every column but one at most, three or more in a row, or a phrase that comes again. */
function keeps(columns: readonly number[], bed: number): boolean {
  const { cols, beats } = bedOf(bed)
  const on = columns.filter((c) => beats.includes(c)).length
  const run = columns.every((c, i) => i === 0 || c === (columns[i - 1] as number) + 1)
  return on === 0 || on === columns.length || columns.length >= cols - 1 || (columns.length > 2 && run) || comesAgain(Array.from({ length: cols }, (_, c) => (columns.includes(c) ? 1 : 0)), cols)
}
/** The groove in a bed of drums: four strokes or more on two drums or more, either one at a time or, where they are struck together, each drum keeping its own pattern. `null`: none. */
export function beatOf(drums: Tune, bed: number): Beat | null {
  const { cols } = bedOf(bed)
  const heard = drums.slice(0, cols)
  if (flowers(heard, cols) < 4) return null
  const played = [0, 1, 2].map((row) => heard.flatMap((bits, c) => (((bits >> row) & 1) === 1 ? [c] : [])))
  const used = played.filter((columns) => columns.length > 0)
  if (used.length < 2) return null
  if (heard.some((bits) => rowsIn(bits).length > 1) && !used.every((columns) => keeps(columns, bed))) return null
  if (flowers(heard, cols) >= 5 && comesAgain(heard, cols)) return "said twice"
  const [low, high, dry] = played.map((columns) => columns.length > 0)
  return low && high && dry ? "all three" : low && high ? "gourd and mushroom" : low && dry ? "gourd and pod" : "mushroom and pod"
}

// ─── What is made ──────────────────────────────────────────────────────────────────

/** So many columns side by side make a harmony. */
const A_TUNE = 4
/** Fewer flowers than this are no tune, good or bad: they do not get in a groove's way. */
const A_FEW = 5
/** The flowers alone: "line", "harmony", or strewn (`null`). */
function shapeOf(tune: Tune, bed: number): "line" | "harmony" | null {
  const { cols, beats } = bedOf(bed)
  const heard = tune.slice(0, cols)
  const at = heard.flatMap((bits, c) => (bits > 0 ? [c] : []))
  const planted = at.map((c) => heard[c] as number)
  const sizes = planted.map((bits) => rowsIn(bits).length)
  const n = sizes.reduce((sum, k) => sum + k, 0)
  const most = Math.max(0, ...sizes)
  // Not piled up: any two together, and three that ring.
  if (n < 4 || most > 3 || planted.some((bits) => rowsIn(bits).length === 3 && !rings(bed, bits))) return null
  const gaps = (at.at(-1) as number) - (at[0] as number) + 1 - at.length
  // Placed in time: on the beats and nowhere else, or as far from each other all the way. Then rests are part of it.
  const even = at.length > 1 && (at.every((c) => beats.includes(c)) || (gaps > 0 && at.every((c, i) => i < 2 || c - (at[i - 1] as number) === (at[1] as number) - (at[0] as number))))
  const stacked = sizes.filter((k) => k > 1).length
  if (even && stacked === at.length) return "harmony"
  // One note in a rhythm: what makes it a tune is where it is not.
  const rows = rowsIn(planted.reduce((all, bits) => all | bits, 0)).length
  if (rows === 1) return n >= A_FEW && gaps >= 2 ? "line" : null
  // It moves, at least half of the time: a hand drawn along the rows does not.
  if (planted.filter((bits, i) => i > 0 && bits !== planted[i - 1]).length < Math.max(planted.length < 5 ? 2 : 3, (planted.length - 1) / 2)) return null
  // Two notes are enough on the way home to a chord.
  if (n < A_FEW && !even && !(stacked === 1 && planted.length > 2 && (sizes.at(-1) as number) > 1)) return null
  if (most === 1) return "line"
  // It comes home to a chord, or sets out from one.
  if (stacked === 1 && ((sizes.at(-1) as number) > 1 || (sizes[0] as number) > 1)) return "line"
  return planted.length >= A_TUNE && (gaps === 0 || even) ? "harmony" : null
}
export type Made = { readonly tune: boolean; readonly beat: Beat | null }
/**
 * What is made in a bed, and not strewn. A line: one flower to a column, moving,
 * with rests where the child likes, and a chord to end on if they will; or one
 * note in a rhythm. A harmony: columns of one flower, of any two together or of
 * three that ring, side by side, or with rests if they stand on the beats or
 * come evenly. Under either a groove, or no more than a stroke or two; a line of
 * six carries over any drums. And a groove, alone or under a tune, but not lost
 * under flowers that are strewn.
 */
export function madeOf(tune: Tune, drums: Tune, bed: number): Made {
  const { cols } = bedOf(bed)
  const n = flowers(tune, cols)
  const shape = shapeOf(tune, bed)
  const beat = shape || n < A_FEW ? beatOf(drums, bed) : null
  const clear = beat !== null || flowers(drums, cols) <= 2
  return { tune: shape !== null && (clear || (shape === "line" && n >= 6)), beat }
}
