// Thinking pays against every animal, however sleepy it has grown, and the
// help the game gives does not play it. The children are the arcade's
// (arcade/parts/children); the match, the animals, the hints and the ladybirds
// are the game's own.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, playChildren, type Table, thinkingPays } from "../../../parts/children/index.ts"
import type { AnimalId } from "../src/core/animals.ts"
import { animals, birds, fairPlay } from "./fair.ts"

/** Whom a careful child beats often enough that wins tell; against the rest, how long the game is held does. */
const WINS: Readonly<Record<0 | 3 | 8, number>> = { 0: 6, 3: 6, 8: 9 }

const table = (who: AnimalId, losses: number, games: number, help?: "all" | "first"): Table =>
  playChildren({ name: `${who} after ${losses} losses`, games, most: 60, start: fairPlay({ who, losses, ...(help ? { help } : {}) }), tricks: { "taps the ladybirds": birds(false) } })

for (const losses of [0, 3, 8] as const) {
  test(`after ${losses} losses, no way of not thinking does as well as a careless child, or near a careful one`, () => {
    for (const [i, { id }] of animals.entries()) {
      const deep = losses === 0 && i >= 6
      // The owl wide awake takes minutes: tools/fair.ts measures it, and the table is in the README.
      if (losses === 0 && id === "hoolow") continue
      thinkingPays(table(id, losses, deep ? 12 : 60), { by: deep ? 0.3 : 0.2, measure: i < WINS[losses] ? "wins" : "progress" })
    }
  })

  test(`after ${losses} losses, whoever takes every hint and follows every ladybird does worse than a careful child`, () => {
    for (const [i, { id }] of animals.entries()) {
      if (losses === 0 && i >= 7) continue
      const t = table(id, losses, 30, "all")
      hintDoesNotPlay(t, { below: 0.15, measure: "wins" })
      hintDoesNotPlay(t, { below: 0.05, measure: "progress" })
    }
  })
}

test("the first animal is kind, and the green ladybirds of the first games help without playing them", () => {
  const t = table("nodkin", 0, 100, "first")
  firstIsKind(t, { least: 0.5, measure: "wins" })
  hintDoesNotPlay(t, { below: 0.15, measure: "wins" })
  const careful = t.rows.find((r) => r.child === "careful")
  assert.ok(careful && careful.wins > 0.95)
})
