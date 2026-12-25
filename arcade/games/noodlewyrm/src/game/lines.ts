// What the cards say. Each line stands beside what makes it true.

import type { Fresh } from "../../../../parts/rng/index.ts"
import { GARDENS } from "../core/gardens.ts"
import { type Knot, KNOTS } from "../core/knots.ts"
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
  { text: "Not one bump", when: (d) => d.bumps === 0 && d.long >= 10 },
  { text: "Bump, and on you went", when: (d) => tide(d) && d.bumps >= 1 },
  { text: "Bumps and all, a fine soup", when: (d) => tide(d) && d.bumps >= 3 },
  { text: "Round and round the bowl", when: (d) => tide(d) && d.long >= 12 },
  { text: "The noodle grew and grew", when: (d) => d.long >= 14 },
  { text: "A good few dumplings gone", when: (d) => d.eaten >= 6 },
  { text: "Lamps out, soup's up", when: tide },
  { text: "The steam is rising", when: tide },
  { text: "Two guests are happy", when: (d) => guests(d) === 2 },
  { text: "A rim full of happy guests", when: (d) => guests(d) >= 3 },
]
/** How many of the last titles are not said again. */
export const TITLES = 8
/** When it was the longest yet in this garden. */
export const BESTS: readonly string[] = ["Your longest here!", "Never so long here!", "Longer than ever here", "A new longest noodle", "Look how long it is!", "It was never this long here", "The longest from this bowl", "This bowl's longest yet", "The longest of all, here", "One for the soup book"]
/** When it was the longest with peppers in, and a longer one without them stands. */
export const HOT_BESTS: readonly string[] = ["Your longest with peppers", "Peppers, and never so long", "A new longest, extra hot", "Long and hot: a new best", "The peppers' longest yet"]
/** And the other way round. */
export const MILD_BESTS: readonly string[] = ["Your longest, no peppers", "Never so long, and mild", "A new longest, mild soup", "Longest without a pepper"]
/** When one guest got its wish: who, and the shape. */
export const THANKS: readonly ((guest: string, shape: string) => string)[] = [
  (g) => `${g} got a wish`,
  (g) => `${g} is so pleased`,
  (_, s) => `You drew a ${s}`,
  (g, s) => `A ${s} for ${g}`,
  (g) => `${g} waves goodbye`,
  (g) => `${g} tells the others`,
  (g, s) => `${g} loved the ${s}`,
  (g) => `${g} hums all the way`,
  (_, s) => `What a ${s}!`,
  (g) => `${g} came, and you drew`,
  (g) => `Soup, and ${g} too`,
  (g, s) => `${g} dreams of a ${s}`,
]
/** `whole`: all of the shape was drawn. If not, only the guest is spoken of. */
const thanksOf = (k: Knot, whole = true) => THANKS.filter((t) => whole || !t("", "#").includes("#")).map((t) => t(k.guest, k.id === "stairs" ? "stairway" : k.id === "steps" ? "wide stair" : k.id === "flash" ? "flash" : k.name.toLowerCase()))
/** Every title there is: for the tests, and for the longest. */
export const allTitles = (): string[] => [...BESTS, ...HOT_BESTS, ...MILD_BESTS, ...LINES.map((l) => l.text), ...KNOTS.flatMap((k) => thanksOf(k))]
/** The title of a card: a best, a guest who got a wish, or another line that is true of the run. Whatever it is, not one said lately. */
export function titleOf(d: Done, fresh: Fresh): string {
  if (d.best) return fresh.from(d.ever ? BESTS : d.hot ? HOT_BESTS : MILD_BESTS)
  const [knot] = d.met
  const one = guests(d) === 1 && knot !== undefined ? KNOTS[knot] : undefined
  const thanks = one ? thanksOf(one, d.parts === 0) : []
  // A wish is news: it is said about twice as often as the rest.
  const rest = LINES.filter((l) => l.when(d)).map((l) => l.text)
  return fresh.from(thanks.length > 0 ? [...thanks, ...rest.slice(-6)] : rest)
}
/** What a new thing is called on a card. */
export function nameOf(key: string, looks: (key: string) => string | null): string {
  const [kind, id] = key.split(":")
  if (kind === "garden") return GARDENS.find((g) => g.id === id)?.name ?? ""
  if (kind === "guest") return KNOTS.find((k) => k.id === id)?.guest ?? ""
  if (kind === "way") return id === "pairs" ? "Guests in twos" : "Peppers"
  return looks(key) ?? ""
}
/** How far along, short enough for a small card: "999/1.4k". Rounded down, so nothing looks done before it is. */
export function goalOf(have: number, need: number): string {
  const short = (n: number) => (n < 1000 ? String(n) : `${n < 10_000 ? Math.floor(n / 100) / 10 : Math.floor(n / 1000)}k`)
  return `${short(have)}/${short(need)}`
}
