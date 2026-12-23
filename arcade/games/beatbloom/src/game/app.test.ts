// The game itself, on a page with no browser: what a quick child, a held key,
// a slow save and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { contrast } from "../../../../parts/grid/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { flowers, has, type Kind } from "../core/bed.ts"
import { type Dance, DANCES, dancesFor } from "../core/dance.ts"
import type { Thing } from "../core/grow.ts"
import { brimSave, fullSave } from "../full.ts"
import type { SaveData } from "../save.ts"
import { CLOTH, dugEarth, GESTURES, LOOKS } from "./art.ts"
import type { Plot } from "./layout.ts"
import { DANCE_NAMES, GREW, SLEEP } from "./lines.ts"
import { startGame } from "./app.ts"

type Hook = { square: (kind: Kind, col: number, row: number) => { x: number; y: number } | null; plot: () => Plot | null; news: (t: Thing) => void; visited: () => void; dream: (asked?: boolean) => void; rings: () => number; telling: () => string | null; beckons: () => { flip: boolean; wish: string | null; showing: Kind } }
/** The shell turns a second tap away by the clock on the wall: this moves it on. */
let ahead = 0
const real = performance.now.bind(performance)
performance.now = () => real() + ahead
const wait = (ms = 600) => {
  ahead += ms
}

type Size = readonly [number, number]

async function open({ load, save, size = [390, 844], calm = false, pilot = false }: { load?: Promise<LoadResult>; save?: SaveData; size?: Size; calm?: boolean; pilot?: boolean } = {}) {
  const page = fakePage()
  Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: size[0], innerHeight: size[1] })
  // Drawing goes nowhere, but every number in it must be one.
  const g: unknown = new Proxy({}, { get: (_, k) => (...args: unknown[]) => {
    for (const a of args) assert.ok(typeof a !== "number" || Number.isFinite(a), `${String(k)}(${args.join(", ")})`)
    return { width: 10, addColorStop: () => {} }
  }, set: () => true })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade({ settings: { reducedMotion: calm, pilot } })
  const { saves } = fake.arcade
  const host = saves.load
  // Slow, and then the host holds it like any other.
  if (load) saves.load = async () => {
    fake.answers.load.push(await load)
    return host()
  }
  else if (save) fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 1 } })
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  if (!load) await settle()
  const canvas = page.one("canvas") as unknown as FakeElement
  const hook = (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  const at = (type: string, x: number, y: number, id = 1) => {
    for (const l of canvas.listeners.get(type) ?? []) l({ clientX: x, clientY: y, pointerId: id, pointerType: "touch", button: 0, buttons: 1, timeStamp: 0 } as never)
  }
  /** A finger drawn through squares. */
  const draw = (kind: Kind, squares: readonly (readonly [number, number])[], still = 0) => {
    const spots = squares.map(([c, r]) => hook.square(kind, c, r) as { x: number; y: number })
    const first = spots[0] as { x: number; y: number }
    at("pointerdown", first.x, first.y)
    for (let i = 0; i < still; i++) at("pointermove", first.x + (i % 3), first.y)
    for (const s of spots.slice(1)) at("pointermove", s.x, s.y)
    const last = spots.at(-1) as { x: number; y: number }
    at("pointerup", last.x, last.y)
  }
  const pot = () => fake.stored<SaveData>()?.pots[0]
  /** Play, and the moment in which a stray second tap is turned away. */
  const play = () => {
    page.one(".play")?.click()
    wait()
  }
  return { ...fake, page, settle, hook, draw, at, pot, play }
}

test("one tap to play, one tap to plant, and it is in the save as the finger lifts", async () => {
  const o = await open()
  o.play()
  assert.equal(o.of("round.begin").length, 1)
  o.draw("tune", [[2, 3]])
  await o.settle()
  assert.ok(has(o.pot()?.tune ?? [], 2, 3))
  assert.equal(flowers(o.pot()?.tune ?? [], 8), 3, "with the two that were there")
})

