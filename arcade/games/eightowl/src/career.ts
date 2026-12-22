// A child's sessions, simulated through the real save: only Play is tapped,
// every round is really played, with no points and no problems.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { Rng } from "../../../parts/rng/index.ts"
import { type Child, playOut } from "./core/round.ts"
import { Seam } from "./game/seam.ts"
import { keepKeys, placesOpen } from "./save.ts"
import { PLACES } from "./core/places.ts"
import { WARDROBE } from "./wardrobe.ts"

/** Rounds in a session: about five minutes. */
export const ROUNDS = 3
export type Told = { won: number; played: number; longestLosing: number }

export async function careerOf(child: Child, sessions: number, seed = 1, told: Told = { won: 0, played: 0, longestLosing: 0 }): Promise<Career> {
  let losing = 0
  return simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      for (let i = 0; i < ROUNDS; i++) {
        const at = seed * 100_003 + n * ROUNDS + i
        const playing = seam.goOn(at)
        seam.beginRound()
        playOut(playing.round, child, new Rng(at ^ 0x5eed))
        const result = seam.finish(playing)
        told.played += 1
        if (result === "won") told.won += 1
        losing = result === "won" ? 0 : losing + 1
        told.longestLosing = Math.max(told.longestLosing, losing)
      }
    },
    had: ({ save }) => ({
      place: PLACES.slice(0, placesOpen(save)).map((p) => p.id),
      keepsake: keepKeys(save),
      look: [...WARDROBE.keys(save, new Set())],
    }),
  })
}
