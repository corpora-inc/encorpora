// The hand on the pond, without a screen: what a tap, a drag and the arrow
// keys do to the frogs.

import assert from "node:assert/strict"
import { test } from "node:test"

import { kindOf } from "../core/kinds.ts"
import { AMERICAN, type Board, type Move, movesFor, play, readBoard, type Rules } from "../core/rules.ts"
import { BoardView } from "./board.ts"
import { FROG_SKINS, type Skin, TOAD_SKINS } from "./frogs.ts"
import { Fx } from "./fx.ts"
import { computeLayout } from "./layout.ts"
import { Sound } from "./sound.ts"
import { themeOf } from "./themes.ts"

const LITTLE = kindOf("little")?.rules as Rules

function pond(text: string, rules: Rules = AMERICAN) {
  const board = readBoard(text, text.length) as Board
  const made: Move[] = []
  const touched: string[] = []
  const layout = computeLayout(390, 844, { top: 0, right: 0, bottom: 0, left: 0 }, rules.size)
  const view = new BoardView(layout, themeOf("morning", false), { mine: FROG_SKINS["leaf"] as Skin, theirs: TOAD_SKINS.dabble, crown: "gold" }, new Fx(), new Sound(null), rules, {
    onMove: (m) => made.push(m),
    onHop: () => {},
    onCrown: () => {},
    onTouch: (what) => touched.push(what),
  })
  view.active = true
  const show = () => {
    view.show(rules, board, { mine: 0, theirs: 0 })
    view.give(movesFor(rules, board, 1))
  }
  show()
  const at = (pad: number) => view.padPoint(pad)
  const tap = (pad: number) => {
    view.down(1, at(pad).x, at(pad).y)
    view.up(1)
  }
  const drag = (from: number, to: number) => {
    view.down(1, at(from).x, at(from).y)
    view.move(1, (at(from).x + at(to).x) / 2, (at(from).y + at(to).y) / 2)
    view.move(1, at(to).x, at(to).y)
    view.up(1)
  }
  const key = (name: string) => view.key({ key: name } as KeyboardEvent)
  const settle = (seconds = 2) => {
    for (let i = 0; i < seconds * 60; i++) view.update(1 / 60)
  }
  return { view, board, made, touched, show, tap, drag, key, settle, at }
}
const START = "rrrrrr......mmmmmm"
const steps = (m: Move | undefined) => m && [m.from, ...m.path]

test("a frog is dragged to a pad, whether or not it was picked up first", () => {
  const plain = pond(START, LITTLE)
  plain.drag(12, 9)
  assert.deepEqual(steps(plain.made[0]), [12, 9])

  const picked = pond(START, LITTLE)
  picked.tap(12)
  assert.ok(picked.view.holding)
  picked.drag(12, 9)
  assert.deepEqual(steps(picked.made[0]), [12, 9], "picked by a tap, then dragged")

  const hinted = pond(START, LITTLE)
  hinted.view.hint(movesFor(LITTLE, hinted.board, 1)[0] as Move)
  hinted.drag(12, 9)
  assert.deepEqual(steps(hinted.made[0]), [12, 9], "picked by a hint, then dragged")
})

test("the lamp has picked a frog up: a tap on it is the child taking it, and what is lit stays lit", () => {
  const p = pond(START, LITTLE)
  const m = movesFor(LITTLE, p.board, 1).find((x) => x.from === 12) as Move
  p.view.hint(m)
  p.tap(12)
  assert.equal(p.view.holding, true)
  assert.ok(p.view.lit)
  p.tap(m.path[0] as number)
  assert.deepEqual(steps(p.made[0]), [12, m.path[0]])
})

test("a frog the lamp picked up is put down by a second tap, as any other is, and picked up again by a third", () => {
  const p = pond(START, LITTLE)
  p.view.hint(movesFor(LITTLE, p.board, 1).find((x) => x.from === 12) as Move)
  p.tap(12)
  assert.equal(p.view.holding, true)
  p.tap(12)
  assert.equal(p.view.holding, false)
  assert.ok(p.view.lit, "the hint was paid for, and stays")
  p.tap(12)
  assert.equal(p.view.holding, true)
  p.tap(12)
  assert.equal(p.view.holding, false)
})

test("a second tap on a picked frog puts it down, and a drag let go over water keeps it", () => {
  const p = pond(START, LITTLE)
  p.tap(12)
  p.tap(12)
  assert.equal(p.view.holding, false)
  p.tap(12)
  p.drag(12, 2)
  assert.equal(p.view.holding, true)
  assert.equal(p.made.length, 0)
})

