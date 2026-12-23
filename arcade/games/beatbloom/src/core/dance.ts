// How a dancer hears a bed. What it dances is only ever the shape of what the
// child planted, so a child can find each dance by trying, and again on
// purpose. A bed may have more than one shape in it: then the dancer does the
// one it has not danced yet, so a dream copied over a tune still comes true.

import { bedOf, type BedId, COLS, flowers, type Kind, rowsIn, type Tune } from "./bed.ts"

/** Kept as bits in this order: add at the end. The last five belong to one bed each. */
export const DANCES = ["sway", "hop", "spin", "stomp", "tumble", "bow", "shimmy", "arch", "echo", "leap", "swing", "wade", "drift", "hum"] as const
export type Dance = (typeof DANCES)[number]

/** Found by a shape that suits this bed's own round. */
const OWN: Readonly<Record<BedId, Dance>> = { meadow: "leap", bronze: "swing", monsoon: "wade", lanterns: "drift", cave: "hum" }
export const ownOf = (bed: number): Dance => OWN[bedOf(bed).id]
/** The dances a bed's dancer can find, in the order it dreams of them. */
export const dancesFor = (bed: number): readonly Dance[] => ["sway", "hop", "spin", "echo", ownOf(bed), "stomp", "arch", "tumble", "bow", "shimmy"]

/** Those that come of planting alone, however it is done. The rest come of a shape: stairs, a mirror, a phrase said again, a beat. */
const LOOSE: ReadonlySet<Dance> = new Set<Dance>(["sway", "hop"])
export const shaped = (d: Dance): boolean => !LOOSE.has(d)

/** The columns of a phrase that is said again, each time it is said: halves, or in a round of seven the first two of each beat. */
const phrases = (cols: number): readonly (readonly number[])[] => (cols === 7 ? [[0, 1], [3, 4], [5, 6]] : [0, cols / 2].map((from) => Array.from({ length: cols / 2 }, (_, i) => from + i)))

/** Every dance there is in a bed, the plainest shape first. Empty: nothing is planted, and the dancer sleeps. */
export function dancesIn(tune: Tune, drums: Tune, bed: number): Dance[] {
  const { cols, id, beats } = bedOf(bed)
  const n = flowers(tune, cols)
  if (n + flowers(drums, cols) === 0) return []
  const heard = tune.slice(0, cols)
  const rows = heard.flatMap((bits) => rowsIn(bits))
  const steps = rows.slice(1).map((r, i) => Math.sign(r - (rows[i] as number)))
  /** One flower to a column: something to sing. */
  const line = heard.every((bits) => rowsIn(bits).length < 2) && n >= 4
  const many = new Set(rows).size > 1
  const turn = steps.indexOf(-1)
  const out: Dance[] = []
  const say = (d: Dance, is: boolean) => {
    if (is) out.push(d)
  }
  say("spin", line && steps.every((s) => s > 0))
  say("tumble", line && steps.every((s) => s < 0))
  // Low and high by turns.
  say("leap", id === "meadow" && line && n >= 5 && steps.every((s, i) => s !== 0 && (i === 0 || s === -(steps[i - 1] as number))))
  // A great stroke on each beat.
  say("swing", id === "bronze" && beats.every((b) => rowsIn(heard[b] ?? 0).length >= 3))
  // Three, two and two: a drum on each beat, and none between.
  say("wade", id === "monsoon" && drums.slice(0, cols).every((bits, c) => bits > 0 === beats.includes(c)))
  // Every flower between the beats.
  say("drift", id === "lanterns" && heard.filter((bits) => bits > 0).length >= 3 && beats.every((b) => heard[b] === 0))
  // One note, said again and again.
  say("hum", id === "cave" && line && !many)
  say("arch", line && turn > 0 && steps.every((s, i) => s === (i < turn ? 1 : -1)))
  say("echo", n >= 4 && many && phrases(cols).every((p) => p.some((c) => (heard[c] ?? 0) > 0) && p.every((c, i) => heard[c] === heard[(phrases(cols)[0] as readonly number[])[i] as number])))
  say("bow", n >= 4 && many && heard.every((bits, i) => bits === heard[cols - 1 - i]))
  // A weave: two or three in every column, and none beside another.
  say("shimmy", heard.every((bits, c) => rowsIn(bits).length >= 2 && (c === 0 || (bits & (heard[c - 1] as number)) === 0)))
  // The low drum like steps: three or more, as far apart as each other, and room between.
  const low = drums.slice(0, cols).flatMap((bits, c) => ((bits & 1) === 1 ? [c] : []))
  const stride = (low[1] ?? 0) - (low[0] ?? 0)
  say("stomp", low.length >= 3 && stride > 1 && low.every((c, i) => c === (low[0] as number) + i * stride))
  out.push(n >= 5 ? "hop" : "sway")
  return out
}
/** What this bed makes a dancer do: the one it dreams of, or another it has not danced (`got`), if there is one. `null`: it sleeps. */
export function danceOf(tune: Tune, drums: Tune, bed: number, got = 0): Dance | null {
  const list = dancesIn(tune, drums, bed)
  const wish = wishOf(got, bed)
  if (wish && got > 0 && list.includes(wish)) return wish
  return list.find((d) => !danced(got, d)) ?? list[0] ?? null
}

