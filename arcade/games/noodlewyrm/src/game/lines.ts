// What the cards say. Each line stands beside what makes it true.

import type { Fresh } from "../../../../parts/rng/index.ts"
import { GARDENS } from "../core/gardens.ts"
import { KNOTS } from "../core/knots.ts"
import type { Done } from "./seam.ts"

export type Line = { readonly text: string; readonly when: (d: Done) => boolean }
const tide = (d: Done) => d.by === "tide"
/** Guests, not wishes: one may have wished three times. */
const guests = (d: Done) => new Set(d.met).size
export const LINES: readonly Line[] = [
  { text: "The soup lifts you out", when: tide },
  { text: "Every lantern is lit", when: tide },
  { text: "Supper is ready", when: tide },
  { text: "The bowl is full", when: tide },
  { text: "Up floats the noodle", when: tide },
  { text: "Out of the soup, all warm", when: tide },
  { text: "Hot, hot, hot!", when: (d) => d.by === "bump" },
  { text: "Peppers bite back", when: (d) => d.by === "bump" },
  { text: "One bump, and out", when: (d) => d.by === "bump" },
  { text: "Boing! Out you hop", when: (d) => d.by === "bump" },
  { text: "What a long noodle!", when: (d) => d.long >= 30 },
  { text: "You go right round the bowl", when: (d) => d.long >= 44 },
  { text: "Hardly room for the soup", when: (d) => d.long >= 60 },
  { text: "A belly full of dumplings", when: (d) => d.eaten >= 12 },
  { text: "You ate and ate", when: (d) => d.eaten >= 20 },
  { text: "Two guests are happy", when: (d) => guests(d) === 2 },
  { text: "A rim full of happy guests", when: (d) => guests(d) >= 3 },
]
/** The title of a card: a best, a guest who got a wish, or a line that is true. */
export function titleOf(d: Done, fresh: Fresh): string {
  if (d.best) return "Your longest here!"
  const [knot] = d.met
  if (guests(d) === 1 && knot !== undefined) return `${KNOTS[knot]?.guest} got a wish`
  return fresh.from(LINES.filter((l) => l.when(d)).map((l) => l.text))
}
/** What a new thing is called on a card. */
export function nameOf(key: string, looks: (key: string) => string | null): string {
  const [kind, id] = key.split(":")
  if (kind === "garden") return GARDENS.find((g) => g.id === id)?.name ?? ""
  if (kind === "guest") return KNOTS.find((k) => k.id === id)?.guest ?? ""
  if (kind === "way") return "Peppers"
  return looks(key) ?? ""
}
/** How far along, short enough for a small card: "999/1.4k". Rounded down, so nothing looks done before it is. */
export function goalOf(have: number, need: number): string {
  const short = (n: number) => (n < 1000 ? String(n) : `${n < 10_000 ? Math.floor(n / 100) / 10 : Math.floor(n / 1000)}k`)
  return `${short(have)}/${short(need)}`
}
