// The career, held: no ten sessions in a row with nothing new before the
// fiftieth, and something new in every one of the first ten. Half the length
// of the README's sessions, so what comes by play alone comes slower here.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerReport } from "../../../kit/src/career.ts"
import { SAVE_MAX_BYTES } from "../../../kit/src/contract.ts"
import { career } from "./career-sim.ts"

test("a middling child finds something new all the way to the fiftieth session", async () => {
  const result = await career("middling", 2, 50, 5)
  const report = careerReport({ game: "dragonjar", session: "five minutes", sessions: 50, news: result.news })
  assert.ok(report.longestGap.sessions < 10, `${report.longestGap.sessions} sessions with nothing new after session ${report.longestGap.after}`)
  for (let session = 1; session <= 10; session++) assert.ok((report.news[String(session)]?.length ?? 0) > 0, `session ${session} brings nothing new`)
  assert.ok(result.bytes < SAVE_MAX_BYTES / 2, `the save is ${result.bytes} bytes`)
})
