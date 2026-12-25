// The looks (arcade/parts/wardrobe): a hat, a comet, and the bird that brings
// it back. Every one is earned by play, and none makes the play easier.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import type { SaveData } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "walls" | "buns" | "caught", "cloud" | "comet" | "bird">({
  measures: { walls: (s) => s.walls, buns: (s) => s.buns, caught: (s) => s.caught },
  shelves: {
    cloud: [
      { id: "puff", name: "Puff" },
      { id: "loaf", name: "Loaf", earn: { walls: 6 } },
      { id: "meringue", name: "Meringue", earn: { buns: 66 } },
      { id: "pillow", name: "Pillow", earn: { walls: 52 } },
      { id: "croissant", name: "Croissant", earn: { walls: 110 } },
      { id: "dumpling", name: "Dumpling", earn: { walls: 195 } },
      { id: "rain", name: "Drizzle", earn: { walls: 280 } },
    ],
    comet: [
      { id: "spark", name: "Spark" },
      { id: "cherry", name: "Cherry", earn: { walls: 3 } },
      { id: "star", name: "Star", earn: { caught: 40 } },
      { id: "moon", name: "Moonlet", earn: { walls: 82 } },
      { id: "lemon", name: "Lemon", earn: { caught: 400 } },
      { id: "button", name: "Button", earn: { walls: 136 } },
      { id: "flake", name: "Flake", earn: { walls: 330 } },
    ],
    bird: [
      { id: "wren", name: "Wren" },
      { id: "owl", name: "Owl", earn: { walls: 9 } },
      { id: "puffin", name: "Puffin", earn: { walls: 19 } },
      { id: "heron", name: "Heron", earn: { walls: 36 } },
      { id: "pelican", name: "Pelican", earn: { walls: 60 } },
      { id: "swift", name: "Swift", earn: { walls: 165 } },
      { id: "hoopoe", name: "Hoopoe", earn: { walls: 235 } },
    ],
  },
  gifts: ["comet:cherry", "cloud:loaf", "bird:owl", "comet:star", "bird:puffin", "cloud:meringue", "bird:heron", "cloud:pillow", "comet:moon", "bird:pelican", "comet:lemon", "cloud:croissant", "bird:swift", "comet:button", "cloud:dumpling", "bird:hoopoe", "cloud:rain", "comet:flake"],
})
