// The looks (arcade/parts/wardrobe). Every one is earned by play; none throws
// any better than another.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { type SaveData, totalRounds, totalWins, trickCount } from "./save.ts"

export type Shelf = "shape" | "hat" | "ball"
export type Measure = "wins" | "hits" | "rounds" | "tricks" | "pieces"
export const WARDROBE = defineWardrobe<SaveData, Measure, Shelf>({
  measures: { wins: totalWins, hits: (s) => s.hits, rounds: totalRounds, tricks: trickCount, pieces: (s) => s.fort.length },
  shelves: {
    shape: [
      { id: "bear", name: "Snow bear" },
      { id: "cat", name: "Snow cat", earn: { rounds: 20 } },
      { id: "puffin", name: "Snow puffin", earn: { rounds: 23 } },
      { id: "turtle", name: "Snow turtle", earn: { wins: 48 } },
      { id: "whale", name: "Snow whale", earn: { wins: 90 } },
      { id: "dragon", name: "Snow dragon", earn: { rounds: 196 } },
    ],
    hat: [
      { id: "none", name: "No hat" },
      { id: "bobble", name: "Bobble hat", earn: { rounds: 13 } },
      { id: "holly", name: "Holly sprig", earn: { rounds: 16 } },
      { id: "bucket", name: "Bucket", earn: { pieces: 6 } },
      { id: "antlers", name: "Twig antlers", earn: { tricks: 9 } },
      { id: "kettle", name: "Kettle", earn: { rounds: 75 } },
      { id: "top", name: "Top hat", earn: { rounds: 255 } },
      { id: "crown", name: "Candle crown", earn: { rounds: 234 } },
    ],
    ball: [
      { id: "plain", name: "Plain snow" },
      { id: "glitter", name: "Glitter snow", earn: { rounds: 26 } },
      { id: "berry", name: "Berry snow", earn: { rounds: 29 } },
      { id: "feather", name: "Feather snow", earn: { rounds: 120 } },
      { id: "comet", name: "Comet snow", earn: { rounds: 276 } },
    ],
  },
  gifts: ["hat:holly", "shape:cat", "ball:glitter", "hat:bucket", "shape:puffin", "ball:berry", "hat:kettle", "shape:turtle", "ball:feather", "hat:top", "shape:whale", "ball:comet", "hat:crown", "shape:dragon"],
})
