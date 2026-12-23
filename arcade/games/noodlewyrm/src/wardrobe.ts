// The looks (arcade/parts/wardrobe). Every one is earned by play, and none
// changes how the wyrm goes.

import { defineWardrobe } from "../../../parts/wardrobe/index.ts"
import { guestsMet, type SaveData, wishesMet } from "./save.ts"

export const WARDROBE = defineWardrobe<SaveData, "eaten" | "runs" | "wishes" | "guests", "noodle" | "hat" | "bowl">({
  measures: { eaten: (s) => s.eaten, runs: (s) => s.runs, wishes: wishesMet, guests: guestsMet },
  shelves: {
    noodle: [
      { id: "udon", name: "Udon" },
      { id: "soba", name: "Soba", earn: { eaten: 40 } },
      { id: "ramen", name: "Curly", earn: { eaten: 200 } },
      { id: "spinach", name: "Spinach", earn: { wishes: 6 } },
      { id: "tube", name: "Macaroni", earn: { eaten: 600 } },
      { id: "beet", name: "Beet", earn: { wishes: 40 } },
      { id: "ribbon", name: "Ribbon", earn: { eaten: 1400 } },
      { id: "bead", name: "Pearl", earn: { wishes: 130 } },
      { id: "bow", name: "Bow tie", earn: { eaten: 3000 } },
      { id: "ink", name: "Squid ink", earn: { wishes: 350 } },
      { id: "twist", name: "Twist", earn: { eaten: 6500 } },
      { id: "star", name: "Star soup", earn: { eaten: 13000 } },
    ],
    hat: [
      { id: "none", name: "Bare" },
      { id: "leaf", name: "Leaf", earn: { runs: 3 } },
      { id: "egg", name: "Egg", earn: { guests: 2 } },
      { id: "sprout", name: "Sprout", earn: { runs: 18 } },
      { id: "shroom", name: "Mushroom", earn: { guests: 4 } },
      { id: "pepper", name: "Pepper", earn: { runs: 55 } },
      { id: "swirl", name: "Fish cake", earn: { guests: 6 } },
      { id: "flower", name: "Carrot flower", earn: { runs: 105 } },
      { id: "crown", name: "Lotus crown", earn: { runs: 180 } },
    ],
    bowl: [
      { id: "clay", name: "Clay" },
      { id: "wave", name: "Blue wave", earn: { runs: 11 } },
      { id: "wood", name: "Wood", earn: { runs: 23 } },
      { id: "dots", name: "Dots", earn: { runs: 26 } },
      { id: "tile", name: "Tiles", earn: { runs: 68 } },
      { id: "vine", name: "Vine", earn: { runs: 88 } },
      { id: "gold", name: "Gold seam", earn: { runs: 122 } },
      { id: "stars", name: "Night sky", earn: { runs: 150 } },
      { id: "fish", name: "Little fish", earn: { runs: 230 } },
    ],
  },
  gifts: ["hat:leaf", "noodle:soba", "bowl:wave", "noodle:ramen", "hat:egg", "noodle:spinach", "bowl:wood", "hat:sprout", "noodle:tube", "hat:shroom", "bowl:dots", "noodle:beet", "noodle:ribbon", "hat:pepper", "bowl:tile", "noodle:bead", "hat:swirl", "bowl:vine", "noodle:bow", "hat:flower", "bowl:gold"],
})
export type Shelf = "noodle" | "hat" | "bowl"
