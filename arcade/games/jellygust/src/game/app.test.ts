// The game itself, on a page with no browser: what a quick child, a held key,
// a finger and a host that runs out of time do to it.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json, LoadResult } from "../../../../kit/src/index.ts"
import { centerOf, fitGrid } from "../../../../parts/grid/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { FakeElement, fakePage } from "../../../../parts/shell/page.ts"
import { ALONG, BELL, type Board, COLS, colAt, PAIRS, type Played, UPDOWN, WHIRL } from "../core/board.ts"
import { WORDS } from "./words.ts"
import { SAVE, type SaveData } from "../save.ts"
import { drawWay } from "./art.ts"
import { startGame } from "./app.ts"
import { ALL_SEEN, usedBit } from "./seam.ts"
import { edgeMarks, type Stage } from "./stage.ts"

type Hook = { windy: () => void; swap: (a: number, b: number) => void; win: () => void; fullest: (news: readonly string[]) => void; lose: () => void; start: (n: number) => void; board: () => Board | null; stage: Stage; at: (c: number) => { x: number; y: number } }

function open(load?: Promise<LoadResult> | Partial<SaveData>, size: readonly [number, number] = [390, 844], pilot = false) {
  const page = fakePage()
  Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: size[0], innerHeight: size[1], devicePixelRatio: 1 })
  // Drawing goes nowhere, but what is written is noted with its size and its place.
  const wrote: { text: string; x: number; y: number; px: number }[] = []
  const strokes = { n: 0 }
  let px = 10
  const wide = (text: string) => ({ width: text.length * px * 0.58, addColorStop: () => {} })
  const g: unknown = new Proxy(() => {}, {
    get: (_, k) => (k === "measureText" ? wide : k === "fillText" ? (text: string, x: number, y: number) => void wrote.push({ text, x, y, px }) : k === "stroke" ? () => void strokes.n++ : () => ({ width: 10, addColorStop: () => {} })),
    set: (_, k, v) => {
      if (k === "font") px = Number(/([\d.]+)px/.exec(String(v))?.[1] ?? 10)
      return true
    },
  })
  FakeElement.prototype.getContext = () => g as null
  Object.assign(globalThis, { ResizeObserver: class { observe() {} }, getComputedStyle: () => ({ fontSize: "40px" }) })
  const fake = fakeArcade(pilot ? { settings: { pilot: true } } : {})
  if (load instanceof Promise) {
    // Late, but by the host's own way: it knows what it holds when a store comes.
    const { load: ask } = fake.arcade.saves
    fake.arcade.saves.load = async () => {
      fake.answers.load.push(await load)
      return ask()
    }
  }
  else if (load) fake.answers.load.push({ ok: true, save: { data: { ...SAVE.empty(), ...load } as unknown as Json, revision: 1 } })
  // The same deals every time: a lucky first swap would finish the first level.
  const chance = new Rng(11)
  Math.random = () => chance.next()
  startGame(fake.arcade, page.root)
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const hook = () => (globalThis as unknown as { arcadeTest: Hook }).arcadeTest
  /** Until everything is at rest. */
  const rest = () => {
    for (let i = 0; i < 400 && (hook().stage.busy || i < 40); i++) fake.frames(1 / 60)
  }
  const board = () => hook().board() as Board
  const drag = (from: number, dx: number, dy: number, steps = 6) => {
    const canvas = page.one("canvas") as FakeElement
    const p = hook().at(from)
    const send = (type: string, x: number, y: number) => {
      for (const l of canvas.listeners.get(type) ?? []) l({ type, key: "", detail: 0, clientX: x, clientY: y, pointerId: 1, pointerType: "touch", button: 0, target: canvas, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} } as never)
    }
    send("pointerdown", p.x, p.y)
    for (let i = 1; i <= steps; i++) send("pointermove", p.x + (dx * i) / steps, p.y + (dy * i) / steps)
    send("pointerup", p.x + dx, p.y + dy)
  }
  return { ...fake, page, wrote, strokes, settle, hook, rest, board, drag, title: () => page.one(".hud-title")?.textContent }
}
const inside = (page: ReturnType<typeof fakePage>, outer: string, inner: string) => page.one(outer)?.querySelector(inner) ?? null
/** All twists seen, so that no picture stands before the play. */
const KNOWN = { seen: ALL_SEEN }

