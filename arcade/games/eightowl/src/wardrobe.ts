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
      { id: "web", name: "Web", earn: { wins: 32 } },
      { id: "waves", name: "Waves", earn: { wins: 42 } },
      { id: "stars", name: "Stars", earn: { wins: 52 } },
      { id: "eyes", name: "Eyes", earn: { wins: 62 } },
      { id: "gold", name: "Gilt", earn: { wins: 74 } },
    ],
    // Rounds are the same for every child, so these fall one to a session, from the fifth to the tenth, whoever wins.
    lamp: [
      { id: "candle", name: "Candle" },
      { id: "firefly", name: "Fireflies", earn: { rounds: 14 } },
      { id: "lantern", name: "Lantern", earn: { rounds: 17 } },
      { id: "acorn", name: "Acorn cup", earn: { rounds: 20 } },
      { id: "shell", name: "Snail shell", earn: { rounds: 23 } },
      { id: "moonlamp", name: "Paper moon", earn: { rounds: 26 } },
      { id: "chimes", name: "Glass drops", earn: { rounds: 29 } },
      { id: "comet", name: "Comet", earn: { rounds: 126 } },
    ],
  },
  gifts: ["back:moss", "lamp:firefly", "back:berries", "lamp:lantern", "back:rain", "lamp:acorn", "back:scales", "back:web", "lamp:shell", "back:waves", "lamp:moonlamp", "back:stars", "lamp:chimes", "back:eyes", "lamp:comet", "back:gold"],
})
