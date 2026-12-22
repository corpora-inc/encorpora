// The looks (arcade/parts/wardrobe): what a square is planted with. Every one
// is earned by play.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { friendCount, type SaveData } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "glow" | "met", "pad">({
  measures: { glow: (s) => s.glow, met: friendCount },
  shelves: {
    pad: [
      { id: "lily", name: "Lily pad" },
      { id: "heart", name: "Heart leaf", earn: { glow: 12 } },
      { id: "clover", name: "Water clover", earn: { met: 11 } },
      { id: "lotus", name: "Lotus", earn: { glow: 48 } },
      { id: "frost", name: "Frost leaf", earn: { met: 28 } },
      { id: "star", name: "Star moss", earn: { glow: 110 } },
      { id: "shell", name: "Scallop", earn: { met: 50 } },
      { id: "moon", name: "Moon petal", earn: { glow: 190 } },
      { id: "ember", name: "Ember lily", earn: { met: 82 } },
    ],
  },
  gifts: ["pad:heart", "pad:clover", "pad:lotus", "pad:frost", "pad:star", "pad:shell", "pad:moon", "pad:ember"],
})
