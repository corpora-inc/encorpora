// The wardrobe: hats the creatures wear, glass for the jars, trails for what
// falls, and the parasol it falls from. Every item is earned by play (stars, pages of the Book,
// dragons hatched, merges made); points can buy most of them sooner, and a
// gift (a problem solved) gives the next one. Prices live in game.json as
// skus: the host owns them.

import { bookCount, daysMet, type SaveData, totalDragons, totalMerges, totalStars } from "./save.ts"

export type Shelf = "hat" | "glass" | "trail" | "parasol"

/** What play earns an item by. `null`: every child starts with it. */
export type Earn = { readonly stars: number } | { readonly book: number } | { readonly dragons: number } | { readonly merges: number } | { readonly days: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "hat", id: "none", name: "No hat", earn: null, sku: null },
  { shelf: "hat", id: "party", name: "Party hats", earn: { stars: 2 }, sku: "hat-party" },
  { shelf: "hat", id: "flowers", name: "Flower crowns", earn: { merges: 400 }, sku: "hat-flowers" },
  { shelf: "hat", id: "beanie", name: "Beanies", earn: { stars: 6 }, sku: "hat-beanie" },
  { shelf: "hat", id: "wizard", name: "Wizard hats", earn: { book: 11 }, sku: "hat-wizard" },
  { shelf: "hat", id: "crown", name: "Crowns", earn: { dragons: 2 }, sku: "hat-crown" },
  // From here on, play alone earns them: nothing below is ever sold.
  { shelf: "hat", id: "bow", name: "Bows", earn: { days: 3 }, sku: null },
  { shelf: "hat", id: "chef", name: "Cook's hats", earn: { stars: 15 }, sku: null },
  { shelf: "hat", id: "pirate", name: "Pirate hats", earn: { merges: 6000 }, sku: null },
  { shelf: "hat", id: "mushroom", name: "Mushroom caps", earn: { dragons: 9 }, sku: null },
  { shelf: "hat", id: "space", name: "Space helmets", earn: { merges: 16500 }, sku: null },
  { shelf: "hat", id: "horns", name: "Dragon horns", earn: { stars: 40 }, sku: null },
  { shelf: "glass", id: "clear", name: "Clear glass", earn: null, sku: null },
  { shelf: "glass", id: "honey", name: "Honey glass", earn: { stars: 4 }, sku: "glass-honey" },
  { shelf: "glass", id: "frost", name: "Frost glass", earn: { merges: 1200 }, sku: "glass-frost" },
  { shelf: "glass", id: "starry", name: "Starry glass", earn: { book: 10 }, sku: "glass-starry" },
  { shelf: "glass", id: "rainbow", name: "Rainbow glass", earn: { dragons: 1 }, sku: "glass-rainbow" },
  { shelf: "glass", id: "mint", name: "Mint glass", earn: { merges: 3000 }, sku: null },
  { shelf: "glass", id: "rose", name: "Rose glass", earn: { days: 8 }, sku: null },
  { shelf: "glass", id: "sea", name: "Sea glass", earn: { stars: 19 }, sku: null },
  { shelf: "glass", id: "amber", name: "Amber glass", earn: { merges: 10000 }, sku: null },
  { shelf: "glass", id: "night", name: "Night glass", earn: { dragons: 14 }, sku: null },
  { shelf: "glass", id: "gold", name: "Gold glass", earn: { merges: 20000 }, sku: null },
  { shelf: "glass", id: "dragon", name: "Dragon glass", earn: { stars: 50 }, sku: null },
  { shelf: "glass", id: "coral", name: "Coral glass", earn: { days: 29 }, sku: null },
  { shelf: "glass", id: "lime", name: "Lime glass", earn: { days: 43 }, sku: null },
  { shelf: "glass", id: "plum", name: "Plum glass", earn: { days: 57 }, sku: null },
  { shelf: "glass", id: "lagoon", name: "Lagoon glass", earn: { days: 71 }, sku: null },
  { shelf: "glass", id: "moonstone", name: "Moonstone glass", earn: { days: 78 }, sku: null },
  { shelf: "glass", id: "opal", name: "Opal glass", earn: { days: 86 }, sku: null },
  { shelf: "trail", id: "sparkle", name: "Sparkles", earn: null, sku: null },
  { shelf: "trail", id: "hearts", name: "Hearts", earn: { merges: 150 }, sku: "trail-hearts" },
  { shelf: "trail", id: "bubbles", name: "Bubbles", earn: { stars: 3 }, sku: "trail-bubbles" },
  { shelf: "trail", id: "comet", name: "Comet", earn: { stars: 9 }, sku: "trail-comet" },
  { shelf: "trail", id: "rainbow", name: "Rainbow", earn: { dragons: 3 }, sku: "trail-rainbow" },
  { shelf: "trail", id: "petals", name: "Petals", earn: { stars: 12 }, sku: null },
  { shelf: "trail", id: "snow", name: "Snow", earn: { dragons: 6 }, sku: null },
  { shelf: "trail", id: "stars", name: "Stars", earn: { merges: 8000 }, sku: null },
  { shelf: "trail", id: "confetti", name: "Confetti", earn: { days: 15 }, sku: null },
  { shelf: "trail", id: "leaves", name: "Leaves", earn: { merges: 13500 }, sku: null },
  { shelf: "trail", id: "lightning", name: "Lightning", earn: { stars: 30 }, sku: null },
  { shelf: "trail", id: "dragonfire", name: "Dragon fire", earn: { dragons: 30 }, sku: null },
  { shelf: "trail", id: "notes", name: "Music notes", earn: { days: 22 }, sku: null },
  { shelf: "trail", id: "clovers", name: "Clovers", earn: { days: 36 }, sku: null },
  { shelf: "trail", id: "moons", name: "Moons", earn: { days: 50 }, sku: null },
  { shelf: "trail", id: "paws", name: "Paw prints", earn: { days: 64 }, sku: null },
  // The parasol the creatures come down under: something new every visit or so in the first weeks, however short the visits.
  { shelf: "parasol", id: "stripes", name: "Striped parasol", earn: null, sku: null },
  { shelf: "parasol", id: "dots", name: "Dotted parasol", earn: { merges: 230 }, sku: null },
  { shelf: "parasol", id: "sunny", name: "Sunny parasol", earn: { merges: 310 }, sku: null },
  { shelf: "parasol", id: "hearts", name: "Heart parasol", earn: { merges: 480 }, sku: null },
  { shelf: "parasol", id: "melon", name: "Melon parasol", earn: { merges: 560 }, sku: null },
  { shelf: "parasol", id: "stars", name: "Starry parasol", earn: { merges: 640 }, sku: null },
  { shelf: "parasol", id: "daisies", name: "Daisy parasol", earn: { merges: 720 }, sku: null },
  { shelf: "parasol", id: "candy", name: "Candy parasol", earn: { merges: 800 }, sku: null },
  { shelf: "parasol", id: "moons", name: "Moon parasol", earn: { merges: 880 }, sku: null },
  { shelf: "parasol", id: "waves", name: "Sea parasol", earn: { merges: 960 }, sku: null },
  { shelf: "parasol", id: "rainbow", name: "Rainbow parasol", earn: { merges: 1060 }, sku: null },
  { shelf: "parasol", id: "scales", name: "Dragon parasol", earn: { merges: 14800 }, sku: null },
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
  if ("days" in earn) return [daysMet(save), earn.days]
  return [totalMerges(save), earn.merges]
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
