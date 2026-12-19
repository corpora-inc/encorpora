// The wardrobe: hats the creatures wear, glass for the jars, and trails for
// what falls. Every item is earned by play (stars, pages of the Book,
// dragons hatched, merges made); points can buy most of them sooner, and a
// gift (a problem solved) gives the next one. Prices live in game.json as
// skus: the host owns them.

import { bookCount, type SaveData, totalDragons, totalStars } from "./save.ts"

export type Shelf = "hat" | "glass" | "trail"

/** What play earns an item by. `null`: every child starts with it. */
export type Earn = { readonly stars: number } | { readonly book: number } | { readonly dragons: number } | { readonly merges: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "hat", id: "none", name: "No hat", earn: null, sku: null },
  { shelf: "hat", id: "party", name: "Party hats", earn: { stars: 2 }, sku: "hat-party" },
  { shelf: "hat", id: "flowers", name: "Flower crowns", earn: { merges: 400 }, sku: "hat-flowers" },
  { shelf: "hat", id: "beanie", name: "Beanies", earn: { stars: 6 }, sku: "hat-beanie" },
  { shelf: "hat", id: "wizard", name: "Wizard hats", earn: { book: 11 }, sku: "hat-wizard" },
  { shelf: "hat", id: "crown", name: "Crowns", earn: { dragons: 2 }, sku: "hat-crown" },
  { shelf: "glass", id: "clear", name: "Clear glass", earn: null, sku: null },
  { shelf: "glass", id: "honey", name: "Honey glass", earn: { stars: 4 }, sku: "glass-honey" },
  { shelf: "glass", id: "frost", name: "Frost glass", earn: { merges: 1200 }, sku: "glass-frost" },
  { shelf: "glass", id: "starry", name: "Starry glass", earn: { book: 10 }, sku: "glass-starry" },
  { shelf: "glass", id: "rainbow", name: "Rainbow glass", earn: { dragons: 1 }, sku: "glass-rainbow" },
  { shelf: "trail", id: "sparkle", name: "Sparkles", earn: null, sku: null },
  { shelf: "trail", id: "hearts", name: "Hearts", earn: { merges: 150 }, sku: "trail-hearts" },
  { shelf: "trail", id: "bubbles", name: "Bubbles", earn: { stars: 3 }, sku: "trail-bubbles" },
  { shelf: "trail", id: "comet", name: "Comet", earn: { stars: 9 }, sku: "trail-comet" },
  { shelf: "trail", id: "rainbow", name: "Rainbow", earn: { dragons: 3 }, sku: "trail-rainbow" },
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a gift gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["trail:hearts", "hat:party", "glass:honey", "trail:bubbles", "hat:flowers", "hat:beanie", "glass:frost", "trail:comet", "glass:starry", "hat:wizard"]

export const itemKey = (item: Pick<Item, "shelf" | "id">) => `${item.shelf}:${item.id}`

export function findItem(shelf: Shelf, id: string): Item | null {
  return ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
}

function progress(save: SaveData, earn: Exclude<Earn, null>): [number, number] {
  if ("stars" in earn) return [totalStars(save), earn.stars]
  if ("book" in earn) return [bookCount(save), earn.book]
  if ("dragons" in earn) return [totalDragons(save), earn.dragons]
  return [save.merges, earn.merges]
}

/** Whether play alone has earned it. */
export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  const [have, need] = progress(save, earn)
  return have >= need
}

/** How near play is to earning it, 0..1. */
export function nearness(save: SaveData, earn: Earn): number {
  if (earn === null) return 1
  const [have, need] = progress(save, earn)
  return Math.min(1, have / need)
}

/** Whether the child has it: earned, given by a gift, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, item: Item, owned: ReadonlySet<string>): boolean {
  return earned(save, item.earn) || save.gifts.includes(itemKey(item)) || (item.sku !== null && owned.has(item.sku))
}

/** The next thing a gift gives, or `null` when the child has every one. */
export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const item = findItem(shelf, id)
    if (item && !has(save, item, owned)) return item
  }
  return null
}