test("a finger held on a square plants it once; drawn along the bed it plants a run", async () => {
  const o = await open()
  o.play()
  o.draw("tune", [[1, 1]], 60)
  await o.settle()
  assert.ok(has(o.pot()?.tune ?? [], 1, 1))
  o.draw("tune", [[5, 4], [6, 4], [7, 4], [6, 4]])
  await o.settle()
  assert.deepEqual([5, 6, 7].map((c) => has(o.pot()?.tune ?? [], c, 4)), [true, true, true])
  o.draw("tune", [[6, 4]])
  await o.settle()
  assert.equal(has(o.pot()?.tune ?? [], 6, 4), false, "a tap on a flower pulls it")
})

test("Play tapped before the save has come opens the child's own pot, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const o = await open({ load: new Promise((resolve) => (release = resolve)) })
  o.play()
  await o.settle()
  assert.equal(o.of("round.begin").length, 0)
  const save = fullSave()
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await o.settle()
  assert.equal(o.of("round.begin").length, 1)
  o.draw("tune", [[1, 4]])
  await o.settle()
  assert.equal(o.pot()?.id, save.pots[0]?.id)
  assert.equal(o.stored<SaveData>()?.pots.length, save.pots.length)
  assert.equal(o.stored<SaveData>()?.grown, save.grown)
})

test("time up right after a flower, or in the middle of a stroke: it is kept, and the round is ended", async () => {
  for (const later of [0, 0.1, 0.8]) {
    const o = await open()
    o.play()
    const { x, y } = o.hook.square("tune", 3, 2) as { x: number; y: number }
    o.at("pointerdown", x, y)
    if (later > 0) o.at("pointerup", x, y)
    o.frames(later)
    o.emit("time-up")
    await o.settle()
    assert.ok(has(o.pot()?.tune ?? [], 3, 2), `${later} s`)
    assert.equal(o.of("round.end").length, 1)
    assert.ok(o.page.one(".end-card"))
  }
})

test("Enter held from the title starts one round and plants nothing", async () => {
  const o = await open()
  o.page.press("Enter")
  for (let i = 0; i < 30; i++) o.page.press("Enter", { repeat: true })
  await o.settle()
  assert.equal(o.of("round.begin").length, 1)
  assert.equal(flowers(o.stored<SaveData>()?.pots[0]?.tune ?? [1, 0, 0, 0, 4], 8), 2)
})

test("the keys reach every square of both beds, and every tool", async () => {
  for (const size of [[320, 568], [568, 276], [1280, 800]] as const) {
    const o = await open({ size, save: fullSave() })
    o.play()
    // From wherever it is: to the lowest note, then over the edge to the drums.
    const tall = o.hook.plot()?.tall
    o.page.press("ArrowUp")
    const lower = tall ? "ArrowLeft" : "ArrowDown"
    for (let i = 0; i < 7; i++) o.page.press(lower)
    const before = JSON.stringify(o.pot()?.drums ?? fullSave().pots[0]?.drums)
    o.page.press(" ")
    await o.settle()
    assert.notEqual(JSON.stringify(o.pot()?.drums), before, `${size}: a drum was changed`)
    const n = o.page.all(".tool").length
    assert.ok(n >= 5)
    const was = JSON.stringify(o.pot())
    for (let i = 1; i <= n; i++) o.page.press(String(i))
    await o.settle()
    assert.notEqual(JSON.stringify(o.pot()), was)
    o.page.press("Escape")
    assert.ok(o.page.one(".play"), "Escape goes home")
    assert.equal(o.of("round.end").length, 1)
  }
})

test("no square is less than a finger, on any screen, in any bed", async () => {
  for (const size of [[320, 568], [568, 276], [390, 844], [768, 1024], [1280, 800], [360, 640], [844, 390]] as const)
    for (let bed = 0; bed < 5; bed++) {
      const save = fullSave()
      const o = await open({ size, save: { ...save, pots: save.pots.map((p) => ({ ...p, bed })) } })
      o.play()
      for (const grid of [o.hook.plot()?.beds.tune, o.hook.plot()?.beds.drums]) {
        if (!grid) continue
        assert.ok(Math.min(grid.cw, grid.ch) >= 44, `${size}, bed ${bed}: ${grid.cw.toFixed(1)}`)
        assert.ok(grid.box.x >= 0 && grid.box.y >= 0 && grid.box.x + grid.box.w <= size[0] && grid.box.y + grid.box.h <= size[1])
      }
      const stage = o.hook.plot()?.stage
      assert.ok(stage && stage.h >= 44 && stage.w >= 100, `${size}: the dancer has ${stage?.w} by ${stage?.h}`)
    }
})

