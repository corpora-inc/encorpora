// Bobbin's wardrobe: furs, hats, vine glows, trails and friends. Every item is earned by play
// (moon drops, berries gathered, how far in endless, golden lanterns, nights
// flown in tonight's garden); points can buy most of them sooner, and a chest (a problem solved) gives the next one. Prices
// live in game.json as skus: the host owns them.

import { totalDrops, totalGold, type SaveData } from "./save.ts"

export type Shelf = "fur" | "hat" | "glow" | "trail" | "friend"

/** What play earns an item by. `null`: every child starts with it. */
export type Earn = { readonly drops: number } | { readonly berries: number } | { readonly metres: number } | { readonly gold: number } | { readonly nights: number } | null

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
  { shelf: "fur", id: "moss", earn: { gold: 3 }, sku: "fur-moss" },
  { shelf: "fur", id: "coral", earn: { gold: 10 }, sku: "fur-coral" },
  { shelf: "fur", id: "snow", earn: { drops: 66 }, sku: "fur-snow" },
  { shelf: "fur", id: "storm", earn: { nights: 5 }, sku: null },
  { shelf: "fur", id: "comet", earn: { drops: 108 }, sku: "fur-comet" },
  { shelf: "hat", id: "feather", earn: { nights: 1 }, sku: null },
  { shelf: "hat", id: "bell", earn: { gold: 6 }, sku: null },
  { shelf: "hat", id: "mushroom", earn: { berries: 1500 }, sku: "hat-mushroom" },
  { shelf: "hat", id: "earmuffs", earn: { drops: 54 }, sku: "hat-earmuffs" },
  { shelf: "hat", id: "snap", earn: { gold: 16 }, sku: "hat-snap" },
  { shelf: "hat", id: "halo", earn: { drops: 78 }, sku: null },
  { shelf: "hat", id: "lantern", earn: { nights: 14 }, sku: null },
  { shelf: "hat", id: "comet", earn: { gold: 38 }, sku: "hat-comet" },
  { shelf: "glow", id: "moss", earn: { berries: 2500 }, sku: null },
  { shelf: "glow", id: "frost", earn: { nights: 3 }, sku: null },
  { shelf: "glow", id: "sunset", earn: { metres: 1800 }, sku: "glow-sunset" },
  { shelf: "glow", id: "galaxy", earn: { drops: 90 }, sku: "glow-galaxy" },
  { shelf: "glow", id: "aurora", earn: { nights: 21 }, sku: null },
  { shelf: "trail", id: "dust", earn: null, sku: null },
  { shelf: "trail", id: "petals", earn: { gold: 1 }, sku: null },
  { shelf: "trail", id: "stars", earn: { drops: 18 }, sku: "trail-stars" },
  { shelf: "trail", id: "bubbles", earn: { metres: 900 }, sku: "trail-bubbles" },
  { shelf: "trail", id: "leaves", earn: { berries: 1100 }, sku: null },
  { shelf: "trail", id: "notes", earn: { gold: 8 }, sku: "trail-notes" },
  { shelf: "trail", id: "snow", earn: { nights: 7 }, sku: null },
  { shelf: "trail", id: "hearts", earn: { nights: 10 }, sku: null },
  { shelf: "trail", id: "sparks", earn: { metres: 3000 }, sku: "trail-sparks" },
  { shelf: "trail", id: "comets", earn: { gold: 26 }, sku: "trail-comets" },
  { shelf: "trail", id: "moons", earn: { nights: 30 }, sku: null },
  { shelf: "trail", id: "rainbow", earn: { berries: 5000 }, sku: "trail-rainbow" },
  { shelf: "fur", id: "twilight", earn: { nights: 26 }, sku: null },
  { shelf: "glow", id: "candy", earn: { nights: 37 }, sku: null },
  { shelf: "fur", id: "peach", earn: { nights: 44 }, sku: null },
  { shelf: "trail", id: "confetti", earn: { nights: 52 }, sku: null },
  { shelf: "glow", id: "ocean", earn: { nights: 62 }, sku: null },
  { shelf: "fur", id: "opal", earn: { nights: 75 }, sku: null },
  { shelf: "glow", id: "firework", earn: { nights: 90 }, sku: null },
  { shelf: "friend", id: "none", earn: null, sku: null },
  { shelf: "friend", id: "pim", earn: { nights: 17 }, sku: null },
  { shelf: "friend", id: "dot", earn: { nights: 18 }, sku: null },
  { shelf: "friend", id: "zizz", earn: { nights: 23 }, sku: null },
  { shelf: "friend", id: "skim", earn: { nights: 24 }, sku: null },
  { shelf: "friend", id: "lum", earn: { nights: 27 }, sku: null },
  { shelf: "friend", id: "flit", earn: { nights: 29 }, sku: null },
  { shelf: "friend", id: "hoot", earn: { nights: 32 }, sku: null },
  { shelf: "friend", id: "wobble", earn: { nights: 33 }, sku: null },
  { shelf: "friend", id: "trundle", earn: { nights: 36 }, sku: null },
  { shelf: "friend", id: "pip", earn: { nights: 38 }, sku: null },
  { shelf: "friend", id: "fold", earn: { nights: 39 }, sku: null },
  { shelf: "friend", id: "mizzle", earn: { nights: 42 }, sku: null },
  { shelf: "friend", id: "whirr", earn: { nights: 43 }, sku: null },
  { shelf: "friend", id: "curl", earn: { nights: 45 }, sku: null },
  { shelf: "friend", id: "bristle", earn: { nights: 46 }, sku: null },
  { shelf: "friend", id: "twink", earn: { nights: 48 }, sku: null },
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a chest gives things in: the nearest treats first. */
export const GIFT_ORDER: readonly string[] = ["glow:rose", "hat:acorn", "fur:mint", "glow:lilac", "hat:flowers", "fur:berry", "glow:aqua", "fur:sky", "hat:beanie", "fur:ember", "trail:petals", "fur:moss", "hat:bell", "trail:stars", "trail:bubbles", "trail:notes", "hat:mushroom", "fur:coral"]

