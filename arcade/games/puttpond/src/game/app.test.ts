// The game itself, on a page with no browser: what a finger, a held key, a
// slow load and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { GROWN_HOLES, holeAt, roundOf, TODAY_FROM } from "../core/gardens.ts"
import { foresee, type Roll, type Shot, size, type Spot } from "../core/sim.ts"
import { fullSave } from "../full.ts"
import { SAVE, type SaveData } from "../save.ts"
import { startGame } from "./app.ts"
import { courseAngle, fitHole, longPull, pulled, roomFor, toCourse, toScreen, type View } from "./table.ts"

type State = { now: { n: number; at: Spot; strokes: number; did: number; laid: number; live: { walls: readonly unknown[] }; done: boolean; before: readonly number[] } | null; roll: Roll | null; aim: { shot: Shot; by: string } | null; hint: Shot | null; carry: object | null; opens: boolean; view: View; tick: number }
type Hook = { state: () => State; shoot: (shot: Shot) => void; go: (n: number) => void; win: () => void; sink: () => void; strokes: (n: number) => void; touch: () => readonly { x: number; y: number; w: number; h: number }[] | null }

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

test("held still, the strength swings; lifting never hits; a tap on the acorn does, a tap beside puts it down", async () => {
  const { at, play, s, frames } = await open()
  play()
  frames(0.5)
  const [x, y] = toScreen(s().view, holeAt(0).hole.cup)
  const hold = () => {
    at("pointerdown", x, y)
    frames(0.8)
    assert.equal(s().aim?.by, "hold")
    at("pointerup", x, y)
  }
  hold()
  const power = s().aim?.shot.power
  frames(1)
  assert.equal(s().now?.strokes, 0, "lifting is not a stroke")
  assert.equal(s().aim?.shot.power, power, "it stands")
  at("pointerdown", x, y)
  at("pointerup", x, y)
  assert.equal(s().aim, null)
  hold()
  const [bx, by] = toScreen(s().view, s().now?.at as Spot)
  at("pointerdown", bx, by)
  at("pointerup", bx, by)
  assert.equal(s().now?.strokes, 1)
  assert.ok((s().roll as Roll).vy < 0)
})

test("a finger that rests, however long, and then pulls is a pull: away from the finger", async () => {
  for (const wait of [0.3, 0.5, 2]) {
    const { at, play, s, frames } = await open()
    play()
    frames(0.5)
    const [x, y] = toScreen(s().view, s().now?.at as Spot)
    at("pointerdown", x, y - 60)
    frames(wait)
    at("pointermove", x + 2, y - 30)
    frames(0.1)
    at("pointermove", x + 2, y)
    assert.equal(s().aim?.by, "pull")
    at("pointerup", x + 2, y)
    assert.ok((s().roll as Roll).vy < 0, `after ${wait} s it goes up the garden`)
  }
})

test("a pull is as strong as it gets from anywhere: from the acorn by a bank, and from open ground", async () => {
  const { play, s } = await open()
  play()
  const { view } = s()
  const frame = { w: 320, h: 568 }
  for (const [x, y] of [toScreen(view, holeAt(0).hole.tee), [160, 300], [160, 500], [70, 300]] as const) {
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const room = roomFor(frame, x, y, dx, dy)
      if (room < 58) continue
      assert.equal(pulled(view, dx * room, dy * room, room)?.power, 1, `${x}, ${y} to ${dx}, ${dy}`)
    }
  }
})

test("looking in on other holes loses no place: a dozen half played, and the round's blossoms", async () => {
  const { tee } = holeAt(5).hole
  const mine = { n: 5, day: "", x: Math.round(tee[0] * 10), y: Math.round(tee[1] * 10), strokes: 2, nudged: false, hops: 0, did: 0, log: 0, blooms: [3, 2] }
  const others = Array.from({ length: 23 }, (_, k) => ({ ...mine, n: 200 + k, blooms: [] }))
  const { hook, s, at, rest, frames, settle, kept } = await open({ save: { ...SAVE.empty(), way: 5, left: [...others, mine] } })
  for (const n of [0, 1, 2, 3, 4]) {
    hook.go(n)
    frames(0.6)
    at("pointerdown", 200, 200)
    at("pointermove", 200, 222)
    at("pointerup", 200, 222)
    rest()
  }
  await settle()
  assert.deepEqual(kept()?.left.find((l) => l.n === 5), mine)
  hook.go(5)
  assert.deepEqual([s().now?.strokes, s().now?.before], [2, [3, 2]])
})