test("Play tapped before the save has come starts the child's own level, once it has", async () => {
  let release: (r: LoadResult) => void = () => {}
  const { page, of, settle, title, stored } = open(new Promise((resolve) => (release = resolve)))
  page.one(".play")?.click()
  await settle()
  assert.equal(of("round.begin").length, 0)
  const save = { ...SAVE.empty(), ...KNOWN, suns: SAVE.empty().suns.map((_, i) => (i < 4 ? 3 : 0)), kite: "moth", gifts: ["kite:moth"] }
  release({ ok: true, save: { data: save as unknown as Json, revision: 3 } })
  await settle()
  assert.equal(of("round.begin").length, 1)
  assert.match(title() ?? "", /^5 /)
  assert.equal(stored<SaveData>()?.kite, "moth")
})

test("a finger drags one onto the next: one swap, however long the stroke", async () => {
  const { page, settle, rest, board, drag, stored } = open()
  await settle()
  page.one(".play")?.click()
  rest()
  const [a, b] = board().moves()[0] as [number, number]
  drag(a, colAt(b) !== colAt(a) ? 300 : 0, colAt(b) !== colAt(a) ? 0 : 300, 40)
  rest()
  assert.equal(board().used, 1)
  await settle()
  assert.equal(stored<SaveData>()?.left[0]?.swaps.length, 1, "and it is kept")
})
test("two taps swap; a swap that makes nothing slides back and costs nothing", async () => {
  for (const size of [[390, 844], [568, 276]] as const) {
    const { page, settle, rest, board, hook, frames } = open(undefined, size)
    await settle()
    page.one(".play")?.click()
    rest()
    frames(0.6)
    const canvas = page.one("canvas") as FakeElement
    const tap = (c: number) => page.tap(canvas, hook().at(c))
    const bad = PAIRS.find(([a, b]) => !board().allows(a, b)) as [number, number]
    const before = [...board().at]
    tap(bad[0])
    tap(bad[1])
    rest()
    assert.deepEqual(board().at, before)
    assert.equal(board().used, 0)
    const [a, b] = board().moves()[0] as [number, number]
    tap(a)
    tap(b)
    rest()
    assert.equal(board().used, 1, `${size}`)
  }
})
test("a second finger turns nothing: the first one's drag goes its own way", async () => {
  const { page, settle, rest, board, hook } = open()
  await settle()
  page.one(".play")?.click()
  rest()
  const canvas = page.one("canvas") as FakeElement
  const send = (type: string, id: number, x: number, y: number) => {
    for (const l of canvas.listeners.get(type) ?? []) l({ type, key: "", detail: 0, clientX: x, clientY: y, pointerId: id, pointerType: "touch", button: 0, target: canvas, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} } as never)
  }
  const [a, b] = board().moves()[0] as [number, number]
  const [p, q, far] = [hook().at(a), hook().at(b), hook().at(35 - a)]
  send("pointerdown", 1, p.x, p.y)
  send("pointerdown", 2, far.x, far.y)
  send("pointermove", 1, q.x, q.y)
  send("pointerup", 1, q.x, q.y)
  send("pointerup", 2, far.x, far.y)
  rest()
  assert.equal(board().used, 1)
})
test("a finger still down as the screen changes never leaves the next board deaf", async () => {
  for (const change of ["card", "menu", "home", "lost", "cancel", "outside"] as const) {
    const { page, settle, rest, board, hook, frames } = open(KNOWN)
    await settle()
    hook().start(0)
    rest()
    const canvas = page.one("canvas") as FakeElement
    const event = (type: string, id: number, x: number, y: number) => ({ type, key: "", detail: 0, clientX: x, clientY: y, pointerId: id, pointerType: "touch", button: 0, target: canvas, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} }) as never
    const send = (type: string, id: number, x: number, y: number) => {
      for (const l of canvas.listeners.get(type) ?? []) l(event(type, id, x, y))
    }
    const p = hook().at(14)
    if (change === "card") {
      // Pressed while they cheer, and lifted on the card.
      hook().win()
      for (let i = 0; i < 400 && hook().stage.busy; i++) frames(1 / 60)
      send("pointerdown", 1, p.x, p.y)
      frames(2)
      assert.ok(page.one(".level-card"))
      send("pointerup", 1, p.x, p.y)
      hook().start(1)
    } else {
      send("pointerdown", 1, p.x, p.y)
      if (change === "menu") {
        page.one(".menu-btn")?.click()
        page.press("Escape")
      } else if (change === "home") {
        page.one(".menu-btn")?.click()
        page.all("button").find((b) => b.textContent === "Home")?.click()
        hook().start(1)
      } else if (change === "lost") send("lostpointercapture", 1, p.x, p.y)
      else if (change === "cancel") send("pointercancel", 1, p.x, p.y)
      // Lifted over something that is not the board.
      else page.tap(page.root as unknown as FakeElement, { x: 1, y: 1, id: 1 })
    }
    rest()
    frames(0.6)
    const used = board().used
    const [a, b] = board().moves()[0] as [number, number]
    const [q, r] = [hook().at(a), hook().at(b)]
    send("pointerdown", 7, q.x, q.y)
    send("pointermove", 7, r.x, r.y)
    send("pointerup", 7, r.x, r.y)
    rest()
    assert.equal(board().used, used + 1, change)
  }
})
test("every cell is a finger wide on the smallest phone, either way up", async () => {
  for (const size of [[320, 568], [568, 276]] as const) {
    const { hook, settle } = open(undefined, size)
    await settle()
    hook().start(0)
    const wide = hook().at(1).x - hook().at(0).x
    assert.ok(wide >= 44, `${size}: ${wide}`)
  }
})
test("the keys play it: arrows, Space to choose, an arrow for the way; a held Space chooses once", async () => {
  const { page, settle, rest, board, hook } = open()
  await settle()
  page.press("Enter")
  rest()
  const [a, b] = board().moves()[0] as [number, number]
  page.press("ArrowRight")
  const go = (n: number, key: string) => {
    for (let i = 0; i < n; i++) page.press(key)
  }
  go(COLS, "ArrowLeft")
  go(COLS, "ArrowUp")
  go(colAt(a), "ArrowRight")
  go(Math.floor(a / COLS), "ArrowDown")
  page.press(" ")
  for (let i = 0; i < 9; i++) page.press(" ", { repeat: true })
  assert.equal(hook().stage.chosen, a)
  page.press(b === a + 1 ? "ArrowRight" : "ArrowDown")
  rest()
  assert.equal(board().used, 1)
})

