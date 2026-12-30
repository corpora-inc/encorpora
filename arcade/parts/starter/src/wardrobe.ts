// The looks (arcade/parts/wardrobe). Every one is earned by play.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { type SaveData, totalStars } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "stars" | "rounds", "lamp">({
  measures: { stars: totalStars, rounds: (s) => s.rounds },
  shelves: {
    lamp: [
      { id: "plain", name: "Plain" },
      { id: "moon", name: "Moon", earn: { stars: 6 } },
      { id: "ember", name: "Ember", earn: { rounds: 20 } },
      { id: "comet", name: "Comet", earn: { stars: 40 } },
    ],
  },
  gifts: ["lamp:moon", "lamp:ember", "lamp:comet"],
})
