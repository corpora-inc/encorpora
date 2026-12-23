// The same on tricky deals, where fewer win.

import { test } from "node:test"

import { hintDoesNotPlay, thinkingPays } from "../../../parts/children/index.ts"
import { VARIANTS } from "../src/core/variants.ts"
import { childrenAt } from "./children-sim.ts"

for (const v of VARIANTS)
  test(`${v.name}, tricky: following the hint alone does worse than thinking`, () => {
    const table = childrenAt(v.id, "kind", 40)
    thinkingPays(table, { by: 0.16, measure: v.id === "burrows" || v.id === "tangle" ? "progress" : "wins" })
    hintDoesNotPlay(table, { below: 0.05, measure: "wins" })
  })
