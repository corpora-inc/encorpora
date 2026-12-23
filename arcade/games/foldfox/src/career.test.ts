// Three simulated children play a session a day, with no points and no
// problems, through the game's real save and rules: the curve, and what is new.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerReport } from "../../../kit/src/career.ts"
import { type Career, career, RUNS_A_SESSION } from "./career.ts"
import { type Care, CHILDREN } from "./sim/child.ts"

const played = new Map<Care, Promise<Career>>()
const life = (care: Care) => {
  const known = played.get(care) ?? career(care, 60)
  played.set(care, known)
  return known
}
const middle = (list: readonly number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0

for (const [name, care] of Object.entries(CHILDREN)) {
  test(`${name}: something new in each of the first ten sessions or nearly, and never ten without`, async () => {
    const { news } = await life(care)
    const report = careerReport({ game: "foldfox", session: "x", sessions: 60, news })
    const early = Array.from({ length: 10 }, (_, i) => i + 1).filter((s) => (report.news[String(s)]?.length ?? 0) > 0)
    assert.ok(early.length >= 8, `new in sessions ${early.join(" ")}`)
    const upTo50 = careerReport({ game: "foldfox", session: "x", sessions: 60, news: [...news, { session: 50, what: "end" }] })
    assert.ok(upTo50.longestGap.sessions < 10 || upTo50.longestGap.after >= 50, JSON.stringify(upTo50.longestGap))
  })
}

test("a young child runs into the second land in the first session, and into every one of the first five in ten", async () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { runs } = await career(CHILDREN.young, 1, seed)
    assert.ok(runs.some((r) => r.gates > 0), `seed ${seed}: ${runs.map((r) => r.metres).join(", ")} m`)
  }
  const { runs } = await life(CHILDREN.young)
  const lands = new Set(runs.filter((r) => r.session <= 10).map((r) => r.land))
  for (const land of [0, 1, 2, 3, 4]) assert.ok(lands.has(land), `land ${land}`)
})

test("the curve: more care runs further, and the careful still crash at the fiftieth session", async () => {
  const at = async (care: Care) => (await life(care)).runs
  const typical = async (care: Care) => middle((await at(care)).map((r) => r.metres))
  const [young, middling, careful] = [await typical(CHILDREN.young), await typical(CHILDREN.middling), await typical(CHILDREN.careful)]
  assert.ok(young >= 230 && young < middling && middling * 1.5 < careful, `${young}, ${middling}, ${careful} m`)
  const late = (await at(CHILDREN.careful)).filter((r) => r.session >= 50)
  assert.ok(late.every((r) => r.seconds < 600), "every run ends")
  assert.ok(middle(late.map((r) => r.seconds)) < 150)
})

test("missions stay in reach: every child finishes some in every ten sessions", async () => {
  for (const [name, care] of Object.entries(CHILDREN)) {
    const { runs } = await life(care)
    for (let from = 1; from <= 51; from += 10) {
      const n = runs.filter((r) => r.session >= from && r.session < from + 10).reduce((sum, r) => sum + r.missions, 0)
      assert.ok(n >= 5, `${name}, sessions ${from} on: ${n} missions in ${RUNS_A_SESSION * 10} runs`)
    }
  }
})
