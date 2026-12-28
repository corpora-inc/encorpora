// A save with every field away from what a new child has: a child some weeks
// in, with a round put down at the Jetty. For the acceptance check
// (tools/full-save.ts), the layout walk and the tests; the running game never
// reads it.

import { homeSitting, OWLS, PLACES } from "./core/places.ts"
import { newRound } from "./core/round.ts"
import { SAVE, type SaveData } from "./save.ts"

/** A round just begun at a place, as it is kept. */
export function begunAt(place: number): SaveData["going"][number] {
  const sitting = homeSitting(place)
  const round = newRound(sitting, 9, 1)
  round.play("take")
  return { sitting, match: round.data() }
}

export function fullSave(): SaveData {
  return {
    ...SAVE.empty(),
    played: PLACES.map((_, i) => 30 - i),
    won: PLACES.map((_, i) => 14 - i),
    beat: OWLS.map((_, i) => i + 1),
    gilt: OWLS.map((_, i) => 1 + (i % 3)),
    dry: 6,
    lost: { stump: 2, tower: 4 },
    rests: 3,
    news: ["keep:0-1", "place:2"],
    told: "woke",
    going: [begunAt(3)],
    seen: 5,
    own: ["back-stars"],
    gifts: ["lamp:firefly"],
    back: "moss",
    lamp: "firefly",
  }
}
