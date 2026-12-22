// A garden long lived in: for the tests, the layout walk and the stills. Every
// field of the save is away from its default.

import { newPot } from "./core/bed.ts"
import { AT } from "./core/grow.ts"
import { SAVE, type SaveData } from "./save.ts"

export function fullSave(): SaveData {
  const save = SAVE.empty()
  save.pots = Array.from({ length: 9 }, (_, i) => ({
    ...newPot(101 + i, i % 5),
    tune: [1, 2, 4, 8, 16, 8, 5, 2].map((b, c) => (c % (1 + (i % 3)) === 0 ? b : 0)),
    drums: [1, 4, 2, 4, 1, 4, 2, 6],
    seed: i % 3,
    ground: (i + 1) % 3,
    water: (i + 2) % 3,
    wind: ["mirror", "canon", "slow", "back", "climb", "quick", "ripple", "still", "canon"][i] as string,
    ways: [8, 1, 0, 4, 2],
    raked: i === 2 ? [1, 0, 0, 2, 0, 0, 0, 4, 1, 0, 0, 0, 1, 0, 0, 0] : [],
  }))
  save.grown = AT[24] as number
  save.nights = 14
  save.gifts = 2
  save.rests = 3
  save.fresh = ["wind:ripple", "guest:2"]
  save.dances = { meadow: "7f", bronze: "2b", monsoon: "5" }
  save.duets = { meadow: "6", cave: "1" }
  save.guest = 2
  save.seen = 1
  save.own = ["nothing"]
  return save
}