test("sound off, the light still goes round, the garden grows, and something comes up and is said", async () => {
  const o = await open()
  o.play()
  for (let i = 0; i < 14; i++) {
    o.draw("tune", [[i % 8, (i * 3) % 5]])
    o.frames(3)
  }
  await o.settle()
  const save = o.stored<SaveData>() as SaveData
  assert.ok(save.grown >= 8, `${save.grown}`)
  assert.ok(save.fresh.includes("wind:canon"))
  assert.ok(o.page.one(".tool.wind"), "its tool is there")
  o.page.one(".tool.wind")?.click()
  await o.settle()
  assert.equal(o.pot()?.wind, "canon")
  assert.ok(!o.stored<SaveData>()?.fresh.includes("wind:canon"))
})

test("paused, nothing moves and nothing is planted", async () => {
  const o = await open()
  o.play()
  o.emit("pause")
  o.draw("tune", [[2, 3]])
  o.frames(10)
  o.emit("resume")
  await o.settle()
  assert.equal(has(o.pot()?.tune ?? [], 2, 3), false)
})

test("one tap of the rake clears any bed, and the button beside home is the way back", async () => {
  const save = fullSave()
  const o = await open({ save: { ...save, pots: save.pots.map((p) => ({ ...p, raked: [] })) } })
  o.play()
  const back = () => o.page.one(".way-back")
  assert.equal(back()?.hidden, true)
  o.page.one(".rake")?.click()
  await o.settle()
  assert.equal(flowers(o.pot()?.tune ?? [1], 8), 0)
  assert.equal(back()?.hidden, false)
  // Four more flowers, and they are gone in one tap too.
  o.draw("tune", [[0, 4], [1, 4], [2, 4], [3, 4]])
  o.page.one(".rake")?.click()
  await o.settle()
  assert.equal(flowers(o.pot()?.tune ?? [1], 8), 0)
  back()?.click()
  back()?.click()
  await o.settle()
  assert.deepEqual(o.pot()?.tune, save.pots[0]?.tune)
})

test("a new pot leaves the others as they were, and a packet's answer is kept under its card", async () => {
  const save = fullSave()
  const o = await open({ save })
  o.page.one(".tile.pots")?.click()
  assert.ok(o.page.one(".offer"), "a packet waits")
  o.page.one(".offer")?.click()
  await o.settle()
  assert.equal(o.stored<SaveData>()?.gifts, save.gifts + 1)
  assert.ok(o.page.one(".moment-card"))
  o.frames(3)
  o.page.one(".new")?.click()
  wait()
  o.draw("tune", [[0, 0]])
  await o.settle()
  const now = o.stored<SaveData>() as SaveData
  assert.equal(now.pots.length, save.pots.length + 1)
  assert.deepEqual(now.pots.slice(1), save.pots)
})

test("every screen draws, in every bed, with and without motion", async () => {
  for (const calm of [false, true])
    for (const size of [[320, 568], [1280, 800]] as const) {
      const o = await open({ save: fullSave(), size, calm })
      o.frames(1)
      for (const t of ["friends", "pots"]) {
        o.page.one(`.tile.${t}`)?.click()
        o.frames(0.1)
        o.page.one(".close-x")?.click()
      }
      o.play()
      for (let i = 0; i < 5; i++) {
        o.frames(6)
        for (const t of [{ kind: "bed", bed: i }, { kind: "guest", bed: i }, { kind: "seed", bed: i, n: 1 }, { kind: "ground", bed: i, n: 1 }, { kind: "wind", wind: "slow" }] as const) {
          o.hook.news(t)
          o.frames(0.1)
        }
        o.page.one(".tool.place")?.click()
      }
    }
})

