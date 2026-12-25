// A save with every field away from what a new child has: a child some weeks
// in. For the acceptance check (tools/full-save.ts) and the tests; the running
// game never reads it.

import { YARDS } from "./core/yards.ts"
import { SAVE, type SaveData } from "./save.ts"

export function fullSave(): SaveData {
  return {
    ...SAVE.empty(),
    wins: YARDS.map((_, i) => i + 1),
    rounds: YARDS.map((_, i) => i + 3),
    lost: YARDS.map((_, i) => (i % 3) + 1),
    hits: 300,
    snow: 420,
    fort: ["bank", "flag", "tower"],
    tricks: 0b1011,
    met: ["hare", "badger"],
    yard: 4,
    news: ["yard:3", "look:hat:holly"],
    rests: 2,
    seen: 5,
    own: ["hat-kettle"],
    gifts: ["shape:cat"],
    shape: "cat",
    hat: "holly",
    ball: "glitter",
  }
}
