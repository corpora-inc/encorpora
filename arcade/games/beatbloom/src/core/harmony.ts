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
/** The groove in a bed of drums. Steady: three strokes or more, one at a time, and each drum keeps to its own place, on the beats or between them. `null`: none. */
export function beatOf(drums: Tune, bed: number): Beat | null {
  const { cols, beats } = bedOf(bed)
  const heard = drums.slice(0, cols)
  const n = flowers(heard, cols)
  if (n < 3 || heard.some((bits) => rowsIn(bits).length > 1)) return null
  if (n >= 5 && comesAgain(heard, cols)) return "said twice"
  const rows = [0, 1, 2].map((r) => heard.flatMap((bits, c) => (((bits >> r) & 1) === 1 ? [beats.includes(c)] : [])))
  if (rows.some((on) => new Set(on).size > 1)) return null
  const [low, high, dry] = rows.map((on) => on.length > 0)
  return low && high && dry ? "all three" : low && high ? "gourd and mushroom" : low && dry ? "gourd and pod" : high && dry ? "mushroom and pod" : null
}

// ─── What is made ──────────────────────────────────────────────────────────────────

/** So many columns side by side make a harmony. */
const A_TUNE = 4
/** Fewer flowers than this are no tune, good or bad: they do not get in a groove's way. */
const A_FEW = 5
/** The flowers alone: "line", "harmony", or strewn (`null`). */
function shapeOf(tune: Tune, bed: number): "line" | "harmony" | null {
  const heard = tune.slice(0, bedOf(bed).cols)
  const sizes = heard.map((bits) => rowsIn(bits).length)
  // Two came with the bed: three more, at least, are the child's own.
  if (sizes.reduce((n, k) => n + k, 0) < 5) return null
  // One note or two, over and over, go nowhere.
  if (rowsIn(heard.reduce((all, bits) => all | bits, 0)).length < 3) return null
  if (Math.max(...sizes) === 1) return "line"
  if (Math.max(...sizes) > 3 || heard.filter((bits, i) => (sizes[i] as number) > 1 && !rings(bed, bits)).length > 1) return null
  let [run, longest] = [0, 0]
  for (const n of sizes) {
    run = n > 0 ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  return longest >= A_TUNE ? "harmony" : null
}
export type Made = { readonly tune: boolean; readonly beat: Beat | null }
/**
 * What is made in a bed, and not strewn. A line: five flowers or more on three
 * rows or more, one to a column, with rests where the child likes. A harmony: four columns side by
 * side or more, each of one flower or of two or three that ring together (one
 * column may be sour). Under either a groove, or no more than a stroke or two;
 * a line of six carries over any drums. And a groove, alone or under a tune,
 * but not lost under flowers that are strewn.
 */
export function madeOf(tune: Tune, drums: Tune, bed: number): Made {
  const { cols } = bedOf(bed)
  const n = flowers(tune, cols)
  const shape = shapeOf(tune, bed)
  const beat = shape || n < A_FEW ? beatOf(drums, bed) : null
  const clear = beat !== null || flowers(drums, cols) <= 2
  return { tune: shape !== null && (clear || (shape === "line" && n >= 6)), beat }
}