test("everything seen comes to rest where the rules have it, through whole levels", async () => {
  const { settle, rest, hook, board } = open({ ...KNOWN, suns: SAVE.empty().suns.map(() => 1) })
  await settle()
  for (const n of [2, 7, 28, 44, 60, 75]) {
    hook().start(n)
    rest()
    for (let i = 0; i < 12 && !board().over; i++) {
      const canvas = board().moves()[i % board().moves().length] as [number, number]
      hook().stage.play(...canvas, board().play(...canvas) as NonNullable<ReturnType<Board["play"]>>)
      rest()
      board().at.forEach((p, c) => {
        if (p) assert.ok(hook().stage.settled(c), `level ${n + 1}, swap ${i + 1}, cell ${c}`)
      })
    }
  }
})

test("the last swap made and time up a moment later: the level is kept", async () => {
  for (const wait of [0, 0.1, 0.4, 0.8, 2]) {
    const { page, of, settle, stored, emit, frames, rest, hook } = open()
    await settle()
    page.one(".play")?.click()
    rest()
    hook().win()
    frames(wait)
    emit("time-up")
    await settle()
    assert.ok((stored<SaveData>()?.suns[0] ?? 0) > 0, `${wait} s`)
    assert.equal(stored<SaveData>()?.rounds, 1)
    assert.equal(of("round.end").length, 1)
    assert.ok(page.one(".end-card"))
  }
})
test("time up in the middle: the level is there next time, where it was", async () => {
  const one = open()
  await one.settle()
  one.page.one(".play")?.click()
  one.rest()
  const [a, b] = one.board().moves()[0] as [number, number]
  one.drag(a, colAt(b) !== colAt(a) ? 60 : 0, colAt(b) !== colAt(a) ? 0 : 60)
  const was = [...one.board().at]
  one.emit("time-up")
  await one.settle()
  const two = open(one.stored<SaveData>() as SaveData)
  await two.settle()
  two.page.one(".play")?.click()
  two.rest()
  assert.deepEqual(two.board().at, was)
})

