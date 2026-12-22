// The game itself, on a page with no browser: what a finger, a held key, a
// slow load and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { GROWN_HOLES, holeAt } from "../core/gardens.ts"
import { foresee, type Roll, type Shot, size, type Spot } from "../core/sim.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"
import { courseAngle, fitHole, longPull, pulled, toCourse, toScreen, type View } from "./table.ts"

type State = { now: { n: number; at: Spot; strokes: number; done: boolean; before: readonly number[] } | null; roll: Roll | null; aim: { shot: Shot; by: string } | null; hint: Shot | null; carry: object | null; view: View; tick: number }
type Hook = { state: () => State; go: (n: number) => void; win: () => void; sink: () => void; strokes: (n: number) => void; touch: () => readonly { x: number; y: number; w: number; h: number }[] | null }

let ahead = 0
const real = performance.now.bind(performance)
performance.now = () => real() + ahead

async function open({ load, save, frame = [320, 568], calm = false }: { load?: Promise<LoadResult>; save?: SaveData; frame?: readonly [number, number]; calm?: boolean } = {}) {
  const page = fakePage()
  Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: frame[0], innerHeight: frame[1] })
  // Drawing goes nowhere, but every number in it must be one.
  const g: unknown = new Proxy({}, { get: (_, k) => (...args: unknown[]) => {
    for (const a of args) assert.ok(typeof a !== "number" || Number.isFinite(a), `${String(k)}(${args.join(", ")})`)
    return { width: 10 }
  }, set: () => true })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(FakeElement.prototype, { setPointerCapture: () => {} })
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade({ settings: { reducedMotion: calm } })
  if (load) fake.arcade.saves.load = () => load
  else if (save) fake.answers.load.push({ ok: true, save: { data: save as unknown as Json, revision: 1 } })
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  if (!load) await settle()
  const canvas = page.one("canvas") as unknown as FakeElement
  const hook = (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  let clock = 0
  const at = (type: string, x: number, y: number, id = 1) => {
    clock += 100
    for (const l of canvas.listeners.get(type) ?? []) l({ clientX: x, clientY: y, pointerId: id, pointerType: "touch", button: 0, buttons: 1, timeStamp: clock } as never)
  }
  const play = () => {
    page.one(".play")?.click()
    ahead += 600
  }
  /** Until it lies still. */
  const rest = () => {
    for (let i = 0; i < 1500 && hook.state().roll; i++) fake.frames(1 / 60)
  }
  return { ...fake, page, settle, hook, at, play, rest, s: () => hook.state(), kept: () => fake.stored<SaveData>() }
}

test("a pull hits it, the other way, where the dots said; a small one is let go of", async () => {
  for (const frame of [[320, 568], [568, 276]] as const) {
    const { at, play, rest, s, frames } = await open({ frame })
    play()
    frames(0.5)
    at("pointerdown", 200, 200)
    at("pointermove", 205, 206)
    at("pointerup", 205, 206)
    assert.equal(s().now?.strokes, 0)
    // From anywhere: here from the middle of the bed.
    const { view } = s()
    const away = view.turned ? [-60, 4] as const : [4, 60] as const
    at("pointerdown", 200, 200)
    at("pointermove", 200 + away[0], 200 + away[1])
    const { aim, tick, now } = s()
    assert.ok(aim && now)
    const dots = foresee(holeAt(0).hole, now.at, aim.shot, tick)
    at("pointerup", 200 + away[0], 200 + away[1])
    assert.equal(s().now?.strokes, 1)
    const roll = s().roll as Roll
    assert.ok(roll.vy < 0, "up the garden")
    const been: Spot[] = []
    const step = roll.step.bind(roll)
    roll.step = (tell) => {
      step(tell)
      been.push([roll.x, roll.y])
    }
    rest()
    for (const d of dots) assert.ok(been.some((b) => b[0] === d[0] && b[1] === d[1]), "a dot it did not pass")
  }
})

