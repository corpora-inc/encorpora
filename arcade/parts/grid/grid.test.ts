import assert from "node:assert/strict"
import { test } from "node:test"

import type { Act } from "../input/index.ts"
import { Rng } from "../rng/index.ts"
import { type Insets, playRooms } from "../shell/rooms.ts"
import { cellAt, cellOf, cellRect, centerOf, colOf, contrast, FINGER, fitGrid, type Grid, type GridAct, GridHands, gridMarks, gridTouch, type HandsSpec, rowOf, sayCell } from "./index.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
/** The check's five, each of them on its side, and phones with a notch. */
const FRAMES: readonly (readonly [number, number, Insets])[] = [
  ...([[320, 568], [390, 844], [768, 1024], [1280, 800], [1366, 768]] as const).flatMap(([w, h]) => [[w, h, none], [h, w, none]] as const),
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
]
const BOARDS = [[3, 3], [4, 4], [5, 5], [6, 6], [7, 6], [8, 8], [9, 9], [5, 7], [12, 9]] as const
const everywhere = (run: (g: Grid, name: string, area: ReturnType<typeof playRooms>["area"], frame: number) => void) => {
  for (const [w, h, inset] of FRAMES)
    for (const [cols, rows] of BOARDS)
      for (const frame of [0, 6]) {
        const { area } = playRooms(w, h, inset)
        run(fitGrid({ cols, rows, area, frame, most: 120 }), `${cols}x${rows} in ${w}x${h}`, area, frame)
      }
}

test("on every screen the board is whole, in its room, as large as it can be, and tight only where a finger's width cannot be had", () => {
  let tight = 0
  everywhere((g, name, area, frame) => {
    const { outer } = g
    assert.ok(outer.x >= area.x - 1e-6 && outer.y >= area.y - 1e-6 && outer.x + outer.w <= area.x + area.w + 1e-6 && outer.y + outer.h <= area.y + area.h + 1e-6, name)
    const most = Math.min(120, (area.w - frame * 2) / g.cols, (area.h - frame * 2) / g.rows)
    assert.ok(Math.abs(g.cw - most) < 1e-6 && g.cw === g.ch, name)
    assert.equal(g.tight, most < FINGER, name)
    if (g.tight) tight += 1
    else for (const t of gridTouch(g)) assert.ok(t.w >= FINGER && t.h >= FINGER, name)
    // Still enough to see and to tell from the next.
    assert.ok(g.cw >= 24, `${name}: ${g.cw}`)
  })
  assert.ok(tight > 10, "small phones and nine across are among them")
})

test("on every screen, cells to pixels and back: the middle, each corner and every edge", () => {
  everywhere((g, name) => {
    for (let cell = 0; cell < g.cols * g.rows; cell++) {
      const { x, y } = centerOf(g, cell)
      assert.equal(cellAt(g, x, y), cell, name)
      assert.equal(cellOf(g, colOf(g, cell), rowOf(g, cell)), cell)
      const r = cellRect(g, cell)
      for (const [px, py] of [[r.x + 0.01, r.y + 0.01], [r.x + r.w - 0.01, r.y + 0.01], [r.x + 0.01, r.y + r.h - 0.01], [r.x + r.w - 0.01, r.y + r.h - 0.01]] as const) assert.equal(cellAt(g, px, py), cell, name)
    }
    const { x, y, w, h } = g.box
    for (const [px, py] of [[x - 1, y + 5], [x + w + 1, y + 5], [x + 5, y - 1], [x + 5, y + h + 1], [Number.NaN, y]] as const) assert.equal(cellAt(g, px, py), -1, name)
    assert.equal(cellAt(g, x - 10, y - 10, 14), 0)
    assert.equal(cellAt(g, x + w + 10, y + h + 10, 14), g.cols * g.rows - 1)
  })
})

