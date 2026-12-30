// Looking at the road pays, and nothing else does: not one key held, nor
// swiping without looking, nor waiting. With all the help there is as well.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, thinkingPays } from "../../../parts/children/index.ts"
import { players } from "./players.ts"

for (const ease of [0, 1]) {
  const table = players(60, ease)
  test(`${table.name}: thinking beats the best of the mindless, in metres and in stars`, () => {
    thinkingPays(table, { by: 0.4, measure: "progress" })
    thinkingPays(table, { by: 30, measure: "rewards" })
    for (const row of table.rows) if (row.mindless) assert.ok(row.progress < 0.12, `${row.child} gets ${(row.progress * 1500).toFixed(0)} m`)
  })
  test(`${table.name}: a child who looks only half the time still gets somewhere`, () => {
    firstIsKind(table, { least: 0.1, measure: "progress" })
  })
}
