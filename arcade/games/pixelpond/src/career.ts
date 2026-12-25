// A child's visits, played through the real rules and the real save, tapping
// only Play. The tool prints them; career.test.ts holds them to the bar.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { Rng } from "../../../parts/rng/index.ts"
import { type Child, playOut } from "./core/players.ts"
import { opened } from "./core/ponds.ts"
import { Seam } from "./game/seam.ts"
import { gathered } from "./game/gather.ts"
import { friendCount, PAIRED, playId, RINGED, SLEEPY } from "./save.ts"
import { WARDROBE } from "./wardrobe.ts"

export type Visits = { readonly career: Career; /** How often each number of fireflies was left, 1 to 3. */ readonly glows: readonly [number, number, number]; /** The gentlest start it came to. */ readonly ease: number; /** How deep its strangers go at the end. */ readonly deep: number; /** Of its ponds, how many began gently. */ readonly gentle: number }

/** Two ponds a visit; the small first ones go quicker. */
export async function visits(sessions: number, child: Child, seed = 1): Promise<Visits> {
  const glows: [number, number, number] = [0, 0, 0]
  let ease = 0
  let deep = 0
  let [gentle, ponds] = [0, 0]
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      for (let i = 0; i < (n === 1 ? 4 : 2); i++) {
        const round = seam.round(playId(seam.save))
        ease = Math.max(ease, seam.save.ease)
        ponds += 1
        if (round.given > 0) gentle += 1
        seam.beginRound()
        playOut(round, child, new Rng(seed * 100_003 + n * 101 + i))
        const { glow } = seam.finish(round)
        deep = seam.save.deep
        glows[glow - 1] = (glows[glow - 1] as number) + 1
      }
    },
    had: ({ save }) => ({ "way to play": ["runs", ...([[PAIRED, "two kinds"], [SLEEPY, "asleep"], [RINGED, "ring"]] as const).filter(([bit]) => (save.seen & bit) !== 0).map(([, name]) => name)], creature: Object.keys(save.met), stranger: save.wilds + save.twos, gathering: gathered(save).map((g) => g.id), pond: opened(friendCount(save)).map((p) => p.id), pad: [...WARDROBE.keys(save, new Set())] }),
    // Strangers never run out, so they would hide a drought: they are counted, and not news.
    notNews: ["stranger"],
  })
  return { career, glows, ease, deep, gentle: gentle / ponds }
}