test("Enter held from the title starts one level, and presses nothing after it", async () => {
  const { page, of, settle, frames, rest, hook } = open()
  await settle()
  const held = () => {
    for (let i = 0; i < 30; i++) page.press("Enter", { repeat: true })
  }
  page.press("Enter")
  held()
  rest()
  hook().win()
  rest()
  frames(2)
  held()
  assert.ok(page.one(".level-card"), "the card is still up")
  assert.equal(of("round.begin").length, 1)
})
test("run out: the card says what was left, a second wind goes on with the board, and Again needs no problem", async () => {
  const { page, of, settle, frames, rest, hook, board } = open({ ...KNOWN, suns: SAVE.empty().suns.map((_, i) => (i < 30 ? 1 : 0)) })
  await settle()
  page.one(".play")?.click()
  rest()
  hook().lose()
  const was = board()
  rest()
  frames(1.5)
  assert.ok(inside(page, ".calm-card", ".goal"))
  inside(page, ".calm-card", ".offer")?.click()
  await settle()
  frames(3)
  await settle()
  assert.equal(board(), was)
  assert.equal(board().movesLeft, 5)
  assert.equal(of("round.begin").length, 2)
  hook().lose()
  rest()
  frames(1.5)
  inside(page, ".calm-card", ".primary")?.click()
  assert.equal(of("problem.ask").length, 1)
  assert.equal(board().used, 0)
  assert.ok(board() !== was)
})
test("a new thing is shown before the level that has it, once", async () => {
  const { page, settle, rest, frames, hook } = open()
  await settle()
  hook().start(2)
  assert.ok(inside(page, ".sheet", ".how-panel"))
  frames(0.6)
  inside(page, ".sheet", ".primary")?.click()
  rest()
  assert.equal(inside(page, ".sheet", ".how-panel"), null)
  hook().start(2)
  assert.equal(inside(page, ".sheet", ".how-panel"), null)
})
test("every page opens for a new child and for one who has everything", async () => {
  for (const save of [undefined, { ...KNOWN, suns: SAVE.empty().suns.map(() => 3), far: 30, seeds: 900, rounds: 300, chain: 9, news: ["find:29", "place:9", "kite:whale"] }]) {
    const { page, settle, frames } = open(save)
    await settle()
    for (const id of ["gardens", "garden", "looks"]) {
      page.one(`.tile.${id}`)?.click()
      if (id === "looks") assert.doesNotMatch(page.one(".screen.looks")?.textContent ?? "", /\d/)
      assert.ok(page.one(`.screen.${id}`), id)
      // The shell lays out whatever has the class "levels" as its grid: only the grid may have it.
      assert.equal(page.all(".levels").length, id === "gardens" ? 1 : 0)
      frames(0.6)
      page.one(".close-x")?.click()
      frames(0.6)
      assert.ok(page.one(".screen.home"))
    }
  }
})

test("playing itself it never stops at a picture: round after round ends, with a score", async () => {
  const { settle, frames, of } = open(undefined, [390, 844], true)
  await settle()
  // As long as the check watches it.
  frames(250, 1 / 30)
  const ends = of("round.end").map((c) => c.input as number)
  assert.ok(ends.length >= 5, `${ends.length} rounds ended`)
  assert.ok(ends.every((n) => n > 0))
})
test("the layout walk's ways lead where it waits: a win, a loss and the fullest card, on the levels it opens", async () => {
  const { page, settle, rest, frames, hook, board } = open({ ...KNOWN, suns: SAVE.empty().suns.map((_, i) => (i < 78 ? 2 : 0)), rounds: 160, rests: 9 })
  await settle()
  for (const n of [0, 7, 78, 138]) for (const won of [true, false]) {
    hook().start(n)
    frames(0.9)
    if (won) hook().win()
    else hook().lose()
    assert.equal(board().won, won, `level ${n + 1}`)
    rest()
    frames(1.5)
    assert.ok(page.one(won ? ".level-card" : ".calm-card"), `level ${n + 1}`)
    hook().fullest(["place:6", "find:2"])
    assert.ok(inside(page, ".level-card", ".offer"), "the offer is on it still")
    assert.equal(page.all(".new").length, 2)
  }
})

