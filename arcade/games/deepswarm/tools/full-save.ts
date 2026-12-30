#!/usr/bin/env node
// A full save, for the acceptance check's `reload` (arcade/games/README.md, "A
// full save") and for tools/layout.ts. `npm run full-save` prints it, and nothing else.

import { freshDeep, LAMPS, lanternsAt } from "../../../../dynawalla/games/horde/src/game/deep.ts"
import type { Progress } from "../../../../dynawalla/games/horde/src/game/progress.ts"
import { KINDS, WATERS } from "../../../../dynawalla/games/horde/src/game/waters.ts"

/** Everything met, most of it lit, every diver, most trails and things to wear. */
export const FULL: Progress = {
  v: 1, runs: 240, slain: 214_000, best: { slain: 4105, seconds: 580, level: 31 }, start: "chime",
  deep: {
    ...freshDeep(), cleared: WATERS.map((_, i) => 12 - i), wishes: 140, diver: "mam", trail: "rainbow", hat: "topper", picks: 9,
    short: WATERS.map((_, i) => 1 + (i % 3)), tries: WATERS.map((_, i) => 1 + (i % 2)),
    ways: WATERS.map(() => 1), seen: { map: 9, divers: 13, hats: 5, book: 60 },
    lit: Object.fromEntries(KINDS.map((k, i) => [k.key, lanternsAt(k.key)[i % LAMPS] as number])),
  },
}

// How the last dives went: a dive that clears a water sets its counts back.
if (import.meta.main) console.log(JSON.stringify({ save: FULL, mayChange: ["deep.short", "deep.tries"] }))
