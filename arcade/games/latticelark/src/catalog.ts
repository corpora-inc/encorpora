// What play brings: patterns to play, birds to sing, gardens to sit in and
// picture sets for the small boards. Every one is earned by play; points buy
// one sooner (never a visitor), and an egg (a problem solved) hatches the next. Prices live in
// game.json as skus: the host owns them.

import type { Pattern } from "./core/shape.ts"
import { callOf, VISITORS } from "./core/visitors.ts"
import { bloomsFound, type SaveData, totalWins } from "./save.ts"

export type Shelf = "bird" | "garden" | "pics" | "pattern" | "visitor"
/** What a child wears or sits in: one of each is chosen. */
export type Worn = "bird" | "garden" | "pics"
export type Earn = { readonly seeds: number } | { readonly wins: number } | { readonly plants: number } | { readonly days: number } | { readonly call: number; readonly seeds: number } | null
export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

const item = (shelf: Shelf, id: string, name: string, earn: Earn): Item => ({ shelf, id, name, earn, sku: earn === null || shelf === "visitor" ? null : `${shelf}-${id}` })

export const ITEMS: readonly Item[] = [
  item("bird", "lark", "Lark", null),
  item("bird", "wren", "Wren", { seeds: 8 }),
  item("bird", "finch", "Goldfinch", { seeds: 60 }),
  item("bird", "kingfisher", "Kingfisher", { plants: 10 }),
  item("bird", "owl", "Owlet", { days: 10 }),
  item("bird", "hummingbird", "Colibri", { seeds: 420 }),
  item("bird", "nightingale", "Nightingale", { plants: 22 }),
  item("bird", "sunbird", "Sunbird", { seeds: 950 }),
  item("garden", "morning", "Morning", null),
  item("garden", "orchard", "Orchard", { seeds: 30 }),
  item("garden", "glasshouse", "Glasshouse", { plants: 7 }),
  item("garden", "frost", "Frost", { seeds: 230 }),
  item("garden", "lantern", "Lanterns", { days: 30 }),
  item("garden", "rose", "Rose dusk", { seeds: 680 }),
  item("pics", "flowers", "Flowers", null),
  item("pics", "fruit", "Fruit", { wins: 3 }),
  item("pics", "bugs", "Little ones", { seeds: 120 }),
  item("pics", "night", "Night sky", { days: 5 }),
  item("pattern", "plain", "Boxes", null),
  item("pattern", "cross", "Diagonals", { wins: 5 }),
  item("pattern", "patch", "Patches", { wins: 18 }),
  item("pattern", "panes", "Windows", { wins: 45 }),
  ...VISITORS.map((v, i) => item("visitor", v.id, v.name, { call: callOf(i), seeds: v.seeds })),
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))
/** The order an egg gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["bird:wren", "pics:fruit", "garden:orchard", "pattern:cross", "bird:finch", "pics:bugs", "garden:glasshouse", "pattern:patch", "bird:kingfisher", "garden:frost", "pattern:panes", "pics:night"]

/** A word too long for a card on the smallest phone at the usual size. */
export const longWord = (name: string): boolean => name.split(" ").some((w) => w.length > 10)

export const itemKey = (i: Pick<Item, "shelf" | "id">): string => `${i.shelf}:${i.id}`
export const findItem = (shelf: Shelf, id: string): Item | null => ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null

export function progress(save: SaveData, earn: Exclude<Earn, null>): readonly [number, number] {
  if ("seeds" in earn) return [save.seeds, earn.seeds]
  if ("wins" in earn) return [totalWins(save), earn.wins]
  if ("plants" in earn) return [bloomsFound(save), earn.plants]
  return [save.daily.days, earn.days]
}
export const earned = (save: SaveData, earn: Earn): boolean => {
  if (earn === null) return true
  if ("call" in earn && save.met.n >= earn.call) return true
  const [have, need] = progress(save, earn)
  return have >= need
}
export const nearness = (save: SaveData, earn: Earn): number => {
  if (earn === null) return 1
  const [have, need] = progress(save, earn)
  return Math.min(1, have / need)
}

export const has = (save: SaveData, i: Item, owned: ReadonlySet<string>): boolean => earned(save, i.earn) || (i.shelf === "visitor" && save.guests.includes(i.id)) || save.gifts.includes(itemKey(i)) || (i.sku !== null && owned.has(i.sku))
export const haveKeys = (save: SaveData, owned: ReadonlySet<string>): Set<string> => new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))

export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const i = findItem(shelf, id)
    if (i && !has(save, i, owned)) return i
  }
  return null
}

export const patternOpen = (save: SaveData, owned: ReadonlySet<string>, pattern: Pattern): boolean => has(save, findItem("pattern", pattern) as Item, owned)