/** A swap whose chain runs on for so many links, whatever the board would do. */
const longChain = (links: number, from: readonly number[]): Played => ({
  wind: 0, up: false, crept: null, tuned: [], drifted: null, shuffled: null,
  steps: Array.from({ length: links }, (_, i) => ({ chain: i + 1, cleared: from.map((cell) => ({ cell, piece: { id: 90_000 + i * 10 + cell, kind: 0, power: 0 } })), made: [], fired: [], mist: [], stirred: [], gone: [], landed: [], slides: [], fresh: [] })),
})
test("a chain has one line of words at a time, and its number never stands in it, at every size and wherever it runs", async () => {
  const lines = new Set<string>([...WORDS.three, ...WORDS.four, ...WORDS.six])
  for (const size of [[320, 568], [390, 844], [568, 276], [1024, 768]] as const) for (const cells of [[0, 1, 2], [14, 15, 16], [33, 34, 35], [5, 11, 17]]) {
    const { settle, hook, frames, wrote } = open(KNOWN, size)
    await settle()
    hook().start(0)
    frames(1)
    hook().stage.play(0, 1, longChain(12, cells))
    const said = new Set<string>()
    for (let i = 0; i < 60 * 8; i++) {
      wrote.length = 0
      frames(1 / 60)
      const words = wrote.filter((w) => lines.has(w.text))
      const numbers = wrote.filter((w) => w.text.startsWith("×"))
      for (const w of words) said.add(w.text)
      assert.ok(words.length <= 1, `${size}: ${words.map((w) => w.text).join(" over ")}`)
      assert.ok(numbers.length <= 1)
      const [w, n] = [words[0], numbers[0]]
      if (w) assert.ok(w.text.length * w.px * 0.58 <= size[0] - 16, `${w.text} runs from edge to edge`)
      // The edge drawn round each letter is counted.
      if (w && n) assert.ok(n.y - n.px * 0.62 >= w.y + w.px * 0.62, `${size}, ${cells}: ${n.text} stands in "${w.text}"`)
    }
    assert.equal(said.size, 3, "each of its three lines was said")
  }
})
test("no card opens before the third swap, on three hundred deals of the first level; a power swells instead, and the hand shows it", async () => {
  const rng = new Rng(5)
  let powers = 0
  // A child who has used one needs no showing: a new child for every six deals.
  for (let child = 0; child < 50; child++) {
    const { page, settle, hook, board, frames } = open()
    await settle()
    for (let deal = 0; deal < 6; deal++) {
     hook().start(0)
     frames(0.5, 1 / 20)
     for (let i = 0; i < 3 && !board().over; i++) {
       const [a, b] = rng.pick(board().moves())
       hook().swap(a, b)
       for (let k = 0; k < 400 && hook().stage.busy; k++) frames(1 / 20, 1 / 20)
       assert.equal(inside(page, ".sheet", ".how-panel"), null, `deal ${deal}`)
       if (hook().stage.novel.size > 0) powers += 1
     }
     if (hook().stage.novel.size > 0 && !board().over && board().used >= 2) {
       frames(1.4, 1 / 20)
       const { hint, hand } = hook().stage
       const use = board().usesPower(hook().stage.novel)
       if (use) assert.deepEqual([hint, hand], [use, true])
     }
    }
   }
  assert.ok(powers > 20, `${powers}`)
})
test("the bells over the board are the bells still to ring, kind for kind, on every level that has them", async () => {
  const { page, settle, hook, board, frames } = open({ ...KNOWN, suns: SAVE.empty().suns.map(() => 1), far: 170 })
  await settle()
  for (const n of [40, 41, 44, 47, 73, 77, 126, 130, 141]) {
    hook().start(n)
    frames(0.6)
    const kinds = () => board().at.flatMap((p) => (p?.kind === BELL ? [p.power] : [])).join(" ")
    assert.ok(kinds() !== "", `level ${n + 1} has bells`)
    for (let i = 0; i < 6 && !board().over; i++) {
      assert.equal(page.one(".goal.bells")?.getAttribute("data-kinds"), kinds(), `level ${n + 1}, swap ${i}`)
      const [a, b] = board().moves()[0] as [number, number]
      hook().swap(a, b)
      for (let k = 0; k < 600 && hook().stage.busy; k++) frames(1 / 30, 1 / 30)
    }
  }
})
test("a swap asked for while others tumble is done when they rest, or they shake their heads: never nothing", async () => {
  const { settle, hook, board, frames, rest } = open(KNOWN)
  await settle()
  let [kept, shaken] = [0, 0]
  let heads = 0
  const no = hook().stage.no.bind(hook().stage)
  hook().stage.no = (...cells) => {
    heads += 1
    no(...cells)
  }
  for (let i = 0; i < 60; i++) {
    if (!hook().board() || board().over || i % 8 === 0) hook().start(12)
    rest()
    hook().swap(...(board().moves()[0] as [number, number]))
    frames(0.25)
    if (!hook().stage.busy || board().over) continue
    heads = 0
    const { used } = board()
    hook().swap(...(board().moves()[i % board().moves().length] as [number, number]))
    rest()
    if (heads === 0) {
      assert.equal(board().used, used + 1)
      kept += 1
    } else shaken += 1
  }
  assert.ok(kept > 5 && shaken > 5, `${kept} done, ${shaken} answered`)
})
test("the card says one true thing of the board: its longest chain, its greatest gust, its whirls", async () => {
  const { page, settle, hook, board, frames, rest } = open({ ...KNOWN, suns: SAVE.empty().suns.map((_, i) => (i < 30 ? 1 : 0)) })
  await settle()
  for (const [best, blew, whirls, says] of [[7, 20, 2, "×7"], [3, 18, 2, "18"], [2, 3, 2, "2"], [2, 0, 0, "×2"]] as const) {
    hook().start(30)
    rest()
    hook().lose()
    Object.assign(board(), { best, blew, whirls })
    rest()
    frames(1.5)
    assert.equal(page.one(".deed")?.textContent, says)
  }
  const { freed } = board()
  assert.ok(freed > 0)
})
test("every find can be touched, and does something; all that is still to come is there as shapes", async () => {
  const { page, settle, frames, strokes } = open({ ...KNOWN, seeds: 40 })
  await settle()
  page.one(".tile.garden")?.click()
  const finds = page.all("button.find")
  assert.ok(finds.length >= 6)
  assert.equal(page.all(".shade-find").length, 30 - finds.length, "and all that is to come has its shape")
  assert.equal(page.all(".leaf.blank").length, 0, "no page of dots")
  for (const f of finds) {
    f.click()
    const before = strokes.n
    frames(0.5)
    assert.ok(strokes.n > before + 20, "it is drawn again as it moves")
    assert.equal(page.one(".find-name")?.textContent, f.getAttribute("aria-label"))
  }
})
test("the arrow of the wind is whole inside its box, whichever way it points", () => {
  for (const way of ["left", "right", "up", "down"] as const) {
    const at: [number, number][] = []
    let [dx, dy, turn, width] = [0, 0, 0, 0]
    const g = {
      save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
      translate: (x: number, y: number) => { dx = x; dy = y },
      rotate: (a: number) => { turn = a },
      moveTo: (x: number, y: number) => void at.push([x, y]),
      lineTo: (x: number, y: number) => void at.push([x, y]),
      set lineWidth(w: number) { width = w },
    }
    drawWay(g as unknown as CanvasRenderingContext2D, 34, way)
    assert.ok(width > 0)
    for (const [x, y] of at) for (const v of [dx + x * Math.cos(turn) - y * Math.sin(turn), dy + x * Math.sin(turn) + y * Math.cos(turn)]) assert.ok(v - width / 2 >= 0 && v + width / 2 <= 34, `${way}: ${v}`)
  }
})

