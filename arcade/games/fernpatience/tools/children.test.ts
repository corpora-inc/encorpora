// Thinking pays, and the hint does not play: whoever takes all the help there
// is and thinks of nothing wins far less than a child who looks at the cards.

import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, thinkingPays } from "../../../parts/children/index.ts"
import { VARIANTS } from "../src/core/variants.ts"
import { childrenAt } from "./children-sim.ts"

for (const v of VARIANTS)
  test(`${v.name}, gentle: a child who thinks wins, one who only taps or only follows the hint seldom does`, () => {
    // In Fern Path a hand that only taps wins half of the gentle deals, and in Windfall chance opens much: more games, to see the gap.
    const table = childrenAt(v.id, "gentle", v.id === "classic" ? 100 : v.id === "windfall" ? 50 : 25)
    thinkingPays(table, { by: 0.2, measure: "wins" })
    hintDoesNotPlay(table, { below: 0.15, measure: "wins" })
    if (v.id === "classic") firstIsKind(table, { least: 0.6, measure: "wins" })
  })

test("Fern Path, gentle, in three hundred taps, more than a sitting: thinking wins nine in ten, and a hand that only taps next to none", () => {
  // Left to tap on for a thousand, chance alone opens half of these kindest deals. No child wins one that way in a visit.
  const table = childrenAt("classic", "gentle", 100, 300)
  thinkingPays(table, { by: 0.6, measure: "wins" })
  hintDoesNotPlay(table, { below: 0.3, measure: "wins" })
  firstIsKind(table, { least: 0.8, measure: "wins" })
})
