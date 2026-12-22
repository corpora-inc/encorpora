// A child's visits, simulated through the real seam and the real save.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { stream } from "../../../parts/rng/index.ts"
import { BEDS } from "./core/bed.ts"
import { CHILDREN, tend } from "./core/children.ts"
import { DANCES, danced } from "./core/dance.ts"
import { keyOf, nextOf, things } from "./core/grow.ts"
import { Seam } from "./game/seam.ts"
import { dancesOf } from "./save.ts"

export const career = (who: keyof typeof CHILDREN, sessions: number, seed = 1): Promise<Career> =>
  simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      const rng = stream(seed, `${who}:${n}`)
      // Play goes back to the last pot. Now and then a child taps the bed's own button, which goes to a new one first.
      const pot = seam.goTo()
      if (n % 2 === 0) pot.bed = nextOf(seam.shed.beds, pot.bed, (b) => seam.isFresh(`bed:${b}`))
      seam.tried(`bed:${pot.bed}`)
      for (let i = 0; i < CHILDREN[who].rounds; i++) {
        if (seam.pot) tend(seam.pot, CHILDREN[who], dancesOf(seam.save, seam.pot.bed), rng)
        seam.round()
      }
    },
    had: ({ save }) => ({
      thing: things(save.grown, save.gifts).map(keyOf),
      dance: BEDS.flatMap((b, i) => DANCES.filter((d) => danced(dancesOf(save, i), d)).map((d) => `${b.id}:${d}`)),
    }),
  })
