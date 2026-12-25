// A save with every field away from a new child's: for the tests and the check.

import { KNOTS } from "./core/knots.ts"
import { GARDENS } from "./core/gardens.ts"
import { SAVE, type SaveData } from "./save.ts"

export const fullSave = (): SaveData => ({
  ...SAVE.empty(),
  eaten: 812,
  runs: 60,
  knots: KNOTS.map((_, i) => 12 - i),
  vain: KNOTS.map((_, i) => 1 + (i % 4)),
  best: GARDENS.map((_, i) => 20 + i),
  hotBest: GARDENS.map((_, i) => 9 + i),
  plays: GARDENS.map((_, i) => 14 - i),
  last: "moon",
  heat: "hot",
  pace: 4,
  rests: 2,
  unused: 1,
  takes: 21,
  seen: 1,
  news: ["bowl:tile"],
  own: ["hat-crown"],
  gifts: ["noodle:ink"],
  noodle: "ramen",
  hat: "egg",
  bowl: "wood",
})

/** Two runs played and no wish come true: the first guest is on the way, and Play leads to Stepping Stones, the longest name. For tools/layout.ts. */
export const earlySave = (): SaveData => ({ ...SAVE.empty(), runs: 2, eaten: 20, seen: 1, last: "broth", plays: GARDENS.map((_, i) => (i === 0 ? 2 : 0)) })
/** Everything at its widest: goals and lengths of as many digits as they get, peppers in, three new things and a pot due on the next card, and in the pot the longest name. For tools/layout.ts. */
export const widestSave = (): SaveData => ({
  ...fullSave(),
  eaten: 12_999,
  runs: 101,
  knots: KNOTS.map((_, i) => (i === KNOTS.length - 1 ? 1 : 38)),
  best: GARDENS.map(() => 121),
  hotBest: GARDENS.map(() => 121),
  last: "broth",
  rests: 2,
  news: ["garden:stones", "hat:shroom", "guest:fence"],
  own: [],
  gifts: [],
})
