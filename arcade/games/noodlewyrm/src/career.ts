// A child's visits, through the real save and real runs, with no points and
// no problems, tapping only Play. For tools/career.ts and its test.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { playAlong } from "./core/along.ts"
import type { CHILDREN } from "./core/child.ts"
import { GARDENS } from "./core/gardens.ts"
import { KNOTS } from "./core/knots.ts"
import { Seam } from "./game/seam.ts"
import { came, gardenOpen, nextGarden, pairsOpen, pepperOpen } from "./save.ts"
import { WARDROBE } from "./wardrobe.ts"

export const RUNS = 3
export type Log = { readonly session: number; readonly long: number; readonly eaten: number; readonly pace: number; readonly bumps: number }

export async function career(who: keyof typeof CHILDREN, sessions = 100, log: Log[] = []): Promise<Career> {
  return simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      for (let i = 0; i < RUNS; i++) {
        const seed = n * 101 + i * 7
        const pace = seam.save.pace
        seam.begin()
        // As a child plays it: with the paths of new guests on the soup, and half of them taken.
        const { save } = seam
        const { run, patience, guide } = playAlong(seam.specFor(nextGarden(save), seed), { who, follows: 0.5, unused: save.unused, takes: save.takes, met: save.knots })
        save.unused = patience.after(save.unused, guide.finished > 0)
        save.takes = Math.round(patience.takes * 10)
        came(save, guide, run.met, patience)
        seam.beginRound()
        seam.finish(run)
        log.push({ session: n, long: run.longest, eaten: run.eaten, pace, bumps: run.bumps })
      }
    },
    had: ({ save }) => ({
      garden: GARDENS.filter((_, i) => gardenOpen(save, i)).map((g) => g.id),
      guest: KNOTS.filter((_, i) => (save.knots[i] ?? 0) > 0).map((k) => k.guest.toLowerCase()),
      way: [...(pepperOpen(save) ? ["peppers"] : []), ...(pairsOpen(save) ? ["two guests"] : [])],
      look: [...WARDROBE.keys(save, new Set())],
    }),
  })
}
