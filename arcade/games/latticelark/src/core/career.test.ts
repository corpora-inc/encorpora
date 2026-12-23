import assert from "node:assert/strict"
import { test } from "node:test"

import { careerProblems, careerReport, longestGap } from "../../../../kit/src/career.ts"
import { ITEMS } from "../catalog.ts"
import { career, CHILDREN, nextOnly } from "./career.ts"

for (const child of CHILDREN) {
  test(`a hundred sessions, aged ${child.name}: something new in each of the first ten, and never ten without`, () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { log } = career(child, 100, seed)
      const at = `${child.name}, seed ${seed}`
      const report = careerReport({ game: "latticelark", session: "a sitting", sessions: 100, news: log.flatMap((s) => s.news.map((what) => ({ session: s.n, what }))) })
      assert.deepEqual(careerProblems(report, "latticelark"), [])
      for (let s = 1; s <= 10; s++) assert.ok((report.news[String(s)]?.length ?? 0) > 0, `${at}: nothing new at session ${s}`)
      assert.ok(longestGap(report.news, 50).sessions <= 5, `${at}: ${JSON.stringify(longestGap(report.news, 50))}, to the fiftieth`)
      assert.ok(longestGap(report.news, 100).sessions <= 8, `${at}: ${JSON.stringify(longestGap(report.news, 100))}, to the hundredth`)
      const items = (from: number, to: number) => log.slice(from - 1, to).reduce((n, s) => n + s.items.length, 0)
      assert.ok(items(1, 1) <= 4, `${at}: not all at once: ${items(1, 1)}`)
      assert.ok(items(51, 100) >= 2, `${at}: still coming after session 50: ${items(51, 100)}`)
      assert.ok(items(1, 30) < ITEMS.filter((i) => i.earn).length, `${at}: the shelves are not full by session 30`)
    }
  })
}

test("a child who only taps Play and Next is led through patterns, strengths and sizes, with something new all the way", () => {
  for (const rate of [2, 3]) {
    for (let seed = 1; seed <= 6; seed++) {
      const { news, kinds } = nextOnly(100, rate, seed, 0.7)
      const at = `${rate} a sitting, seed ${seed}`
      assert.ok(kinds.size >= 12, `${at}: ${kinds.size} kinds met`)
      for (const p of ["plain", "cross", "patch"]) assert.ok([...kinds].some((k) => k.includes(p)), `${at}: ${p}`)
      for (const size of ["4", "6", "9"]) assert.ok([...kinds].some((k) => k.startsWith(size)), `${at}: ${size}`)
      let dry = 0
      for (const [i, n] of news.entries()) {
        dry = n.length > 0 ? 0 : dry + 1
        assert.ok(i >= 10 || dry === 0, `${at}: nothing at session ${i + 1}`)
        assert.ok(dry <= (i < 50 ? 5 : 8), `${at}: ${dry} sessions with nothing new, to ${i + 1}`)
      }
    }
  }
})
