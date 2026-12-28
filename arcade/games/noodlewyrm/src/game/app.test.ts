// The game itself, on a page with no browser: what a quick child, a held key,
// a double tap and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade, type FakeOptions } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { Child, CHILDREN } from "../core/child.ts"
import { GARDENS } from "../core/gardens.ts"
import type { Guide } from "../core/guide.ts"
import type { Run } from "../core/run.ts"
import { earlySave, fullSave, widestSave } from "../full.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"
import { allTitles } from "./lines.ts"
import type { View } from "./view.ts"

type Hook = { win: () => void; start: (garden: number) => void; run: () => Run | null; view: () => View; lesson: () => number | null; guide: () => Guide; wish: () => void; grant: (knot: number, t: number, part?: number) => void; nearly: () => void; hush: () => void; long: () => void; fullest: () => void; busy: () => void }

/** Every color filled with, in order. */
const painted: string[] = []
function open(load?: Promise<LoadResult>, options: FakeOptions = {}, [innerWidth, innerHeight]: readonly [number, number] = [390, 844]) {
  const page = fakePage()
  Object.assign(globalThis.window, { innerWidth, innerHeight })
  // Drawing goes nowhere; a number that is none is a hidden fault.
  const g: unknown = new Proxy(() => {}, {
    get: (_, name) => (...args: unknown[]) => {
      for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args.join()})`)
      return { width: 10 }
    },
    set: (_, name, value) => {
      if (name === "fillStyle") painted.push(String(value))
      return true
    },
  })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade(options)
  if (load) {
    const real = fake.arcade.saves.load.bind(fake.arcade.saves)
    fake.arcade.saves.load = async () => {
      fake.answers.load.push(await load)
      return real()
    }
  }
  let now = 10_000
  performance.now = () => now
  const frames = (seconds: number) => {
    now += seconds * 1000
    fake.frames(seconds)
  }
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  const run = () => hook().run() as Run
  return { ...fake, frames, page, settle, hook, run, canvas: page.one("canvas") as FakeElement }
}
const saved = (save: SaveData) => ({ ok: true as const, save: { data: save as unknown as Json, revision: 3 } })

test("Play tapped before the save has come goes to the child's own garden, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, run, stored } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  release(saved(fullSave()))
  await settle()
  assert.equal(of("round.begin").length, 1)
  // The last was the moon: the whirls are next.
  assert.equal(run().garden.id, "whirl")
  assert.ok(!stored<SaveData>() || (stored<SaveData>()?.noodle === "ramen" && stored<SaveData>()?.eaten === 812))
})

test("the last lantern lit and time up a moment later: the run is kept, once", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8]) {
    const { page, of, settle, stored, emit, frames, hook, run } = open()
    await settle()
    page.one(".play")?.click()
    hook().win()
    const { eaten, longest } = run()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.eaten, eaten, `${wait} s`)
    assert.equal(stored<SaveData>()?.runs, 1)
    assert.deepEqual(of("round.end").map((c) => c.input), [longest])
    assert.ok(page.one(".end-card"))
  }
})

test("time up in the middle of a run: it counts, with all it ate", async () => {
  const { page, of, settle, stored, emit, frames, run } = open()
  await settle()
  page.one(".play")?.click()
  frames(6)
  const { eaten } = run()
  assert.ok(eaten > 0)
  emit("time-up")
  await settle()
  assert.equal(stored<SaveData>()?.eaten, eaten)
  assert.equal(stored<SaveData>()?.runs, 1)
  assert.equal(of("round.end").length, 1)
})

test("a page closed under a pause has lost no dumpling", async () => {
  const { page, settle, stored, emit, frames, run } = open()
  await settle()
  page.one(".play")?.click()
  frames(5)
  emit("pause")
  await settle()
  assert.equal(stored<SaveData>()?.eaten, run().eaten)
  assert.ok(run().eaten > 0)
})

test("a key held turns once; two pressed quickly are both made", async () => {
  const { page, settle, frames, run } = open()
  await settle()
  page.one(".play")?.click()
  frames(0.5)
  page.press("ArrowUp")
  for (let i = 0; i < 20; i++) page.press("ArrowUp", { repeat: true })
  page.press("a")
  assert.deepEqual(run().queue, [0, 3])
  frames(1.5)
  assert.deepEqual(run().queue, [])
  assert.equal(run().dir, 3)
  assert.equal(Math.floor(run().head / 11), 8, "one row up, and no more")
})

test("a pad turns the wyrm on the press, on a phone, a phone on its side and a laptop", async () => {
  for (const size of [[320, 568], [568, 276], [1280, 800]] as const) {
    const { page, settle, frames, run, hook, canvas } = open(undefined, {}, size)
    await settle()
    page.one(".play")?.click()
    frames(0.6)
    const up = hook().view().pads[0] as { x: number; y: number; w: number; h: number }
    page.tap(canvas, { x: up.x + up.w / 2, y: up.y + up.h / 2 })
    assert.equal(run().heading, 0, size.join("x"))
  }
})

test("Enter held from the title starts one run, and does nothing on its card", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  hook().win()
  frames(1.5)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("Start again from the menu: the menu goes, and what was eaten stays", async () => {
  const { page, of, settle, frames, run, stored } = open()
  await settle()
  page.one(".play")?.click()
  frames(5)
  const { eaten } = run()
  page.one(".menu-btn")?.click()
  frames(1)
  page.all("button").find((b) => b.textContent === "Start again")?.click()
  await settle()
  assert.equal(of("round.begin").length, 2)
  assert.equal(run().eaten, 0)
  assert.equal(stored<SaveData>()?.eaten, eaten)
  frames(110)
  assert.ok(page.one(".round-card"), "nobody steers, and the card comes")
})

test("a child who only taps Play and steers plays through every garden and page with no fault in the drawing", async () => {
  for (const reducedMotion of [false, true]) {
    const { page, settle, frames, run, hook } = open(Promise.resolve(saved({ ...fullSave(), heat: "mild" })), { settings: { reducedMotion } })
    await settle()
    for (const [i] of GARDENS.entries()) {
      hook().start(i)
      const child = new Child(CHILDREN.careful, i)
      let last = -1
      for (let k = 0; k < 500; k++) {
        const r = run()
        if (r.steps !== last) {
          last = r.steps
          const d = child.press(r)
          if (d !== null) page.press(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"][d] as string)
        }
        frames(0.05)
      }
      hook().win()
      frames(1.5)
      assert.ok(page.one(".round-card"))
    }
    frames(1)
    page.press("Escape")
    page.all(".round").find((b) => b.getAttribute("aria-label") === "Home")?.click()
    for (const name of ["gardens", "looks", "guests"]) {
      frames(1)
      page.one(`.tile.${name}`)?.click()
      frames(1)
      assert.ok(page.one(".close-x"), name)
      page.press("Escape")
    }
  }
})

test("Looks has two ways on: Play, in what was just put on, and the way back", async () => {
  const { page, of, settle, frames, run, stored } = open(Promise.resolve(saved(fullSave())))
  await settle()
  page.one(".tile.looks")?.click()
  frames(1)
  page.all(".look").find((b) => b.getAttribute("aria-label")?.startsWith("Udon"))?.click()
  await settle()
  frames(1)
  assert.ok(page.one(".close-x"))
  assert.equal(of("round.begin").length, 0)
  page.one(".looks-play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.equal(run().garden.id, "whirl")
  assert.equal(stored<SaveData>()?.noodle, "udon")
})

test("the ways tools/layout.ts takes lead where it says: the first wish, a card with news and a pot, the longest look", async () => {
  // Each run has a seed of its own: many times, so that no walk is lucky.
  for (let k = 0; k < 25; k++) {
    const early = open(Promise.resolve(saved(earlySave())))
    await early.settle()
    early.page.one(".play")?.click()
    assert.equal(early.run().garden.name, "Stepping Stones")
    early.hook().wish()
    assert.equal(early.run().wish, 0)
    assert.ok(early.hook().guide().path)
    assert.equal(early.run().over, null)

    for (let i = 0; i < 10; i++) early.hook().grant(i, 1.1)
    early.hook().grant(0, 0.6, 0.75)
    early.frames(0.1)
    early.hook().nearly()
    early.frames(0.1)
    early.hook().hush()

    const { page, settle, frames, hook, run, answers } = open(Promise.resolve(saved(widestSave())))
    await settle()
    page.one(".tile.looks")?.click()
    assert.ok(page.all(".earn").some((e) => e.textContent === "12k/13k"))
    page.press("Escape")
    page.one(".play")?.click()
    assert.ok(run().hot && run().garden.name === "Stepping Stones")
    hook().long()
    assert.equal(page.one(".long-now")?.textContent, "121")
    hook().win()
    frames(1.5)
    assert.equal(page.all(".news-one").length, 3)
    assert.ok(page.one(".offer"))
    hook().fullest()
    assert.equal(page.one(".card-title")?.textContent.length, Math.max(...allTitles().map((t) => t.length)))
    assert.ok(page.one(".offer"))
    answers.ask.push({ outcome: "correct", secondsAdded: 60 })
    page.one(".offer")?.click()
    await settle()
    await settle()
    assert.equal(page.one(".moment-word")?.textContent, "Carrot!")
  }
})

test("the number in the bar is the wyrm on the soup, after every step: a dumpling, a wish, a bump", async () => {
  const { page, settle, frames, run, hook } = open(Promise.resolve(saved({ ...fullSave(), heat: "mild" })))
  await settle()
  hook().start(0)
  const child = new Child(CHILDREN.careful, 4)
  let [last, grown, wishes] = [-1, 0, 0]
  for (let k = 0; k < 1600 && !run().over; k++) {
    const r = run()
    if (r.steps !== last) {
      last = r.steps
      const d = child.press(r)
      if (d !== null) page.press(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"][d] as string)
    }
    frames(0.05)
    assert.equal(page.one(".long-now")?.textContent, String(r.length), `step ${r.steps}`)
    grown = Math.max(grown, r.length)
    wishes = r.met.length
  }
  assert.ok(grown > 20 && wishes > 0, `${grown} long, ${wishes} wishes`)
})

test("the first lesson never points away from the dumpling, however near it is round the edge", async () => {
  for (let k = 0; k < 6; k++) {
    const { page, settle, frames, hook, run } = open()
    await settle()
    page.one(".play")?.click()
    for (let i = 0; i < 90 && run().eaten === 0; i++) frames(0.05)
    for (let i = 0; i < 12; i++) {
      const way = hook().lesson()
      if (way !== null) {
        const [head, bite] = [run().head, run().bites[0]?.cell as number]
        const [dx, dy] = [(bite % 11) - (head % 11), Math.floor(bite / 11) - Math.floor(head / 11)]
        assert.ok([dy < 0, dx > 0, dy > 0, dx < 0][way] || (dy === 0 && way % 2 === 0), `${way} for ${dx}, ${dy}`)
      }
      frames(0.2)
    }
  }
})

test("a double tap on Play is one press: the wyrm goes on as it was", async () => {
  for (const size of [[320, 568], [390, 844], [568, 276], [1280, 800]] as const) {
    const { page, settle, run, hook, canvas, frames } = open(undefined, {}, size)
    await settle()
    // On the title anywhere in the bowl plays: twice in one place, where a pad or the soup then is.
    for (const r of [...hook().view().pads, { x: size[0] / 2, y: size[1] / 2, w: 0, h: 0 }].slice(0, 1)) {
      const at = { x: r.x + r.w / 2, y: r.y + r.h / 2 }
      page.tap(canvas, at)
      await settle()
      frames(0.12)
      page.tap(canvas, at)
      assert.equal(run().heading, 1, size.join("x"))
      assert.deepEqual(run().queue, [])
    }
  }
})

test("a press is on the screen in the next frame: the pad, and the head", async () => {
  const { page, settle, frames, run } = open()
  await settle()
  page.one(".play")?.click()
  frames(0.6)
  const { steps } = run()
  painted.length = 0
  frames(1 / 60)
  assert.ok(!painted.includes("#ffd75e"), "no pad is lit")
  page.press("ArrowUp")
  painted.length = 0
  frames(1 / 60)
  assert.ok(painted.includes("#ffd75e"), "the pad is lit, one frame after the press")
  assert.equal(run().heading, 0)
  assert.ok(run().steps <= steps + 1)
})

test("a whole visit by the keyboard alone: every page, a look put on, a run steered, the menu, the card, the pot", async () => {
  const { page, of, settle, frames, run, stored, hook } = open(Promise.resolve(saved({ ...widestSave(), heat: "mild" })))
  await settle()
  /** The buttons stand one under the other: the arrows go through them all. */
  const lay = () => page.all("button").forEach((b, i) => {
    b.spot = { left: 0, top: i * 60, width: 200, height: 50 }
  })
  const reach = (what: (b: FakeElement) => boolean) => {
    for (const way of ["ArrowDown", "ArrowUp"]) for (let i = 0; i < 30; i++) {
      lay()
      const at = page.focused
      if (at?.isConnected && what(at)) return
      page.press(way)
    }
    assert.fail("no arrow leads there")
  }
  const press = async (what: (b: FakeElement) => boolean) => {
    frames(0.6)
    reach(what)
    page.press("Enter")
    await settle()
    frames(0.6)
  }
  const cls = (c: string) => (b: FakeElement) => b.classList.contains(c)
  const says = (t: string) => (b: FakeElement) => (b.getAttribute("aria-label") ?? b.textContent).startsWith(t)
  for (const name of ["gardens", "guests"]) {
    await press(cls(name))
    assert.ok(page.one(".close-x"))
    page.press("Escape")
  }
  await press(cls("looks"))
  await press(says("Udon"))
  assert.equal(stored<SaveData>()?.noodle, "udon")
  await press(cls("looks-play"))
  assert.equal(of("round.begin").length, 1)
  page.press("ArrowUp")
  assert.equal(run().heading, 0)
  page.press("Escape")
  await press(says("Keep going"))
  const { steps } = run()
  frames(1)
  assert.ok(run().steps > steps)
  hook().win()
  frames(1.5)
  await press(cls("offer"))
  frames(3)
  await press(says("Home"))
  assert.ok(page.one(".tile"))
})

test("a guest on its way over never hides a stone or a dumpling: it is drawn under them", async () => {
  const { settle, frames, hook } = open(Promise.resolve(saved({ ...fullSave(), heat: "mild" })))
  await settle()
  hook().start(1)
  frames(2)
  hook().grant(0, 1)
  painted.length = 0
  frames(0.02)
  // Stilt's back, the moss of a stone, the leaf under a dumpling.
  const [guest, stone, bite] = ["#8fa9c4", "#5c8a47", "#4f9440"].map((c) => painted.indexOf(c)) as [number, number, number]
  assert.ok(guest >= 0 && stone > guest && bite > guest, `${guest} ${stone} ${bite}`)
})

test("a child who presses nothing at the path: the wyrm waits twice in a run, once in the next, then not at all; and the path is still there", async () => {
  const { page, settle, frames, hook, run, stored } = open(Promise.resolve(saved({ ...SAVE.empty(), runs: 1, eaten: 20, seen: 1 })))
  await settle()
  const waits: number[] = []
  for (let r = 0; r < 4; r++) {
    hook().start(0)
    frames(0.5)
    let n = 0
    for (let i = 0; i < 4; i++) {
      // At a turn of the path, with nothing pressed.
      hook().wish()
      assert.ok(hook().guide().path, "the path is still an offer")
      const { steps } = run()
      let still = 0
      while (run().steps <= steps + 1 && still < 6) {
        frames(0.1)
        still += 0.1
      }
      // Two steps take under a second.
      if (still > 1.8) n += 1
      assert.ok(still < 4, `${still} s`)
    }
    waits.push(n)
    hook().win()
    frames(1.5)
    await settle()
    assert.ok(page.one(".round-card"))
  }
  assert.deepEqual(waits, [2, 1, 0, 0])
  assert.equal(stored<SaveData>()?.unused, 2)
})

test("the very first wish: the wyrm waits at each turn for the child, who presses what is lit and is given it", async () => {
  const { page, settle, run, hook, frames, stored } = open(Promise.resolve(saved({ ...SAVE.empty(), runs: 1, eaten: 20, seen: 1 })))
  await settle()
  hook().start(0)
  hook().wish()
  assert.equal(run().wish, 0)
  const KEYS = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"] as const
  for (let i = 0; i < 200 && run().met.length === 0; i++) {
    const { steps, bumps } = run()
    const way = hook().guide().turn(run())
    if (way !== null) {
      // A slow child: more than a step goes by, and the turn is still there.
      frames(0.3)
      frames(0.3)
      frames(0.3)
      assert.ok(run().steps - steps <= 1)
      if (hook().guide().turn(run()) === way) page.press(KEYS[way])
    }
    frames(0.05)
    assert.equal(run().bumps, bumps)
  }
  assert.deepEqual(run().met, [0])
  await settle()
  assert.equal(stored<SaveData>()?.knots[0], 1)
})