test("something new for another bed puts a bud on the way there, and a tap goes to it", async () => {
  const save = fullSave()
  const o = await open({ save: { ...save, pots: save.pots.map((p) => ({ ...p, ways: [0, 0, 0, 0, 0] })), fresh: ["seed:3:1"] } })
  o.play()
  assert.ok(o.page.one(".tool.place.fresh"))
  o.page.one(".tool.place")?.click()
  await o.settle()
  assert.equal(o.pot()?.bed, 3)
  assert.ok(o.page.one(".tool.seed.fresh"), "and there it is on the flower")
  o.page.one(".tool.seed")?.click()
  await o.settle()
  assert.equal(o.pot()?.seed, 1)
  assert.deepEqual(o.stored<SaveData>()?.fresh, [])
})

test("a finger left on the bed while another taps Home: the next round hears every touch", async () => {
  for (const how of ["lifts on the title", "never lifts"]) {
    const o = await open()
    o.play()
    const { x, y } = o.hook.square("tune", 6, 4) as { x: number; y: number }
    o.at("pointerdown", x, y, 7)
    o.page.one(".menu-btn")?.click()
    if (how === "lifts on the title") o.at("pointerup", x, y, 7)
    o.play()
    o.draw("tune", [[1, 1]])
    await o.settle()
    assert.ok(has(o.pot()?.tune ?? [], 1, 1), `${how}: planted`)
    o.draw("tune", [[1, 1]])
    await o.settle()
    assert.equal(has(o.pot()?.tune ?? [], 1, 1), false, `${how}: and pulled`)
  }
})

test("a line carried on from a flower keeps it, and every flower pulled can be brought back", async () => {
  const o = await open()
  o.play()
  // The first bed has a flower at 4, 2.
  o.draw("tune", [[4, 2], [5, 2], [6, 2]])
  await o.settle()
  assert.deepEqual([4, 5, 6].map((c) => has(o.pot()?.tune ?? [], c, 2)), [true, true, true])
  const was = JSON.stringify(o.pot()?.tune)
  for (const c of [5, 6, 4]) o.draw("tune", [[c, 2]])
  await o.settle()
  assert.equal(flowers(o.pot()?.tune ?? [], 8), 1)
  assert.equal(o.page.one(".way-back")?.hidden, false)
  for (let i = 0; i < 3; i++) o.page.one(".way-back")?.click()
  await o.settle()
  assert.equal(JSON.stringify(o.pot()?.tune), was)
  assert.equal(o.page.one(".way-back")?.hidden, true)
})

test("the second tap of a double tap on Play, or on a pot, changes nothing in the bed", async () => {
  // A flower of the kept tune, and an empty square, each just where the finger already is.
  for (const way of [".play", ".pot.chosen"])
    for (const [c, r] of [[0, 0], [1, 4]] as const) {
      const save = fullSave()
      const o = await open({ save })
      o.play()
      const spot = o.hook.square("tune", c, r) as { x: number; y: number }
      o.page.one(".menu-btn")?.click()
      wait()
      if (way !== ".play") {
        o.page.one(".tile.pots")?.click()
        wait()
      }
      o.page.tap(o.page.one(way) as unknown as FakeElement, spot)
      const canvas = o.page.one("canvas") as unknown as FakeElement
      o.page.tap(canvas, spot)
      const tune = async () => {
        o.page.one(".menu-btn")?.click()
        await o.settle()
        return o.pot()?.tune
      }
      assert.deepEqual(await tune(), save.pots[0]?.tune, `${way} at ${c}, ${r}`)
    }
})

test("a guest's round draws its own tune on the bed, and the duet is kept", async () => {
  const save = fullSave()
  const o = await open({ save: { ...save, guest: 5, duets: {} } })
  o.play()
  o.draw("tune", [[1, 4]])
  o.frames(26)
  await o.settle()
  assert.equal(o.stored<SaveData>()?.duets["meadow"], "10", "the cave's dancer has sung in the meadow")
})

