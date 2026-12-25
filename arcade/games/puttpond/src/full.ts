// A full save: every field away from what a new child has. For
// `tools/full-save.ts` and the tests; the game itself does not use it.

import { GROWN_HOLES, holeAt, NINE } from "./core/gardens.ts"
import { allDone, type Spot } from "./core/sim.ts"
import { type Left, SAVE, type SaveData } from "./save.ts"

/** Half played, the acorn a cell along the way. */
const halfway = (n: number, more: Partial<Left>): Left => {
  const [x, y] = holeAt(n).hole.way[1] as Spot
  return { n, day: "", x: Math.round(x * 10), y: Math.round(y * 10), strokes: 3, nudged: false, hops: 0, did: 0, log: 0, blooms: [], ...more }
}

/** The third hole of a round by lantern, its lantern lit. */
const WAY = 8 * NINE + 5
/** The first garden with a log to lay. */
const LOG = 19 * NINE

export function fullSave(): SaveData {
  return {
    ...SAVE.empty(),
    way: WAY,
    blooms: Array.from({ length: GROWN_HOLES }, (_, i) => (i < WAY ? 1 + (i % 3) : 0)),
    holes: 94,
    rounds: 31,
    allBlooms: 190,
    aces: 5,
    hops: 7,
    ease: 2,
    day: { date: "2026-12-20", best: 3, streak: 4, days: 9 },
    left: [halfway(WAY, { did: allDone(holeAt(WAY).hole), hops: 1, blooms: [2, 3] }), halfway(LOG, { log: 2, nudged: true }), { ...halfway(0, {}), n: -1, day: "2026-12-20", strokes: 1 }],
    rests: 2,
    told: ["plant:moon-daisy", "garden:sand"],
    seen: 3,
    own: ["acorn-moon"],
    gifts: ["shell:mint"],
    acorn: "bee",
    shell: "mint",
  }
}