test("a cell planned at 44 px is not tight for a rounding error: one tap acts", () => {
  // Eight beats of a drum bed at 320x568, and other rooms cut to 44 px a cell.
  let under = 0
  for (const cols of [2, 3, 5, 7])
    for (let rows = 3; rows <= 12; rows++)
      for (const y of [68, 77.3, 101.7])
        for (const ratio of [1, 0.66, 0.7, 0.93]) {
          const g = fitGrid({ cols, rows, area: { x: 3.6, y, w: 900, h: y + rows * FINGER - y }, frame: 0, most: 104, ratio })
          if (g.ch < FINGER) under += 1
          assert.equal(g.tight, false, `${cols}x${rows}: ${g.ch}`)
        }
  assert.ok(under > 0, "some do come out a hair under")
  const g = { ...fitGrid({ cols: 4, rows: 8, area: { x: 0, y: 0, w: 300, h: 43.99999999999999 * 8 }, frame: 0, most: 104 }) }
  assert.ok(g.ch < FINGER)
  const { tap, c, did } = hands(g, { on: "press" })
  tap(c(9))
  assert.deepEqual(did(), [9])
  assert.equal(fitGrid({ cols: 4, rows: 8, area: { x: 0, y: 0, w: 300, h: 43.9 * 8 }, frame: 0, most: 104 }).tight, true)
})

test("cells may be taller than wide, and a board that is none is refused", () => {
  const g = fitGrid({ cols: 4, rows: 3, area: { x: 10, y: 20, w: 400, h: 390 }, frame: 0, most: 200, ratio: 1.3 })
  assert.deepEqual([g.cw, g.ch], [100, 130])
  assert.equal(cellAt(g, 10 + 399, 20 + 389), 11)
  assert.throws(() => fitGrid({ cols: 0, rows: 3, area: g.box, frame: 0, most: 9 }), /not a board/)
  assert.throws(() => fitGrid({ cols: 3, rows: 3, area: { x: 0, y: 0, w: 10, h: 10 }, frame: 6, most: 9 }), /no room/)
})

// ─── Hands ───────────────────────────────────────────────────────────────────

const boardFor = (w: number, h: number, n: number) => fitGrid({ cols: n, rows: n, area: playRooms(w, h, none).area, frame: 4, most: 120 })
const ROOMY = boardFor(390, 844, 5)
const TIGHT = boardFor(320, 568, 9)

function hands(grid: Grid, more: Partial<HandsSpec> = {}) {
  const acts: GridAct[] = []
  const state = { live: true }
  const h = new GridHands({ grid: () => grid, live: () => state.live, allowed: () => true, on: "lift", tell: (a) => acts.push(a), ...more })
  let id = 0
  type Spot = { readonly x: number; readonly y: number }
  const send = (kind: Act["kind"], at: Spot, by: "touch" | "mouse" = "touch") => h.hand({ kind, id, ...at, dx: 0, dy: 0, by, as: "tap" } as unknown as Act)
  const c = (cell: number, dx = 0, dy = 0): Spot => ({ x: centerOf(grid, cell).x + dx, y: centerOf(grid, cell).y + dy })
  return {
    h,
    acts,
    state,
    send,
    c,
    tap: (at: Spot, by: "touch" | "mouse" = "touch") => {
      id += 1
      send("press", at, by)
      send("release", at, by)
    },
    did: () => acts.filter((a) => a.kind === "act").map((a) => (a as { cell: number }).cell),
    kinds: () => acts.map((a) => a.kind),
  }
}

test("with room, one tap is one act; at the press or as it lifts, as the game asks", () => {
  const lift = hands(ROOMY)
  lift.send("press", lift.c(7))
  assert.deepEqual(lift.acts, [{ kind: "look", cell: 7, asks: false }])
  lift.send("release", lift.c(7))
  assert.deepEqual(lift.did(), [7])
  const press = hands(ROOMY, { on: "press" })
  press.send("press", press.c(7))
  assert.deepEqual(press.did(), [7])
  press.send("move", press.c(8))
  press.send("release", press.c(8))
  assert.deepEqual(press.did(), [7], "and nothing more for the rest of it")
})

test("a finger may slide to the right cell before it lifts, does not flicker on a line, and off the board does nothing", () => {
  const { send, c, acts, did } = hands(ROOMY)
  send("press", c(6))
  for (const dx of [0.45, 0.55, 0.48, 0.58, 0.52]) send("move", c(6, dx * ROOMY.cw))
  assert.equal(acts.length, 1, "on the line it stays where it was")
  send("move", c(7))
  send("release", c(7))
  assert.deepEqual(did(), [7])
  send("press", c(0))
  send("move", { x: ROOMY.box.x - 60, y: ROOMY.box.y })
  send("release", { x: ROOMY.box.x - 60, y: ROOMY.box.y })
  assert.deepEqual(did(), [7])
})

