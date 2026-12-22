// What the orchard can look like: the fruit, the trellis, the place. Every
// look is earned by play; points buy one sooner, and a picnic basket (a
// problem solved) gives the next one. Prices live in game.json as skus: the
// host owns them.

import { blossoms, jarsFilled, puzzlesSolved, ribbons, type SaveData } from "./save.ts"

export type Shelf = "fruit" | "trellis" | "orchard"
export const SHELVES: readonly Shelf[] = ["fruit", "trellis", "orchard"]

export type EarnKind = "blossoms" | "jars" | "puzzles" | "run" | "days" | "ribbons"
export type Earn = { readonly kind: EarnKind; readonly need: number }
export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn | null; readonly sku: string | null }

const item = (shelf: Shelf, id: string, name: string, kind?: EarnKind, need = 0): Item => ({ shelf, id, name, earn: kind ? { kind, need } : null, sku: kind ? `${shelf}-${id}` : null })

export const ITEMS: readonly Item[] = [
  item("fruit", "plum", "Plum and mirabelle"),
  item("fruit", "apple", "Apple and pear", "blossoms", 4),
  item("fruit", "berry", "Bramble and cloudberry", "jars", 7),
  item("fruit", "citrus", "Blood orange and lemon", "puzzles", 20),
  item("fruit", "nut", "Chestnut and acorn", "blossoms", 15),
  item("fruit", "lantern", "Moon and sun", "ribbons", 22),
  item("trellis", "oak", "Oak"),
  item("trellis", "white", "Whitewash", "jars", 3),
  item("trellis", "bamboo", "Bamboo", "puzzles", 8),
  item("trellis", "birch", "Birch", "blossoms", 9),
  item("trellis", "copper", "Old copper", "days", 5),
  item("trellis", "moonwood", "Moonwood", "ribbons", 38),
  item("orchard", "morning", "Summer orchard"),
  item("orchard", "blossom", "Blossom time", "blossoms", 6),
  item("orchard", "harvest", "Harvest", "run", 5),
  item("orchard", "firefly", "Firefly meadow", "jars", 14),
  item("orchard", "frost", "First snow", "puzzles", 70),
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

export const itemKey = (i: Pick<Item, "shelf" | "id">) => `${i.shelf}:${i.id}`
export const findItem = (shelf: Shelf, id: string): Item | null => ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null

/** The order a picnic basket gives things in. The two that crown a long career are never given. */
export const GIFT_ORDER: readonly string[] = ["trellis:white", "fruit:apple", "orchard:blossom", "trellis:bamboo", "fruit:berry", "orchard:harvest", "trellis:birch", "fruit:citrus", "trellis:copper", "orchard:firefly", "fruit:nut", "orchard:frost"]

export function progress(save: SaveData, kind: EarnKind): number {
  switch (kind) {
    case "blossoms":
      return blossoms(save)
    case "jars":
      return jarsFilled(save)
    case "puzzles":
      return puzzlesSolved(save)
    case "run":
      return save.run.best
    case "days":
      return save.daily.days
    case "ribbons":
      return ribbons(save)
  }
}

export const earned = (save: SaveData, earn: Earn | null) => earn === null || progress(save, earn.kind) >= earn.need
export const nearness = (save: SaveData, earn: Earn | null) => (earn === null ? 1 : Math.min(1, progress(save, earn.kind) / earn.need))

/** Whether the child has it: earned, given by a basket, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, i: Item, owned: ReadonlySet<string>): boolean {
  return earned(save, i.earn) || save.gifts.includes(itemKey(i)) || (i.sku !== null && owned.has(i.sku))
}

export function nextGift(save: SaveData, owned: ReadonlySet<string>): Item | null {
  for (const key of GIFT_ORDER) {
    const [shelf, id] = key.split(":") as [Shelf, string]
    const i = findItem(shelf, id)
    if (i && !has(save, i, owned)) return i
  }
  return null
}

export const haveKeys = (save: SaveData, owned: ReadonlySet<string>): Set<string> => new Set(ITEMS.filter((i) => has(save, i, owned)).map(itemKey))