test("the game playing itself ends its rounds, each with a score, in about the time game.json says", async () => {
  const o = await open({ pilot: true })
  // As long as the check watches: two and a half rounds.
  o.frames(300)
  const ends = o.of("round.end").map((c) => c.input as number)
  assert.ok(ends.length >= 2, `${ends.length} rounds ended`)
  assert.ok(ends.some((n) => n > 0), `scores ${ends.join(", ")}`)
  assert.ok(o.of("round.begin").length - ends.length <= 1)
})

test("a round's score is what was found in it, not in the ones before", async () => {
  const o = await open()
  o.play()
  o.draw("tune", [[2, 3]])
  o.frames(8)
  o.page.one(".menu-btn")?.click()
  wait()
  o.play()
  o.frames(8)
  o.page.one(".menu-btn")?.click()
  const [first, second] = o.of("round.end").map((c) => c.input as number)
  assert.ok((first as number) > 0)
  assert.equal(second, 0, "nothing more was found")
})

test("a visit that only listens keeps the first pot, or the pot that was chosen, and changes nothing else", async () => {
  const o = await open()
  o.play()
  o.emit("time-up")
  await o.settle()
  assert.equal(o.stored<SaveData>()?.pots.length, 1)

  const full = fullSave()
  const again = await open({ save: full })
  again.play()
  again.frames(2.5)
  again.emit("time-up")
  await again.settle()
  assert.deepEqual(again.stored<SaveData>(), full)

  const other = await open({ save: full })
  other.page.one(".tile.pots")?.click()
  wait()
  const pot = other.page.all(".pot").at(-1)
  pot?.click()
  await other.settle()
  assert.notEqual(other.pot()?.id, full.pots[0]?.id)
  assert.equal(other.stored<SaveData>()?.pots.length, full.pots.length)
})

test("in a frame too low for a finger's squares the bed stays under the bar, and the first touch only chooses", async () => {
  const o = await open({ size: [320, 460] })
  o.play()
  const bed = o.hook.plot()?.beds.tune
  assert.ok(bed?.tight && bed.box.y >= 4 + 54, `the bed begins at ${bed?.box.y}`)
  const planted = () => has(o.pot()?.tune ?? [], 2, 3)
  o.draw("tune", [[2, 3]])
  o.frames(0.1)
  await o.settle()
  assert.equal(planted(), false)
  o.draw("tune", [[2, 3]])
  await o.settle()
  assert.equal(planted(), true)
})

test("the layout walk's fullest save has every tool, each with something new, and drums behind a button on its phone", async () => {
  const o = await open({ size: [832, 384], save: brimSave() })
  o.play()
  assert.equal(o.page.one(".flip")?.hidden, false)
  assert.ok(o.page.one(".tool.place.fresh"))
  o.page.one(".tool.place")?.click()
  assert.equal(o.page.all(".tool").length, 6)
  for (const t of ["seed", "ground", "wind", "place"]) assert.ok(o.page.one(`.tool.${t}.fresh`), t)
  o.page.one(".menu-btn")?.click()
  o.hook.visited()
  o.emit("time-up")
  assert.equal(o.page.all(".end-row").length, 4)
})

test("a dream of the bed that is not up makes the way to it beckon, from the flowers and from the drums", async () => {
  // All but one dance found: the one that is left is dreamed of.
  const left = (d: Dance) => ({ meadow: dancesFor(0).reduce((bits, x) => (x === d ? bits : bits | (1 << DANCES.indexOf(x))), 0).toString(16) })
  for (const [dance, kind] of [["stomp", "drums"], ["bow", "tune"], ["leap", "tune"]] as const)
    for (const showing of ["tune", "drums"] as const) {
      const o = await open({ save: { ...fullSave(), dances: left(dance), pots: fullSave().pots.map((p) => ({ ...p, tune: [1, 0, 0, 0, 4, 0, 0, 0], drums: [0, 0, 0, 0, 0, 0, 0, 0] })) } })
      o.play()
      if (showing === "drums") o.page.one(".flip")?.click()
      o.hook.dream()
      o.frames(0.05)
      assert.deepEqual(o.hook.beckons(), { flip: kind !== showing, wish: dance, showing })
    }
})