test("each kind of power is taught until that kind has been used on purpose: not by luck, not by a gust, not by another kind", async () => {
  const { settle, hook, board, rest, stored } = open({ seen: ALL_SEEN & ~usedBit(ALONG) & ~usedBit(UPDOWN) & ~usedBit(WHIRL) })
  await settle()
  const known = (power: number) => ((stored<SaveData>()?.seen ?? 0) & usedBit(power)) !== 0
  /** A power put on a jelly of a swap that matches: on the one that moves, or on one it comes to. */
  const lay = (power: number, own: boolean) => {
    hook().start(1)
    rest()
    for (const [a, b] of board().moves()) for (const c of own ? [a, b] : board().floor.map((_, i) => i)) {
      const p = board().at[c]
      if (!p || p.kind > 5 || (!own && (c === a || c === b))) continue
      board().at[c] = { ...p, power }
      if (board().setsOff(a, b).length === 1) return [a, b] as const
      board().at[c] = p
    }
    throw new Error("no swap for it")
  }
  hook().swap(...lay(ALONG, false))
  rest()
  await settle()
  assert.deepEqual([ALONG, UPDOWN, WHIRL].map(known), [false, false, false], "it happened to lie there")
  hook().swap(...lay(ALONG, true))
  rest()
  await settle()
  assert.deepEqual([ALONG, UPDOWN, WHIRL].map(known), [true, false, false], "the child moved it, and only that kind is known")
  // The hand has shown a whirl's use: doing it then is on purpose.
  hook().stage.novel = new Set([WHIRL])
  const swap = lay(WHIRL, false)
  hook().stage.novel = new Set([WHIRL])
  for (let i = 0; i < 90 && hook().stage.hint === null; i++) rest()
  assert.equal(hook().stage.hand, true)
  hook().swap(...((hook().stage.hint ?? swap) as [number, number]))
  rest()
  await settle()
  assert.equal(known(WHIRL), true)
  assert.equal(known(UPDOWN), false)
})
test("the card shows what suns are for: the way to the next kite, and what was just won going in", async () => {
  const { page, settle, hook, rest, frames } = open(KNOWN)
  await settle()
  hook().start(0)
  rest()
  hook().win()
  rest()
  frames(1.5)
  const way = page.one(".sunward")
  assert.match(way?.getAttribute("aria-label") ?? "", /^Suns for the next kite: [123] of 7$/)
  assert.ok(way?.querySelector(".shade"), "with the shape of what comes")
  page.all("button").find((b) => b.getAttribute("aria-label") === "Home")?.click()
  frames(0.6)
  page.one(".tile.looks")?.click()
  assert.equal(page.all(".near").length, 7, "and the shelf says of each kite what brings it")
})

