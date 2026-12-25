#!/usr/bin/env node
// A full save, for the acceptance check's `reload` (arcade/games/README.md, "A
// full save") and for its size (`save.test.ts`): the fiftieth mountain, every
// kind met, every charm taken, every nest full, all the decor bought. `npm run
// full-save` prints it, and nothing else.

import { SPECIES } from "../src/model/dragons.ts"
import { CHARM_MAX, CHARMS, leastScales } from "../src/model/economy.ts"
import { SCRUBS } from "../src/model/places.ts"
import { emptySave, type SaveData, writeSave } from "../src/model/save.ts"
import { roomCount } from "../src/model/state.ts"
import { ITEMS } from "../src/model/wardrobe.ts"

export function fullSave(now = 1_800_000_000_000): SaveData {
  const save = emptySave(987_654)
  const s = save.state
  s.mountain = 50
  s.scales = leastScales(50) * 1.25
  for (const c of CHARMS) s.charms[c.id] = CHARM_MAX
  for (const [i, sp] of SPECIES.entries()) s.book[sp.id] = sp.rare ? 41 + i : 1.234567e9 / (i + 1)
  s.nests = ["rainbow", "prince", "ember", "sand", "bloom", "crystal", "thunder", "granny", "moon"].slice(0, roomCount(s))
  Object.assign(s.run, {
    pearls: 1.2345e93, earned: 2.3456e94, lv: [312, 287, 254, 221, 198], ot: [104, 208, 101, 312, 203], bought: [101, 203, 99, 300, 198],
    gl: [88, 76, 61], gf: [0.312, 0.654, 0.876], wl: [71, 66, 58, 52, 47, 41, 36, 31, 26], toll: 12345.678, played: 987.5, pace: 0.654, once: true,
  })
  s.life = { earned: 9.8765e94, dragons: 8.7654e8, goals: 1234, visitors: 456, crates: 321, eruptions: 54321, best: 3.4567e91 }
  s.visitor = { species: "golden" }
  s.visitorIn = 123.4
  s.crate = true
  s.crateIn = 98.7
  s.festivalIn = 77.7
  s.wish = true
  s.wishIn = 111.1
  s.great = 6
  s.scrub = SCRUBS - 1
  s.moon = 22
  // A visit's work half done.
  s.goals = [
    { kind: "splash", target: 50, at: -1, from: 12, reward: 1.5e91, done: false },
    { kind: "greet", target: 1, at: -1, from: 3, reward: 1.2e91, done: true },
    { kind: "grow", target: 75, at: 0, from: 70, reward: 1.1e91, done: false },
  ]
  s.counts = { taps: 40, otters: 17, levels: 61, opened: 4, bursts: 9, greeted: 4, nested: 2, earned: 3.3e93, dragons: 98_765, fireworks: 7, wishes: 2, scrubs: 14, pips: 3, sets: 2 }
  save.decor = { roof: "gold", lantern: "rainbow", pip: "galaxy" }
  save.own = ITEMS.map((i) => `${i.shelf}-${i.id}`)
  save.seen = 2 ** 12 - 1
  return writeSave(save, now)
}

/**
 * What a visit moves by itself: the clock and the dice, the springs' own
 * pearls and geysers, what is on its way, and goals met and dealt again.
 */
const MAY_CHANGE = ["t", "state.seed", "state.run.pearls", "state.run.gf", "state.visitor", "state.visitorIn", "state.crate", "state.crateIn", "state.festivalIn", "state.wish", "state.wishIn", "state.goals", "state.counts", "state.scrub"]

if (import.meta.main) console.log(JSON.stringify({ save: fullSave(), mayChange: MAY_CHANGE }))
