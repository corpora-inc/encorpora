// The looks (arcade/parts/wardrobe). Every one is earned by play, and none
// makes anyone stronger.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { stopsWon } from "./core/tour.ts"
import { featsFound, goldFeats, type SaveData } from "./save.ts"

export type Shelf = "coat" | "lattice" | "garden"
export type Measure = "wins" | "games" | "stops" | "feathers" | "golds"
export const WARDROBE = defineWardrobe<SaveData, Measure, Shelf>({
  measures: { wins: (s) => s.wins, games: (s) => s.games, stops: (s) => stopsWon(s.won), feathers: featsFound, golds: goldFeats },
  shelves: {
    coat: [
      { id: "marigold", name: "Marigold" },
      { id: "petal", name: "Petal", earn: { games: 6 } },
      { id: "mint", name: "Mint", earn: { games: 12 } },
      { id: "snow", name: "Snowcap", earn: { stops: 12 } },
      { id: "lemon", name: "Lemon", earn: { games: 30 } },
      { id: "dawn", name: "Dawn", earn: { feathers: 18 } },
      { id: "sky", name: "Sky", earn: { games: 24 } },
      { id: "berry", name: "Berry", earn: { games: 114 } },
      { id: "gilt", name: "Gilt", earn: { golds: 12 } },
    ],
    lattice: [
      { id: "walnut", name: "Walnut" },
      { id: "tile", name: "Blue Tile", earn: { games: 15 } },
      { id: "willow", name: "Willow", earn: { games: 18 } },
      { id: "brass", name: "Brass", earn: { golds: 4 } },
      { id: "ivory", name: "Shell", earn: { stops: 24 } },
      { id: "coral", name: "Coral", earn: { games: 96 } },
      { id: "jade", name: "Jade", earn: { games: 150 } },
      { id: "ebony", name: "Star Wood", earn: { wins: 80 } },
    ],
    garden: [
      { id: "noon", name: "Noon" },
      { id: "roses", name: "Roses", earn: { games: 21 } },
      { id: "rain", name: "Rain", earn: { games: 27 } },
      { id: "dusk", name: "Dusk", earn: { stops: 18 } },
      { id: "snowfall", name: "Snowfall", earn: { games: 60 } },
      { id: "spring", name: "Spring", earn: { games: 78 } },
      { id: "autumn", name: "Autumn", earn: { games: 132 } },
      { id: "stars", name: "Starlight", earn: { stops: 40 } },
    ],
  },
  gifts: ["coat:petal", "garden:roses", "lattice:tile", "coat:mint", "garden:rain", "lattice:willow", "coat:sky", "garden:spring", "coat:snow", "garden:dusk", "coat:lemon", "lattice:brass", "garden:snowfall", "coat:dawn", "lattice:ivory", "lattice:coral", "coat:berry", "garden:autumn", "lattice:jade", "coat:gilt", "lattice:ebony", "garden:stars"],
})
