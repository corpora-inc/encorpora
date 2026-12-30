// The game itself, on a page with no browser: what a quick child, a held key
// and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"

type Hook = { win: () => void }

function open(load?: Promise<LoadResult>) {
  const page = fakePage()
  // Drawing goes nowhere.
  const g: unknown = new Proxy(() => {}, { get: () => () => ({ width: 10 }), set: () => true })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade()
  if (load) fake.arcade.saves.load = () => load
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  return { ...fake, page, settle, title: () => page.one(".hud-title")?.textContent, hook: () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest }
}

test("Play tapped before the save has come starts the child's own level, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, title, stored } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  const save = { ...SAVE.empty(), stars: SAVE.empty().stars.map((_, i) => (i < 4 ? 3 : 0)), lamp: "moon", gifts: ["lamp:moon"] }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(title(), "Level 5")
  assert.ok(!stored<SaveData>() || stored<SaveData>()?.lamp === "moon")
})

test("the last lamp pressed and time up a moment later: the stars are kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8]) {
    const { page, of, settle, stored, emit, frames, hook } = open()
    await settle()
    page.one(".play")?.click()
    hook().win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.stars[0], 3, `${wait} s`)
    assert.equal(stored<SaveData>()?.rounds, 1)
    assert.deepEqual(of("round.end").map((c) => c.input), [12])
    assert.ok(page.one(".end-card"))
  }
})

test("Enter held from the title starts one round, and presses nothing after it", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  hook().win()
  frames(1)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("Start again from the menu: the menu goes, and the new round runs", async () => {
  const { page, of, settle, frames } = open()
  await settle()
  page.one(".play")?.click()
  page.one(".menu-btn")?.click()
  const again = page.all("button").find((b) => b.textContent === "Start again")
  again?.click()
  assert.equal(of("round.begin").length, 2)
  assert.equal(page.all("button").filter((b) => b.textContent === "Start again").length, 0)
  // Nobody presses: every lamp goes out by itself, and the card comes.
  frames(60)
  assert.ok(page.one(".round-card"))
})

test("the keys play it too: the arrows go to the lit lamp and Space presses it, once", async () => {
  const { page, settle, title } = open()
  await settle()
  page.one(".play")?.click()
  assert.equal(title(), "Level 1")
  const score = () => page.one(".hud-left")?.textContent
  assert.match(score() ?? "", /^0 of/)
  // Over every lamp, pressing each: one of them is lit.
  page.press("ArrowUp")
  for (const k of ["ArrowUp", "ArrowLeft", " ", "ArrowRight", " ", "ArrowRight", " ", "ArrowDown", " ", "ArrowLeft", " ", "ArrowLeft", " ", "ArrowDown", " ", "ArrowRight", " ", "ArrowRight", " "]) page.press(k)
  assert.match(score() ?? "", /^[1-9]/)
})
