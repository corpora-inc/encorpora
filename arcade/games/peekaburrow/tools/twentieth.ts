// A save, for the scripts that look at a later visit.

import { FOLK } from "../src/core/pictures.ts"
import { emptySave } from "../src/save.ts"

/** A child some twenty visits in, with everything open. */
export function twentieth() {
  const s = emptySave()
  for (let i = 0; i < 40; i++) s.day[i] = 1 + (i % 3)
  for (let i = 0; i < 5; i++) s.moon[i] = 2
  s.village = FOLK.map((_, i) => (i * i * 3) % 420)
  s.book = { folk: "fffff", hats: "ffff0f0f3", socks: "2ffff" }
  s.friends = { dabble: { w: 12, l: 10, y: 7, run: 0 }, velvet: { w: 3, l: 12, y: 1, run: 0 }, nibble: { w: 1, l: 0, y: 1, run: 0 } }
  s.walk = { best: 128, walks: 20 }
  s.daily = { date: "2026-01-01", daisies: 3, streak: 12, days: 12 }
  s.flowers = 118
  s.errandsDone = 60
  s.garden = s.garden.map((_, i) => (i % 3 === 0 && i / 3 < 13 ? i / 3 + 1 : 0))
  s.errands = [
    { k: "clean", need: 3, have: 1, who: 0 },
    { k: "folk", need: 8, have: 1, who: 2 },
    { k: "friend", need: 3, have: 2, who: 0 },
  ]
  s.seen = 3
  return s
}
