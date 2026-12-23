// A save with every field away from a new child's: for the tests, and for the
// acceptance check's `reload` (tools/full-save.ts).

import { PONDS } from "./core/ponds.ts"
import { SAVE, type SaveData } from "./save.ts"

export const fullSave = (): SaveData => ({
  ...SAVE.empty(),
  wins: PONDS.map((_, i) => i + 1),
  games: 40,
  shares: PONDS.map((_, i) => i + 2),
  ties: PONDS.map(() => 1),
  lost: { home: 2, big: 4 },
  blind: PONDS.map((_, i) => (i % 2 ? 1 : 0)),
  led: PONDS.map((_, i) => (i % 2 ? 0 : 1)),
  pond: 4,
  pebbles: 37,
  run: 3,
  best: 8,
  left: [{ pond: 4, first: 2, match: { seed: 77, side: 0, ease: 2, moves: [12, 6, 7], undone: 0, hints: 1 } }],
  moons: 5,
  ways: PONDS.map((_, i) => 1 << i),
  deal: [3, 1, 6],
  news: ["pond:3", "look:hat:bow"],
  rests: 2,
  seen: 5,
  own: ["bloom-star"],
  gifts: ["hat:leaf"],
  bloom: "star",
  hat: "leaf",
})
