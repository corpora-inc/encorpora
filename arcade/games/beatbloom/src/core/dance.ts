// How a dancer hears a bed. What it dances is only ever the shape of what the
// child planted, so a child can find each dance by trying, and again on
// purpose.

import { COLS, flowers, ROWS, rowsIn, type Tune } from "./bed.ts"

export const DANCES = ["sway", "hop", "spin", "stomp", "tumble", "bow", "shimmy"] as const
export type Dance = (typeof DANCES)[number]

/** Those that come of a shape: stairs, a mirror, a beat. The rest come of planting alone, however it is done. */
export const SHAPED: ReadonlySet<Dance> = new Set<Dance>(["spin", "tumble", "bow", "stomp"])

/** What this bed makes a dancer do. `null`: nothing is planted, and it sleeps. The low drum is row 0 of `drums`. */
export function danceOf(tune: Tune, drums: Tune, cols: number): Dance | null {
  const n = flowers(tune, cols)
  const beats = flowers(drums, cols)
  if (n + beats === 0) return null
  const heard = tune.slice(0, cols)
  const rows = heard.flatMap((bits) => rowsIn(bits))
  const stairs = heard.every((bits) => rowsIn(bits).length < 2) && rows.length >= 4
  if (stairs && rows.every((r, i) => i === 0 || r > (rows[i - 1] as number))) return "spin"
  if (stairs && rows.every((r, i) => i === 0 || r < (rows[i - 1] as number))) return "tumble"
  if (n >= 4 && new Set(rows).size > 1 && heard.every((bits, i) => bits === heard[cols - 1 - i])) return "bow"
  if (n >= cols * 1.5) return "shimmy"
  if (drums.slice(0, cols).filter((bits) => (bits & 1) === 1).length >= 3 && beats >= n) return "stomp"
  return n >= 5 ? "hop" : "sway"
}

/** A bed that brings each dance: the picture in the dancer's thought. */
export function example(dance: Dance, cols: number): { readonly tune: Tune; readonly drums: Tune } {
  const row = (f: (c: number) => number) => Array.from({ length: COLS }, (_, c) => (c < cols ? f(c) : 0))
  const none = row(() => 0)
  switch (dance) {
    case "sway":
      return { tune: row((c) => (c === 0 || c === 4 ? 2 : c === 2 ? 8 : 0)), drums: none }
    case "hop":
      return { tune: row((c) => (c < 5 ? 1 << ([1, 3, 2, 4, 0][c] as number) : 0)), drums: none }
    case "spin":
      return { tune: row((c) => (c < ROWS ? 1 << c : 0)), drums: none }
    case "tumble":
      return { tune: row((c) => (c < ROWS ? 1 << (ROWS - 1 - c) : 0)), drums: none }
    case "stomp":
      return { tune: none, drums: row((c) => (c % 2 === 0 ? 1 : 0)) }
    case "bow":
      return { tune: row((c) => 1 << Math.min(c, cols - 1 - c)), drums: none }
    case "shimmy":
      return { tune: row((c) => (c === 0 ? 0b00101 : c % 2 === 0 ? 0b10101 : 0b01010)), drums: none }
  }
}

/** Dances are kept as bits, one for each. */
export const danced = (bits: number, dance: Dance): boolean => ((bits >> DANCES.indexOf(dance)) & 1) === 1
/** What a dancer dreams of: the first it has not danced yet, or `null` when it has danced them all. */
export const wishOf = (bits: number): Dance | null => DANCES.find((d) => !danced(bits, d)) ?? null
