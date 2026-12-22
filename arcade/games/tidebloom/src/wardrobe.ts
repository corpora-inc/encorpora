// The wardrobe: how pieces look, the pool's floor, and the splash a clear
// makes. Every item is earned by play (shells, friends found, the endless
// best, days of the daily pool); points buy one sooner, and a treasure clam
// (a problem solved) gives the next one. Prices live in game.json as skus:
// the host owns them. The eight with no price come only from playing on.

import { friendsFound, type SaveData, totalShells } from "./save.ts"

export type Shelf = "pieces" | "pool" | "splash"

export type Earn = { readonly shells: number } | { readonly friends: number } | { readonly best: number } | { readonly daily: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "pieces", id: "seaglass", earn: null, sku: null },
  { shelf: "pieces", id: "candy", earn: { shells: 12 }, sku: "pieces-candy" },
  { shelf: "pieces", id: "moonstone", earn: { friends: 8 }, sku: "pieces-moonstone" },
  { shelf: "pieces", id: "ember", earn: { best: 1500 }, sku: "pieces-ember" },
  { shelf: "pieces", id: "aurora", earn: { shells: 48 }, sku: "pieces-aurora" },
  { shelf: "pieces", id: "gold", earn: { shells: 90 }, sku: "pieces-gold" },
  { shelf: "pieces", id: "opal", earn: { shells: 130 }, sku: null },
  { shelf: "pieces", id: "nightsea", earn: { shells: 180 }, sku: null },
  { shelf: "pool", id: "sandy", earn: null, sku: null },
  { shelf: "pool", id: "lagoon", earn: { shells: 20 }, sku: "pool-lagoon" },
  { shelf: "pool", id: "twilight", earn: { daily: 3 }, sku: "pool-twilight" },
  { shelf: "pool", id: "frost", earn: { friends: 16 }, sku: "pool-frost" },
  { shelf: "pool", id: "starry", earn: { best: 4000 }, sku: "pool-starry" },
  { shelf: "pool", id: "rosy", earn: { daily: 5 }, sku: null },
  { shelf: "pool", id: "mossy", earn: { daily: 21 }, sku: null },
  { shelf: "pool", id: "amber", earn: { daily: 60 }, sku: null },
  { shelf: "splash", id: "bubbles", earn: null, sku: null },
  { shelf: "splash", id: "sparkle", earn: { shells: 6 }, sku: "splash-sparkle" },
  { shelf: "splash", id: "fish", earn: { friends: 4 }, sku: "splash-fish" },
  { shelf: "splash", id: "snow", earn: { daily: 7 }, sku: null },
  { shelf: "splash", id: "embers", earn: { daily: 75 }, sku: null },
  { shelf: "splash", id: "gold", earn: { daily: 90 }, sku: null },
  { shelf: "splash", id: "petals", earn: { shells: 32 }, sku: "splash-petals" },
  { shelf: "splash", id: "rainbow", earn: { friends: 24 }, sku: "splash-rainbow" },
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a treasure clam gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["splash:sparkle", "pieces:candy", "pool:lagoon", "splash:fish", "pieces:moonstone", "pool:twilight", "splash:petals", "pool:frost", "pieces:ember"]

export const itemKey = (item: Pick<Item, "shelf" | "id">) => `${item.shelf}:${item.id}`

export function findItem(shelf: Shelf, id: string): Item | null {
  return ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
}

function progress(save: SaveData, earn: Exclude<Earn, null>): [number, number] {
  if ("shells" in earn) return [totalShells(save), earn.shells]
  if ("friends" in earn) return [friendsFound(save), earn.friends]
  if ("best" in earn) return [save.best, earn.best]
  return [save.daily.days, earn.daily]
}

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

/** Whether the child has it: earned, given by a clam, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, item: Item, owned: ReadonlySet<string>): boolean {
  return earned(save, item.earn) || save.gifts.includes(itemKey(item)) || (item.sku !== null && owned.has(item.sku))
}

export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const item = findItem(shelf, id)
    if (item && !has(save, item, owned)) return item
  }
  return null
}

export function haveKeys(save: SaveData, owned: ReadonlySet<string>): Set<string> {
  return new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))
}
