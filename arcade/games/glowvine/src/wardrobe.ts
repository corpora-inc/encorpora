// Bobbin's wardrobe: furs, hats and vine glows. Every item is earned by play
// (moon drops, berries gathered, or how far in endless); points can buy most
// of them sooner, and a chest (a problem solved) gives the next one. Prices
// live in game.json as skus: the host owns them.

import { totalDrops, type SaveData } from "./save.ts"

export type Shelf = "fur" | "hat" | "glow"

/** What play earns an item by. `null`: every child starts with it. */
export type Earn = { readonly drops: number } | { readonly berries: number } | { readonly metres: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "fur", id: "cream", earn: null, sku: null },
  { shelf: "fur", id: "mint", earn: { drops: 3 }, sku: "fur-mint" },
  { shelf: "fur", id: "berry", earn: { berries: 150 }, sku: "fur-berry" },
  { shelf: "fur", id: "sky", earn: { drops: 9 }, sku: "fur-sky" },
  { shelf: "fur", id: "ember", earn: { metres: 300 }, sku: "fur-ember" },
  { shelf: "fur", id: "night", earn: { drops: 24 }, sku: "fur-night" },
  { shelf: "fur", id: "gold", earn: { drops: 45 }, sku: "fur-gold" },
  { shelf: "hat", id: "none", earn: null, sku: null },
  { shelf: "hat", id: "sprout", earn: null, sku: null },
  { shelf: "hat", id: "acorn", earn: { drops: 6 }, sku: "hat-acorn" },
  { shelf: "hat", id: "flowers", earn: { berries: 400 }, sku: "hat-flowers" },
  { shelf: "hat", id: "beanie", earn: { metres: 600 }, sku: "hat-beanie" },
  { shelf: "hat", id: "wizard", earn: { drops: 30 }, sku: "hat-wizard" },
  { shelf: "hat", id: "crown", earn: { drops: 42 }, sku: "hat-crown" },
  { shelf: "glow", id: "honey", earn: null, sku: null },
  { shelf: "glow", id: "rose", earn: { berries: 80 }, sku: "glow-rose" },
  { shelf: "glow", id: "aqua", earn: { drops: 12 }, sku: "glow-aqua" },
  { shelf: "glow", id: "lilac", earn: { metres: 150 }, sku: "glow-lilac" },
  { shelf: "glow", id: "ember", earn: { berries: 800 }, sku: "glow-ember" },
  { shelf: "glow", id: "rainbow", earn: { drops: 36 }, sku: "glow-rainbow" },
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a chest gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["glow:rose", "hat:acorn", "fur:mint", "glow:lilac", "hat:flowers", "fur:berry", "glow:aqua", "fur:sky", "hat:beanie", "fur:ember"]

export const itemKey = (item: Pick<Item, "shelf" | "id">) => `${item.shelf}:${item.id}`

export function findItem(shelf: Shelf, id: string): Item | null {
  return ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
}

/** Whether play alone has earned it. */
export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  if ("drops" in earn) return totalDrops(save) >= earn.drops
  if ("berries" in earn) return save.berries >= earn.berries
  return save.best >= earn.metres
}

/** Whether the child has it: earned, given by a chest, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, item: Item, owned: ReadonlySet<string>): boolean {
  return earned(save, item.earn) || save.gifts.includes(itemKey(item)) || (item.sku !== null && owned.has(item.sku))
}

/** How near play is to earning it, 0..1. */
export function nearness(save: SaveData, earn: Earn): number {
  if (earn === null) return 1
  if ("drops" in earn) return Math.min(1, totalDrops(save) / earn.drops)
  if ("berries" in earn) return Math.min(1, save.berries / earn.berries)
  return Math.min(1, save.best / earn.metres)
}

/** The next gift a chest gives, or `null` when the child has every one. */
export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const item = findItem(shelf, id)
    if (item && !has(save, item, owned)) return item
  }
  return null
}

/** Everything newly had since `before` (keys), for the "new!" moment. */
export function haveKeys(save: SaveData, owned: ReadonlySet<string>): Set<string> {
  return new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))
}
