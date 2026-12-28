// A garden long lived in: for the tests, the layout walk and the stills. Every
// field of the save is away from its default.

import { BEDS, newPot, pack } from "./core/bed.ts"
import { DANCES, dancesFor } from "./core/dance.ts"
import { AT } from "./core/grow.ts"
import { chordsOf } from "./core/harmony.ts"
import { MOST, POTS, SAVE, type SaveData } from "./save.ts"

export function fullSave(): SaveData {
  const save = SAVE.empty()
  save.pots = Array.from({ length: 11 }, (_, i) => ({
    ...newPot(101 + i, i % 5),
    tune: [1, 2, 4, 8, 16, 8, 5, 2].map((b, c) => (c % (1 + (i % 3)) === 0 ? b : 0)),
    drums: [1, 4, 2, 4, 1, 4, 2, 6],
    seed: i % 3,
    ground: (i + 1) % 3,
    water: (i + 2) % 3,
    wind: ["mirror", "canon", "slow", "back", "climb", "quick", "ripple", "still", "canon", "slow", "back"][i] as string,
    ways: [8, 1, 0, 4, 2],
    raked: i === 2 ? ["2100000220000004", "0102040810080402"] : [],
    // Two of them are put away.
    away: i > 8,
  }))
  save.grown = AT[24] as number
  save.nights = 14
  save.gifts = 2
  save.called = 3
  save.brought = 2
  save.blown = Array.from({ length: 20 }, (_, i) => `${i % 5}${pack({ tune: [1, 2, 4, 8, 16, 1 << (i % 5), i + 1, 0], drums: [1, 0, 2, 0, 1, 0, 2, 0] })}`)
  save.chords = { meadow: "2b", cave: "7" }
  save.beats = { meadow: "5" }
  save.worn = [2, 1, 4, 5, 6]
  save.rests = 3
  save.fresh = ["wind:ripple", "guest:2"]
  save.dances = { meadow: "7f", bronze: "2b", monsoon: "5" }
  save.duets = { meadow: "6", cave: "1" }
  save.guest = 2
  save.seen = 3
  save.own = ["nothing"]
  return save
}

/** Everything there is has been found, and much of it not yet tried: the most that any screen has to show. Play goes to the cave, whose name is the longest, and from there to a bed of eight. */
export function brimSave(): SaveData {
  const save = fullSave()
  save.pots = [...save.pots, ...save.pots.map((p) => ({ ...p, id: p.id + 50 }))].map((p, i) => ({ ...p, away: i > 11, bed: i === 0 ? 4 : p.bed, tune: i === 0 ? p.tune.map(() => 31) : p.tune, drums: i === 0 ? p.drums.map(() => 7) : p.drums, raked: [pack(p)] }))
  save.grown = AT.at(-1) as number
  save.fresh = ["bed:1", "seed:1:1", "ground:1:1", "seed:3:1", "wind:ripple", ...BEDS.map((_, i) => `guest:${i}`)]
  const every = 2 ** BEDS.length - 1
  save.dances = Object.fromEntries(BEDS.map((b, i) => [b.id, dancesFor(i).reduce((bits, d) => bits | (1 << DANCES.indexOf(d)), 0).toString(16)]))
  save.chords = Object.fromEntries(BEDS.map((b, i) => [b.id, (2 ** chordsOf(i).length - 1).toString(16)]))
  save.beats = Object.fromEntries(BEDS.map((b) => [b.id, "1f"]))
  // Each guest has sung in every bed but its own.
  save.duets = Object.fromEntries(BEDS.map((b, i) => [b.id, (every & ~(1 << i)).toString(16)]))
  return save
}

/** As many pots as a garden makes by itself. */
export function fullGarden(): SaveData {
  const save = fullSave()
  save.pots = Array.from({ length: MOST }, (_, i) => ({ ...(save.pots[i % save.pots.length] as SaveData["pots"][number]), id: 500 + i, away: i >= POTS }))
  return save
}
