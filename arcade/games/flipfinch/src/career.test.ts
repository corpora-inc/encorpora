import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { live } from "./game/career.ts"

test("something new in each of the first ten visits, and never ten in a row without, for each kind of child who only taps Play", async () => {
  for (const [child, visits] of [["careless", 30], ["middle", 50], ["careful", 30]] as const) {
    const career = await live(child, visits)
    assert.deepEqual(careerFaults(career), [], child)
    assert.ok((career.sessions[0]?.totals["won"] ?? 0) > 0, `${child} wins on the first day`)
  }
})

test("choosing gets plainly further than tapping whatever is lit", async () => {
  const stops = async (child: "mindless" | "careless") => {
    const all = await Promise.all([1, 2].map((salt) => live(child, 40, salt)))
    return all.reduce((n, c) => n + (c.sessions.at(-1)?.totals["stop"] ?? 0), 0) / all.length
  }
  const [none, some] = [await stops("mindless"), await stops("careless")]
  assert.ok(none < some * 0.75, `${none} against ${some}`)
})
test("over a career, taking every hint and thinking of nothing gets less far than a careless child alone, with fewer eggs", async () => {
  const far = async (child: "mindless" | "careless", asks: boolean) => {
    const all = await Promise.all([1, 2].map((salt) => live(child, 40, salt, asks)))
    const sum = (what: string) => all.reduce((n, c) => n + (c.sessions.at(-1)?.totals[what] ?? 0), 0)
    return { stops: sum("stop"), eggs: sum("egg") }
  }
  const [helped, alone] = [await far("mindless", true), await far("careless", false)]
  assert.ok(helped.stops < alone.stops * 0.9, `${helped.stops} stops against ${alone.stops}`)
  assert.ok(helped.eggs < alone.eggs * 0.7, `${helped.eggs} eggs against ${alone.eggs}`)
})
