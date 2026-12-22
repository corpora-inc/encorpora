// A child's visits, played through the real rules and the real save, tapping
// only Play. The tool prints them; career.test.ts holds them to the bar.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { PICTURES, SKIES, TURNS } from "./core/bakes.ts"
import { type Child, Follower, type Hand } from "./core/players.ts"
import { HZ } from "./core/round.ts"
import { Seam } from "./game/seam.ts"
import { skyOpen } from "./save.ts"
import { WARDROBE } from "./wardrobe.ts"

/** Seconds of play in a visit: about five minutes with the cards. */
export const VISIT = 210
export type Visits = { readonly career: Career; /** Walls by buns, 0 for one gone cold. */ readonly buns: readonly [number, number, number, number]; readonly seconds: readonly number[]; readonly ease: number }

export async function visits(sessions: number, who: Child | (() => Hand), seed = 1): Promise<Visits> {
  const buns: [number, number, number, number] = [0, 0, 0, 0]
  const seconds: number[] = []
  let ease = 0
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      let left = VISIT
      for (let i = 0; left > 0; i++) {
        const at = seed * 100_003 + n * 101 + i
        const wall = seam.next(at)
        const round = seam.round(wall)
        seam.beginRound()
        const hand = typeof who === "function" ? who() : new Follower(who, at)
        const from = round.time
        while (!round.over && round.time < left) {
          hand.update(round, 2 / HZ)
          round.step()
          if (!round.over) round.step()
          round.told.length = 0
        }
        left -= round.time - from + 6
        // Time ran out on it: it waits for the next visit.
        if (!round.over && !round.won) {
          seam.keep(wall, round)
          break
        }
        if (round.won) {
          seconds.push(round.time)
          buns[seam.clear(wall, round).buns] += 1
        } else {
          buns[0] += 1
          seam.cold(wall, round)
        }
        ease = Math.max(ease, seam.save.ease)
      }
    },
    had: ({ save }) => ({ picture: PICTURES.filter((_, i) => (save.pics[i] ?? 0) > 0).map((p) => p.id), sky: SKIES.filter((_, i) => skyOpen(save, i)).map((s) => s.id), turn: TURNS.filter((t) => save.walls > t.from).map((t) => t.id), look: [...WARDROBE.keys(save, new Set())], wall: save.walls }),
    notNews: ["wall"],
  })
  return { career, buns, seconds, ease }
}