test("where a cell is less than a finger, a touch looks and a second one acts", () => {
  const { h, tap, c, acts, did } = hands(TIGHT)
  assert.ok(TIGHT.tight)
  tap(c(40))
  assert.deepEqual([did(), h.chosen, h.shown, acts.at(-1)], [[], 40, true, { kind: "look", cell: 40, asks: true }])
  tap(c(41))
  assert.deepEqual([did(), h.chosen], [[], 41], "another cell is another look")
  tap(c(41))
  assert.deepEqual([did(), h.chosen], [[41], null])
  tap(c(41))
  assert.deepEqual(did(), [41], "and then it looks again")
  tap({ x: TIGHT.box.x - 80, y: 10 })
  assert.equal(h.chosen, null, "a tap beside the board lets it go")
})

test("on every tight board a chosen cell answers over a finger's width, and never for the middle of the next", () => {
  everywhere((g, name) => {
    if (!g.tight) return
    for (const cell of [0, g.cols - 1, g.cols + 1, g.cols * g.rows - 1]) {
      const reach = Math.min(FINGER / 2, g.cw * 0.9) - 0.5
      for (const [dx, dy] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach], [reach, reach]] as const) {
        const { tap, c, did } = hands(g)
        tap(c(cell))
        tap(c(cell, dx, dy))
        assert.deepEqual(did(), [cell], `${name}, ${cell} off by ${dx},${dy}`)
      }
      if (g.cw >= FINGER / 2 / 0.9) assert.ok(reach * 2 >= FINGER - 1, name)
      const next = colOf(g, cell) > 0 ? cell - 1 : cell + 1
      const { h, tap, c, did } = hands(g)
      tap(c(cell))
      tap(c(next))
      assert.deepEqual([did(), h.chosen], [[], next], name)
    }
  })
})

test("a finger that is always a little off never does anything it has not first been shown", () => {
  const rng = new Rng(4)
  const { h, c, send, did } = hands(TIGHT)
  for (let i = 0; i < 3000; i++) {
    const shown = h.chosen
    const before = did().length
    const at = c(rng.int(81), rng.range(-24, 24), rng.range(-24, 24))
    send("press", at)
    const slid = rng.chance(0.2)
    const to = slid ? c(rng.int(81)) : at
    if (slid) send("move", to)
    // What the child can see as the finger lifts.
    const under = h.shown ? h.cursor : null
    send("release", to)
    const done = did().slice(before)
    assert.ok(done.length <= 1)
    if (done.length === 1 && !slid) assert.equal(done[0], shown)
    if (done.length === 1 && slid) assert.equal(done[0], under)
  }
  assert.ok(did().length > 100)
})

test("a finger that lifts somewhere it was never shown to be only looks there", () => {
  const { h, send, c, did } = hands(TIGHT)
  send("press", c(40))
  send("release", c(44))
  assert.deepEqual([did(), h.chosen], [[], 44])
  send("press", c(10))
  send("move", c(11))
  send("release", c(14))
  assert.deepEqual([did(), h.chosen], [[], 14], "slid over one, lifted in another")
})

test("the turn passing under a finger is not a wrong cell", () => {
  const { send, c, state, acts } = hands(ROOMY)
  send("press", c(3))
  state.live = false
  send("release", c(3))
  assert.ok(acts.every((a) => a.kind === "look"))
})

test("a mouse is exact: it looks as it goes over and acts at once, even on a tight board", () => {
  const { h, tap, c, did, send } = hands(TIGHT)
  send("hover", c(3), "mouse")
  assert.deepEqual([h.cursor, h.shown], [3, true])
  tap(c(30), "mouse")
  assert.deepEqual(did(), [30])
  send("hover", { x: 1, y: 1 }, "mouse")
  assert.equal(h.shown, false)
})

test("what is not allowed does nothing and says so; when it is not the child's turn no touch is taken", () => {
  const { tap, c, acts, state, h } = hands(ROOMY, { allowed: (cell) => cell !== 7 })
  tap(c(7))
  assert.deepEqual(acts.at(-1), { kind: "no", cell: 7 })
  state.live = false
  const n = acts.length
  tap(c(3))
  h.key({ key: "ArrowRight", repeat: false })
  h.key({ key: "Enter", repeat: false })
  assert.equal(acts.slice(n).filter((a) => a.kind !== "look").length, 0)
})

