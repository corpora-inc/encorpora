// Three small errands at a time, met across any kind of play. Each one done
// plants a flower in the village, and makes way for the next, a little longer.

import { FOLK } from "./pictures.ts"

export type ErrandKind = "pairs" | "streak" | "clean" | "folk" | "friend" | "walk"
export type Errand = { k: ErrandKind; need: number; have: number; who: number }

const KINDS: readonly ErrandKind[] = ["pairs", "streak", "clean", "folk", "friend", "walk"]
/** How each grows, and where it stops growing. */
const SIZES: Record<ErrandKind, readonly number[]> = {
  pairs: [12, 20, 30, 40, 50, 60],
  streak: [2, 3, 3, 4, 4, 5],
  clean: [1, 1, 1, 2, 2, 2],
  // A hill of things is hosted by the animal asked for (`helpNext`, save.ts): each pair on it counts.
  folk: [6, 9, 12, 15, 18, 20],
  friend: [1, 1, 1, 2, 2, 2],
  walk: [8, 14, 22, 32, 44, 58],
}

/** What play has opened: an errand never asks for what is still shut, nor for a walk much past this child's own. */
export type Open = {
  readonly friends: boolean
  readonly walk: boolean
  readonly walkBest?: number
  /** The family helped least: the next errand for an animal is for that one. */
  readonly least?: number
}

export function nextErrand(done: number, others: readonly Errand[], open: Open): Errand {
  const size = Math.min(5, Math.floor(done / 6))
  for (let i = 0; i < KINDS.length; i++) {
    const k = KINDS[(done * 5 + i) % KINDS.length] as ErrandKind
    if (others.some((o) => o.k === k)) continue
    if (k === "friend" && !open.friends) continue
    if (k === "walk" && !open.walk) continue
    const full = SIZES[k][size] as number
    return { k, need: k === "walk" && open.walkBest !== undefined ? Math.max(8, Math.min(full, Math.round(open.walkBest * 0.75))) : full, have: 0, who: k === "folk" ? (open.least ?? (done * 7 + 3) % FOLK.length) : 0 }
  }
  return { k: "pairs", need: SIZES.pairs[size] as number, have: 0, who: 0 }
}

export const firstErrands = (): Errand[] => [
  { k: "pairs", need: 6, have: 0, who: 0 },
  { k: "streak", need: 2, have: 0, who: 0 },
  { k: "clean", need: 1, have: 0, who: 0 },
]

const plural: Record<string, string> = { fox: "foxes", mouse: "mice" }
export const manyOf = (name: string) => plural[name] ?? `${name}s`

export function errandText(e: Errand): string {
  switch (e.k) {
    case "pairs":
      return `Move ${e.need} families in`
    case "streak":
      return `${e.need} matches in a row`
    case "clean":
      return e.need === 1 ? "A hill with every petal" : `${e.need} hills, every petal`
    case "folk": {
      const name = FOLK[e.who] as string
      return `Help ${e.need} ${manyOf(name)}`
    }
    case "friend":
      return e.need === 1 ? "Win with a friend" : `Win ${e.need} with friends`
    case "walk":
      return `${e.need} on one walk`
  }
}

/** The animal an errand asks for, if one does; still so when it is met, until it makes way after the hill. */
export const askedFor = (list: readonly Errand[]): number | null => list.find((e) => e.k === "folk")?.who ?? null

/** What just happened in play. */
export type Deed = { readonly pairs?: number; readonly streak?: number; readonly clean?: boolean; readonly folk?: number; readonly friendWon?: boolean; readonly walk?: number }

/** Mark progress. The slots newly met. */
export function progress(list: Errand[], deed: Deed): number[] {
  const met: number[] = []
  list.forEach((e, i) => {
    if (e.have >= e.need) return
    if (e.k === "pairs") e.have += deed.pairs ?? 0
    else if (e.k === "streak") e.have = Math.max(e.have, deed.streak ?? 0)
    else if (e.k === "clean") e.have += deed.clean ? 1 : 0
    else if (e.k === "folk") e.have += deed.folk === e.who ? 1 : 0
    else if (e.k === "friend") e.have += deed.friendWon ? 1 : 0
    else e.have = Math.max(e.have, deed.walk ?? 0)
    e.have = Math.min(e.have, e.need)
    if (e.have >= e.need) met.push(i)
  })
  return met
}

export function readErrand(v: unknown): Errand | null {
  if (typeof v !== "object" || v === null) return null
  const d = v as Record<string, unknown>
  const k = KINDS.find((x) => x === d["k"])
  const int = (x: unknown, max: number) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(max, Math.floor(x))) : 0)
  const need = int(d["need"], 999)
  if (!k || need < 1) return null
  return { k, need, have: Math.min(need, int(d["have"], 999)), who: int(d["who"], FOLK.length - 1) }
}
