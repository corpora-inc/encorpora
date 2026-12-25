// A child's visits, simulated through the real seam and the real save.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { stream } from "../../../parts/rng/index.ts"
import { BEDS, move } from "./core/bed.ts"
import { CHILDREN, tend } from "./core/children.ts"
import { danced, dancesFor } from "./core/dance.ts"
import { keyOf, nextOf, things } from "./core/grow.ts"
import { Seam } from "./game/seam.ts"
import { BEATS, chordsOf } from "./core/harmony.ts"
import { hatAt, hatsOf, wearerOf } from "./core/hats.ts"
import { mothAt } from "./core/moths.ts"
import { VERSE } from "./game/sequencer.ts"
import { beatBits, chordBits, dancesOf, duetsOf } from "./save.ts"

export const career = (who: keyof typeof CHILDREN, sessions: number, seed = 1, onlyPlay = false): Promise<Career> =>
  simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      const rng = stream(seed, `${who}:${n}`)
      // Play goes back to the last pot. Every second visit the child goes on to another bed; every fourth it is a new pot
      // that goes there; and every third the dancer is tapped, and somebody else comes along.
      const pot = seam.goTo()
      if (n % 2 === 0 && !onlyPlay) {
        const to = nextOf(seam.shed.beds, pot.bed, (b) => seam.isFreshBed(b))
        if (n % 4 !== 0 || !seam.potNew(to)) move(pot, to)
        for (const key of [`bed:${to}`, ...[1, 2].flatMap((k) => [`seed:${to}:${k}`, `ground:${to}:${k}`])]) seam.tried(key)
      }
      if (n % 3 === 0 && !onlyPlay) seam.nextGuest()
      for (let i = 0; i < CHILDREN[who].rounds; i++) {
        if (seam.pot) tend(seam.pot, CHILDREN[who], dancesOf(seam.save, seam.pot.bed), seam.dreamed, rng)
        seam.round()
        if (i % VERSE === VERSE - 1) seam.sang()
      }
    },
    had: ({ save, moths }) => ({
      moth: moths.map((n) => { const { name, ...look } = mothAt(n); return `${name}, ${JSON.stringify({ ...look, n: 0 })}` }),
      hat: Array.from({ length: hatsOf(save.grown) }, (_, n) => `${BEDS[wearerOf(n)]?.id}, ${JSON.stringify({ ...hatAt(n), n: 0 })}`),
      chord: BEDS.flatMap((b, i) => chordsOf(i).filter((_, k) => ((chordBits(save, i) >> k) & 1) === 1).map((bits) => `${b.id} ${bits}`)),
      groove: BEDS.flatMap((b, i) => BEATS.filter((_, k) => ((beatBits(save, i) >> k) & 1) === 1).map((x) => `${b.id} ${x}`)),
      thing: things(save.grown, save.gifts).map(keyOf),
      duet: BEDS.flatMap((b, i) => BEDS.filter((_, g) => ((duetsOf(save, i) >> g) & 1) === 1).map((g) => `${g.id} in ${b.id}`)),
      // A dance found again by another dancer is not counted: it is the same shape.
      dance: [...new Set(BEDS.flatMap((_, i) => dancesFor(i).filter((d) => danced(dancesOf(save, i), d))))],
    }),
  })
