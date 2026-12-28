// The game itself, on a page with no browser: what a quick child, a held key
// and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import type { Scuffle } from "../core/sim.ts"
import { bodyOf, HAND, lob } from "../core/sim.ts"
import { YARDS } from "../core/yards.ts"
import { SAVE, type SaveData } from "../save.ts"
import { pullFor, viewOf } from "./aim.ts"
import { startGame } from "./app.ts"
import type { View } from "./scene.ts"
import { Sound } from "./sound.ts"

type Hook = { fort: (on: boolean) => void; hint: () => string | null; win: () => void; start: (i: number) => void; round: () => Scuffle | null; view: () => View; touch: () => readonly { name: string; x: number; y: number; w: number; h: number }[] | null }

function open(options: { readonly load?: Promise<LoadResult>; readonly save?: Partial<SaveData>; readonly w?: number; readonly h?: number } = {}) {
  const page = fakePage()
  Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: options.w ?? 390, innerHeight: options.h ?? 700, devicePixelRatio: 1 })
  // Drawing goes nowhere, but a number that is not one is heard of.
  const g: unknown = new Proxy(() => {}, {
    get: (_, name) => (...args: unknown[]) => {
      for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args.join()})`)
      return { width: 10, addColorStop() {} }
    },
    set: () => true,
  })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade()
  const { load, save } = options
  if (load) {
    // The host's own answer, held back until then: its record has to know of it.
    const { load: answer } = fake.arcade.saves
    fake.arcade.saves.load = async () => {
      fake.answers.load.push(await load)
      return answer()
    }
  }
  else if (save) fake.answers.load.push({ ok: true, save: { data: { ...SAVE.empty(), ...save } as unknown as Json, revision: 1 } })
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  const canvas = page.one("canvas") as FakeElement
  /** A finger: down here, along, and up there. */
  const send = (type: string, x: number, y: number) => {
    for (const l of canvas.listeners.get(type) ?? []) l({ type, clientX: x, clientY: y, pointerId: 1, pointerType: "touch", button: 0, buttons: 1, timeStamp: 0, target: canvas } as unknown as Parameters<typeof l>[0])
  }
  const at = (x: number, y: number): [number, number] => {
    const v = hook().view()
    return [v.x + x * v.k, v.y - y * v.k]
  }
  return { ...fake, page, settle, hook, canvas, send, at }
}
const begun = async (options: Parameters<typeof open>[0] = {}) => {
  const o = open(options)
  await o.settle()
  o.page.one(".play")?.click()
  await o.settle()
  const s = o.hook().round()
  assert.ok(s)
  return { ...o, s }
}

test("Play tapped before the save has come starts the child's own yard, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, stored, hook } = open({ load: new Promise((resolve) => (release = resolve)) })
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  const save = { ...SAVE.empty(), wins: YARDS.map((y, i) => (i < 3 ? y.wins : 0)), rounds: YARDS.map((_, i) => (i < 3 ? 4 : 0)), hat: "holly", gifts: ["hat:holly"] }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.deepEqual(hook().round()?.rivals.map((r) => r.kind.id), YARDS[3]?.rivals.map((r) => r.kind))
  assert.ok(!stored<SaveData>() || stored<SaveData>()?.hat === "holly", JSON.stringify(stored()))
})

test("the last hit and time up a moment later: the win is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8, 1.2]) {
    const { page, of, settle, stored, emit, frames, hook } = await begun()
    hook().win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.equal(stored<SaveData>()?.wins[0], 1, `${wait} s`)
    assert.equal(stored<SaveData>()?.rounds[0], 1)
    assert.equal(of("round.end").length, 1)
    assert.ok(page.one(".end-card"))
  }
})

test("a pull and a let-go is one ball, along the dots; on the press the child already has snow in hand", async () => {
  const { s, send, at, frames } = await begun()
  frames(0.7)
  const r = s.rivals[0]
  assert.ok(r)
  Object.assign(r, { doing: "up", left: 9, up: 1 })
  const v = lob(HAND, bodyOf(r), 1.2, s.wind)
  const k = pullFor(390, 700) / 94
  const [x, y] = at(50, 0)
  send("pointerdown", x, y)
  assert.equal(s.packing, true)
  for (let i = 1; i <= 10; i++) send("pointermove", x - (v.x * k * i) / 10, y + (v.y * k * i) / 10)
  send("pointerup", x - v.x * k, y + v.y * k)
  assert.equal(s.thrown, 1)
  frames(1.6)
  assert.equal(s.score, 1)
  assert.equal(s.thrown, 1)
})

test("pushing the way it should go throws the same as pulling back", async () => {
  const { fromPull } = await import("./aim.ts")
  const a = fromPull(-60, 50, 120, false)
  const b = fromPull(60, -50, 120, true)
  assert.deepEqual([a.x, a.y], [b.x, b.y])
})

test("a tap at somebody is a soft lob at them; a tap on the wall ducks, on the press; a pull from there throws", async () => {
  const { s, send, at, frames } = await begun()
  frames(0.7)
  const spot = at(75, 21)
  send("pointerdown", ...spot)
  send("pointerup", ...spot)
  assert.equal(s.balls[0]?.tossed, true)
  const wall = at(14, 6)
  send("pointerdown", ...wall)
  assert.equal(s.ducking, true)
  send("pointerup", ...wall)
  frames(0.2)
  assert.ok(s.up < 0.1)
  frames(1.2)
  assert.ok(s.up > 0.9, "and up again")
  send("pointerdown", ...wall)
  send("pointermove", wall[0] - 40, wall[1] + 40)
  assert.equal(s.ducking, false)
  send("pointerup", wall[0] - 40, wall[1] + 40)
  assert.equal(s.thrown, 2)
})

test("the keys reach all of it: aim, a bigger ball, a throw, down behind the wall, the menu", async () => {
  const { page, s, frames } = await begun()
  frames(0.7)
  page.press("ArrowUp")
  assert.equal(s.thrown, 0)
  for (let i = 0; i < 6; i++) page.press("ArrowUp", { repeat: true })
  page.press(" ", { held: true })
  frames(1.4)
  assert.equal(s.thrown, 0)
  page.lift(" ")
  assert.equal(s.thrown, 1)
  assert.equal(s.balls[0]?.size, 3)
  // Down for as long as the key is, and up when it is not.
  page.press("c", { held: true })
  frames(1.3)
  assert.equal(s.ducking, true)
  page.lift("c")
  for (let i = 0; i < 40 && s.threatened; i++) frames(0.1)
  frames(1)
  assert.equal(s.ducking, false)
  page.press("Escape")
  assert.ok(page.all("button").some((b) => b.textContent === "Keep going"))
})

test("a pause with Space held, or a finger down, throws nothing", async () => {
  const { page, s, frames, send, at, state, emit } = await begun()
  frames(0.7)
  for (const down of ["key", "finger"] as const) {
    if (down === "key") page.press(" ", { held: true })
    else send("pointerdown", ...at(50, 0))
    assert.equal(s.packing, true, down)
    state.paused = true
    emit("pause")
    if (down === "key") page.lift(" ")
    else send("pointerup", ...at(30, -10))
    state.paused = false
    emit("resume")
    frames(0.5)
    assert.equal(s.packing, false, down)
    assert.equal(s.thrown, 0, down)
  }
})

test("Enter held from the title starts one round, and presses nothing after it", async () => {
  const { page, of, settle, frames, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter", { held: true })
  held()
  hook().win()
  frames(1.2)
  held()
  assert.ok(page.one(".round-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})

test("Start again from the menu: the menu goes, and the new round runs to its bell with nobody playing", async () => {
  const { page, of, frames } = await begun()
  page.one(".menu-btn")?.click()
  page.all("button").find((b) => b.textContent === "Start again")?.click()
  assert.equal(of("round.begin").length, 2)
  assert.equal(page.all("button").filter((b) => b.textContent === "Start again").length, 0)
  frames(70)
  assert.ok(page.one(".round-card"))
})

test("the card: a piece of the fort is picked and stands, what is new is told once, and Play goes on", async () => {
  const { page, settle, frames, hook, stored, of } = await begun()
  hook().win()
  frames(1.2)
  assert.ok(page.one(".won"))
  assert.equal(page.all(".piece").length, 2)
  assert.ok(page.all(".new-thing").length > 0)
  page.all(".piece")[1]?.click()
  await settle()
  assert.equal(stored<SaveData>()?.fort.length, 1)
  assert.equal(page.all(".piece").length, 0)
  assert.ok(!stored<SaveData>()?.news.includes("yard:1"))
  page.one("button.primary")?.click()
  assert.equal(of("round.begin").length, 2)
  assert.equal(hook().round()?.rivals.length, YARDS[1]?.rivals.length)
})

test("a parcel on the card, right, wrong, and with time up under the answer", async () => {
  for (const [outcome, late] of [["correct", false], ["incorrect", false], ["correct", true]] as const) {
    const { page, settle, frames, hook, stored, answers, emit } = await begun({ save: { rests: 9 } })
    hook().win()
    frames(1.2)
    answers.ask.push({ outcome, secondsAdded: 0 })
    page.one(".offer")?.click()
    await settle()
    await settle()
    assert.ok(page.one(".moment-card"), outcome)
    if (late) emit("time-up")
    else {
      frames(3)
      assert.ok(page.one(".round-card"))
      assert.equal(page.one(".offer"), null)
    }
    await settle()
    assert.equal(stored<SaveData>()?.gifts.length, outcome === "correct" ? 1 : 0)
  }
})

test("a stroke is a pull or a push from its start, and a thumb on the wall leaves the other hand free", async () => {
  const { s, send, at, frames } = await begun()
  frames(0.7)
  const [x, y] = at(50, 0)
  send("pointerdown", x, y)
  // Down, and then a slip to the right: still a pull, so it still goes up.
  for (const [dx, dy] of [[4, 40], [27, 80], [70, 80]] as const) send("pointermove", x + dx, y + dy)
  send("pointerup", x + 70, y + 80)
  assert.ok((s.balls[0]?.vy ?? -1) > 0)
})

test("every yard is drawn and played at every size, and what is touched is a finger wide and in the frame", async () => {
  for (const [w, h] of [[320, 568], [390, 844], [568, 276], [844, 390], [768, 1024], [1280, 800]] as const) {
    const { hook, frames, settle } = open({ w, h, save: { wins: YARDS.map(() => 6), rounds: YARDS.map(() => 9), seen: 0, fort: ["bank", "tower", "flag", "vane", "spire", "star"] } })
    await settle()
    for (const i of YARDS.keys()) {
      hook().start(i)
      frames(2)
      // What is really hit, not the box drawn round it: a small ball anywhere across a finger's width.
      const { k } = hook().view()
      for (const r of hook().round()?.rivals ?? []) assert.ok((r.kind.wide + 1.7) * 2 * k >= 44, `${r.kind.name} at ${w} by ${h}: ${((r.kind.wide + 1.7) * 2 * k).toFixed(0)}`)
      for (const t of hook().touch() ?? []) {
        assert.ok(t.w >= 44 && t.h >= 44, `${t.name} at ${w} by ${h}: ${t.w.toFixed(0)} by ${t.h.toFixed(0)}`)
        assert.ok(t.x > -8 && t.x + t.w < w + 8 && t.y > 0 && t.y + t.h < h, `${t.name} in ${YARDS[i]?.name} at ${w} by ${h}`)
      }
    }
    for (const i of [0, 12]) {
      hook().start(i)
      hook().fort(true)
      const [f] = hook().touch() ?? []
      assert.ok(f && f.x >= 0 && f.y >= 0 && f.x + f.w <= w && f.y + f.h <= h, `the fort in ${YARDS[i]?.name} at ${w} by ${h}: ${JSON.stringify(f)}`)
      hook().fort(false)
    }
    const v = viewOf({ x: 0, y: 0, w, h }, w, h)
    assert.ok(v.k > 1.5)
  }
})

test("a yard's name fits its tile on the smallest screen: no word of it is wider than the tile, in the widest font there is", () => {
  // Widths of DejaVu Sans Bold, a Linux machine's font, in hundredths of the size. The names are 11 px there, and a tile 55 px inside (568 by 276).
  const wide: Readonly<Record<string, number>> = { "'": 31, B: 76, D: 83, F: 68, G: 82, H: 84, L: 64, M: 100, N: 84, O: 85, P: 73, R: 77, S: 72, T: 68, W: 110, Y: 72, a: 67, b: 72, c: 59, d: 72, e: 68, f: 44, g: 72, h: 71, i: 34, k: 67, l: 34, m: 104, n: 71, o: 69, p: 72, q: 72, r: 49, s: 60, t: 48, u: 71, w: 92, x: 65, y: 65 }
  for (const y of YARDS) for (const word of y.name.split(" ")) {
    const px = [...word].reduce((n, c) => n + (wide[c] ?? Number.NaN), 0) * 0.11
    assert.ok(px < 54, `${word}: ${px.toFixed(0)} px`)
  }
})

/** What was sounded while `run` ran, by name. */
async function sounded(run: () => Promise<void>): Promise<Record<string, number>> {
  const heard: Record<string, number> = {}
  const own = Sound.prototype as unknown as Record<string, (...args: unknown[]) => void>
  const was = { ...Object.fromEntries((["throw", "duck", "hit"] as const).map((k) => [k, own[k] as (...args: unknown[]) => void])) }
  for (const k of Object.keys(was)) own[k] = (...args) => {
    // Theirs is not the child's.
    if (k !== "throw" || args[1] === true) heard[k] = (heard[k] ?? 0) + 1
  }
  try {
    await run()
  } finally {
    Object.assign(own, was)
  }
  return heard
}

test("one pull is one sound; the first lesson goes with the first throw and stays gone; at the first ball that comes a hand is at the wall", async () => {
  const { s, send, at, frames, hook, settle, stored } = await begun()
  frames(1)
  assert.equal(hook().hint(), "throwing")
  const [x, y] = at(50, 0)
  const heard = await sounded(async () => {
    send("pointerdown", x, y)
    send("pointermove", x - 30, y + 30)
    frames(0.2)
    send("pointerup", x - 60, y + 50)
    frames(0.2)
  })
  assert.equal(s.thrown, 1)
  assert.equal(heard["throw"], 1)
  await settle()
  let ducking = false
  for (let i = 0; i < 900 && !ducking; i++) {
    frames(1 / 30)
    assert.notEqual(hook().hint(), "throwing")
    ducking = hook().hint() === "ducking"
    if (ducking) assert.ok(s.coming)
  }
  assert.ok(ducking, "the wall was shown")
  const wall = at(14, 6)
  send("pointerdown", ...wall)
  send("pointerup", ...wall)
  frames(0.1)
  assert.equal(hook().hint(), null)
  await settle()
  hook().win()
  await settle()
  assert.equal((stored<SaveData>()?.seen ?? 0) & 3, 3, "both are kept as shown")
})

test("let go with no snow: one small sound, and nothing flies", async () => {
  const { s, send, at, frames } = await begun()
  frames(0.7)
  s.pile = 0
  const [x, y] = at(50, 0)
  const heard = await sounded(async () => {
    send("pointerdown", x, y)
    send("pointermove", x - 60, y + 50)
    send("pointerup", x - 60, y + 50)
    frames(0.3)
  })
  assert.equal(s.thrown, 0)
  assert.deepEqual(heard, { duck: 1 })
})

test("on keys: left and right go to a wall, Space throws there, and the same again hits again", async () => {
  const { page, s, frames } = await begun()
  frames(0.7)
  const r = s.rivals[0] as Scuffle["rivals"][number]
  for (const spot of [2, 0, 1, 1, 1] as const) {
    Object.assign(r, { doing: "up", left: 9, up: 1, spot, here: 0 })
    s.rivals.splice(1)
    for (let i = 0; i < 2; i++) page.press("ArrowLeft")
    for (let i = 0; i < spot; i++) page.press("ArrowRight")
    page.press(" ")
    page.lift(" ")
    const had = s.score
    frames(1.6)
    if (s.over === null) assert.equal(s.score, had + 1, `at ${spot}`)
  }
})

test("Escape on the card goes home", async () => {
  const { page, frames, hook } = await begun()
  hook().win()
  frames(1.2)
  assert.ok(page.one(".round-card"))
  frames(1)
  page.press("Escape")
  assert.ok(page.one(".tile.yards"))
})
