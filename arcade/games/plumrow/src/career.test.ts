// What a child finds new, and when, and how strong each animal is. The
// sessions are simulated in tools/sessions.ts.

import assert from "node:assert/strict"
import { test } from "node:test"

import { career, type Stage } from "../tools/sessions.ts"
import { ANIMALS } from "./core/animals.ts"
import { Position } from "./core/board.ts"
import { JARS } from "./core/jars.ts"
import measured from "./core/measured.json" with { type: "json" }
import { playOut } from "./core/players.ts"
import { PACK } from "./core/puzzles.ts"
import { rulesFor } from "./core/twists.ts"
import { ALL_BLOSSOMS, ALL_RIBBONS } from "./save.ts"
import { ITEMS } from "./wardrobe.ts"

test("the first sessions bring new things, for every kind of child", () => {
  for (const child of ["careless", "middle", "careful"] as const) {
    for (let seed = 1; seed <= 5; seed++) {
      const { news } = career(child, 5, seed)
      assert.ok((news[0] as number) >= 1, `${child} ${seed}: the first session`)
      // Puzzles solved are not counted here. A careless child is still with the first animals.
      assert.ok(news.reduce((a, b) => a + b, 0) >= (child === "careless" ? 4 : 7), `${child} ${seed}: ${news}`)
    }
  }
})

test("a middle child still finds new things past session fifty, and the hundredth is not the end", () => {
  const stages = [1, 5, 10, 20, 50, 100]
  const runs = [1, 2, 3, 4, 5].map((seed) => career("middle", 100, seed))
  const mean = (s: number, key: keyof Stage) => runs.reduce((n, r) => n + (r.at.get(s) as Stage)[key], 0) / runs.length
  for (const s of stages) console.log(`session ${String(s).padStart(3)}: ${(["beaten", "blossoms", "jars", "looks", "ribbons", "golds", "lids", "puzzles", "run"] as const).map((k) => `${k} ${mean(s, k).toFixed(1)}`).join(", ")}`)
  for (const key of ["blossoms", "jars", "looks", "puzzles"] as const) for (let i = 1; i < stages.length; i++) assert.ok(mean(stages[i] as number, key) >= mean(stages[i - 1] as number, key))
  assert.ok(mean(100, "looks") > mean(20, "looks"), "looks are still being earned late")
  assert.ok(mean(100, "ribbons") > mean(50, "ribbons"), "and ribbons")
  for (const r of runs) {
    const end = r.at.get(100) as Stage
    assert.ok(end.blossoms < ALL_BLOSSOMS || end.ribbons < ALL_RIBBONS || end.jars < JARS.length || end.puzzles < PACK.length || end.looks < ITEMS.length, "something is still to be had")
    assert.ok(r.news.slice(50).filter((n) => n > 0).length >= 12, `new things in ${r.news.slice(50).filter((n) => n > 0).length} of the last fifty sessions`)
  }
})

test("the ladder: each animal beats the one below, the first loses often to a careless child, the last hardly ever loses", () => {
  assert.ok(measured.games >= 200)
  assert.deepEqual(measured.steps.map((s) => s.up), ANIMALS.slice(1).map((a) => a.id), "measured since the last change to who there is")
  for (const s of measured.steps) assert.ok(s.win >= s.loss * 1.5 && s.win > 50, `${s.up} over ${s.down}: ${s.win} to ${s.loss}`)
  const { careless, middle, careful } = measured.children
  assert.ok((careless[0] as number) >= 65)
  assert.ok((careful[8] as number) <= 10)
  for (const list of [careless, middle, careful]) for (let i = 1; i < list.length; i++) assert.ok((list[i] as number) <= (list[i - 1] as number) + 6, `${list}`)
})

test("and it still plays so: a short ladder now", () => {
  for (const [up, down] of [[2, 0], [4, 2], [5, 3], [6, 4]] as const) {
    let won = 0
    for (let g = 0; g < 40; g++) {
      const p = new Position(rulesFor("classic", g))
      const a = ANIMALS[up] as (typeof ANIMALS)[number]
      const b = ANIMALS[down] as (typeof ANIMALS)[number]
      const first = g % 2 === 0
      const r = first ? playOut(p, a, b, g) : playOut(p, b, a, g)
      if (r !== 2 && (r === 0) === first) won += 1
    }
    assert.ok(won >= 22, `${ANIMALS[up]?.name} beat ${ANIMALS[down]?.name} ${won} of 40`)
  }
})

test("no ten sessions in a row with nothing new before the fiftieth, for any child", () => {
  for (const child of ["careless", "middle", "careful"] as const) {
    for (let seed = 1; seed <= 10; seed++) {
      let gap = 0
      let most = 0
      for (const n of career(child, 50, seed).news) {
        gap = n > 0 ? 0 : gap + 1
        most = Math.max(most, gap)
      }
      assert.ok(most < 10, `${child} ${seed}: ${most} sessions`)
    }
  }
})

test("a game that takes five is no longer than the plain game's longest", () => {
  for (let seed = 0; seed < 40; seed++) for (const twist of ["wide", "mix"] as const) {
    const { w, h, n } = rulesFor(twist, seed)
    if (n === 5) assert.ok(w * h <= 45, `${w} by ${h}`)
  }
})
