// The looks (arcade/parts/wardrobe): the backs of the cards, and the light
// over the table. Every one is earned by play, and none changes who wins.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { roundsOf, type SaveData, winsOf } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "wins" | "rounds", "back" | "lamp">({
  measures: { wins: winsOf, rounds: roundsOf },
  shelves: {
    back: [
      { id: "rings", name: "Rings" },
      { id: "moss", name: "Moss", earn: { wins: 2 } },
      { id: "berries", name: "Berries", earn: { wins: 8 } },
      { id: "rain", name: "Rain", earn: { wins: 15 } },
      { id: "scales", name: "Fir cone", earn: { wins: 24 } },
      { id: "web", name: "Web", earn: { wins: 34 } },
      { id: "waves", name: "Waves", earn: { wins: 46 } },
      { id: "stars", name: "Stars", earn: { wins: 58 } },
      { id: "eyes", name: "Eyes", earn: { wins: 72 } },
      { id: "gold", name: "Gilt", earn: { wins: 90 } },
    ],
    lamp: [
      { id: "candle", name: "Candle" },
      { id: "firefly", name: "Fireflies", earn: { rounds: 7 } },
      { id: "lantern", name: "Lantern", earn: { rounds: 28 } },
      { id: "acorn", name: "Acorn cup", earn: { rounds: 36 } },
      { id: "shell", name: "Snail shell", earn: { rounds: 54 } },
      { id: "moonlamp", name: "Paper moon", earn: { rounds: 76 } },
      { id: "chimes", name: "Glass drops", earn: { rounds: 102 } },
      { id: "comet", name: "Comet", earn: { rounds: 132 } },
    ],
  },
  gifts: ["back:moss", "lamp:firefly", "back:berries", "lamp:lantern", "back:rain", "lamp:acorn", "back:scales", "back:web", "lamp:shell", "back:waves", "lamp:moonlamp", "back:stars", "lamp:chimes", "back:eyes", "lamp:comet", "back:gold"],
})
