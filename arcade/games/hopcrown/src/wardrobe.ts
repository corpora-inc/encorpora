// What the child's frogs look like, where they play and what they wear when
// they cross. Everything is earned by play; points buy one sooner, and a
// lotus bud (a problem solved) gives the next one. Prices live in game.json
// as skus: the host owns them.

import { BOTS, type BotId, botRank } from "./core/bots.ts"
import { beaten, flowers, type SaveData } from "./save.ts"

export type Shelf = "frogs" | "ponds" | "crowns"
export const SHELVES: readonly Shelf[] = ["frogs", "ponds", "crowns"]

export type Earn =
  | { readonly by: "flowers" | "wins" | "puzzles" | "days" | "bends" | "feats"; readonly n: number }
  | { readonly by: "beat"; readonly bot: BotId }
  | null

export type Item = { readonly shelf: Shelf; readonly id: string; readonly name: string; readonly earn: Earn; readonly sku: string | null; /** For a frog: one true thing about it. */ readonly fact?: string }

const n = (by: "flowers" | "wins" | "puzzles" | "days" | "bends" | "feats", count: number): Earn => ({ by, n: count })
const item = (shelf: Shelf, id: string, name: string, earn: Earn, fact?: string): Item => ({ shelf, id, name, earn, sku: earn ? `${shelf.slice(0, -1)}-${id}` : null, ...(fact ? { fact } : {}) })

export const ITEMS: readonly Item[] = [
  item("frogs", "leaf", "Green Tree Frog", null, "Sticky toe pads hold it to wet leaves, even upside down."),
  item("frogs", "lemon", "Golden Poison Frog", n("flowers", 4), "Its bright skin is a warning: do not eat me!"),
  item("frogs", "berry", "Strawberry Frog", n("puzzles", 8), "A mother carries her tadpoles, one by one, to tiny pools in plants."),
  item("frogs", "tomato", "Tomato Frog", n("wins", 8), "When something bites, it puffs up and oozes sticky goo."),
  item("frogs", "milk", "Milk Frog", n("flowers", 14), "It lives high in rainforest trees, in holes filled with rain."),
  item("frogs", "sky", "Blue Dart Frog", n("bends", 5), "No two wear the same pattern of spots."),
  item("frogs", "wood", "Wood Frog", n("days", 5), "It can freeze in winter, thaw in spring, and hop away."),
  item("frogs", "redeye", "Red-Eyed Tree Frog", n("puzzles", 24), "Startled, it flashes its red eyes, then leaps."),
  item("frogs", "moor", "Moor Frog", n("flowers", 30), "For a few days each spring, the males turn blue."),
  item("frogs", "moss", "Mossy Frog", { by: "beat", bot: "mossback" }, "It looks like a clump of moss. Scared, it curls up in a ball."),
  item("frogs", "glass", "Glass Frog", n("flowers", 60), "Its belly is so clear you can see its heart beat."),
  item("frogs", "moon", "Moonlit Frog", { by: "beat", bot: "moonfin" }, "Nobody has written about this one yet. You are the first to meet it."),
  item("ponds", "morning", "Morning Pond", null),
  item("ponds", "lotus", "Lotus Pond", n("flowers", 8)),
  item("ponds", "rain", "Rainy Pond", n("wins", 14)),
  item("ponds", "maple", "Maple Pond", n("puzzles", 16)),
  item("ponds", "spring", "The Spring", n("bends", 10)),
  item("ponds", "snow", "Snowy Pond", n("flowers", 40)),
  item("ponds", "aurora", "Northern Pond", n("flowers", 96)),
  item("crowns", "gold", "Gold Crown", null),
  item("crowns", "daisy", "Daisy Ring", n("wins", 3)),
  item("crowns", "leafy", "Leaf Crown", n("puzzles", 4)),
  item("crowns", "acorn", "Acorn Cap", n("days", 3)),
  item("crowns", "toadstool", "Toadstool", n("bends", 3)),
  item("crowns", "shell", "Shell Crown", n("feats", 8)),
  item("crowns", "star", "Star Crown", n("flowers", 22)),
  item("crowns", "crescent", "Crescent", n("feats", 18)),
  item("crowns", "sun", "Sun Crown", n("flowers", 126)),
]

/** Every sku the game sells: game.json must declare exactly these. */
export const SKUS: readonly string[] = ITEMS.flatMap((i) => (i.sku ? [i.sku] : []))

/** The order a lotus bud gives things in. The two rivals' frogs and the last pond and crown are won, or bought, never given. */
export const GIFT_ORDER: readonly string[] = [
  "crowns:daisy", "frogs:lemon", "ponds:lotus", "crowns:leafy", "frogs:berry", "crowns:toadstool", "ponds:rain", "frogs:tomato", "crowns:acorn", "frogs:sky", "ponds:maple",
  "frogs:milk", "crowns:star", "frogs:wood", "ponds:spring", "frogs:redeye", "crowns:shell", "frogs:moor", "ponds:snow", "frogs:glass",
]

export const itemKey = (i: Pick<Item, "shelf" | "id">) => `${i.shelf}:${i.id}`
export const findItem = (shelf: Shelf, id: string): Item | null => ITEMS.find((i) => i.shelf === shelf && i.id === id) ?? null
export const freeItem = (shelf: Shelf): Item => ITEMS.find((i) => i.shelf === shelf && i.earn === null) as Item

/** How far play has come toward it: [have, need]. */
export function progress(save: SaveData, earn: Exclude<Earn, null>): [number, number] {
  switch (earn.by) {
    case "flowers":
      return [flowers(save), earn.n]
    case "wins":
      return [save.wins, earn.n]
    case "puzzles":
      return [save.puz.length, earn.n]
    case "days":
      return [save.daily.days, earn.n]
    case "bends":
      return [save.up.best, earn.n]
    case "feats":
      return [save.feats.length, earn.n]
    case "beat":
      return [beaten(save, earn.bot) ? 1 : 0, 1]
  }
}

export function earned(save: SaveData, earn: Earn): boolean {
  if (earn === null) return true
  const [have, need] = progress(save, earn)
  return have >= need
}

/** Whether the child has it: earned, given by a bud, or bought (`owned`: the skus the child owns). */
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

/** The rivals open now: the first three, and the one above each that has been beaten anywhere. */
export function openRivals(save: SaveData): BotId[] {
  let top = 2
  for (const b of BOTS) if (beaten(save, b.id)) top = Math.max(top, botRank(b.id) + 1)
  return BOTS.slice(0, top + 1).map((b) => b.id)
}
