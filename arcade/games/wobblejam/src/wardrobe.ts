// The child's critter's wardrobe: coats, trays and toppers. Every item is
// earned by play (stars from goals, wins, trophies); points can buy most of
// them sooner, and a crate (a problem solved) gives the next one. The last few
// are only earned: friends made, pennants won. Prices live
// in game.json as skus: the host owns them. Nothing here makes a critter
// stronger: a look, nothing more.

import { pennants } from "./cup.ts"
import type { SaveData } from "./save.ts"

export type Shelf = "coat" | "tray" | "topper"
export const SHELVES: readonly Shelf[] = ["coat", "tray", "topper"]

/** What play earns an item by. `null`: every child starts with it. */
export type Earn = { readonly stars: number } | { readonly wins: number } | { readonly trophies: number } | { readonly friends: number } | { readonly pennants: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "coat", id: "sunny", name: "Sunny", earn: null, sku: null },
  { shelf: "coat", id: "mint", name: "Mint", earn: { stars: 4 }, sku: "coat-mint" },
  { shelf: "coat", id: "berry", name: "Berry", earn: { stars: 12 }, sku: "coat-berry" },
  { shelf: "coat", id: "sky", name: "Sky", earn: { wins: 5 }, sku: "coat-sky" },
  { shelf: "coat", id: "stripes", name: "Stripes", earn: { stars: 28 }, sku: "coat-stripes" },
  { shelf: "coat", id: "night", name: "Starry", earn: { trophies: 6 }, sku: "coat-night" },
  { shelf: "coat", id: "gold", name: "Golden", earn: { stars: 70 }, sku: "coat-gold" },
  { shelf: "coat", id: "jam", name: "Jammy", earn: { friends: 3 }, sku: null },
  { shelf: "tray", id: "plate", name: "Plate", earn: null, sku: null },
  { shelf: "tray", id: "leaf", name: "Leaf", earn: { stars: 7 }, sku: "tray-leaf" },
  { shelf: "tray", id: "waffle", name: "Waffle", earn: { wins: 3 }, sku: "tray-waffle" },
  { shelf: "tray", id: "shell", name: "Shell", earn: { stars: 20 }, sku: "tray-shell" },
  { shelf: "tray", id: "cloud", name: "Cloud", earn: { stars: 40 }, sku: "tray-cloud" },
  { shelf: "tray", id: "golden", name: "Golden", earn: { trophies: 10 }, sku: "tray-golden" },
  { shelf: "tray", id: "drum", name: "Drum", earn: { friends: 5 }, sku: null },
  { shelf: "tray", id: "moon", name: "Moon", earn: { pennants: 3 }, sku: null },
  { shelf: "topper", id: "cherry", name: "Cherry", earn: null, sku: null },
  { shelf: "topper", id: "none", name: "Plain", earn: null, sku: null },
  { shelf: "topper", id: "candle", name: "Candle", earn: { stars: 2 }, sku: "top-candle" },
  { shelf: "topper", id: "star", name: "Star", earn: { stars: 16 }, sku: "top-star" },
  { shelf: "topper", id: "pinwheel", name: "Pinwheel", earn: { wins: 10 }, sku: "top-pinwheel" },
  { shelf: "topper", id: "crown", name: "Crown", earn: { trophies: 12 }, sku: "top-crown" },
  { shelf: "topper", id: "sprout", name: "Sprout", earn: { friends: 1 }, sku: null },
  { shelf: "topper", id: "flag", name: "Flag", earn: { pennants: 1 }, sku: null },
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a crate gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["topper:candle", "coat:mint", "tray:leaf", "tray:waffle", "coat:berry", "topper:star", "coat:sky", "tray:shell", "coat:stripes", "topper:pinwheel"]

export const itemKey = (item: Pick<Item, "shelf" | "id">) => `${item.shelf}:${item.id}`

export function findItem(shelf: Shelf, id: string): Item | null {
  return ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
}

export function bitCount(n: number): number {
  let c = 0
  for (let v = n; v > 0; v >>>= 1) c += v & 1
  return c
}

/** Whether play alone has earned it. */
export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  if ("stars" in earn) return save.stars >= earn.stars
  if ("wins" in earn) return save.wins >= earn.wins
  if ("friends" in earn) return bitCount(save.friends) >= earn.friends
  if ("pennants" in earn) return pennants(save) >= earn.pennants
  return bitCount(save.trophies) >= earn.trophies
}

/** Whether the child has it: earned, given by a crate, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, item: Item, owned: ReadonlySet<string>): boolean {
  return earned(save, item.earn) || save.gifts.includes(itemKey(item)) || (item.sku !== null && owned.has(item.sku))
}

/** How near play is to earning it, 0..1. */
export function nearness(save: SaveData, earn: Earn): number {
  if (earn === null) return 1
  if ("stars" in earn) return Math.min(1, save.stars / earn.stars)
  if ("wins" in earn) return Math.min(1, save.wins / earn.wins)
  if ("friends" in earn) return Math.min(1, bitCount(save.friends) / earn.friends)
  if ("pennants" in earn) return Math.min(1, pennants(save) / earn.pennants)
  return Math.min(1, bitCount(save.trophies) / earn.trophies)
}

/** The next gift a crate gives, or `null` when the child has every one. */
export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const item = findItem(shelf, id)
    if (item && !has(save, item, owned)) return item
  }
  return null
}

/** Everything had now (keys), for the "new!" moment. */
export function haveKeys(save: SaveData, owned: ReadonlySet<string>): Set<string> {
  return new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))
}
