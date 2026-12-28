// What comes up in the garden, in what order, and after how much planting.
//
// A round of the light over a bed that has changed since the last one, with
// three flowers in it or more, makes the garden grow by one; a tune left to
// play, and a shape the dancer knows, by more (game/seam.ts). So it is making
// something and hearing it that brings new things: not waiting, not time, and
// not being good at it.

import { BEDS } from "./bed.ts"
import { mothTimes } from "./moths.ts"
import { WINDS } from "./winds.ts"

export type Thing =
  | { readonly kind: "bed"; readonly bed: number }
  /** One more instrument, or the second ground, for a bed. */
  | { readonly kind: "seed" | "ground"; readonly bed: number; readonly n: number }
  | { readonly kind: "wind"; readonly wind: string }
  /** A dancer who will come to other beds too. */
  | { readonly kind: "guest"; readonly bed: number }
  /** The nth moth: they are not in `ORDER`, and never run out. */
  | { readonly kind: "moth"; readonly n: number }
  /** The nth hat, for one of the dancers: nor do these. */
  | { readonly kind: "hat"; readonly n: number }

export const keyOf = (t: Thing): string => (t.kind === "wind" ? `wind:${t.wind}` : t.kind === "moth" || t.kind === "hat" ? `${t.kind}:${t.n}` : t.kind === "bed" || t.kind === "guest" ? `${t.kind}:${t.bed}` : `${t.kind}:${t.bed}:${t.n}`)

const bed = (n: number): Thing => ({ kind: "bed", bed: n })
const wind = (id: string): Thing => ({ kind: "wind", wind: id })
const seed = (b: number, n: number): Thing => ({ kind: "seed", bed: b, n })
const ground = (b: number): Thing => ({ kind: "ground", bed: b, n: 1 })
const guest = (b: number): Thing => ({ kind: "guest", bed: b })

export const ORDER: readonly Thing[] = [
  wind("canon"), seed(0, 1), bed(1), wind("mirror"), ground(0), seed(1, 1), wind("slow"), bed(2), seed(0, 2), guest(0),
  bed(3), wind("back"), bed(4), ground(1), seed(2, 1), wind("climb"), ground(2), seed(1, 2), guest(1), seed(3, 1), wind("quick"),
  ground(3), seed(2, 2), seed(4, 1), guest(2), wind("ripple"), ground(4), seed(3, 2), guest(3), seed(4, 2), guest(4),
]
/** How grown the garden is when each comes up: close together at first, then further and further. */
const gap = (i: number): number => (i === 0 ? 4 : i < 6 ? 10 : 10 + (i - 5) * 9)
export const AT: readonly number[] = ORDER.map((_, i) => ORDER.slice(0, i + 1).reduce((sum, _t, k) => sum + gap(k), 0))

/** Rounds from the next thing, at most, when a child comes back: the garden has grown in the night. */
const MORNING = 4
/** For so many visits. After that there is the rest of the garden to play with. */
const NIGHTS = 12
/** And every night after those it grows by so much, for whoever comes back and plants. */
const LATER = 8
/** How grown it is at the start of a visit, after so many nights. */
export function overnight(grown: number, nights: number): number {
  const next = AT.find((at) => at > grown)
  return nights >= NIGHTS || next === undefined ? grown + LATER : Math.max(grown, next - MORNING)
}

/** How many are up. `gifts`: how many of them a right answer brought early. */
export const upTo = (grown: number, gifts: number): number => Math.min(ORDER.length, AT.filter((at) => grown >= at).length + gifts)
export const things = (grown: number, gifts: number): readonly Thing[] => ORDER.slice(0, upTo(grown, gifts))
/** How near the next one is, or the next moth, 0 to 1. There is always one more. */
export function nearness(grown: number): number {
  const moth = mothTimes(grown)
  const next = Math.min(moth.next, AT.find((at) => at > grown) ?? Number.POSITIVE_INFINITY)
  const from = Math.max(moth.last, AT.findLast((at) => at <= grown) ?? 0)
  return (grown - from) / (next - from)
}

/** What a child has to choose from. */
export type Shed = { readonly beds: readonly number[]; readonly winds: readonly string[]; readonly guests: readonly number[]; readonly seeds: (bed: number) => readonly number[]; readonly grounds: (bed: number) => readonly number[] }
export function shed(up: readonly Thing[]): Shed {
  const of = (kind: Thing["kind"], b: number) => up.flatMap((t) => ((t.kind === "seed" || t.kind === "ground") && t.kind === kind && t.bed === b ? [t.n] : []))
  return {
    beds: BEDS.map((_, i) => i).filter((i) => i === 0 || up.some((t) => t.kind === "bed" && t.bed === i)),
    winds: WINDS.map((w) => w.id).filter((id) => id === "still" || up.some((t) => t.kind === "wind" && t.wind === id)),
    guests: up.flatMap((t) => (t.kind === "guest" ? [t.bed] : [])),
    seeds: (b) => [0, ...of("seed", b)].sort(),
    grounds: (b) => [0, ...of("ground", b), 2],
  }
}
/** The next of a list after the one chosen; the first that is new, if one is. */
export function nextOf<T>(list: readonly T[], now: T, isNew: (t: T) => boolean = () => false): T {
  return list.find((t) => t !== now && isNew(t)) ?? (list[(list.indexOf(now) + 1) % list.length] as T)
}
