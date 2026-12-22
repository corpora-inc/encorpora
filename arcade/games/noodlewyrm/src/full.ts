// A save with every field away from a new child's: for the tests and the check.

import { KNOTS } from "./core/knots.ts"
import { GARDENS } from "./core/gardens.ts"
import { SAVE, type SaveData } from "./save.ts"

export const fullSave = (): SaveData => ({
  ...SAVE.empty(),
  eaten: 812,
  runs: 60,
  knots: KNOTS.map((_, i) => 12 - i),
  best: GARDENS.map((_, i) => 20 + i),
  hotBest: GARDENS.map((_, i) => 9 + i),
  plays: GARDENS.map((_, i) => 9 - i),
  last: "moon",
  heat: "hot",
  pace: 4,
  rests: 2,
  seen: 1,
  news: ["bowl:tile"],
  own: ["hat-crown"],
  gifts: ["noodle:ink"],
  noodle: "ramen",
  hat: "egg",
  bowl: "wood",
})
