import assert from "node:assert/strict"
import { test } from "node:test"

import { careerProblems, careerReport, longestGap } from "./career.ts"

test("a career says what is new by each mark, once each, and the longest wait", () => {
  const report = careerReport({
    game: "g",
    session: "three rounds",
    sessions: 20,
    news: [{ session: 7, what: "night" }, { session: 1, what: "red hat" }, { session: 1, what: "rain" }, { session: 9, what: "rain" }],
  })
  assert.deepEqual(report.news, { "1": ["red hat", "rain"], "7": ["night"] })
  assert.deepEqual(report.marks, [
    { session: 1, total: 2, since: ["red hat", "rain"] },
    { session: 5, total: 2, since: [] },
    { session: 10, total: 3, since: ["night"] },
    { session: 20, total: 3, since: [] },
  ])
  assert.deepEqual(report.longestGap, { sessions: 13, after: 7 })
  assert.throws(() => careerReport({ game: "g", session: "s", sessions: 5, news: [{ session: 6, what: "x" }] }), /session 6 is not one of 1 to 5/)
})

test("a wait is counted only up to the session asked about", () => {
  assert.deepEqual(longestGap({ "1": ["a"], "45": ["b"] }, 50), { sessions: 43, after: 1 })
  assert.deepEqual(longestGap({ "1": ["a"] }, 5), { sessions: 4, after: 1 })
  assert.deepEqual(longestGap({}, 5), { sessions: 5, after: 0 })
})

test("another shape is refused with what is wrong", () => {
  const good = careerReport({ game: "g", session: "s", sessions: 100, news: [{ session: 1, what: "a" }] })
  assert.deepEqual(careerProblems(JSON.parse(JSON.stringify(good)), "g"), [])
  assert.match(careerProblems({ sessions: 3 }, "g").join(), /not a career report/)
  assert.deepEqual(careerProblems({ ...good, game: "h", sessions: 40, news: { x: 1 } }, "g"), [
    "it is for h, not g",
    "it is shorter than 100 sessions",
    "its news is not lists of names by session",
  ])
})
