// The game itself, on a page with no browser: what a quick child, a held key,
// a sliding finger and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult, Settings } from "../../../../kit/src/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import type { Hint } from "../core/round.ts"
import { SAVE, type SaveData, TAUGHT } from "../save.ts"
import { startGame } from "./app.ts"

type Hook = { win: () => void; start: (id: string) => void; state: () => { cells: string; id: string; hint: Hint | null; box: Rect | null; tight: boolean } }

function open(load?: Promise<LoadResult>, save?: SaveData, settings: Partial<Settings> = {}) {
  const page = fakePage()
  // Drawing goes nowhere; whatever is made of the pen is another pen.
  const pen: unknown = new Proxy(() => {}, { get: (_, k) => (k === "width" ? 10 : () => pen), set: () => true, apply: () => pen })
  FakeElement.prototype.getContext = () => pen as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade({ settings })
  if (load) fake.arcade.saves.load = () => load
  if (save) fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 1 } })
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  const canvas = page.one("canvas") as FakeElement
  /** A finger through the middles of these squares. */
  const drag = (cells: readonly number[], pointerType = "touch") => {
    const { box, cells: all } = hook().state()
    const n = Math.sqrt(all.length)
    const at = (i: number) => ({ clientX: (box?.x ?? 0) + ((i % n) + 0.5) * ((box?.w ?? 0) / n), clientY: (box?.y ?? 0) + (Math.floor(i / n) + 0.5) * ((box?.h ?? 0) / n) })
    const send = (type: string, i: number) => {
      for (const l of canvas.listeners.get(type) ?? []) l({ ...at(i), pointerId: 1, pointerType, button: 0, buttons: 1, timeStamp: 0 } as never)
    }
    send("pointerdown", cells[0] as number)
    for (const c of cells.slice(1)) send("pointermove", c)
    send("pointerup", cells[cells.length - 1] as number)
  }
  return { ...fake, page, settle, hook, drag }
}
const later = (more: Partial<SaveData> = {}): SaveData => ({ ...SAVE.empty(), met: { spark: 3, shell: 3 }, rounds: 2, seen: TAUGHT, ...more })

test("Play tapped before the save has come starts the child's own next pond, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, hook, stored } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  release({ ok: true, save: { data: later({ pad: "moon", gifts: ["pad:moon"] }) as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(hook().state().id, "minnow")
  assert.ok(!stored<SaveData>() || stored<SaveData>()?.pad === "moon")
})

test("the first pond: a new child follows the hand, and a wrong square first spoils nothing", async () => {
  const { page, settle, hook, drag, frames, stored } = open()
  await settle()
  page.one(".play")?.click()
  assert.equal(hook().state().id, "spark")
  assert.equal(page.all(".tool").length, 0)
  drag([0])
  assert.equal(hook().state().cells[0], "3")
  for (let k = 0; k < 9 && hook().state().hint; k++) drag(hook().state().hint?.found ?? [])
  frames(3)
  await settle()
  assert.ok(page.one(".met-card"))
  assert.equal(stored<SaveData>()?.met["spark"], 3)
})

test("one stroke plants a run along its line: straying plants nothing beside it, and a slip ends it", async () => {
  const { settle, hook, drag, page } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  // Minnow's third row is all pads. The finger is quick, and wanders to the next row at the end.
  drag([10, 14, 19])
  assert.equal(hook().state().cells.slice(10, 15), "11111")
  assert.equal(hook().state().cells[19], "0")
  // Its first row: water, water, pad, pad, water.
  drag([0, 4])
  assert.equal(hook().state().cells.slice(0, 5), "33000", "the second column was finished already, so its water is still")
})

test("on a phone's ten by ten the first touch only looks; a mouse plants at once", async () => {
  const { settle, hook, drag, page } = open(undefined, later())
  await settle()
  hook().start("otter")
  assert.equal(hook().state().tight, true)
  drag([0])
  assert.ok(!/[13]/.test(hook().state().cells[0] ?? ""), "looked")
  drag([0])
  assert.equal(hook().state().cells[0], "3")
  drag([10, 19], "mouse")
  assert.equal(hook().state().cells.slice(10, 12), "30")
  assert.ok(page.one(".tool.hint"))
})

test("the hint shows first, and does it when asked again", async () => {
  const { settle, hook, page } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  const before = hook().state().cells
  page.one(".tool.hint")?.click()
  assert.equal(hook().state().cells, before)
  page.one(".tool.hint")?.click()
  assert.notEqual(hook().state().cells, before)
})

test("a pond left half planted is there again: by the menu, by time, and with nothing lost", async () => {
  for (const how of ["menu", "time"] as const) {
    const { settle, hook, page, stored, drag, emit } = open(undefined, later())
    await settle()
    page.one(".play")?.click()
    drag([10, 14])
    const { cells } = hook().state()
    if (how === "time") emit("time-up")
    else {
      page.one(".menu-btn")?.click()
      page.all("button").find((b) => b.textContent === "Home")?.click()
      page.one(".play")?.click()
      assert.equal(hook().state().cells, cells)
    }
    await settle()
    assert.equal(stored<SaveData>()?.open[0]?.cells, cells)
  }
})

