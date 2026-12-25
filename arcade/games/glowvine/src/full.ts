// A save with every field away from what a new child has: a child some weeks
// in, part way through level 13. For the acceptance check (tools/full-save.ts)
// and the tests; the running game never reads it.

import type { SaveData } from "./save.ts"
import { ITEMS, itemKey } from "./wardrobe.ts"

export function fullSave(): SaveData {
  const lv: SaveData["lv"] = {}
  for (let i = 0; i < 12; i++) lv[String(i)] = { d: (i % 7) + 1, b: 20 + i, t: 4000 + i * 150, g: i % 3 === 0 ? 1 : 0 }
  return {
    v: 2,
    lv,
    berries: 930,
    best: 640,
    runs: 11,
    own: ["hat-wizard", "trail-notes"],
    gifts: ["glow:aqua", "hat:acorn"],
    fur: "mint",
    hat: "wizard",
    glow: "aqua",
    chests: 2,
    seen: 3,
    trail: "notes",
    friend: "pim",
    nights: 13,
    night: { day: "2026-05-04", d: 5, done: true, at: { perch: 1, drops: 1, berries: 9, ticks: 1100, falls: 1, stuck: 1, helped: [] } },
    tour: 17,
    at: { "2": { level: 2, perch: 1, drops: 2, berries: 11, ticks: 1200, falls: 1, stuck: 1, helped: [] }, "12": { level: 12, perch: 1, drops: 1, berries: 14, ticks: 1500, falls: 2, stuck: 4, helped: [-140] } },
    pod: 2,
    ended: [1234],
    flight: { seed: 4321, places: ["meadow", "falls"], ways: ["breezes"], m: 212, berries: 31, ticks: 5200, revives: 1, best: 640 },
    // Shown already, all but the stars and the storm: those are still news.
    once: 1,
    known: ITEMS.map(itemKey).filter((k) => k !== "trail:stars" && k !== "fur:storm"),
  }
}