test("a dream asked for and put down leaves the guest; two quick touches ask once; and under news it waits to be seen", async () => {
  for (const news of [false, true]) {
    const o = await open({ save: { ...fullSave(), guest: 5 } })
    o.play()
    if (news) o.hook.news({ kind: "wind", wind: "slow" })
    o.page.press("0")
    o.frames(0.2)
    o.page.press("0")
    o.frames(news ? 3.5 : 0.2)
    assert.ok(o.hook.rings() > 0, `the second touch of two does not put it away${news ? ", nor under news" : ""}`)
    o.frames(1.5)
    o.page.press("0")
    o.frames(0.1)
    assert.equal(o.hook.rings(), 0)
    await o.settle()
    assert.equal(o.stored<SaveData>()?.guest, 5)
  }
})

test("the guest is touched, and the next one comes", async () => {
  const o = await open({ save: { ...fullSave(), guest: 5 }, size: [1280, 800] })
  o.play()
  const { stage } = o.hook.plot() as Plot
  o.at("pointerdown", stage.x + stage.w * 0.72, stage.y + stage.h - 20)
  o.at("pointerup", stage.x + stage.w * 0.72, stage.y + stage.h - 20)
  await o.settle()
  assert.notEqual(o.stored<SaveData>()?.guest, 5)
  assert.equal(o.hook.rings(), 0)
})

test("the keys reach the dancer, and a drum is not read out as a flower", async () => {
  const o = await open({ save: fullSave() })
  o.play()
  o.page.press("0")
  o.frames(1.5)
  assert.ok(o.hook.rings() > 0)
  o.page.one(".dancer-spot")?.click()
  o.frames(0.1)
  assert.equal(o.hook.rings(), 0, "Tab and Enter reach it too")
  o.page.press("ArrowUp")
  for (let i = 0; i < 5; i++) o.page.press("ArrowLeft")
  const said: string[] = []
  for (const k of ["ArrowLeft", "ArrowLeft", "ArrowDown", "ArrowDown", "ArrowRight", "ArrowRight"]) {
    o.page.press(k)
    said.push(o.page.one("canvas")?.getAttribute("aria-label") ?? "")
  }
  assert.ok(said.some((x) => /drum|pod/.test(x)), said.join(" | "))
  assert.ok(!said.some((x) => /flower/.test(x)))
})

test("what is put away comes back", async () => {
  const save = brimSave()
  const full = 11
  const o = await open({ save: { ...save, pots: save.pots.slice(0, full).map((p) => ({ ...p, away: false })) } })
  o.page.one(".tile.pots")?.click()
  o.page.one(".tidy")?.click()
  assert.ok(o.page.one(".pot.going"))
  o.page.one(".pot.going")?.click()
  await o.settle()
  const away = () => (o.stored<SaveData>()?.pots ?? []).filter((p) => p.away).map((p) => p.id)
  assert.equal(away().length, 1)
  o.page.one(".tidy")?.click()
  assert.ok(o.page.one(".pot.new"), "there is room for a new one")
  o.page.one(".cellar")?.click()
  const [gone] = away()
  assert.ok(o.page.one(".pot.basket"), "old rakings stand first")
  o.page.all(".pot").at(-1)?.click()
  await o.settle()
  assert.equal(o.pot()?.id, gone)
  assert.equal(away().length, 0)
})

test("each dance a dancer has found is there to be seen again, and the rest are not said", async () => {
  const o = await open({ save: brimSave() })
  o.page.one(".tile.friends")?.click()
  o.page.all(".friend")[2]?.click()
  assert.equal(o.page.all(".step").length, dancesFor(2).length)
  o.page.all(".step")[4]?.click()
  o.frames(1)
  assert.equal(o.page.one(".step.on")?.getAttribute("aria-label"), "The wade")
  o.page.press("Escape")
  assert.ok(o.page.one(".friend"))
  const few = await open({ save: fullSave() })
  few.page.one(".tile.friends")?.click()
  few.page.all(".friend")[2]?.click()
  assert.ok(few.page.all(".step.not-yet").length > 0)
})

