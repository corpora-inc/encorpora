// A child's hundred visits, really played (arcade/parts/career): for the
// README, the acceptance check and the game's own test.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { type KidId, KIDS, Player, playOut } from "./core/kids.ts"
import { Scuffle } from "./core/sim.ts"
import { Tally, tricksIn } from "./core/tricks.ts"
import { YARDS } from "./core/yards.ts"
import { Seam } from "./game/seam.ts"
import { playYard, totalWins, yardOpen } from "./save.ts"
import { WARDROBE } from "./wardrobe.ts"

export const ROUNDS = 3

export async function visits(who: KidId, sessions: number, luck = 0): Promise<Career> {
  return simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    // What Play leads to, and nothing a child would have to look for.
    play: (seam, n) => {
      for (let i = 0; i < ROUNDS; i++) {
        const seed = n * 1009 + i * 77 + luck * 50_021
        const yard = playYard(seam.save)
        const tally = new Tally()
        const round = playOut(new Scuffle(seam.open(yard, seed)), new Player(KIDS[who], seed ^ 0x3c1), (s) => tally.see(s.log, s))
        seam.finish(yard, round, tally)
      }
    },
    had: ({ save }) => ({
      yard: YARDS.filter((_, i) => yardOpen(save, i)).map((y) => y.id),
      rival: save.met,
      fort: save.fort,
      bauble: tricksIn(save.tricks),
      look: [...WARDROBE.keys(save, new Set())],
      wins: totalWins(save),
    }),
    notNews: ["wins"],
  })
}