test("held still, the strength swings; let go, it is hit toward the finger", async () => {
  const { at, play, s, frames } = await open()
  play()
  frames(0.5)
  const [x, y] = toScreen(s().view, holeAt(0).hole.cup)
  at("pointerdown", x, y)
  frames(0.6)
  const first = s().aim?.shot.power as number
  assert.equal(s().aim?.by, "hold")
  frames(0.4)
  assert.ok((s().aim?.shot.power as number) > first)
  at("pointerup", x, y)
  assert.equal(s().now?.strokes, 1)
  assert.ok((s().roll as Roll).vy < 0)
})

test("the keys do all of it: the first shows the line, the arrows change it, Space hits once however long it is held", async () => {
  const { page, play, s, frames, hook } = await open()
  play()
  frames(0.5)
  page.press("ArrowLeft")
  const first = s().aim?.shot as Shot
  assert.equal(s().now?.strokes, 0)
  page.press("ArrowRight")
  page.press("ArrowUp")
  assert.ok((s().aim?.shot.angle as number) > first.angle && (s().aim?.shot.power as number) > first.power)
  page.press(" ", { held: true })
  for (let i = 0; i < 200; i++) {
    page.press(" ", { repeat: true })
    frames(1 / 30)
  }
  assert.equal(s().now?.strokes ?? 1, s().now?.n === 0 ? 1 : 0)
  page.press("Escape")
  assert.ok(page.one(".sheet-card"))
  page.press("Escape")
  assert.equal(page.one(".sheet-card"), null)
  hook.sink()
})

test("Play tapped before the save has come starts at the child's own hole, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, s, kept } = await open({ load: new Promise((resolve) => (release = resolve)) })
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  const save: SaveData = { ...SAVE.empty(), way: 13, shell: "mint", gifts: ["shell:mint"], left: [{ n: 13, day: "", x: 500, y: 800, strokes: 2, blooms: [3] }] }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual([s().now?.n, s().now?.at, s().now?.strokes, s().now?.before], [13, [50, 80], 2, [3]])
  assert.ok(!kept() || kept()?.shell === "mint")
})

test("where it lies is kept after every stroke, and the next visit goes on from there", async () => {
  const one = await open()
  one.play()
  one.frames(0.5)
  one.at("pointerdown", 200, 200)
  one.at("pointermove", 200, 225)
  one.at("pointerup", 200, 225)
  one.rest()
  await one.settle()
  const at = one.s().now?.at as Spot
  const two = await open({ save: one.kept() as SaveData })
  two.play()
  const back = two.s().now
  assert.equal(back?.strokes, 1)
  assert.ok(size((back?.at[0] ?? 0) - at[0], (back?.at[1] ?? 0) - at[1]) < 0.1)
})

test("in the cup and time up a moment later: the hole is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8, 1.6]) {
    const { play, hook, frames, emit, settle, kept, page, of } = await open()
    play()
    hook.sink()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(kept()?.way, 1, `${wait} s`)
    assert.equal(kept()?.blooms[0], 3)
    assert.ok(page.one(".end-card"))
    assert.equal(of("round.begin").length, of("round.end").length)
  }
})

test("three holes, a card, and Next goes on; what is new is on the card", async () => {
  const { play, hook, page, settle, kept, s, of } = await open()
  play()
  hook.win()
  await settle()
  assert.ok(page.one(".round-card"))
  assert.equal(page.all(".new-thing").length, 1)
  assert.deepEqual(kept()?.told, ["plant:moon-daisy"])
  assert.equal(of("round.end").length, 1)
  ahead += 600
  page.one(".primary")?.click()
  assert.equal(s().now?.n, 3)
})