test("the last card says the garden is kept only if it is", async () => {
  for (const fails of [false, true]) {
    const o = await open()
    o.play()
    await o.settle()
    if (fails) o.answers.store.push(new Error("no disk"), new Error("no disk"))
    o.draw("tune", [[2, 3]])
    o.emit("time-up")
    for (let i = 0; i < 5; i++) await o.settle()
    assert.equal(o.page.one(".card-title")?.textContent, fails ? "Good night, garden" : "Your garden is kept")
  }
})

test("what is said often has a dozen forms and more, and no two dances have one name", () => {
  for (const list of [GREW, SLEEP]) assert.ok(new Set(list).size >= 12)
  assert.equal(new Set(Object.values(DANCE_NAMES)).size, DANCES.length)
  for (const line of [...GREW, ...SLEEP]) assert.doesNotMatch(line, /\d|minute|second|point|hurry|wrong|try/i)
  assert.ok(GESTURES >= 12)
})

test("every petal and pod stands out from the earth it is in without its color, struck or not, in every bed by day and by night", () => {
  for (const [bed, { day, night }] of LOOKS.entries())
    for (const l of [day, night]) for (const petal of [...l.petals, l.leaf]) assert.ok(contrast(petal, dugEarth(l)) >= 3, `${petal} in bed ${bed}: ${contrast(petal, dugEarth(l)).toFixed(2)}`)
})

test("the full pot leads somewhere in every state a garden can be in, and a tap or two later there is a new pot", async () => {
  const made = (shelf: number, cellar: number) => Array.from({ length: shelf + cellar }, (_, i) => ({ ...(fullSave().pots[0] as SaveData["pots"][number]), id: 1000 + i, raked: [], away: i >= shelf }))
  for (const [shelf, cellar] of [[11, 0], [11, 5], [1, 29], [11, 19], [30, 0], [36, 0], [20, 30], [1, 99], [50, 50]] as const) {
    const o = await open({ save: { ...fullSave(), pots: made(shelf, cellar) } })
    o.page.one(".tile.pots")?.click()
    let taps = 0
    for (; !o.page.one(".pot.new"); taps++) {
      assert.ok(taps < 80, `${shelf} and ${cellar}: no way to a new pot`)
      const before = o.page.one(".pot.full")
      assert.ok(before, `${shelf} and ${cellar}: a full pot, or a new one`)
      before?.click()
      const one = o.page.one(".pot.going")
      assert.ok(one, `${shelf} and ${cellar}: a tap on the full pot leads to pots that can go`)
      one?.click()
      o.page.one(".tidy")?.click()
      if (!o.page.one(".pot.full") && !o.page.one(".pot.new")) o.page.one(".cellar")?.click()
    }
    o.page.one(".pot.new")?.click()
    await o.settle()
    assert.equal(o.of("round.begin").length, 1)
  }
})

test("composted by mistake, a pot is one tap away", async () => {
  const o = await open({ save: brimSave() })
  o.page.one(".tile.pots")?.click()
  o.page.one(".cellar")?.click()
  o.page.one(".compost")?.click()
  const n = () => o.stored<SaveData>()?.pots.length
  o.page.one(".pot.going")?.click()
  await o.settle()
  assert.equal(n(), brimSave().pots.length - 1)
  o.page.one(".pot.undo")?.click()
  await o.settle()
  assert.equal(n(), brimSave().pots.length)
})

test("a moth's page plants its tune in a new pot", async () => {
  const o = await open({ save: { ...fullSave(), pots: fullSave().pots.slice(0, 3) } })
  o.page.one(".tile.moths")?.click()
  o.page.one(".moth-card")?.click()
  o.frames(0.5)
  o.page.one(".hear")?.click()
  o.page.one(".come")?.click()
  await o.settle()
  assert.equal(o.stored<SaveData>()?.pots.length, 4)
  assert.ok(flowers(o.pot()?.tune ?? [], 8) >= 5)
  o.page.press("Escape")
  o.page.one(".tile.moths")?.click()
  o.page.one(".moth-card")?.click()
  o.page.press("Escape")
  assert.ok(o.page.one(".moth-card"), "Escape goes back a page")
})

