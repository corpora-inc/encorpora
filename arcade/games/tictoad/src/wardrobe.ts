// The looks (arcade/parts/wardrobe): the child's blossom, and a hat for the
// toads. Every one is earned by play.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { pebbleCount, type SaveData, totalFlies, totalWins } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "wins" | "fireflies" | "games" | "pebbles", "bloom" | "hat">({
  measures: { wins: totalWins, fireflies: totalFlies, games: (s) => s.games, pebbles: pebbleCount },
  shelves: {
    bloom: [
      { id: "water", name: "Water lily" },
      { id: "star", name: "Star lily", earn: { games: 4 } },
      { id: "sun", name: "Sunflower", earn: { fireflies: 7 } },
      { id: "iris", name: "Iris", earn: { pebbles: 6 } },
      { id: "poppy", name: "Poppy", earn: { games: 35 } },
      { id: "frost", name: "Frost lily", earn: { games: 45 } },
      { id: "ember", name: "Ember lily", earn: { wins: 75 } },
      { id: "night", name: "Night lily", earn: { wins: 130 } },
    ],
    hat: [
      { id: "none", name: "No hat" },
      { id: "leaf", name: "Leaf", earn: { games: 9 } },
      { id: "acorn", name: "Acorn cap", earn: { pebbles: 4 } },
      { id: "bow", name: "Bow", earn: { games: 30 } },
      { id: "shell", name: "Snail shell", earn: { games: 40 } },
      { id: "party", name: "Party hat", earn: { games: 50 } },
      { id: "daisies", name: "Daisy ring", earn: { wins: 100 } },
      { id: "crown", name: "Crown", earn: { fireflies: 36 } },
    ],
  },
  gifts: ["bloom:star", "hat:leaf", "hat:acorn", "bloom:sun", "hat:bow", "bloom:iris", "hat:shell", "bloom:poppy", "bloom:frost", "hat:party", "bloom:ember", "hat:daisies", "bloom:night", "hat:crown"],
})