/** A bed that brings each dance: the picture in the dancer's thought. It is of flowers, or of drums, and the other bed may be as it is. */
export function example(dance: Dance, bed: number): { readonly kind: Kind; readonly tune: Tune; readonly drums: Tune } {
  const { cols, beats } = bedOf(bed)
  const none = new Array<number>(COLS).fill(0)
  const row = (f: (c: number) => number) => none.map((_, c) => (c < cols ? f(c) : 0))
  const tune = (f: (c: number) => number) => ({ kind: "tune" as const, tune: row(f), drums: none })
  /** Rows, from the first column on; -1 for none. */
  const line = (...rows: number[]) => tune((c) => (rows[c] === undefined || (rows[c] as number) < 0 ? 0 : 1 << (rows[c] as number)))
  const drums = (f: (c: number) => number) => ({ kind: "drums" as const, tune: none, drums: row(f) })
  switch (dance) {
    case "sway":
      return line(1, -1, 3, -1, 1)
    case "hop":
      return line(1, 3, 1, 1, 4)
    case "spin":
      return line(0, 1, 2, 3, 4)
    case "tumble":
      return line(4, 3, 2, 1, 0)
    case "arch":
      return line(0, 2, 4, 3, 1)
    case "echo":
      return cols === 8 ? line(0, 2, 3, -1, 0, 2, 3) : cols === 7 ? line(0, 2, -1, 0, 2, 0, 2) : line(0, 2, -1, 0, 2)
    case "leap":
      return line(0, 3, 1, 4, 2, 3)
    case "swing":
      return tune((c) => (beats.includes(c) ? 0b10101 : 0))
    case "wade":
      return drums((c) => (c === 0 ? 1 : beats.includes(c) ? 2 : 0))
    case "drift":
      return line(-1, 1, -1, 3, -1, 2, -1, 4)
    case "hum":
      return line(2, 2, 2, 2)
    case "stomp":
      return drums((c) => (c % 2 === 0 ? 1 : 0))
    case "bow":
      return tune((c) => 1 << Math.min(c, cols - 1 - c))
    case "shimmy":
      return tune((c) => (c === 0 ? 0b00101 : c % 2 === 0 ? 0b10101 : 0b01010))
  }
}

/** Dances are kept as bits, one for each. */
export const danced = (bits: number, dance: Dance): boolean => ((bits >> DANCES.indexOf(dance)) & 1) === 1
/** What a bed's dancer dreams of: the first it has not danced yet, or `null` when it has danced them all. */
export const wishOf = (bits: number, bed: number): Dance | null => dancesFor(bed).find((d) => !danced(bits, d)) ?? null