test("a hat of any cloth is seen on the dark it is shown on, and on every night sky", () => {
  for (const { day, night } of LOOKS) for (const [cloth] of CLOTH) {
    for (const l of [day, night]) assert.ok(contrast(cloth, l.edge) >= 3, `${cloth} on ${l.edge}`)
    assert.ok(contrast(cloth, night.sky[0]) >= 3, `${cloth} on ${night.sky[0]}`)
  }
})

test("the clock can be read on its paper, by day and by night", () => {
  const css = readFileSync(new URL("../style.css", import.meta.url), "utf8")
  const inks = [...css.matchAll(/--ink: (#[0-9a-f]{6})/g)].map((m) => m[1] as string)
  const papers = [...css.matchAll(/--paper: (#[0-9a-f]{6})/g)].map((m) => m[1] as string)
  assert.equal(inks.length, 2)
  for (const [i, ink] of inks.entries()) assert.ok(contrast(ink, papers[i] as string) >= 7)
  assert.match(css, /\.hud-left \{[^}]*background: var\(--paper\);[^}]*color: var\(--ink\)/)
})

test("unasked, a dream is only a sign over the dancer's head: no ring stands in the bed, however long the child plays", async () => {
  const o = await open({ save: fullSave() })
  o.play()
  let dreamed = 0
  for (let i = 0; i < 240; i++) {
    if (i % 9 === 0) o.draw("tune", [[i % 8, (i * 3) % 5]])
    o.frames(0.5)
    if (o.hook.beckons().wish) dreamed++
    assert.equal(o.hook.rings(), 0, `${i / 2} s`)
  }
  assert.ok(dreamed > 0, "it did dream")
})

test("asked by a touch, the dream stands in the bed and stays while it is planted; asked again, or raked, it is put down", async () => {
  const save = { ...fullSave(), dances: { meadow: dancesFor(0).reduce((bits, x) => (x === "bow" ? bits : bits | (1 << DANCES.indexOf(x))), 0).toString(16) } }
  const o = await open({ save: { ...save, pots: save.pots.map((p) => ({ ...p, tune: [16, 0, 0, 0, 0, 0, 0, 0], drums: [0, 0, 0, 0, 0, 0, 0, 0] })) } })
  o.play()
  const touch = () => {
    o.page.press("0")
    o.frames(0.1)
  }
  touch()
  assert.equal(o.hook.rings(), 8)
  // A slow hand: a flower every nine seconds is well over the time a dream is shown for the asking alone.
  for (let c = 0; c < 6; c++) {
    o.draw("tune", [[c, Math.min(c, 7 - c)]])
    o.frames(9)
    // News has the word first; the dream is there when it is told.
    for (let k = 0; k < 20 && o.hook.telling(); k++) o.frames(1)
    o.frames(3)
    assert.equal(o.hook.rings(), 8, `after ${c + 1}`)
  }
  touch()
  assert.equal(o.hook.rings(), 0)
  touch()
  assert.equal(o.hook.rings(), 8)
  o.page.one(".rake")?.click()
  o.frames(0.1)
  assert.equal(o.hook.rings(), 0)
})

test("a raking that must leave the full basket is told, and so is a pot that goes to the cellar by itself", async () => {
  const save = fullSave()
  const text = (n: number) => `0${(n + 4096).toString(16).padStart(16, "0")}`
  const pots = Array.from({ length: 11 }, (_, i) => ({ ...(save.pots[0] as SaveData["pots"][number]), id: 900 + i, away: false, raked: [1, 2, 3, 4].map((n) => text(n).slice(1).replace("0000", "0102")) }))
  const o = await open({ save: { ...save, pots, blown: Array.from({ length: 96 }, (_, i) => text(i + 9)) } })
  o.play()
  o.page.one(".rake")?.click()
  const told: (string | null)[] = []
  for (let i = 0; i < 9; i++) {
    told.push(o.hook.telling())
    o.frames(1)
  }
  assert.ok(told.indexOf("blown") >= 0 && told.indexOf("gone") > told.indexOf("blown"), told.join())
  o.page.one(".menu-btn")?.click()
  o.page.one(".tile.pots")?.click()
  o.page.one(".pot.new")?.click()
  o.frames(0.1)
  assert.equal(o.hook.telling(), "shelved")
})
