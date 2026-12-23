// A full save: every field away from what a new child has, for the check's
// `reload` and for this game's own test that nothing is lost.

import { emptySave, type SaveData } from "./save.ts"
import { Game } from "./sim/game.ts"
import { jarById } from "./sim/jars.ts"
import { KINDS } from "./sim/kinds.ts"
import { Pilot } from "./sim/pilot.ts"

/** What one short visit may change in any way: the jar in play, today's jar, a power spent with the first drop, how the last runs went. */
export const MAY_CHANGE: readonly string[] = ["kept", "daily", "bonus", "short"]

export function fullSave(): SaveData {
  const game = new Game({ jar: jarById("moon"), seed: 21, trick: "moonlight" })
  const pilot = new Pilot("middling", 4)
  for (let i = 0; i < 60 * 25 && !game.over; i++) {
    pilot.play(game, 1 / 60)
    game.update(1 / 60)
    game.events.length = 0
  }
  return {
    ...emptySave(),
    stars: { pantry: 0b111_111, teacup: 0b111, moon: 0b11, storm: 1 },
    best: { pantry: 9100, teacup: 4200, moon: 5300, storm: 2700 },
    oldBest: { pantry: 12_400, teacup: 6100, moon: 5000 },
    met: 2 ** KINDS.length - 1,
    made: KINDS.map((_, i) => 500 - i * 40),
    dragons: { pantry: 2, moon: 1 },
    merges: 4100,
    runs: 38,
    daily: { day: "2026-12-20", best: 3300, done: true },
    streak: { last: "2026-12-20", days: 6 },
    own: ["hat-crown", "glass-rainbow"],
    gifts: ["trail:hearts", "hat:party"],
    hat: "crown",
    glass: "honey",
    trail: "hearts",
    parasol: "candy",
    chests: 2,
    jar: "moon",
    last: { pantry: 30, teacup: 31, moon: 33, storm: 32 },
    told: ["jar:teacup", "jar:moon", "jar:storm", "hat:party", "trail:hearts", "parasols-came"],
    seen: 3,
    nest: { warmth: 47, hatched: 1 },
    kept: { moon: { turn: 9, day: "", stars: 0b11, best: 5300, set: 0, mate: "moon", game: game.keep() } },
    turns: { pantry: 21, teacup: 7, moon: 9, storm: 1 },
    mate: "moon",
    chose: true,
    grown: { pantry: 5, moon: 10 },
    bonus: "rainbow",
    sinceGift: 1,
    short: 2,
  }
}