test("a second finger does nothing until the first has lifted", () => {
  const { h, c, did } = hands(ROOMY)
  const send = (kind: "press" | "release", id: number, cell: number) => h.hand({ kind, id, ...c(cell), dx: 0, dy: 0, by: "touch", as: "tap" } as Act)
  send("press", 1, 3)
  assert.equal(send("press", 2, 9), false)
  send("release", 2, 9)
  assert.deepEqual(did(), [])
  send("release", 1, 3)
  assert.deepEqual(did(), [3])
})

// ─── Carrying ────────────────────────────────────────────────────────────────

test("a piece is picked up, carried and dropped where it may go; elsewhere, or taken by a pause, it goes back", () => {
  for (const grid of [ROOMY, TIGHT]) {
    const { h, send, c, acts, kinds } = hands(grid, { grabs: (cell) => cell === 6, allowed: (cell, from) => from === 6 && cell === 8 })
    send("press", c(6))
    send("move", c(7))
    assert.equal(h.carrying, 6)
    send("move", c(8))
    assert.deepEqual(acts.at(-1), { kind: "carry", from: 6, over: 8, ...c(8) })
    send("release", c(8))
    assert.deepEqual(acts.at(-1), { kind: "drop", from: 6, cell: 8 })
    assert.equal(h.carrying, null)
    for (const end of [() => send("release", c(9)), () => send("cancel", c(8)), () => h.letGo()]) {
      send("press", c(6))
      send("move", c(8))
      acts.length = 0
      end()
      assert.deepEqual([kinds(), h.carrying], [["back"], null])
    }
  }
})

test("a tap on a piece that can be carried still acts, so two taps move it as well", () => {
  for (const on of ["press", "lift"] as const) {
    const { tap, c, did, kinds } = hands(ROOMY, { grabs: (cell) => cell === 6, on })
    tap(c(6, 3, 2))
    assert.deepEqual(did(), [6])
    assert.ok(!kinds().includes("grab"))
  }
})

test("a stroke acts in every cell it goes through, once each, and none is missed by a fast finger", () => {
  const { send, c, did, h } = hands(ROOMY, { on: "stroke" })
  send("press", c(5))
  assert.deepEqual(did(), [5], "at the press")
  send("move", c(9))
  send("move", c(7))
  assert.deepEqual(did(), [5, 6, 7, 8, 9], "back over its own is nothing more")
  send("move", { x: ROOMY.box.x + ROOMY.box.w + 60, y: c(9).y })
  send("release", { x: ROOMY.box.x + ROOMY.box.w + 60, y: c(9).y })
  assert.deepEqual([did().length, h.shown], [5, false])
  send("press", c(5))
  send("release", c(5))
  assert.equal(did().length, 6, "a new stroke is new")
})

test("a stroke that leaves the board and comes back elsewhere touches only where it comes in", () => {
  const { send, c, did } = hands(ROOMY, { on: "stroke" })
  send("press", c(0))
  send("move", c(0, -200))
  send("move", c(20, -200))
  send("move", c(20))
  send("move", c(22))
  send("release", c(22))
  assert.deepEqual(did(), [0, 20, 21, 22])
})

test("on a tight board a wobble no longer than a tap is not a slide: the first touch only looks, the second acts where it was chosen", () => {
  for (const by of [3, 6, 10, 14]) {
    const { send, c, did, h } = hands(TIGHT)
    const edge = TIGHT.cw / 2 - 1
    send("press", c(40, edge))
    send("move", c(40, edge + by))
    send("release", c(40, edge + by))
    assert.deepEqual([did(), h.chosen], [[], 40], String(by))
    send("press", c(40, edge))
    send("move", c(40, edge + by))
    send("release", c(40, edge + by))
    assert.deepEqual(did(), [40], String(by))
  }
})

test("on a tight board a touch looks before a stroke may begin", () => {
  const { send, c, did, tap } = hands(TIGHT, { on: "stroke" })
  send("press", c(40))
  send("move", c(43))
  send("release", c(43))
  assert.deepEqual(did(), [])
  tap(c(40))
  send("press", c(40, 4, -5))
  send("move", c(43))
  send("release", c(43))
  assert.deepEqual(did(), [40, 41, 42, 43])
})

// ─── Keys ────────────────────────────────────────────────────────────────────

