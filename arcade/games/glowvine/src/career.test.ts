// Something new keeps coming: a simulated child plays a hundred sessions, five
// minutes a day, with no points and no problems (tools/career.ts).

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { SPECIALS } from "./sim/tonight.ts"
import { careerProblems, longestGap } from "../../../kit/src/career.ts"
import { career, table } from "../tools/career.ts"

for (const child of ["steady", "learner", "young"] as const) {
  test(`${child}: never ten sessions without something new before the fiftieth, and new things past it`, () => {
    const report = career(child)
    assert.deepEqual(careerProblems(report, "glowvine"), [])
    const gap = longestGap(report.news, 50)
    assert.ok(gap.sessions < 10, `${gap.sessions} sessions with nothing new after ${gap.after}`)
    for (let session = 1; session <= 10; session++) assert.ok((report.news[String(session)]?.length ?? 0) > 0, `session ${session} brings something`)
    // And not only things on a shelf: gardens with a rule of their own, past the last level.
    const gardens = Object.entries(report.news).flatMap(([session, what]) => what.filter((w) => w.startsWith("a garden: ")).map(() => Number(session)))
    assert.equal(gardens.length, SPECIALS.length)
    assert.ok(gardens.filter((s) => s > 20).length >= 3, gardens.join())
    const empty = Array.from({ length: 50 }, (_, i) => String(i + 1)).filter((s) => !report.news[s])
    assert.ok(empty.length <= 7, `${empty.length} of fifty sessions bring nothing new`)
    const late = Object.keys(report.news).filter((s) => Number(s) > 50).length
    assert.ok(late >= 4, `${late} sessions past the fiftieth bring something`)
    if (child === "learner") assert.ok(readFileSync(new URL("../README.md", import.meta.url), "utf8").includes(table(report)), "the README's table is this one: node tools/career.ts --table")
  })
}
