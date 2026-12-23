// The game itself, on a page with no browser: what a quick child, a held key
// and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade, type FakeOptions } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { PICTURES } from "../core/bakes.ts"
import type { Round } from "../core/round.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"

type Hook = { win: (bites?: number) => void; cold: () => void; start: (id: string) => void; round: () => Round | null }

function open(load?: Promise<LoadResult> | SaveData, options: FakeOptions = {}) {
  const page = fakePage()
  // Drawing goes nowhere.
  const g: unknown = new Proxy(() => {}, { get: () => () => ({ width: 10, addColorStop: () => {} }), set: () => true })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade(options)
  if (load instanceof Promise) {
    // Late, and then as the host answers.
    const { saves } = fake.arcade
    const answer = saves.load.bind(saves)
    saves.load = async () => {
      fake.answers.load.push(await load)
      return answer()
    }
  }
  else if (load) fake.answers.load.push({ ok: true, save: { data: load as unknown as Json, revision: 1 } })
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  return { ...fake, page, settle, title: () => page.one(".hud-title")?.textContent, hook: (globalThis as unknown as { arcadeTest: Hook }).arcadeTest }
}

test("Play tapped before the save has come starts the child's own wall, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, title, stored, hook } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  const save = { ...SAVE.empty(), pics: PICTURES.map((p, i) => (i < 4 || p.id === "tin-man" ? 3 : 0)), walls: 5, cloud: "loaf", gifts: ["cloud:loaf"] }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(title(), "The sun")
  hook.win()
  await settle()
  assert.equal(stored<SaveData>()?.cloud, "loaf")
  assert.equal(stored<SaveData>()?.walls, 6)
})

test("the last block gone and time up a moment later: the wall is kept, before its last piece is down", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8, 1.3]) {
    const { page, of, settle, stored, emit, frames, hook } = open()
    await settle()
    page.one(".play")?.click()
    hook.win(4)
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.pics[0], 3, `${wait} s`)
    assert.equal(stored<SaveData>()?.walls, 1)
    assert.equal(of("round.end").length, 1)
    assert.ok(page.one(".end-card"))
  }
})

test("time up under an open oven: what the answer gave is kept", async () => {
  const { page, settle, stored, emit, frames, hook } = open({ ...SAVE.empty(), rests: 3 })
  await settle()
  page.one(".play")?.click()
  hook.win()
  frames(1.4)
  assert.ok(page.one(".offer"), "the oven is on the card")
  page.one(".offer")?.click()
  await settle()
  assert.ok(page.one(".moment-card"))
  emit("time-up")
  await settle()
  assert.deepEqual(stored<SaveData>()?.gifts, ["comet:cherry"])
  assert.equal(stored<SaveData>()?.rests, 0)
})

test("Enter held from the title starts one wall, and presses nothing on its card", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  assert.equal(hook.round()?.riding, true, "a held key throws nothing")
  hook.win()
  frames(1.5)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("the keys play it: an arrow moves the hat while it is down, and Space throws the comet, once", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  page.one(".play")?.click()
  const r = hook.round() as Round
  const from = r.cloud
  page.press("ArrowLeft", { held: true })
  frames(0.3)
  assert.ok(r.cloud < from - 25 && r.cloud > from - 45, `${from} to ${r.cloud}`)
  page.press(" ")
  assert.equal(r.riding, false)
})

test("a wall half crumbled is there after the page is closed, as it was", async () => {
  const one = open()
  await one.settle()
  one.page.one(".play")?.click()
  const r = one.hook.round() as Round
  r.throw()
  one.frames(16)
  one.emit("pause")
  await one.settle()
  const kept = one.stored<SaveData>() as SaveData
  assert.equal(kept.left.length, 1)
  assert.equal(kept.left[0]?.hits, r.hits)
  const two = open(kept)
  await two.settle()
  two.page.one(".play")?.click()
  assert.equal(two.hook.round()?.hits, r.hits)
  assert.equal(two.hook.round()?.fell, r.fell)
})

