// The looks (arcade/parts/wardrobe): acorns to roll, and shells for the snail.
// Every one is earned by play; points only bring one sooner.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import type { SaveData } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "holes" | "blooms" | "aces" | "hops", "acorn" | "shell">({
  measures: { holes: (s) => s.holes, blooms: (s) => s.allBlooms, aces: (s) => s.aces, hops: (s) => s.hops },
  shelves: {
    acorn: [
      { id: "plain", name: "Acorn" },
      { id: "hazel", name: "Hazelnut", earn: { holes: 6 } },
      { id: "berry", name: "Berry", earn: { blooms: 20 } },
      { id: "pebble", name: "Pebble", earn: { aces: 4 } },
      { id: "bee", name: "Bee", earn: { holes: 40 } },
      { id: "pea", name: "Pea", earn: { hops: 5 } },
      { id: "beetle", name: "Beetle", earn: { blooms: 140 } },
      { id: "button", name: "Button", earn: { holes: 105 } },
      { id: "moon", name: "Moon", earn: { aces: 30 } },
      { id: "chestnut", name: "Conker", earn: { holes: 190 } },
      { id: "planet", name: "Ring", earn: { blooms: 520 } },
      { id: "sun", name: "Sun", earn: { holes: 340 } },
    ],
    shell: [
      { id: "amber", name: "Amber" },
      { id: "mint", name: "Mint", earn: { holes: 12 } },
      { id: "stripe", name: "Stripes", earn: { blooms: 60 } },
      { id: "teapot", name: "Teapot", earn: { aces: 12 } },
      { id: "cone", name: "Unicorn", earn: { holes: 75 } },
      { id: "cake", name: "Bun", earn: { blooms: 250 } },
      { id: "house", name: "House", earn: { holes: 150 } },
      { id: "star", name: "Night", earn: { holes: 250 } },
    ],
  },
  gifts: ["acorn:hazel", "shell:mint", "acorn:berry", "acorn:bee", "shell:stripe", "acorn:pea", "shell:teapot", "acorn:pebble", "acorn:button", "shell:cone", "acorn:beetle", "shell:cake", "acorn:moon", "shell:house", "acorn:chestnut", "acorn:planet", "shell:star", "acorn:sun"],
})
