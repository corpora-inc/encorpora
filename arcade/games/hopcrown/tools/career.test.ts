import assert from "node:assert/strict"
import { test } from "node:test"

import { CAREER_BEFORE, CAREER_GAP, careerReport, longestGap } from "../../../kit/src/career.ts"
import { careerFaults } from "../../../parts/career/index.ts"
import { KINDS } from "../src/core/kinds.ts"
import { TRIES } from "../src/tour.ts"
import { ITEMS } from "../src/wardrobe.ts"
import { career, onlyPlay } from "./career-sim.ts"

// New here is a rival, a pond with its own rule, or a look. A flower or a bend more is not.
for (const child of ["careless", "eager", "thinking"] as const) {
  test(`a ${child} child never goes ten sessions without something new before the fiftieth`, () => {
    for (const seed of child === "careless" ? [1, 2, 3] : [1]) {
      const { news, save } = career(child, seed, CAREER_BEFORE)
      const report = careerReport({ game: "hopcrown", session: "three games", sessions: CAREER_BEFORE, news })
      const gap = longestGap(report.news, CAREER_BEFORE)
      assert.ok(gap.sessions < CAREER_GAP, `seed ${seed}: ${gap.sessions} after ${gap.after}`)
      assert.ok((report.news["1"] ?? []).length > 0, "something in the very first")
      assert.ok(save.wins > 0)
    }
  })
}

test("a child who never sees that a pond is turned, and only taps Play, wins the first game there", async () => {
  for (const child of ["careless", "eager"] as const) {
    let won = 0
    for (const seed of [1, 2, 3, 4]) {
      const { tapped } = await onlyPlay(child, seed, 25, 2, () => {}, true)
      const first = tapped.find((t) => t.kind === "topsy")
      assert.ok(first, `${child}, seed ${seed}: led there`)
      if (first.won) won += 1
    }
    assert.ok(won >= 3, `${child}: ${won} of 4`)
  }
})

test("at a hundred sessions even a careless child is still finding things, and not all of them", () => {
  const { news } = career("careless", 1, 100)
  assert.ok(news.filter((n) => n.session > 50).length >= 6)
  assert.ok(news.filter((n) => n.what.endsWith("a look")).length < ITEMS.length - 3)
})

// A child who touches nothing but the big button: no river, no puzzle, no menu. The save is stored and loaded between sessions.
for (const child of ["careless", "eager", "thinking"] as const) {
  test(`a ${child} child who taps only Play is led somewhere new, and never kept with one rival`, async () => {
    for (const seed of child === "thinking" ? [1] : [1, 2, 3]) {
      const { visits, tapped, opened, save } = await onlyPlay(child, seed, CAREER_BEFORE)
      const at = `${child}, seed ${seed}`
      assert.deepEqual(careerFaults(visits), [], at)
      // Each pond that opens is played on within three sessions.
      assert.ok(opened.size >= KINDS.length - 1, `${at}: ${opened.size} ponds`)
      for (const [kind, session] of opened) {
        if (session > CAREER_BEFORE - 3) continue
        const first = tapped.find((t) => t.kind === kind)
        assert.ok(first && first.session - session <= 3, `${at}: ${kind} opened in ${session}, played in ${first?.session}`)
      }
      // Nobody three times running without a win.
      let run = 0
      for (const [i, t] of tapped.entries()) {
        run = t.won ? 0 : t.bot === tapped[i - 1]?.bot ? run + 1 : 1
        assert.ok(run <= TRIES || t.bot === "dabble", `${at}: ${t.bot} ${run} times, session ${t.session}`)
      }
      // Won often enough: three games in ten even by one who moves anywhere.
      assert.ok(save.wins >= save.games * 0.3, `${at}: ${save.wins} of ${save.games}`)
      // And nobody waits past five games for a win.
      let dry = 0
      for (const t of tapped) {
        dry = t.won ? 0 : dry + 1
        assert.ok(dry <= 5, `${at}: ${dry} games without a win, session ${t.session}`)
      }
      // And the turtle, who used to hold a child for sixty sessions, is beaten in the first thirty.
      const turtle = tapped.find((t) => t.bot === "mossback" && t.won)
      assert.ok(turtle && turtle.session <= 35, `${at}: Mossback beaten in ${turtle?.session}`)
    }
  })
}
