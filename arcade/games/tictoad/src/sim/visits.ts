// A child's visits, simulated through the game's real save and rules, with no
// points and no problems (arcade/parts/career).

import { type Career, simulateVisits } from "../../../../parts/career/index.ts"
import { hashSeed } from "../../../../parts/rng/index.ts"
import { PEBBLES, pebbleBit } from "../core/pebbles.ts"
import { guestsAt } from "../core/guests.ts"
import { FLIES, MOON_BOARDS, playGame, type Player, PONDS } from "../core/ponds.ts"
import { CHILDREN, type ChildName } from "../core/toad.ts"
import { Seam } from "../game/seam.ts"
import { fliesAt, mothsAt, playPond, pondOpen } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"

/** Games in one visit: about five minutes. */
export const GAMES_A_VISIT = 5
export type Visits = { readonly career: Career; /** By visit: games won, lost and shared. */ readonly record: readonly (readonly [number, number, number])[] }

export async function visits(child: ChildName | Player, sessions: number, seed = 1): Promise<Visits> {
  const record: [number, number, number][] = []
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    // Only what Play leads to: a child need not look for anything.
    play: (seam, n) => {
      const now: [number, number, number] = [0, 0, 0]
      for (let i = 0; i < GAMES_A_VISIT; i++) {
        // The card's main button goes where Play goes: one road, and this is it.
        const m = seam.open(playPond(seam.save), hashSeed(`${typeof child === "string" ? child : "kid"} ${seed} ${n} ${i}`) >>> 1)
        seam.newMoon(m)
        const { winner } = seam.finish(playGame(m, typeof child === "string" ? CHILDREN[child] : child))
        now[winner - 1] = (now[winner - 1] as number) + 1
      }
      record.push(now)
    },
    // A count going up is not something new.
    notNews: ["firefly", "moth"],
    had: ({ save }) => ({
      pond: PONDS.filter((_, i) => pondOpen(save, i)).map((p) => p.id),
      firefly: PONDS.reduce((n, _, i) => n + fliesAt(save, i), 0),
      moth: PONDS.reduce((n, _, i) => n + mothsAt(save, i), 0),
      pebble: PEBBLES.filter((p) => (save.pebbles & pebbleBit(p.id)) !== 0).map((p) => p.id),
      "moon board": MOON_BOARDS.flatMap((_, i) => ((save.moons & (1 << i)) !== 0 ? [String(i + 1)] : [])),
      trick: PONDS.filter((_, i) => fliesAt(save, i) >= FLIES).map((p) => p.toad),
      visitor: [...guestsAt(save.games)],
      look: [...WARDROBE.keys(save, new Set())],
    }),
  })
  return { career, record }
}
