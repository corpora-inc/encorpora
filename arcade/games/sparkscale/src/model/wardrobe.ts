// The decor: how the springs look. Roofs, lanterns, and Pip, the little
// dragon who sits on the roof. Every piece is earned by play (dragons washed,
// goals met, visitors greeted, dragons in the book, mountains reached); points
// can buy some of them sooner through the host (`skus`, priced in game.json). Decor
// only changes the look: nothing bought makes the place earn more.

import { cardsOf } from "./cards.ts"
import type { Decor, SaveData } from "./save.ts"
import { metSpecies, type State } from "./state.ts"

export type Shelf = keyof Decor

export type Earn = { readonly dragons: number } | { readonly goals: number } | { readonly visitors: number } | { readonly book: number } | { readonly mountain: number } | { readonly cards: number } | { readonly sleeper: number } | { readonly moon: number } | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null }

export const ITEMS: readonly Item[] = [
  { shelf: "roof", id: "cedar", name: "Cedar", earn: null, sku: null },
  { shelf: "roof", id: "cherry", name: "Blossom", earn: { dragons: 5000 }, sku: "roof-cherry" },
  { shelf: "roof", id: "jade", name: "Jade", earn: { mountain: 1 }, sku: "roof-jade" },
  { shelf: "roof", id: "midnight", name: "Midnight", earn: { book: 12 }, sku: "roof-midnight" },
  { shelf: "roof", id: "gold", name: "Gold", earn: { mountain: 6 }, sku: "roof-gold" },
  { shelf: "roof", id: "coral", name: "Coral", earn: { visitors: 30 }, sku: null },
  { shelf: "roof", id: "frost", name: "Frost", earn: { mountain: 13 }, sku: null },
  { shelf: "roof", id: "scale", name: "Sleeper", earn: { sleeper: 6 }, sku: null },
  { shelf: "lantern", id: "paper", name: "Paper", earn: null, sku: null },
  { shelf: "lantern", id: "firefly", name: "Fireflies", earn: { goals: 12 }, sku: "lantern-firefly" },
  { shelf: "lantern", id: "crystal", name: "Crystal", earn: { visitors: 10 }, sku: "lantern-crystal" },
  { shelf: "lantern", id: "star", name: "Stars", earn: { dragons: 1e6 }, sku: "lantern-star" },
  { shelf: "lantern", id: "rainbow", name: "Rainbow", earn: { book: 18 }, sku: "lantern-rainbow" },
  { shelf: "lantern", id: "shell", name: "Shells", earn: { goals: 70 }, sku: null },
  { shelf: "lantern", id: "petal", name: "Petals", earn: { cards: 16 }, sku: null },
  { shelf: "lantern", id: "moon", name: "Moons", earn: { moon: 1 }, sku: null },
  { shelf: "pip", id: "teal", name: "Teal", earn: null, sku: null },
  { shelf: "pip", id: "rose", name: "Rose", earn: { goals: 3 }, sku: "pip-rose" },
  { shelf: "pip", id: "sun", name: "Sunny", earn: { dragons: 50e3 }, sku: "pip-sun" },
  { shelf: "pip", id: "galaxy", name: "Galaxy", earn: { mountain: 3 }, sku: "pip-galaxy" },
  { shelf: "pip", id: "gold", name: "Gold", earn: { dragons: 20e6 }, sku: "pip-gold" },
  { shelf: "pip", id: "mint", name: "Mint", earn: { goals: 45 }, sku: null },
  { shelf: "pip", id: "snow", name: "Snow", earn: { visitors: 100 }, sku: null },
  { shelf: "pip", id: "sunset", name: "Sunset", earn: { cards: 28 }, sku: null },
]

export const SHELVES: readonly Shelf[] = ["roof", "lantern", "pip"]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

export function findItem(shelf: Shelf, id: string): Item | null {
  return ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
}

/** How near play is to earning it, 0..1. */
export function nearness(s: State, earn: Earn): number {
  if (earn === null) return 1
  if ("dragons" in earn) return Math.min(1, s.life.dragons / earn.dragons)
  if ("goals" in earn) return Math.min(1, s.life.goals / earn.goals)
  if ("visitors" in earn) return Math.min(1, s.life.visitors / earn.visitors)
  if ("book" in earn) return Math.min(1, metSpecies(s).length / earn.book)
  if ("cards" in earn) return Math.min(1, cardsOf(s.book).length / earn.cards)
  if ("sleeper" in earn) return Math.min(1, s.great / earn.sleeper)
  if ("moon" in earn) return s.moon > 0 && s.mountain >= s.moon ? 1 : 0
  return Math.min(1, s.mountain / earn.mountain)
}

/** Whether play alone has earned it. */
export const earned = (s: State, earn: Earn): boolean => nearness(s, earn) >= 1

/** Whether the child has it: earned, or bought (`owned`: the skus the child owns). */
export function has(save: SaveData, item: Item, owned: ReadonlySet<string>): boolean {
  return earned(save.state, item.earn) || (item.sku !== null && owned.has(item.sku))
}

/** What play earns it by, in a few words. */
export function earnText(earn: Earn): string {
  if (earn === null) return ""
  const n = (x: number) => (x >= 1e6 ? `${x / 1e6}M` : x >= 1000 ? `${x / 1000}K` : String(x))
  if ("dragons" in earn) return `Wash ${n(earn.dragons)} dragons`
  if ("goals" in earn) return `Meet ${earn.goals} goals`
  if ("visitors" in earn) return `Greet ${earn.visitors} visitors`
  if ("book" in earn) return `Meet ${earn.book} kinds`
  if ("cards" in earn) return `Get ${earn.cards} postcards`
  if ("sleeper" in earn) return "Wake the Great Sleeper"
  if ("moon" in earn) return "Go to the Moon"
  return earn.mountain === 1 ? "Move once" : `Move ${earn.mountain} times`
}
