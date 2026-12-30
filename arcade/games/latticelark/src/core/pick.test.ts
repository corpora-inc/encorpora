import assert from "node:assert/strict"
import { test } from "node:test"

import { answers, type BoardRect, pick } from "./pick.ts"
import { Rng } from "./rng.ts"

/** The 9x9 board on a phone 320 px wide. */
const board: BoardRect = { x: 4, y: 60, cell: 34.6, n: 9 }
const mid = (c: number) => ({ x: board.x + ((c % 9) + 0.5) * board.cell, y: board.y + (Math.floor(c / 9) + 0.5) * board.cell })

test("the middle of a square is that square, by touch and by mouse", () => {
  for (let c = 0; c < 81; c++) {
    const m = mid(c)
    for (const touch of [true, false]) assert.equal(pick(board, m.x, m.y, { touch, wants: () => c % 2 === 0 }), c)
  }
})

test("near the line, a touch goes to the empty square; a mouse goes where it points", () => {
  const m = mid(40)
  const justInside = { x: m.x + board.cell / 2 + 5, y: m.y }
  const wants = (c: number) => c === 40
  assert.equal(pick(board, justInside.x, justInside.y, { touch: true, wants }), 40)
  assert.equal(pick(board, justInside.x, justInside.y, { touch: false, wants }), 41)
  assert.equal(pick(board, justInside.x, justInside.y, { touch: true, wants: () => true }), 41, "never stolen from another empty square")
  assert.equal(pick(board, mid(41).x, mid(41).y, { touch: true, wants }), 41, "the middle of a filled square is still its own")
})

test("an empty square beside one filled square answers over 44 px at 320 px wide", () => {
  assert.ok(answers(board.cell, 1) >= 44, String(answers(board.cell, 1)))
  assert.ok(answers(board.cell, 2) >= 53)
  // Measured, not only claimed: walk a finger across and count the px that choose it.
  const wants = (c: number) => c === 40
  let px = 0
  for (let x = 0; x < 320; x += 0.25) if (pick(board, x, mid(40).y, { touch: true, wants }) === 40) px += 0.25
  assert.ok(px >= 53, `${px} px`)
})

test("a slide keeps its square until it is clearly in the next, and can leave the edge", () => {
  const m = mid(40)
  const wants = () => true
  const line = m.x + board.cell / 2
  assert.equal(pick(board, line + 2, m.y, { touch: true, wants, from: 40 }), 40)
  assert.equal(pick(board, line + 6, m.y, { touch: true, wants, from: 40 }), 41)
  assert.equal(pick(board, board.x - 20, m.y, { touch: true, wants, from: 36 }), 36)
  assert.equal(pick(board, board.x - 80, m.y, { touch: true, wants, from: 36 }), -1)
})

test("a shaky fingertip: with half the board filled, reading touches this way misses far less often", () => {
  const rng = new Rng(9)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next())
  let plain = 0
  let ours = 0
  const N = 20000
  for (let i = 0; i < N; i++) {
    const filled = Array.from({ length: 81 }, () => rng.int(2) === 0)
    const c = rng.int(81)
    filled[c] = false
    const m = mid(c)
    // A child's touch: about 7 px of scatter, landing 3 px low.
    const x = m.x + gauss() * 7
    const y = m.y + 3 + gauss() * 7
    if (pick(board, x, y, { touch: false, wants: () => true }) !== c) plain++
    if (pick(board, x, y, { touch: true, wants: (k) => !filled[k] }) !== c) ours++
  }
  assert.ok(ours < plain * 0.62, `${((ours / N) * 100).toFixed(1)}% against ${((plain / N) * 100).toFixed(1)}%`)
})
