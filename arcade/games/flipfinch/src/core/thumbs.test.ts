import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, thinkingPays } from "../../../../parts/children/index.ts"
import { EASE_MOST } from "../../../../parts/turns/index.ts"
import { thumbs } from "./thumbs.ts"
import { TOUR } from "./tour.ts"

test("the first match is kind, and even there thinking brings more than any thumb", () => {
  const first = thumbs("pud", "sill", 100)
  firstIsKind(first, { least: 0.75, measure: "wins" })
  thinkingPays(first, { by: 0.5, measure: "rewards" })
  thinkingPays(first, { by: 0.15, measure: "wins" })
  // In five landings one good place goes far: so far, and no further. Whoever thinks of nothing and takes the hint wins no
  // more often than a careless child alone, and brings home less than one who only taps, for the hint costs an egg.
  const row = (child: string) => first.rows.find((r) => r.child === child) as (typeof first.rows)[number]
  assert.ok(row("hint-taker").wins <= row("careless").wins, "the hint plays the match")
  assert.ok(row("hint-taker").rewards < row("tapper").rewards, "the hint pays")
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
test("against Pud, the gentlest, at every stop of the tour: taking the first place that is lit wins plainly less than looking half the time", () => {
  for (const { rival, garden } of TOUR.filter((x) => x.rival === "pud" && x.garden !== "great")) {
    const t = thumbs(rival, garden, 100)
    thinkingPays(t, { by: 0.15, measure: "wins" })
    const [first, careless] = ["key-holder", "careless"].map((c) => t.rows.find((r) => r.child === c)?.wins ?? 0) as [number, number]
    assert.ok(careless >= first + 0.1, `${garden}: ${first} and ${careless}`)
  }
})