test("when a hop must be taken, the frogs that can take it are marked before anything is touched", () => {
  assert.deepEqual(pond(START, LITTLE).view.called, [])
  // Pad 21 can hop 17; 23 can only step, so it may not.
  const p = pond(".................r...m.m........")
  assert.ok(movesFor(AMERICAN, p.board, 1).every((m) => m.caps.length > 0))
  assert.deepEqual(p.view.called, [...new Set(movesFor(AMERICAN, p.board, 1).map((m) => m.from))])
  p.view.give([])
  assert.deepEqual(p.view.called, [])
  const free = { ...AMERICAN, must: false }
  assert.deepEqual(pond(".................r...m.m........", free).view.called, [], "where hops are free, nobody is called")
})

test("at a fork the frog waits, and showing the pond again lets go of it", () => {
  const board = play(AMERICAN, play(AMERICAN, readBoard(".....rr.........rr...rr..r...mm.", 32) as Board, { from: 29, path: [24], caps: [] }), { from: 21, path: [28], caps: [24] })
  const text = [...board].map((v) => ({ "0": ".", "1": "m", "2": "M", "-1": "r", "-2": "R" })[String(v)]).join("")
  const p = pond(text)
  p.tap(30)
  p.tap(21)
  p.settle()
  assert.equal(p.view.forked, true)
  assert.deepEqual(p.view.aims.map((t) => t.pad).sort((a, b) => a - b), [12, 14])
  assert.equal(p.made.length, 0)
  // The arrows go to either way on.
  p.key("ArrowUp")
  p.key("ArrowRight")
  assert.equal(p.view.cursorAt, 14)
  p.show()
  assert.equal(p.view.forked, false)
  assert.equal(p.view.holding, false)
  assert.deepEqual(p.view.aims, [], "no rings left where the hop would have gone")
  p.tap(30)
  p.tap(12)
  assert.deepEqual(steps(p.made[0]), [30, 21, 12])
})

test("with a frog picked up, one press of an arrow finds the pad a hop lands on", () => {
  const p = pond(".................r...m..........")
  p.key("n")
  p.key("Enter")
  assert.ok(p.view.holding)
  p.key("ArrowUp")
  p.key("Enter")
  assert.equal(p.made.length, 1)
  assert.equal(p.made[0]?.caps.length, 1)
})

test("a frog and its pad touched while the rival thinks are played when the turn comes", () => {
  const p = pond(START, LITTLE)
  p.view.give([])
  p.tap(12)
  p.tap(9)
  assert.equal(p.made.length, 0)
  p.view.give(movesFor(LITTLE, p.board, 1))
  assert.deepEqual(steps(p.made[0]), [12, 9])
  // A plan the pond no longer allows is forgotten, and the frog stays picked if it can move.
  const q = pond(START, LITTLE)
  q.view.give([])
  q.tap(12)
  q.tap(0)
  q.view.give(movesFor(LITTLE, q.board, 1))
  assert.equal(q.made.length, 0)
  assert.equal(q.view.holding, true)
})

test("the last hop of a long one is known while it is in the air, and the pond answers it", () => {
  const p = pond("......r....mr.r.r.....r.mm.m....")
  const long = [...movesFor(AMERICAN, p.board, 1)].sort((a, b) => b.caps.length - a.caps.length)[0] as Move
  assert.ok(long.caps.length >= 3)
  assert.equal(p.view.lastHop(3), -1)
  let done = false
  p.view.animate(long, 1, false, () => {
    done = true
  })
  let met = 0
  for (let i = 0; i < 200 && !done; i++) {
    p.view.update(1 / 60)
    if (p.view.lastHop(3) > 0) met += 1
  }
  assert.ok(done && met > 5 && met < 40, `${met} frames of the last hop`)
  p.view.wave(5, 1)
  p.view.bloom(5)
  p.view.bloom(5)
  assert.equal(p.view.bloomed, 1)
  p.settle()
  p.show()
  assert.equal(p.view.bloomed, 0, "a pond set out again is as it was")
})

test("whoever has no move is shown with what stops it", () => {
  const p = pond("r..m....r.R.r.rm..", LITTLE)
  assert.equal(movesFor(LITTLE, p.board, 1).length, 0)
  p.view.showStuck(1)
  assert.ok(p.view.stops.length > 0)
  for (const pad of p.view.stops) assert.ok(pad >= 0 && pad < 18)
})