test("the arrows and WASD move the cursor and stop at the edge; Enter and Space act once, however long they are held", () => {
  const { h, did, acts } = hands(ROOMY)
  const key = (k: string, repeat = false) => h.key({ key: k, repeat })
  key("Enter")
  assert.deepEqual([did(), h.shown], [[], true], "the cursor is seen before it acts")
  for (const k of ["ArrowRight", "d", "ArrowDown", "ArrowUp", "ArrowUp", "a"]) assert.equal(key(k), true)
  assert.equal(h.cursor, 1)
  key("ArrowRight", true)
  assert.equal(h.cursor, 2, "a held arrow walks on")
  key("Enter")
  for (let i = 0; i < 20; i++) key("Enter", true)
  assert.deepEqual(did(), [2])
  key(" ")
  assert.deepEqual(did(), [2, 2])
  assert.equal(key("q"), false)
  assert.equal(key("Escape"), false)
  assert.ok(acts.every((a) => a.kind === "look" || a.kind === "act"))
})

test("every cell can be reached by the keys, on any board", () => {
  everywhere((g) => {
    const { h } = hands(g)
    h.key({ key: "ArrowRight", repeat: false })
    for (let i = 1; i < g.cols; i++) h.key({ key: "ArrowRight", repeat: true })
    for (let i = 1; i < g.rows; i++) h.key({ key: "ArrowDown", repeat: true })
    assert.equal(h.cursor, g.cols * g.rows - 1)
  })
})

test("a game may have the cursor stop only where there is something: it goes to the nearest that way, or stays", () => {
  const { h } = hands(ROOMY, { stops: (cell) => [0, 4, 11, 24].includes(cell) })
  const go = (k: string) => {
    h.key({ key: k, repeat: false })
    return h.cursor
  }
  go("ArrowRight")
  assert.deepEqual(["ArrowRight", "ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].map(go), [4, 4, 24, 11, 0])
})

// ─── Marks ───────────────────────────────────────────────────────────────────

/** Remembers the lines drawn, without their colors. */
function pen() {
  const strokes: { color: string; width: number; shape: string }[] = []
  let path: string[] = []
  const round = (n: number) => Math.round(n)
  const p = {
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    strokeStyle: "",
    fillStyle: "",
    save() {},
    restore() {},
    closePath() {},
    beginPath: () => {
      path = []
    },
    moveTo: (x: number, y: number) => path.push(`M${round(x)},${round(y)}`),
    lineTo: (x: number, y: number) => path.push(`L${round(x)},${round(y)}`),
    arc: (x: number, y: number, r: number) => path.push(`O${round(x)},${round(y)},${round(r)}`),
    stroke() {
      strokes.push({ color: this.strokeStyle, width: this.lineWidth, shape: `line ${path.join(" ")}` })
    },
    fill() {
      strokes.push({ color: this.fillStyle, width: 0, shape: `filled ${path.join(" ")}` })
    },
  }
  return { p: p as unknown as Parameters<ReturnType<typeof gridMarks>["cursor"]>[0], strokes }
}

test("the cursor, the allowed and the chosen are three shapes in grey, each in two tones so one shows on any ground", () => {
  const marks = gridMarks({ ink: "#ffffff", edge: "#202020" })
  for (const g of [ROOMY, TIGHT]) {
    const shapes = (["cursor", "allowed", "chosen"] as const).map((which) => {
      const { p, strokes } = pen()
      marks[which](p, g, 12)
      assert.deepEqual(strokes.map((s) => s.color), ["#202020", "#ffffff"], which)
      return strokes.at(-1)?.shape.replace(/[\d.,-]+/g, "") ?? ""
    })
    assert.equal(new Set(shapes).size, 3, shapes.join(" | "))
  }
  // Any ground at all is far enough from one of the two.
  for (const ground of ["#ffffff", "#000000", "#808080", "#d04040", "#40a040", "#3050c0", "#f0c040"]) assert.ok(Math.max(contrast(ground, "#ffffff"), contrast(ground, "#202020")) >= 3, ground)
})

test("two colors too much alike are refused", () => {
  assert.throws(() => gridMarks({ ink: "#ff8080", edge: "#80ff80" }), /3 to 1/)
  assert.throws(() => gridMarks({ ink: "red", edge: "#000000" }), /#rrggbb/)
  assert.ok(Math.abs(contrast("#ffffff", "#000000") - 21) < 1e-6)
})

test("a cell is said by its row and column; a tight board is one place to touch", () => {
  assert.equal(sayCell(ROOMY, 7, "empty"), "row 2, column 3: empty")
  assert.equal(gridTouch(TIGHT).length, 1)
  assert.equal(gridTouch(ROOMY).length, 25)
})