test("time runs out in the middle of a wall: it is kept, all but the last few knocks", async () => {
  const { page, settle, frames, emit, stored, hook } = open()
  await settle()
  page.one(".play")?.click()
  const r = hook.round() as Round
  for (let i = 0; i < 240; i++) {
    r.throw()
    r.steer(r.comets[0]?.x ?? 50)
    frames(0.1)
    if (i % 20 === 0) await settle()
  }
  emit("time-up")
  await settle()
  const knocks = (hits: string) => [...hits].reduce((n, d) => n + Number(d), 0)
  const kept = stored<SaveData>()?.left[0]?.hits ?? ""
  assert.ok(kept && knocks(kept) - knocks(r.hits) <= 6 && knocks(kept) < r.blocks.length, `${kept} against ${r.hits}`)
})

test("time runs out in the middle of a wall: the card says what was done in this visit, and shows the wall as it stands", async () => {
  const { page, settle, frames, emit, hook } = open()
  await settle()
  page.one(".play")?.click()
  const r = hook.round() as Round
  for (let i = 0; i < 160; i++) {
    r.throw()
    r.steer(r.comets[0]?.x ?? 50)
    frames(0.1)
  }
  const [crumbs, down] = [r.crumbs, r.blocks.filter((b) => !b.alive).length]
  assert.ok(crumbs > 5 && !r.won)
  emit("time-up")
  await settle()
  const rows = page.all(".end-row").map((e) => e.textContent)
  assert.ok(rows.some((t) => t?.includes("Crumbs") && t.includes(String(crumbs))), `${rows.join()} for ${crumbs}`)
  assert.ok(rows.some((t) => t?.includes("Biscuits") && t.includes(String(down))), `${rows.join()} for ${down}`)
  assert.ok(page.one(".card-wall"))
})

test("the hand glides with the hat until somebody steers, and stands still on a calm device", async () => {
  for (const reducedMotion of [false, true]) {
    const { page, settle, frames, hook } = open(undefined, { settings: { reducedMotion } })
    await settle()
    page.one(".play")?.click()
    const r = hook.round() as Round
    frames(0.6)
    const one = r.cloud
    frames(1)
    assert.equal(Math.abs(r.cloud - one) > 4, !reducedMotion, `${one} to ${r.cloud}`)
  }
})

test("a cold oven: one tap and the same wall goes on, with what crumbled still down", async () => {
  const { page, settle, frames, hook, stored } = open({ ...SAVE.empty(), pics: SAVE.empty().pics.map((_, i) => (i < 15 ? 2 : 0)), walls: 20 })
  await settle()
  page.one(".play")?.click()
  const r = hook.round() as Round
  r.throw()
  frames(8)
  const { hits } = r
  hook.cold()
  await settle()
  assert.equal(stored<SaveData>()?.ease, 1)
  frames(1.3)
  assert.ok(page.one(".round-card"))
  page.all("button").find((b) => b.textContent === "Go on")?.click()
  assert.equal(hook.round()?.hits, hits)
  assert.equal(hook.round()?.over, null)
})

test("nobody touches anything: the comet goes by itself twice, and then waits for a hand", async () => {
  const { page, settle, frames, hook } = open()
  await settle()
  page.one(".play")?.click()
  frames(40)
  const r = hook.round() as Round
  assert.equal(r.over, null)
  // Twice by itself; then it waits on the hat for a hand, and goes on with one.
  assert.ok(r.waiting && r.riding && r.fell === 2, `${r.fell}`)
  page.press(" ")
  assert.equal(r.riding, false)
})

test("every screen opens and closes, with points and without", async () => {
  for (const wallet of [true, false]) {
    const { page, settle } = open({ ...SAVE.empty(), walls: 40, buns: 90, pics: PICTURES.map((p, i) => (i < 12 || p.sky === 9 ? 2 : 0)) }, { wallet })
    await settle()
    page.one(".tile.book")?.click()
    assert.equal(page.all(".page-wall").length, 6)
    page.one(".turn.nxt")?.click()
    page.press("Escape")
    page.one(".tile.looks")?.click()
    assert.equal(page.all(".look").length, 7)
    for (const tab of [1, 2]) {
      page.all(".tab")[tab]?.click()
      assert.equal(page.all(".look").length, 7)
    }
    page.press("Escape")
    assert.ok(page.one(".play"))
  }
})
