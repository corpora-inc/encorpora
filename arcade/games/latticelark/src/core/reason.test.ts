import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS, kindKey } from "./bank.ts"
import { Play } from "./play.ts"
import { lessonAt, lessonFor, lessonNow, LOOKS_FOR_KEY, pointsAt, reasonFor, shows } from "./reason.ts"
import { firstTurn } from "./scramble.ts"
import { deal } from "./scramble.ts"
import { bit } from "./shape.ts"

test("every hint can be seen without a word: what is shown is enough to know the answer", () => {
  const seen = new Set<string>()
  for (const kind of KINDS) {
    for (let t = 0; t < 4; t++) {
      const d = deal(kind, t, 33)
      const p = new Play(d.shape, d.givens, d.solution)
      while (!p.won) {
        const h = p.hint()
        assert.ok(h)
        const r = reasonFor(p.shape, p.val, h)
        const at = `${kindKey(kind)}: ${h.tech}`
        seen.add(h.tech)
        assert.ok(r.roll.length + r.beams.length > 0 || h.why.cells.length === 0 || p.removed.some((m) => m !== 0), `${at} shows something`)
        for (const b of r.beams) for (const c of b.to) assert.ok(p.shape.sees[b.from]?.[c], `${at}: a number reaches only where it sees`)
        if (h.tech === "last" || h.tech === "only") {
          // Every number but the answer steps forward (or was ruled out by an earlier hint, whose notes stand there).
          const missing = p.shape.all & ~shows(p.val, r) & ~(p.removed[r.goal] as number)
          assert.equal(missing, bit(r.digit), at)
        }
        if (h.tech === "box" || h.tech === "line") {
          const cells = p.shape.units[h.step?.units[0] as number]?.cells ?? []
          const struck = new Set(r.beams.flatMap((b) => b.to))
          for (const c of cells) if (c !== r.goal && !p.val[c]) assert.ok(struck.has(c) || ((p.removed[c] as number) & bit(r.digit)) !== 0, `${at}: every other square is struck out`)
          for (const b of r.beams) assert.equal(p.val[b.from], r.digit, at)
        }
        p.follow(h)
      }
    }
  }
  assert.ok(seen.size >= 8, [...seen].join())
})

test("a square is struck out only where the number cannot go at all: never one a hint is about, nor one that loses only a note", () => {
  let ruled = 0
  for (const kind of KINDS) {
    for (let t = 0; t < 4; t++) {
      const d = deal(kind, t, 33)
      const p = new Play(d.shape, d.givens, d.solution)
      while (!p.won) {
        const h = p.hint()
        assert.ok(h)
        const r = reasonFor(p.shape, p.val, h)
        if (r.strike) for (const b of r.beams) for (const c of b.to) assert.notEqual(p.solution[c], r.digit, `${kindKey(kind)}: ${h.tech} strikes out the right square`)
        if (h.step && !h.step.put) {
          ruled++
          const hidden = h.tech.startsWith("hidden")
          assert.equal(r.strike, hidden, h.tech)
          if (hidden) for (const b of r.beams) for (const c of b.to) assert.equal(h.step.digits & bit(p.solution[c] as number), 0, `${h.tech}: none of these numbers goes there`)
          for (const b of r.beams) for (const c of b.to) assert.ok(!h.why.cells.includes(c), `${h.tech}: the squares it is about do not reach for each other`)
        }
        p.follow(h)
      }
    }
  }
  assert.ok(ruled > 50)
})

test("two that meet are shown reaching for each other", () => {
  const d = deal({ size: 4, pattern: "plain", tier: 1 }, 0, 8)
  const p = new Play(d.shape, d.givens, d.solution)
  const cell = p.val.findIndex((v, c) => v === 0 && (p.shape.peers[c] as readonly number[]).some((q) => p.val[q]))
  const twin = (p.shape.peers[cell] as readonly number[]).find((q) => p.val[q]) as number
  p.put(cell, p.val[twin] as number)
  const h = p.hint()
  assert.ok(h)
  const r = reasonFor(p.shape, p.val, h)
  assert.ok(r.roll.includes(cell) && r.beams.some((b) => b.to.includes(cell)))
})

test("a child's first puzzle can be shown from beginning to end, and shows a row, a column and a box", () => {
  for (let salt = 1; salt <= 300; salt++) {
    const kind = { size: 4, pattern: "plain", tier: 1 } as const
    const d = deal(kind, firstTurn(kind, 0, salt), salt)
    const p = new Play(d.shape, d.givens, d.solution)
    const kinds = new Set<string>()
    for (let i = 0; !p.won; i++) {
      const l = lessonFor(p.shape, p.val, kinds)
      assert.ok(l, `salt ${salt}: something to show with ${p.left} to go`)
      if (i === 0) assert.notEqual(l.kind, "all", "the first is one plain group")
      assert.equal(l.digit, p.solution[l.goal])
      assert.equal(p.shape.all & ~shows(p.val, l), bit(l.digit), "one number does not step forward: the missing one")
      assert.deepEqual(lessonAt(p.shape, p.val, l.goal, kinds), l)
      kinds.add(l.kind)
      p.put(l.goal, l.digit)
    }
    for (const k of ["row", "col", "box"]) assert.ok(kinds.has(k), `salt ${salt}: ${k}`)
  }
})

test("with a wrong number on the board, the hand never shows another wrong one", () => {
  let shown = 0
  let turned = 0
  for (let salt = 1; salt <= 120; salt++) {
    const d = deal({ size: 4, pattern: "plain", tier: 1 }, 0, salt)
    const start = new Play(d.shape, d.givens, d.solution)
    for (const [cell, v] of start.val.entries()) {
      if (v) continue
      for (let n = 1; n <= 4; n++) {
        if (n === start.solution[cell] || (start.shape.peers[cell] as readonly number[]).some((q) => start.val[q] === n)) continue
        const p = new Play(d.shape, d.givens, d.solution)
        p.put(cell, n)
        const plain = lessonFor(p.shape, p.val)
        if (plain && plain.digit !== p.solution[plain.goal]) turned++
        const l = lessonNow(p, [], new Set())
        if (!l) continue
        shown++
        assert.equal(l.digit, p.solution[l.goal])
        assert.ok(!l.roll.includes(cell), "and nothing leans on the wrong one")
      }
    }
  }
  assert.ok(shown > 100 && turned > 20, `${shown} shown, ${turned} would have been wrong`)
})

test("whatever a child touches before looking, doing as the hand shows plants the right number", () => {
  // As the game takes a touch: a key goes in the hand, or straight into a chosen square; a square takes what is held.
  for (let digit = 1; digit <= 4; digit++) for (let held = 0; held <= 4; held++) for (const chosen of [-1, 0, 5]) for (const met of [0, 3]) {
    const lesson = { goal: 5, digit }
    let [c, h, planted, still] = [chosen, held, 0, 0]
    for (let step = 0; step < 8 && planted === 0; step++) {
      const at = pointsAt(lesson, c, h, met, still)
      if (at === null) {
        still = LOOKS_FOR_KEY + 1
        continue
      }
      still = 0
      if (at === "square") {
        if (h !== 0) planted = h
        else c = lesson.goal
      } else if (h === 0 && c >= 0) planted = c === lesson.goal ? digit : -1
      else h = digit
    }
    assert.equal(planted, digit, `key ${held} held, square ${chosen} chosen, ${digit} wanted`)
  }
})
