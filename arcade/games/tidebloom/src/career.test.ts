// Something new keeps coming to a child who only taps Play: three simulated
// children, a hundred visits each, no points and no problems, the save stored
// and loaded between visits.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { type Child, simulateChild, type Visited } from "./career.ts"

/** The most visits in a row with nothing new before the fiftieth. */
const MOST = { careless: 5, middle: 5, careful: 5 } as const

/** Play comes to both of the other ways to play within the first visits, and no visit is only a run. */
const met = (went: readonly (readonly string[])[], by = 5) => {
  const first = (what: string) => went.findIndex((v) => v.includes(what)) + 1
  assert.ok(first("daily") > 0 && first("daily") <= by, `the day's pool first at visit ${first("daily")}`)
  assert.ok(first("endless") > 0 && first("endless") <= by, `endless first at visit ${first("endless")}`)
  for (const [i, visit] of went.entries()) assert.ok(visit[0]?.startsWith("level"), `visit ${i + 1} began with ${visit[0]}`)
}

for (const child of ["careless", "middle", "careful"] as const) {
  test(`a ${child} child who only taps Play finds something new in each of the first ten visits, and keeps finding it`, async () => {
    const { career, went } = await simulateChild(child, 100)
    assert.deepEqual(careerFaults(career), [])
    let last = 0
    for (const s of career.sessions.slice(0, 50)) {
      if (s.new.length > 0) last = s.n
      assert.ok(s.n - last <= MOST[child], `nothing new from visit ${last + 1} to ${s.n}`)
    }
    assert.ok(career.sessions.slice(50).some((s) => s.new.length > 0), "and still something between the fiftieth and the hundredth")

    met(went)
  })
}

/**
 * The game before Play was a tour never left the levels: pools won by the tenth
 * visit and the sixtieth, measured then with the same children and the same
 * luck (41 to 48, on average).
 */
const BEFORE: Record<Child, readonly [number, number]> = { careful: [30, 80], middle: [25.5, 80], careless: [18.63, 79.25], young: [10.75, 40.13] }

for (const child of ["careful", "middle", "careless", "young"] as const) {
  test(`a turn elsewhere costs a ${child} child no more than a tenth of the pools`, async () => {
    // The careful one has no luck in it.
    const lucks = child === "careful" ? [41] : [41, 42, 43, 44, 45, 46, 47, 48]
    const all: Visited[] = []
    for (const luck of lucks) all.push(await simulateChild(child, 60, luck))
    const mean = (visit: number) => all.reduce((n, v) => n + (v.pools[visit - 1] as number), 0) / all.length
    const [ten, sixty] = [mean(10), mean(60)]
    console.log(`${child}: ${ten.toFixed(1)} pools by visit 10, ${sixty.toFixed(1)} by visit 60; before, ${BEFORE[child].join(" and ")}`)
    assert.ok(ten >= BEFORE[child][0] * 0.9, `${ten} by visit 10`)
    assert.ok(sixty >= BEFORE[child][1] * 0.9, `${sixty} by visit 60`)
    for (const v of all) met(v.went, 60)
  })
}

for (const child of ["young", "careless", "middle", "careful"] as const) {
  test(`each of the first ten visits brings a ${child} child something new, whatever the luck`, async () => {
    for (const luck of child === "careful" ? [41] : Array.from({ length: 12 }, (_, i) => 201 + i)) {
      const { career, went } = await simulateChild(child, 10, luck)
      for (const s of career.sessions) assert.ok(s.new.length > 0, `luck ${luck}, visit ${s.n}: only ${went[s.n - 1]?.join(", ")}`)
    }
  })
}
