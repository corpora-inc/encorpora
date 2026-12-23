import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, thinkingPays } from "../../../../parts/children/index.ts"
import { EASE_MOST } from "../../../../parts/turns/index.ts"
import { thumbs } from "./thumbs.ts"

test("the first match is kind, and even there thinking brings more than any thumb", () => {
  const first = thumbs("pud", "sill", 100)
  firstIsKind(first, { least: 0.75, measure: "wins" })
  thinkingPays(first, { by: 0.5, measure: "rewards" })
  thinkingPays(first, { by: 0.15, measure: "wins" })
  // In five landings one good place goes far. It is not all of the match, and it costs the egg for no help.
  hintDoesNotPlay(first, { below: 0.05, measure: "wins" })
  hintDoesNotPlay(first, { below: 1, measure: "rewards" })
})
test("a thumb that taps, holds a key or sweeps, and one that takes every hint, stay well below a child who thinks", () => {
  for (const [rival, garden] of [["crumb", "court"], ["wicket", "court"], ["rosehip", "court"]] as const) {
    const t = thumbs(rival, garden, 30)
    thinkingPays(t, { by: 0.3, measure: "wins" })
    hintDoesNotPlay(t, { below: 0.3, measure: "wins" })
  }
})
test("nor does a bird eased as far as it goes play for the thumb", () => {
  for (const rival of ["bossun", "tansy", "soot"] as const) {
    const t = thumbs(rival, "court", 30, EASE_MOST)
    thinkingPays(t, { by: 0.3, measure: "wins" })
    hintDoesNotPlay(t, { below: 0.3, measure: "wins" })
    assert.ok((t.rows.find((r) => r.child === "careless")?.wins ?? 0) >= 0.4, `${rival} is no wall`)
  }
})
