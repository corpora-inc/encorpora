import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { Fresh } from "../../../../parts/rng/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { Child, CHILDREN, playRun } from "../core/child.ts"
import { Run } from "../core/run.ts"
import { nextGarden } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { allTitles, BESTS, goalOf, HOT_BESTS, LINES, MILD_BESTS, THANKS, TITLES, titleOf } from "./lines.ts"
import { type Done, Seam } from "./seam.ts"

const done = (more: Partial<Done>): Done => ({ garden: 0, long: 9, eaten: 6, met: [], best: false, by: "tide", hot: false, bumps: 1, parts: 0, ever: true, ...more })

test("every title is true of the run it is said of", () => {
  for (let i = 0; i < 40; i++) assert.ok(BESTS.includes(titleOf(done({ best: true, long: 40 }), new Fresh(4))))
  const fresh = new Fresh(4)
  for (let i = 0; i < 200; i++) {
    const d = done({ long: 3 + (i % 70), eaten: i % 30, by: i % 5 === 0 ? "bump" : "tide", met: [[], [0, 1], [0, 1, 2]][i % 3] as number[], bumps: i % 5 })
    const said = titleOf(d, fresh)
    const line = LINES.find((l) => l.text === said)
    assert.ok(line?.when(d))
  }
})

test("a best with peppers never says it is the longest of all when a longer one without them stands, nor the other way round", async () => {
  const { arcade } = fakeArcade({ skus: WARDROBE.skus })
  const seam = new Seam(arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const end = (hot: boolean, longest: number) => {
    seam.save.runs = 60
    seam.save.heat = hot ? "hot" : "mild"
    seam.beginRound()
    seam.begin()
    const run = new Run(seam.specFor(0, 1))
    seam.markBest(run)
    run.longest = longest
    return seam.finish(run)
  }
  end(false, 60)
  end(true, 8)
  const hot = end(true, 12)
  assert.deepEqual([hot.best, hot.ever], [true, false])
  for (let i = 0; i < 40; i++) assert.ok(HOT_BESTS.includes(titleOf(hot, new Fresh(4))))
  const all = end(true, 70)
  assert.ok(BESTS.includes(titleOf(all, new Fresh(4))))
  const mild = end(false, 65)
  assert.deepEqual([mild.best, mild.ever], [true, false])
  assert.ok(MILD_BESTS.includes(titleOf(mild, new Fresh(4))))
})

test("a wish granted for a part of the shape: no title says it was drawn", () => {
  const fresh = new Fresh(4)
  for (let i = 0; i < 200; i++) assert.doesNotMatch(titleOf(done({ met: [0], parts: 1 }), fresh), /hat/)
})

test("every title is short enough for a small card", () => {
  for (const t of allTitles()) assert.ok(t.length <= 28, t)
})

test("one guest who wished three times is one guest", () => {
  const fresh = new Fresh(4)
  const said = new Set(Array.from({ length: 200 }, () => titleOf(done({ met: [0, 0, 0] }), fresh)))
  const thanks = THANKS.map((t) => t("Stilt", "little hat"))
  assert.ok(thanks.every((t) => said.has(t)), "every one of a dozen is said in time")
  for (const t of said) assert.ok(thanks.includes(t) || LINES.some((l) => l.text === t && l.when(done({ met: [0, 0, 0] }))), t)
  assert.ok(!said.has("Two guests are happy") && THANKS.length >= 12 && BESTS.length >= 8)
})

test("a dozen and more, never one twice running, however short the run", () => {
  assert.ok(LINES.length >= 12)
  const fresh = new Fresh(4)
  let last = ""
  for (let i = 0; i < 60; i++) {
    const now = titleOf(done({}), fresh)
    assert.notEqual(now, last)
    last = now
  }
})

test("over a hundred and fifty simulated runs no title comes twice running, and none is a fifth of them", async () => {
  for (const who of ["careless", "middling", "careful"] as const) {
    const { arcade } = fakeArcade({ skus: WARDROBE.skus })
    const seam = new Seam(arcade, { wait: () => Promise.resolve() })
    await seam.load()
    const fresh = new Fresh(TITLES)
    const count = new Map<string, number>()
    let last = ""
    for (let i = 0; i < 150; i++) {
      seam.beginRound()
      seam.begin()
      const run = playRun(seam.specFor(nextGarden(seam.save), i), new Child(CHILDREN[who], i))
      seam.markBest(run)
      const now = titleOf(seam.finish(run), fresh)
      assert.notEqual(now, last)
      last = now
      count.set(now, (count.get(now) ?? 0) + 1)
    }
    assert.ok(Math.max(...count.values()) <= 30, `${who}: ${JSON.stringify([...count])}`)
    assert.ok(count.size >= 12, `${who}: ${count.size} titles`)
  }
})

test("a goal is short enough for a small card, and never looks reached before it is", () => {
  assert.equal(goalOf(3, 40), "3/40")
  assert.equal(goalOf(999, 1400), "999/1.4k")
  assert.equal(goalOf(12_999, 13_000), "12k/13k")
  for (const { earn } of WARDROBE.items) {
    if (!earn) continue
    const [need] = Object.values(earn) as [number]
    const said = goalOf(need - 1, need)
    assert.ok(said.length <= 9, said)
    const [have, all] = said.split("/")
    assert.notEqual(have, all, said)
  }
})

test("no line on any screen names an amount of time or points", () => {
  for (const file of readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))) {
    const text = readFileSync(new URL(file, import.meta.url), "utf8")
    for (const [, said = ""] of text.matchAll(/text: "([^"]*)"/g)) assert.doesNotMatch(said, /\d|minute|second|point|hurry|quick/i, `${file}: ${said}`)
  }
})
