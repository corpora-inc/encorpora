// A child who is stuck gets unstuck: whoever plays their own way and leans on
// the lamp when nothing comes of it wins as many deals as with a lamp that
// shows every move for ever. That one plays the game for whoever presses it;
// this one does not (children.test.ts).

import assert from "node:assert/strict"
import { test } from "node:test"

import { VARIANTS } from "../src/core/variants.ts"
import { HANDS, type Hand, leansWins } from "./lamp-sim.ts"

const GAMES = 48

for (const v of VARIANTS)
  test(`${v.name}: a stuck child is helped on, the youngest, the careless and the thinking`, () => {
    for (const hand of Object.keys(HANDS) as Hand[]) {
      const [endless, leaves] = [leansWins(v.id, "gentle", hand, "endless", GAMES), leansWins(v.id, "gentle", hand, "leaves", GAMES)]
      assert.ok(leaves >= endless - GAMES / 12, `gentle, ${hand}: ${leaves} of ${GAMES}, and ${endless} with every move shown`)
    }
    const [endless, leaves] = [leansWins(v.id, "kind", "young", "endless", GAMES), leansWins(v.id, "kind", "young", "leaves", GAMES)]
    assert.ok(leaves >= endless / 2, `tricky, young: ${leaves} of ${GAMES}, and ${endless} with every move shown`)
    if (v.id === "burrows") assert.ok(leaves >= endless * 0.8, `tricky, young: trying grows a leaf: ${leaves} of ${GAMES}, and ${endless}`)
    // Trying grows leaves for one who tries nothing in particular too: with the same lamp, looking still wins far more.
    if (v.id !== "tangle") for (const mood of ["gentle", "kind"] as const) {
      const blind: number = leansWins(v.id, mood, "blind", "leaves", GAMES)
      const thinking: number = leansWins(v.id, mood, "thinking", "leaves", GAMES)
      assert.ok(thinking > blind, `${mood}: ${blind} of ${GAMES} with no thought, and ${thinking} with some`)
    }
  })
