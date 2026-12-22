// The looks: the doors, the hill, and the welcome when a family moves in.
// Every one is earned by play; points buy one sooner, and a parcel (a problem
// solved) gives the next one. Prices live in game.json as skus: the host owns
// them.

import { familiesIn, type SaveData, totalDaisies, totalWins } from "./save.ts"

export type Shelf = "doors" | "hill" | "welcome"
export type Earn = { readonly daisies: number } | { readonly families: number } | { readonly flowers: number } | { readonly walk: number } | { readonly daily: number } | { readonly wins: number } | null
export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

const item = (shelf: Shelf, id: string, name: string, earn: Earn): Item => ({ shelf, id, name, earn, sku: earn === null ? null : `${shelf}-${id}` })

export const ITEMS: readonly Item[] = [
  item("doors", "painted", "Painted", null),
  item("doors", "oak", "Old Oak", { daisies: 10 }),
  item("doors", "toadstool", "Toadstool", { families: 10 }),
  item("doors", "gingham", "Gingham", { wins: 6 }),
  item("doors", "glass", "Colored Glass", { daisies: 90 }),
  item("doors", "moon", "Moonstone", { walk: 70 }),
  item("doors", "gold", "Gilded", { daisies: 330 }),
  item("doors", "starry", "Starry Night", { flowers: 400 }),
  item("hill", "green", "Green", null),
  item("hill", "autumn", "Autumn", { daisies: 24 }),
  item("hill", "blossom", "Blossom", { flowers: 14 }),
  item("hill", "snow", "Snow", { daily: 5 }),
  item("hill", "lavender", "Lavender", { flowers: 100 }),
  item("hill", "aurora", "Northern Lights", { daily: 40 }),
  item("hill", "dawn", "Dawn", { wins: 25 }),
  item("welcome", "petals", "Petals", null),
  item("welcome", "bubbles", "Bubbles", { families: 5 }),
  item("welcome", "leaves", "Leaves", { flowers: 4 }),
  item("welcome", "notes", "Music", { wins: 2 }),
  item("welcome", "stars", "Stars", { walk: 25 }),
  item("welcome", "butterflies", "Butterflies", { daisies: 160 }),
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a parcel gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["welcome:bubbles", "doors:oak", "hill:autumn", "welcome:notes", "doors:toadstool", "welcome:leaves", "hill:blossom", "doors:gingham", "welcome:stars", "hill:snow", "doors:glass"]

export const itemKey = (i: Pick<Item, "shelf" | "id">) => `${i.shelf}:${i.id}`
export const findItem = (shelf: Shelf, id: string): Item | null => ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null

export function progressOf(save: SaveData, earn: Exclude<Earn, null>): [number, number] {
  if ("daisies" in earn) return [totalDaisies(save), earn.daisies]
  if ("families" in earn) return [familiesIn(save), earn.families]
  if ("flowers" in earn) return [save.flowers, earn.flowers]
  if ("walk" in earn) return [save.walk.best, earn.walk]
  if ("daily" in earn) return [save.daily.days, earn.daily]
  return [totalWins(save), earn.wins]
}
export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  const [have, need] = progressOf(save, earn)
  return have >= need
}

/** Whether the child has it: earned, given by a parcel, or bought (`owned`: the skus the child owns). */
export const has = (save: SaveData, i: Item, owned: ReadonlySet<string>): boolean => earned(save, i.earn) || save.gifts.includes(itemKey(i)) || (i.sku !== null && owned.has(i.sku))

export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const i = findItem(shelf, id)
    if (i && !has(save, i, owned)) return i
  }
  return null
}
export const haveKeys = (save: SaveData, owned: ReadonlySet<string>): Set<string> => new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))
