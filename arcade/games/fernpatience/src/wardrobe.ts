// What play opens: more patiences, card backs, tables, the flourish at the end
// of a won game, and hats for the hedgehog. Everything is earned by play
// (cards brought home, games won, finds, days of today's deal); points only
// open one sooner, and a basket (a problem solved) gives the next one. Prices
// live in game.json as skus: the host owns them.

import { findsFound, goldFound, type SaveData, totalWins } from "./save.ts"

export type Shelf = "games" | "back" | "table" | "flourish" | "hat"
export type Look = Exclude<Shelf, "games">

export type Earn = { readonly cards: number } | { readonly wins: number } | { readonly finds: number } | { readonly days: number } | { readonly gold: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "games", id: "classic", name: "Fern Path", earn: null, sku: null },
  { shelf: "games", id: "three", name: "Three Leaves", earn: { cards: 100 }, sku: "game-three" },
  { shelf: "games", id: "cobweb", name: "Cobweb", earn: { cards: 220 }, sku: "game-cobweb" },
  { shelf: "games", id: "windfall", name: "Windfall", earn: { cards: 400 }, sku: "game-windfall" },
  { shelf: "games", id: "burrows", name: "Burrows", earn: { cards: 650 }, sku: "game-burrows" },
  { shelf: "games", id: "tangle", name: "Tangle", earn: { cards: 1100 }, sku: "game-tangle" },

  { shelf: "back", id: "fern", name: "Fern", earn: null, sku: null },
  { shelf: "back", id: "toadstool", name: "Toadstool", earn: { wins: 2 }, sku: "back-toadstool" },
  { shelf: "back", id: "acorn", name: "Acorn", earn: { cards: 300 }, sku: "back-acorn" },
  { shelf: "back", id: "moth", name: "Moth", earn: { finds: 10 }, sku: "back-moth" },
  { shelf: "back", id: "river", name: "River", earn: { cards: 1500 }, sku: "back-river" },
  { shelf: "back", id: "weave", name: "Basket", earn: { wins: 30 }, sku: "back-weave" },
  { shelf: "back", id: "night", name: "Night sky", earn: { days: 10 }, sku: "back-night" },
  { shelf: "back", id: "gold", name: "Gold leaf", earn: { gold: 12 }, sku: "back-gold" },

  { shelf: "table", id: "moss", name: "Moss", earn: null, sku: null },
  { shelf: "table", id: "autumn", name: "Autumn", earn: { cards: 180 }, sku: "table-autumn" },
  { shelf: "table", id: "pond", name: "Pond", earn: { wins: 10 }, sku: "table-pond" },
  { shelf: "table", id: "heather", name: "Heather", earn: { finds: 22 }, sku: "table-heather" },
  { shelf: "table", id: "snow", name: "Snow", earn: { days: 7 }, sku: "table-snow" },
  { shelf: "table", id: "meadow", name: "Meadow", earn: { cards: 7000 }, sku: "table-meadow" },

  { shelf: "flourish", id: "leaves", name: "Leaf whirl", earn: null, sku: null },
  { shelf: "flourish", id: "fireflies", name: "Fireflies", earn: { wins: 5 }, sku: "flourish-fireflies" },
  { shelf: "flourish", id: "petals", name: "Big flower", earn: { cards: 900 }, sku: "flourish-petals" },
  { shelf: "flourish", id: "birds", name: "Flock", earn: { finds: 34 }, sku: "flourish-birds" },
  { shelf: "flourish", id: "stars", name: "Star hedgehog", earn: { wins: 120 }, sku: "flourish-stars" },

  { shelf: "hat", id: "none", name: "No hat", earn: null, sku: null },
  { shelf: "hat", id: "acorn", name: "Acorn cap", earn: { wins: 1 }, sku: "hat-acorn" },
  { shelf: "hat", id: "scarf", name: "Scarf", earn: { days: 3 }, sku: "hat-scarf" },
  { shelf: "hat", id: "mushroom", name: "Mushroom", earn: { finds: 6 }, sku: "hat-mushroom" },
  { shelf: "hat", id: "flowers", name: "Daisies", earn: { cards: 700 }, sku: "hat-flowers" },
  { shelf: "hat", id: "lantern", name: "Lantern", earn: { wins: 45 }, sku: "hat-lantern" },
  { shelf: "hat", id: "crown", name: "Twig crown", earn: { gold: 48 }, sku: "hat-crown" },
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a basket gives things in: small treats first. */
export const GIFT_ORDER: readonly string[] = ["back:toadstool", "table:autumn", "hat:scarf", "flourish:fireflies", "back:acorn", "hat:mushroom", "table:pond", "hat:flowers", "back:moth", "flourish:petals", "table:heather", "back:river", "table:snow"]

export const itemKey = (item: Pick<Item, "shelf" | "id">) => `${item.shelf}:${item.id}`
export const findItem = (shelf: Shelf, id: string): Item | null => ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null

export function progress(save: SaveData, earn: Exclude<Earn, null>): [number, number] {
  if ("cards" in earn) return [save.cards, earn.cards]
  if ("wins" in earn) return [totalWins(save), earn.wins]
  if ("finds" in earn) return [findsFound(save), earn.finds]
  if ("days" in earn) return [save.days.total, earn.days]
  return [goldFound(save), earn.gold]
}

export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  const [have, need] = progress(save, earn)
  return have >= need
}

/** Whether the child has it: earned, given by a basket, or bought (`owned`: the skus the child owns). */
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

/** Everything the child has now, to tell what a game opened. */
export function haveKeys(save: SaveData, owned: ReadonlySet<string>): Set<string> {
  return new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))
}