test("Enter held from the title starts one round, and presses nothing after it", async () => {
  const { page, of, hook, frames } = await open()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  hook.win()
  frames(1)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("the snail shows a way before six strokes, and carries it after", async () => {
  const { play, page, s, hook, frames, kept, settle, at } = await open({ save: { ...SAVE.empty(), way: 20 } })
  play()
  frames(0.5)
  page.one(".snail-btn")?.click()
  assert.ok(s().hint)
  assert.equal(s().now?.strokes, 0)
  // A tap anywhere else is only a tap.
  at("pointerdown", 160, 5)
  at("pointerup", 160, 5)
  assert.equal(s().carry, null)
  hook.strokes(6)
  page.one(".snail-btn")?.click()
  assert.ok(s().carry)
  frames(1.5)
  const lies = s().now?.at as Spot
  const { cup } = holeAt(20).hole
  assert.ok(size(lies[0] - cup[0], lies[1] - cup[1]) < 16)
  await settle()
  assert.equal(kept()?.left[0]?.strokes, 6)
})

test("every hole is whole on every screen, and a place on it is the same both ways", async () => {
  for (const area of [{ x: 4, y: 68, w: 312, h: 492 }, { x: 162, y: 14, w: 396, h: 256 }, { x: 270, y: 22, w: 994, h: 764 }, { x: 10, y: 90, w: 748, h: 900 }]) {
    const v = fitHole(area)
    for (const p of [[0, 0], [100, 150], [100, 0], [0, 150]] as const) {
      const [x, y] = toScreen(v, p)
      assert.ok(x >= area.x - 0.01 && x <= area.x + area.w + 0.01 && y >= area.y - 0.01 && y <= area.y + area.h + 0.01)
      const back = toCourse(v, x, y)
      assert.ok(size(back[0] - p[0], back[1] - p[1]) < 1e-9)
    }
    // Straight up the garden on the course is away from the pull on the screen.
    const pull = pulled(v, v.turned ? -500 : 0, v.turned ? 0 : 500)
    assert.ok(pull && pull.power === 1 && Math.abs(Math.sin(pull.angle) + 1) < 1e-9)
    assert.ok(longPull(v) <= 190 && Number.isFinite(courseAngle(v, 1)))
  }
})

test("every page opens and comes back, on a full save, with every hole and look drawn", async () => {
  const { page } = await open({ save: { ...SAVE.empty(), way: GROWN_HOLES + 4, rounds: 200, holes: 400, allBlooms: 900, aces: 90, hops: 60 }, calm: true })
  for (const name of ["gardens", "looks", "plants"]) {
    ahead += 600
    page.one(`.tile.${name}`)?.click()
    for (let i = 0; i < 17; i++) {
      ahead += 600
      page.one(".turn.nxt")?.click()
    }
    assert.ok(page.one(".page-head"), name)
    page.press("Escape")
    assert.ok(page.one(".play"), name)
  }
})

test("the day's hole is one hole, and a round of its own", async () => {
  const { page, hook, s, settle, kept, of } = await open()
  page.one(".tile.today")?.click()
  assert.equal(s().now?.n, -1)
  hook.sink()
  await settle()
  assert.equal(kept()?.day.best, 3)
  assert.equal(kept()?.way, 0)
  assert.equal(of("round.end").length, 1)
})

test("two minutes of careless pulling, stopped and started: no error, no dead end", async () => {
  const { page, play, at, s, frames, emit } = await open({ save: { ...SAVE.empty(), way: 40 } })
  play()
  let seen = 0
  for (let i = 0; i < 400; i++) {
    const [dx, dy] = [Math.sin(i * 7.3) * (30 + (i % 5) * 22), Math.cos(i * 7.3) * (30 + (i % 5) * 22)]
    at("pointerdown", 160, 300)
    at("pointermove", 160 + dx, 300 + dy)
    if (i % 17 === 0) emit("pause")
    if (i % 17 === 0) emit("resume")
    at("pointerup", 160 + dx, 300 + dy)
    frames(0.6)
    if (page.one(".round-card")) {
      ahead += 600
      page.one(".primary")?.click()
    }
    if (i % 9 === 0) page.one(".snail-btn")?.click()
    seen = Math.max(seen, s().now?.n ?? 0)
  }
  assert.ok(seen >= 42, `only to hole ${seen}`)
})