export const itemKey = (item: Pick<Item, "shelf" | "id">) => `${item.shelf}:${item.id}`

export function findItem(shelf: Shelf, id: string): Item | null {
  return ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
}

/** Whether play alone has earned it. */
export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  if ("drops" in earn) return totalDrops(save) >= earn.drops
  if ("berries" in earn) return save.berries >= earn.berries
  if ("gold" in earn) return totalGold(save) >= earn.gold
  if ("nights" in earn) return save.nights >= earn.nights
  return save.best >= earn.metres
}

/** The nights a friend once took, where it takes more now. */
const ONCE: Readonly<Record<string, number>> = { pim: 9, dot: 11, zizz: 12, skim: 15, lum: 18, flit: 20, hoot: 24, wobble: 27, trundle: 29, pip: 31, fold: 33, mizzle: 36, whirr: 38, curl: 41, bristle: 45 }
/** What an item takes for this child: a number the shelf has shown never grows. */
export function earnOf(save: SaveData, item: Item): Earn {
  const once = item.shelf === "friend" && save.once > 0 ? ONCE[item.id] : undefined
  return once === undefined ? item.earn : { nights: once }
}

/** Whether the child has it: earned, given by a chest, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, item: Item, owned: ReadonlySet<string>): boolean {
  return earned(save, earnOf(save, item)) || save.gifts.includes(itemKey(item)) || (item.sku !== null && owned.has(item.sku))
}

/** How near play is to earning it, 0..1. */
export function nearness(save: SaveData, earn: Earn): number {
  if (earn === null) return 1
  if ("drops" in earn) return Math.min(1, totalDrops(save) / earn.drops)
  if ("berries" in earn) return Math.min(1, save.berries / earn.berries)
  if ("gold" in earn) return Math.min(1, totalGold(save) / earn.gold)
  if ("nights" in earn) return Math.min(1, save.nights / earn.nights)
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

/** Everything the child has and has not been shown: what the results card announces, and what the wardrobe marks. */
export function fresh(save: SaveData, owned: ReadonlySet<string>): Item[] {
  return ITEMS.filter((i) => i.earn !== null && !save.known.includes(itemKey(i)) && has(save, i, owned))
}

/** A version 1 save, read by this version: all it has is known already. */
export function knowOld(save: SaveData, owned: ReadonlySet<string>): void {
  save.known = [...new Set([...save.known, ...fresh(save, owned).map(itemKey)])]
}
