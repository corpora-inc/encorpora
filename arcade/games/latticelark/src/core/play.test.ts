import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS, kindKey } from "./bank.ts"
import { explain, notesToShow, Play } from "./play.ts"
import { Rng } from "./rng.ts"
import { deal } from "./scramble.ts"
import { bit } from "./shape.ts"

const fresh = (size: 4 | 6 | 9 = 6, tier: 1 | 2 | 3 = 2, turn = 0) => {
  const p = deal({ size, pattern: "plain", tier }, turn, 8)
  return new Play(p.shape, p.givens, p.solution)
}
const holes = (p: Play) => p.val.flatMap((v, i) => (v ? [] : [i]))

test("a number goes in, its notes leave the squares it rules out, and undo puts all of it back", () => {
  const p = fresh()
  const cell = holes(p)[0] as number
  const d = p.solution[cell] as number
  p.fillNotes()
  const before = [...p.note]
  const peer = (p.shape.peers[cell] as readonly number[]).find((c) => (p.note[c] as number) & bit(d)) as number
  assert.equal(p.put(cell, d).kind, "put")
  assert.equal(p.val[cell], d)
  if (peer !== undefined) assert.equal((p.note[peer] as number) & bit(d), 0)
  p.undo()
  assert.equal(p.val[cell], 0)
  assert.deepEqual(p.note, before)
  p.redo()
  assert.equal(p.val[cell], d)
})

test("givens never change; the same number twice takes it out", () => {
  const p = fresh()
  const given = p.givens.findIndex((v) => v !== 0)
  assert.equal(p.put(given, 1).kind, "none")
  assert.equal(p.erase(given).kind, "none")
  assert.equal(p.pencil(given, 1).kind, "none")
  assert.deepEqual(p.val, p.givens)
  const cell = holes(p)[0] as number
  p.put(cell, 2)
  assert.equal(p.put(cell, 2).kind, "erase")
  assert.equal(p.val[cell], 0)
})

test("a group blooms once, however often it is broken and mended", () => {
  const p = fresh(4, 1)
  const list = holes(p)
  let bloomed = 0
  for (const c of list) bloomed += p.put(c, p.solution[c] as number).bloomed.length
  assert.equal(p.won, true)
  assert.equal(p.bloomed.size, p.shape.units.length)
  const c = list[0] as number
  p.erase(c)
  assert.equal(p.won, false)
  assert.deepEqual(p.put(c, p.solution[c] as number).bloomed, [])
  assert.ok(bloomed <= p.shape.units.length)
})

test("a clash is seen, a full board with a slip is not a win, and undoing goes back to the start", () => {
  const p = fresh(4, 1)
  const list = holes(p)
  const [a] = list as [number]
  const wrong = p.solution[a] === 1 ? 2 : 1
  p.put(a, wrong)
  for (const c of list.slice(1)) p.put(c, p.solution[c] as number)
  assert.equal(p.left, 0)
  assert.equal(p.won, false)
  assert.deepEqual(p.slips(), [a])
  assert.ok(p.clashes()[a])
  while (p.canUndo) p.undo()
  assert.deepEqual(p.val, p.givens)
})

test("notes that fill themselves come back when a number comes out", () => {
  const p = fresh()
  p.fillNotes()
  const cell = holes(p)[0] as number
  const before = [...p.note]
  p.put(cell, p.solution[cell] as number, true)
  p.erase(cell, true)
  assert.deepEqual(p.note, before)
  p.undo()
  assert.equal(p.val[cell], p.solution[cell])
})

test("following the hint to the end wins every kind of puzzle, and every hint has words that fit the bubble", () => {
  const seen = new Set<string>()
  for (const kind of KINDS) {
    for (let t = 0; t < 6; t++) {
      const d = deal(kind, t, 91)
      const p = new Play(d.shape, d.givens, d.solution)
      for (let i = 0; i < 400 && !p.won; i++) {
        const h = p.hint()
        assert.ok(h, `${kindKey(kind)}: a hint`)
        seen.add(h.tech)
        for (const say of [h.look.say, h.why.say]) {
          const length = say.replace(/\{\d\}/g, "0").length
          assert.ok(length <= 62, `${length}: ${say}`)
          assert.ok(!/undefined|NaN/.test(say), say)
        }
        assert.ok(h.look.cells.length > 0 && h.why.targets.length > 0)
        notesToShow(p.shape, p.val, p.removed, h)
        assert.notEqual(p.follow(h).kind, "none", `${kindKey(kind)}: ${h.tech} did something`)
      }
      assert.ok(p.won)
    }
  }
  assert.ok(seen.size >= 9, [...seen].join())
})

test("a slip is what the hint speaks of first, and following it clears the square", () => {
  const p = fresh()
  const cell = holes(p)[0] as number
  p.put(cell, ((p.solution[cell] as number) % 6) + 1)
  const h = p.hint()
  assert.equal(h?.tech, "slip")
  assert.equal(h?.clear, cell)
  if (h) p.follow(h)
  assert.equal(p.val[cell], 0)
  assert.notEqual(p.hint()?.tech, "slip")
  assert.equal(p.helped, 0, "clearing a slip is no help at all")
})

test("a kept puzzle comes back as it was; anything else is refused or mended", () => {
  const p = fresh(9, 3)
  const rng = new Rng(4)
  for (let i = 0; i < 30; i++) {
    const c = rng.pick(holes(p))
    if (i % 3) p.pencil(c, 1 + rng.int(9))
    else p.put(c, 1 + rng.int(9))
  }
  const q = fresh(9, 3)
  assert.ok(q.restore(JSON.parse(JSON.stringify(p.toData()))))
  assert.deepEqual([q.val, q.note, q.removed, [...q.bloomed]], [p.val, p.note, p.removed, [...p.bloomed]])
  for (const bad of [null, 3, {}, { v: "12" }, { v: "0".repeat(81) }, { v: 5 }]) assert.equal(fresh(9, 3).restore(bad), false)
  const other = fresh(9, 3, 1)
  assert.equal(other.restore(p.toData()), false, "another puzzle's numbers")
  const harmful = { ...p.toData(), r: p.solution.map((d) => bit(d).toString(36)).join("."), n: "zz.zz", b: ["x", 99, 1] }
  const r = fresh(9, 3)
  assert.ok(r.restore(harmful))
  assert.ok(r.removed.every((m, i) => !(m & bit(p.solution[i] as number))))
})

test("a thousand random moves never break a board", () => {
  const rng = new Rng(77)
  const p = fresh(6, 2)
  for (let i = 0; i < 1000; i++) {
    const c = rng.int(36)
    const d = 1 + rng.int(6)
    const k = rng.int(6)
    const auto = rng.int(2) === 1
    if (k === 0) p.undo()
    else if (k === 1) p.redo()
    else if (k === 2) p.erase(c, auto)
    else if (k === 3) p.pencil(c, d)
    else p.put(c, d, auto)
    assert.ok(p.givens.every((v, j) => v === 0 || p.val[j] === v))
    assert.ok(p.val.every((v, j) => v === 0 || p.note[j] === 0), "a filled square has no notes")
  }
})

test("a number and its picture can both be said", () => {
  const p = fresh(4, 1)
  const h = p.hint()
  assert.ok(h?.step)
  assert.match(explain(p.shape, p.val, h.step).look.say + explain(p.shape, p.val, h.step).why.say, /\{\d\}/)
})