test("the wind's arrows at the edge stand on nobody's face, whichever way it blows, and inside the frame", () => {
  for (const w of [288, 306, 600]) {
    const grid = fitGrid({ cols: COLS, rows: 6, area: { x: 4, y: 90, w, h: w }, frame: 7, most: 96 })
    for (const takes of ["row", "column", "both"] as const) for (const parts of [false, true]) for (const wind of [-1, 1] as const) for (const now of [false, true]) for (const slip of [0, 0.5, 1]) {
      const marks = edgeMarks(grid, { takes, parts }, wind, now, slip)
      assert.ok(marks.length > 0)
      for (const m of marks) {
        assert.ok(m.x > grid.box.x && m.x < grid.box.x + grid.box.w && m.y > grid.box.y && m.y < grid.box.y + grid.box.h)
        // A jelly is 0.4 of a cell about its middle; an arrow reaches 0.13 from its own.
        for (let c = 0; c < 36; c++) {
          const { x, y } = centerOf(grid, c)
          assert.ok(Math.hypot(x - m.x, y - m.y) > grid.cw * 0.4, `${takes} ${parts} ${wind} ${now} ${slip}: on cell ${c}`)
        }
      }
    }
  }
})
test("a gust that sweeps a power up teaches nothing", async () => {
  const { settle, hook, board, rest, stored } = open({ seen: ALL_SEEN & ~usedBit(ALONG) & ~usedBit(UPDOWN) & ~usedBit(WHIRL) })
  await settle()
  hook().start(2)
  rest()
  hook().windy()
  for (const [a, b] of board().moves()) for (const c of board().foresee(a, b).hit) {
    const p = board().at[c]
    if (!p || p.kind > 5) continue
    board().at[c] = { ...p, power: UPDOWN }
    if (board().setsOff(a, b).length === 0 && board().foresee(a, b).fired > 0) {
      hook().swap(a, b)
      rest()
      await settle()
      assert.equal((stored<SaveData>()?.seen ?? 0) & usedBit(UPDOWN), 0)
      return
    }
    board().at[c] = p
  }
  assert.fail("no gust sweeps one up")
})
test("a whole visit by keyboard alone: levels played and finished, the next one, the menu, every page and back", async () => {
  const { page, settle, hook, board, rest, frames, of } = open(KNOWN)
  await settle()
  const press = (key: string, many = 1) => {
    for (let i = 0; i < many; i++) page.press(key)
  }
  press("Enter")
  await settle()
  let finished = 0
  for (let swaps = 0; swaps < 400 && finished < 3; swaps++) {
    if (page.one(".level-card")) {
      finished += of("round.end").length > finished ? 1 : 0
      frames(1)
      page.press("Enter")
      await settle()
    }
    rest()
    if (!hook().board() || board().over) {
      frames(1.5)
      continue
    }
    const { used } = board()
    const [a, b] = board().lesson()
    press("ArrowLeft", COLS)
    press("ArrowUp", COLS)
    press("ArrowRight", colAt(a))
    press("ArrowDown", Math.floor(a / COLS))
    press(" ")
    press(b === a + 1 ? "ArrowRight" : "ArrowDown")
    rest()
    assert.equal(board().used, used + 1, `swap ${swaps}`)
    frames(1.5)
  }
  assert.ok(finished >= 3, `${finished} levels`)
  // A key too soon after a screen has turned falls: a child sees it first.
  const seen = () => new Promise((resolve) => setTimeout(resolve, 500))
  /** The arrows have gone to it (the page here has no places to go by), and Enter presses it. */
  const go = async (what: FakeElement | null | undefined) => {
    assert.ok(what)
    what.focus()
    await seen()
    press("Enter")
    await settle()
    frames(0.6)
  }
  frames(2)
  if (page.one(".level-card")) await go(inside(page, ".level-card", ".primary"))
  rest()
  press("Escape")
  assert.ok(page.one(".menu-title"), "Escape is the menu")
  press("Escape")
  assert.equal(page.one(".menu-title"), null, "and out of it")
  press("Escape")
  await go(page.all("button").find((b) => b.textContent === "Home"))
  for (const id of ["gardens", "garden", "looks"]) {
    assert.ok(page.one(".screen.home"), `the title, before ${id}`)
    await go(page.one(`.tile.${id}`))
    assert.ok(page.one(`.screen.${id}`), id)
    press("Escape")
    frames(0.6)
  }
  assert.ok(page.one(".screen.home"))
})
test("ten minutes of anything at all: taps, drags, keys, pauses and turned phones, with no error and no dead end", async () => {
  const { page, settle, frames, emit, of, hook } = open()
  await settle()
  const rng = new Rng(77)
  const canvas = page.one("canvas") as FakeElement
  const keys = ["Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape", "w", "x"]
  for (let i = 0; i < 1500; i++) {
    frames(0.4, 1 / 20)
    const what = rng.int(12)
    if (what < 6) page.tap(canvas, { x: rng.int(390), y: rng.int(844), id: 1 + rng.int(2) })
    else if (what < 8) page.press(rng.pick(keys))
    else if (what < 11) {
      const buttons = page.all("button").filter((b) => !(b as unknown as { disabled?: boolean }).disabled)
      if (buttons.length > 0) rng.pick(buttons).click()
    } else if (rng.chance(0.3)) {
      emit("pause")
      frames(1)
      emit("resume")
    } else {
      const [w, h] = rng.pick([[390, 844], [844, 390], [320, 568], [1024, 768]])
      Object.assign((globalThis as unknown as { window: object }).window, { innerWidth: w, innerHeight: h })
      ;(globalThis as unknown as { arcadeTest: { relayout: () => void } }).arcadeTest.relayout()
    }
    if (i % 25 === 0) await settle()
  }
  assert.ok(of("round.begin").length > 3)
  hook().start(0)
  frames(1)
  assert.ok(hook().board(), "and it still plays")
})