test("a stroke still rolling is a stroke taken: closed or timed out in the middle, it ends where it would have", async () => {
  const one = await open()
  one.play()
  one.frames(0.5)
  one.at("pointerdown", 200, 200)
  one.at("pointermove", 190, 240)
  one.at("pointerup", 190, 240)
  one.frames(0.1)
  assert.ok(one.s().roll)
  one.emit("time-up")
  await one.settle()
  const two = await open()
  two.play()
  two.frames(0.5)
  two.at("pointerdown", 200, 200)
  two.at("pointermove", 190, 240)
  two.at("pointerup", 190, 240)
  two.rest()
  await two.settle()
  assert.equal(one.kept()?.left[0]?.strokes ?? "in", two.kept()?.left[0]?.strokes ?? "in")
  assert.deepEqual(one.kept()?.left, two.kept()?.left)
  assert.equal(one.kept()?.way, two.kept()?.way)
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
  assert.ok((s().aim?.shot.angle as number) > first.angle && (s().aim?.shot.power as number) > first.power && first.power < 0.2)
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
  const [cx, cy] = holeAt(13).hole.way[1] as Spot
  const tee: Spot = [Math.round(cx * 10) / 10, Math.round(cy * 10) / 10]
  const save: SaveData = { ...SAVE.empty(), way: 13, shell: "mint", gifts: ["shell:mint"], left: [{ n: 13, day: "", x: Math.round(cx * 10), y: Math.round(cy * 10), strokes: 2, nudged: false, hops: 0, did: 0, log: 0, blooms: [3] }] }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual([s().now?.n, s().now?.at, s().now?.strokes, s().now?.before], [13, tee, 2, [3]])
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

test("the snail says nothing until a child has missed; then shows a way; and carries it after six", async () => {
  const { play, page, s, hook, frames, kept, settle, at } = await open({ save: { ...SAVE.empty(), way: 20 } })
  play()
  frames(0.5)
  page.one(".snail-btn")?.click()
  assert.equal(s().hint, null)
  hook.strokes(2)
  page.one(".snail-btn")?.click()
  assert.ok(s().hint)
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

test("a log is laid by a tap or by its button, before the first stroke and not after, and is there tomorrow", async () => {
  const n = 19 * 9
  const { hole } = holeAt(n)
  const { hook, s, page, at, frames, settle, kept, play } = await open({ save: { ...SAVE.empty(), way: n } })
  play()
  frames(0.6)
  const [a, b, c, d] = hole.logs[0] as readonly [number, number, number, number]
  const [x, y] = toScreen(s().view, [(a + c) / 2, (b + d) / 2])
  at("pointerdown", x, y)
  at("pointerup", x, y)
  assert.equal(s().now?.laid, 0)
  assert.equal(s().now?.live.walls.length, hole.walls.length + 1)
  await settle()
  const back = await open({ save: kept() as SaveData })
  back.play()
  assert.equal(back.s().now?.laid, 0)
  back.page.one(".log-btn")?.click()
  assert.notEqual(back.s().now?.laid, 0)
  back.hook.strokes(1)
  const laid = back.s().now?.laid
  back.page.one(".log-btn")?.click()
  assert.equal(back.s().now?.laid, laid)
  assert.ok(hook && page)
})

test("a place kept in no lane at all is not played from", async () => {
  const { play, s } = await open({ save: { ...SAVE.empty(), way: 4, left: [{ n: 4, day: "", x: 5, y: 5, strokes: 3, nudged: false, hops: 0, did: 0, log: 0, blooms: [] }] } })
  play()
  assert.deepEqual([s().now?.at, s().now?.strokes], [holeAt(4).hole.tee, 0])
})

test("lanterns lit are lit tomorrow", async () => {
  const one = holeAt(72)
  const { play, s } = await open({ save: { ...SAVE.empty(), way: 72, left: [{ n: 72, day: "", x: Math.round(one.hole.tee[0] * 10), y: Math.round(one.hole.tee[1] * 10), strokes: 2, nudged: false, hops: 0, did: 1, log: 0, blooms: [] }] } })
  play()
  assert.equal(s().now?.did, 1)
  assert.equal(one.hole.stops[0]?.kind, "lamp")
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
  // Until its things have been met, it is shut.
  const early = await open({ save: { ...SAVE.empty(), way: TODAY_FROM - 1 } })
  assert.equal((early.page.one(".tile.today") as unknown as { disabled: boolean }).disabled, true)
  early.page.one(".tile.today")?.click()
  assert.equal(early.s().now, null)
  const { page, hook, s, settle, kept, of } = await open({ save: { ...SAVE.empty(), way: TODAY_FROM } })
  page.one(".tile.today")?.click()
  assert.equal(s().now?.n, -1)
  hook.sink()
  await settle()
  assert.equal(kept()?.day.best, 3)
  assert.equal(kept()?.way, TODAY_FROM)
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

test("a round the clock ends before any stroke stores what a child has, and changes none of it", async () => {
  const full = fullSave()
  const { play, s, frames, emit, settle, kept } = await open({ save: full })
  play()
  frames(0.6)
  // The half-played hole is taken up where it lay.
  assert.deepEqual([s().now?.n, s().now?.strokes, s().now?.did, s().now?.before], [full.way, 3, full.left[0]?.did, [2, 3]])
  assert.ok(size((s().now?.at[0] ?? 0) - (full.left[0]?.x ?? 0) / 10, (s().now?.at[1] ?? 0) - (full.left[0]?.y ?? 0) / 10) < 0.01)
  assert.equal(kept() ?? null, null, "nothing was stored on the way")
  emit("time-up")
  await settle()
  assert.deepEqual(kept(), full)
})

test("the hand goes on teaching after a stroke that went astray, and stops after one that got nearer", async () => {
  const { play, hook, frames, rest, settle, s, kept } = await open()
  play()
  frames(0.5)
  // Down, into the bank behind the tee.
  hook.shoot({ angle: Math.PI / 2, power: 0 })
  rest()
  await settle()
  assert.equal(s().now?.strokes, 1)
  assert.equal(kept()?.seen, 0)
  hook.shoot({ angle: -Math.PI / 2, power: 0.3 })
  rest()
  await settle()
  assert.equal(kept()?.seen, 1)
})

test("past par the bar says how many strokes more, and keeps one line however many", async () => {
  const { play, hook, page } = await open()
  play()
  const caps = () => page.one(".caps") as unknown as FakeElement
  assert.equal(caps().children.length, holeAt(0).par)
  hook.strokes(holeAt(0).par + 12)
  assert.equal(caps().children.length, 2)
  assert.equal(caps().textContent, "+12")
})

test("time up just after a win: what the host is told counts that hole", async () => {
  const { play, hook, emit, of } = await open()
  play()
  hook.sink()
  emit("time-up")
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("the menu opens from the winning stroke on, and Home from there keeps the hole and counts it", async () => {
  const { play, hook, page, frames, kept, settle, of } = await open()
  play()
  hook.sink()
  frames(0.4)
  page.one(".menu-btn")?.click()
  assert.ok(page.one(".sheet-card"))
  // Nothing to start over: it is won.
  assert.equal(page.all(".secondary").length, 1)
  ahead += 600
  page.one(".secondary")?.click()
  await settle()
  assert.ok(page.one(".play"))
  assert.equal(kept()?.way, 1)
  assert.deepEqual(of("round.end").map((c) => c.input), [3])
})

test("a line that stands is shown how to be hit, until a child has done it once", async () => {
  const { at, play, s, frames, kept, settle } = await open()
  play()
  frames(0.6)
  const [x, y] = toScreen(s().view, holeAt(0).hole.cup)
  at("pointerdown", x, y)
  frames(0.8)
  at("pointerup", x, y)
  assert.equal((kept()?.seen ?? 0) & 2, 0)
  const [bx, by] = toScreen(s().view, s().now?.at as Spot)
  at("pointerdown", bx, by)
  at("pointerup", bx, by)
  await settle()
  assert.equal((kept()?.seen ?? 0) & 2, 2)
})

test("from the far gardens on a round is two holes, and its card shows both", async () => {
  const { page, hook, of } = await open({ save: { ...SAVE.empty(), way: 146 } })
  assert.equal(roundOf(146).first, 146)
  page.one(".play")?.click()
  hook.win()
  assert.equal(page.all(".trip").length, 2)
  assert.equal(of("round.end").length, 1)
})

test("up to seven caps are drawn one by one; a higher par is one cap and its number", async () => {
  const { hook, page, s } = await open({ save: { ...SAVE.empty(), way: GROWN_HOLES } })
  const drawn = new Set<string>()
  for (let n = 0; n < GROWN_HOLES; n++) {
    const { par } = holeAt(n)
    if (drawn.has(String(par))) continue
    drawn.add(String(par))
    hook.go(n)
    assert.equal(s().now?.n, n)
    const caps = page.one(".caps") as unknown as FakeElement
    assert.equal(caps.children.length, par > 7 ? 2 : par, `par ${par}`)
    if (par > 7) assert.equal(caps.textContent, String(par))
  }
  assert.ok(drawn.has("7"))
})
