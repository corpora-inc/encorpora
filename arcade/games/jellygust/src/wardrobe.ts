// The kites (arcade/parts/wardrobe): the one that flies over the title and
// comes down in the levels. Every one is earned by
// play or found in a basket; none is sold, and none plays better.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { type SaveData, totalSuns } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "suns" | "rounds", "kite">({
  measures: { suns: totalSuns, rounds: (s) => s.rounds },
  shelves: {
    kite: [
      { id: "diamond", name: "Diamond" },
      { id: "fish", name: "Fish", earn: { suns: 7 }, sku: null },
      { id: "moth", name: "Moth", earn: { rounds: 12 }, sku: null },
      { id: "star", name: "Star", earn: { suns: 30 }, sku: null },
      { id: "box", name: "Box", earn: { rounds: 36 }, sku: null },
      { id: "swallow", name: "Swallow", earn: { suns: 70 }, sku: null },
      { id: "snake", name: "Snake", earn: { rounds: 90 }, sku: null },
      { id: "whale", name: "Whale", earn: { suns: 130 }, sku: null },
    ],
  },
  gifts: ["kite:fish", "kite:moth", "kite:star", "kite:box", "kite:swallow", "kite:snake", "kite:whale"],
})
export type KiteId = "diamond" | "fish" | "moth" | "star" | "box" | "swallow" | "snake" | "whale"
