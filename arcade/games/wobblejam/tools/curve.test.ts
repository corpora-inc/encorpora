// The curve over a career, with the quiet difficulty at work: whoever plays
// the bonk does better than whoever only walks to jellies or mashes, and the
// more skilled the better. The full table: node tools/players.ts table.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, type Table, thinkingPays } from "../../../parts/children/index.ts"
import { curve } from "./players.ts"

const share = (t: Table, child: string) => t.rows.find((r) => r.child === child)?.wins ?? Number.NaN

/** The hands with no thought in them that come nearest; the rest win hardly a round in twenty (README, "Who wins"). */
const HANDS = ["random stick, mashes", "nearest jelly, never bonks", "nearest jelly, mashes", "careless", "careful"]
const table = curve({ careers: 4, rounds: 40, from: 5, only: HANDS })

test("thinking pays: the skilled child wins clearly more than any hand with no thought in it, and the clumsy one more too", () => {
  thinkingPays(table, { by: 0.1, measure: "wins" })
})

test("never bonking wins at least ten in a hundred fewer rounds than the clumsy child does", () => {
  assert.ok(share(table, "careless") - share(table, "nearest jelly, never bonks") >= 0.1, JSON.stringify(table.rows.map((r) => [r.child, r.wins])))
})

test("the first rounds are kind: a clumsy child wins half of them", () => {
  firstIsKind(curve({ careers: 8, rounds: 4, from: 1, only: ["careless"] }), { least: 0.5, measure: "wins" })
})