test("the last pad and time up a moment later: the creature is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8]) {
    const { page, of, settle, stored, emit, frames, hook } = open()
    await settle()
    page.one(".play")?.click()
    hook().win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.met["spark"], 3, `${wait} s`)
    assert.equal(stored<SaveData>()?.rounds, 1)
    assert.deepEqual(of("round.end").map((c) => c.input), [3])
    assert.ok(page.one(".end-card"))
  }
})

test("Enter held from the title starts one pond, and presses nothing after it", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  assert.equal(hook().state().cells, "000000000")
  hook().win()
  frames(4)
  held()
  assert.ok(page.one(".met-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("by keys alone: a whole pond, a pebble and the hint", async () => {
  const { page, settle, hook, frames } = open(undefined, later())
  await settle()
  page.press("Enter")
  assert.equal(hook().state().id, "minnow")
  await new Promise((resolve) => setTimeout(resolve, 480))
  let at = 0
  page.press("ArrowRight")
  const go = (to: number) => {
    for (; at % 5 < to % 5; at++) page.press("ArrowRight")
    for (; at % 5 > to % 5; at--) page.press("ArrowLeft")
    for (; at < to; at += 5) page.press("ArrowDown")
    for (; at > to; at -= 5) page.press("ArrowUp")
  }
  page.press("x")
  assert.equal(hook().state().cells[0], "2")
  page.press("h")
  page.press("h")
  for (let k = 0; k < 40; k++) {
    const h = hook().state().hint
    if (!h) break
    go(h.cell)
    page.press(h.kind === "pad" ? " " : "x")
  }
  frames(4)
  assert.ok(page.one(".met-card"))
})

test("every page opens, and a basket is opened and shown", async () => {
  const { page, settle, frames, hook } = open(undefined, later({ rests: 2, met: { spark: 3, shell: 2, koi: 1 }, koi: 2 }))
  await settle()
  for (const [tile, screen] of [["book", ".book"], ["strangers", ".sizes-grid"], ["looks", ".look-grid"]] as const) {
    page.one(`.tile.${tile}`)?.click()
    assert.ok(page.one(screen), tile)
    page.press("Escape")
  }
  page.one(".tile.strangers")?.click()
  page.all(".size")[2]?.click()
  assert.equal(hook().state().id, "w1x10")
  hook().win()
  frames(4)
  page.one(".offer")?.click()
  await settle()
  assert.ok(page.one(".moment-card"))
  frames(3)
  assert.ok(page.one(".met-card"))
  // The stranger is a friend now, with a page in the book.
  page.all("button").find((b) => b.getAttribute("aria-label") === "Home")?.click()
  page.one(".tile.book")?.click()
  page.all(".tab")[3]?.click()
  assert.equal(page.all(".leafing").length, 1)
})

test("tired of this one: someone else comes, no larger, and this one waits", async () => {
  const { page, settle, hook, drag } = open(undefined, later())
  await settle()
  page.one(".play")?.click()
  drag([10, 14])
  const press = (text: string) => page.all("button").find((b) => b.textContent === text)?.click()
  page.one(".menu-btn")?.click()
  press("Someone else")
  assert.equal(hook().state().id, "w1x5")
  page.one(".menu-btn")?.click()
  press("Home")
  page.one(".play")?.click()
  assert.equal(hook().state().id, "minnow")
  assert.equal(hook().state().cells.slice(10, 15), "11111")
})

test("it plays itself for the checks: ponds begin, end with a score, and the next begins", async () => {
  const { settle, frames, of } = open(undefined, undefined, { pilot: true })
  await settle()
  for (let i = 0; i < 150; i++) {
    frames(1)
    if (i % 10 === 0) await settle()
  }
  assert.ok(of("round.end").length >= 5, `${of("round.end").length} ponds`)
  assert.ok(of("round.end").every((c) => c.input === 3))
})

test("random hands: no error, no pond that cannot be gone on with, and a pond always begins again", async () => {
  for (let seed = 1; seed <= 6; seed++) {
    const rng = new Rng(seed)
    const { page, settle, hook, drag, frames, emit, state } = open(undefined, later({ rests: seed % 4, rounds: 10 * seed, met: { spark: 3, koi: 2, otter: 1 } }))
    await settle()
    for (let i = 0; i < 700; i++) {
      const roll = rng.next()
      const n = hook().state().cells.length
      if (roll < 0.35 && n > 0) drag(Array.from({ length: 1 + rng.int(4) }, () => rng.int(n)), rng.chance(0.5) ? "touch" : "mouse")
      else if (roll < 0.6) rng.pick(page.all("button:not(:disabled)"))?.click()
      else if (roll < 0.8) page.press(rng.pick(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter", "x", "h", "Escape"]))
      else if (roll < 0.83) {
        emit("pause")
        if (n > 0) drag([0, 1])
        emit("resume")
      } else frames(rng.next() * 2)
      if (i % 20 === 0) await settle()
      assert.equal(state.over, false)
    }
    page.press("Escape")
    for (let k = 0; k < 40 && hook().state().id === ""; k++) {
      const next = page.one(".play") ?? page.one("button.primary") ?? page.one(".moment-card") ?? page.one(".close-x")
      next?.click()
      await settle()
      frames(0.5)
    }
    assert.notEqual(hook().state().id, "", `seed ${seed}`)
    if (page.one(".menu")) page.press("Escape")
    hook().win()
    frames(4)
    assert.ok(page.one(".met-card"), `seed ${seed}`)
  }
})
