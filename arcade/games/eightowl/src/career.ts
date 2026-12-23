// A child's sessions, simulated through the real save: only the big button is
// tapped (Play; then Next after a win, Again after a loss),
// every round is really played, with no points and no problems.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { Rng } from "../../../parts/rng/index.ts"
import { type Child, playOut } from "./core/round.ts"
import { type Playing, Seam } from "./game/seam.ts"
import { giltKeys, keepKeys, placesOpen } from "./save.ts"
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
      let again: number | null = null
      for (let i = 0; i < ROUNDS; i++) {
        const at = seed * 100_003 + n * ROUNDS + i
        const playing: Playing = again === null ? seam.goOn(at) : seam.goTo(again, at)
        seam.beginRound()
        playOut(playing.round, child, new Rng(at ^ 0x5eed))
        const result = seam.finish(playing)
        again = result === "won" ? null : playing.sitting.place
        told.played += 1
        if (result === "won") told.won += 1
        losing = result === "won" ? 0 : losing + 1
        told.longestLosing = Math.max(told.longestLosing, losing)
      }
    },
    had: ({ save }) => ({
      place: PLACES.slice(0, placesOpen(save)).map((p) => p.id),
      // Ways to play and cards that do something, apart from pictures.
      play: [...new Set(PLACES.slice(0, placesOpen(save)).flatMap((p) => [...p.ways, ...p.powers]))],
      keepsake: keepKeys(save),
      gold: giltKeys(save),
      look: [...WARDROBE.keys(save, new Set())],
    }),
  })
}
