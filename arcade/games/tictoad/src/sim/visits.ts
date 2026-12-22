// A child's visits, simulated through the game's real save and rules, with no
// points and no problems (arcade/parts/career).

import { type Career, simulateVisits } from "../../../../parts/career/index.ts"
import { hashSeed } from "../../../../parts/rng/index.ts"
import { PEBBLES, pebbleBit } from "../core/pebbles.ts"
import { playGame, PONDS } from "../core/ponds.ts"
import { CHILDREN, type ChildName } from "../core/toad.ts"
import { Seam } from "../game/seam.ts"
import { fliesAt, mothsAt, playPond, pondOpen } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Games in one visit: about five minutes. */
export const GAMES_A_VISIT = 5
export type Visits = { readonly career: Career; /** By visit: games won, lost and shared. */ readonly record: readonly (readonly [number, number, number])[] }

export async function visits(child: ChildName, sessions: number, seed = 1): Promise<Visits> {
  const record: [number, number, number][] = []
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    // Only what Play leads to: a child need not look for anything.
    play: (seam, n) => {
      const now: [number, number, number] = [0, 0, 0]
      for (let i = 0; i < GAMES_A_VISIT; i++) {
        const { winner } = seam.finish(playGame(seam.open(playPond(seam.save), hashSeed(`${child} ${seed} ${n} ${i}`) >>> 1), CHILDREN[child]))
        now[winner - 1] = (now[winner - 1] as number) + 1
      }
      record.push(now)
    },
    had: ({ save }) => ({
      pond: PONDS.filter((_, i) => pondOpen(save, i)).map((p) => p.id),
      firefly: PONDS.flatMap((p, i) => Array.from({ length: fliesAt(save, i) }, (_, k) => `${p.id} ${k + 1}`)),
      moth: PONDS.flatMap((p, i) => Array.from({ length: mothsAt(save, i) }, (_, k) => `${p.id} ${k + 1}`)),
      pebble: PEBBLES.filter((p) => (save.pebbles & pebbleBit(p.id)) !== 0).map((p) => p.id),
      look: [...WARDROBE.keys(save, new Set())],
    }),
  })
  return { career, record }
}
