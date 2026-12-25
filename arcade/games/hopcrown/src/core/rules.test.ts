// The rules against counts anyone can check, and against a second, plainer
// move generator written on a grid of letters.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "./rng.ts"
import { AMERICAN, type Board, boardText, countOf, givesAway, landing, type Move, movesFor, padAt, perft, play, pondOf, readBoard, type Rules, type Side, startBoard } from "./rules.ts"

test("American checkers: the published number of positions after each move from the start", () => {
  // Published for English draughts from the opening position, depth 1 on.
  const known = [7, 49, 302, 1469, 7361, 36768, 179740, 845931]
  const start = startBoard(AMERICAN)
  for (const [i, n] of known.entries()) assert.equal(perft(AMERICAN, start, 1, i + 1), n, `depth ${i + 1}`)
  assert.equal(perft(AMERICAN, start, -1, 6), 36768, "the same from the other bank")
})

test("Long Leaps: gliding crowns and hops backward give the counts of pool and Russian checkers", () => {
  // The two games part only when a frog reaches the far row in the middle of a hop, which no line does this early.
  const pool: Rules = { ...AMERICAN, back: true, fly: true }
  const known = [7, 49, 302, 1469, 7482, 37986, 190146]
  for (const [i, n] of known.entries()) assert.equal(perft(pool, startBoard(pool), 1, i + 1), n, `depth ${i + 1}`)
})

// ─── A plain generator, sharing nothing with the real one ────────────────────

type Grid = string[][]
const toGrid = (rules: Rules, b: Board): Grid => {
  const g: Grid = []
  const text = boardText(b)
  for (let y = 0; y < rules.size; y++) {
    const line: string[] = []
    for (let x = 0; x < rules.size; x++) {
      const i = padAt(rules.size, x, y)
      line.push(i < 0 || rules.rocks.includes(i) ? "#" : (text[i] as string))
    }
    g.push(line)
  }
  return g
}

function plainMoves(rules: Rules, b: Board, side: Side): string[] {
  const g = toGrid(rules, b)
  const mine = side === 1 ? "mM" : "rR"
  const theirs = side === 1 ? "rR" : "mM"
  const at = (x: number, y: number) => g[y]?.[x] ?? "#"
  const name = (x: number, y: number) => padAt(rules.size, x, y)
  const jumps: string[] = []
  const steps: string[] = []
  const ways = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const
  for (let y = 0; y < rules.size; y++) {
    for (let x = 0; x < rules.size; x++) {
      const who = at(x, y)
      if (!mine.includes(who) || who === "#" || who === ".") continue
      const king = who === "M" || who === "R"
      const reach = king && rules.fly ? rules.size : 1
      ;(g[y] as string[])[x] = "."
      type Hop = { over: string; ox: number; oy: number; lx: number; ly: number }
      const hops = (cx: number, cy: number, gone: string[]): Hop[] => {
        const out: Hop[] = []
        for (const [dx, dy] of ways) {
          if (!king && !rules.back && dy !== -side) continue
          for (let n = 1; n <= reach; n++) {
            const c = at(cx + dx * n, cy + dy * n)
            if (c === ".") continue
            const over = `${cx + dx * n},${cy + dy * n}`
            if (theirs.includes(c) && c !== "#" && !gone.includes(over)) {
              for (let m = 1; m <= reach; m++) {
                const lx = cx + dx * (n + m)
                const ly = cy + dy * (n + m)
                if (at(lx, ly) !== ".") break
                out.push({ over, ox: cx + dx * n, oy: cy + dy * n, lx, ly })
              }
            }
            break
          }
        }
        return out
      }
      const walk = (cx: number, cy: number, gone: string[], path: number[]) => {
        const list = hops(cx, cy, gone)
        if (list.length === 0) {
          if (path.length > 0) jumps.push(`${name(x, y)}>${path.join(">")}`)
          return
        }
        for (const h of list) {
          const same = list.filter((o) => o.over === h.over)
          const goesOn = (o: Hop) => hops(o.lx, o.ly, [...gone, o.over]).length > 0
          if (same.some(goesOn) && !goesOn(h)) continue
          walk(h.lx, h.ly, [...gone, h.over], [...path, name(h.lx, h.ly)])
        }
      }
      walk(x, y, [], [])
      ;(g[y] as string[])[x] = who
      for (const [dx, dy] of ways) {
        if (!king && dy !== -side) continue
        for (let n = 1; n <= reach && at(x + dx * n, y + dy * n) === "."; n++) steps.push(`${name(x, y)}>${name(x + dx * n, y + dy * n)}`)
      }
    }
  }
  return (jumps.length > 0 && rules.must ? jumps : [...jumps, ...steps]).sort()
}

const text = (m: Move) => `${m.from}>${m.path.join(">")}`

test("every variant agrees with a second generator on thousands of positions", () => {
  const variants: Rules[] = [
    AMERICAN,
    { ...AMERICAN, must: false },
    { ...AMERICAN, size: 6, rows: 2 },
    { ...AMERICAN, back: true, fly: true },
    { ...AMERICAN, back: true, fly: true, rocks: [13, 18] },
    { ...AMERICAN, rocks: [13, 18] },
    { ...AMERICAN, size: 6, rows: 2, fly: true, back: true, must: false },
  ]
  const rng = new Rng(5)
  let hops = 0
  for (const rules of variants) {
    const n = pondOf(rules).count
    for (let k = 0; k < 700; k++) {
      const b = new Int8Array(n)
      const full = 0.15 + rng.next() * 0.45
      for (let i = 0; i < n; i++) if (!rules.rocks.includes(i) && rng.next() < full) b[i] = rng.pick([1, 1, 2, -1, -1, -2])
      const before = boardText(b)
      for (const side of [1, -1] as const) {
        const moves = movesFor(rules, b, side)
        assert.deepEqual(moves.map(text).sort(), plainMoves(rules, b, side), `${before} ${side}`)
        for (const m of moves) {
          if (m.caps.length > 1) hops += 1
          const after = play(rules, b, m)
          assert.equal(countOf(after, side), countOf(b, side))
          assert.equal(countOf(after, side === 1 ? -1 : 1), countOf(b, side === 1 ? -1 : 1) - m.caps.length)
        }
      }
      assert.equal(boardText(b), before, "making a list leaves the board alone")
    }
  }
  assert.ok(hops > 1000, `only ${hops} hops of two or more were tried`)
})

test("a frog that reaches the far bank by a hop stops there, crowned", () => {
  // The frog lands on the far row beside another it could take only with a crown.
  const b = new Int8Array(32)
  const pad = (x: number, y: number) => padAt(8, x, y)
  b[pad(2, 2 + 1)] = 0
  b[pad(1, 2)] = 1
  b[pad(2, 1)] = -1
  b[pad(4, 1)] = -1
  const moves = movesFor(AMERICAN, b, 1)
  assert.equal(moves.length, 1)
  const m = moves[0] as Move
  assert.equal(landing(m), pad(3, 0))
  assert.equal(m.caps.length, 1)
  assert.equal(play(AMERICAN, b, m)[pad(3, 0)], 2)
})

test("a move gives a frog away when the other side can hop one after it", () => {
  const rules: Rules = { ...AMERICAN, goal: "lose" }
  const start = startBoard(rules)
  assert.ok(movesFor(rules, start, 1).every((m) => !givesAway(rules, start, m)), "nobody is near at the start")
  let given = 0
  const rng = new Rng(3)
  for (let g = 0; g < 20; g++) {
    let b: Board = start
    let side: Side = 1
    for (let n = 0; n < 60; n++) {
      const moves = movesFor(rules, b, side)
      if (moves.length === 0) break
      const m = rng.pick(moves)
      const other: Side = side === 1 ? -1 : 1
      const after = play(rules, b, m)
      const hop: Move | undefined = movesFor(rules, after, other).find((x) => x.caps.length > 0)
      assert.equal(givesAway(rules, b, m), hop !== undefined)
      if (hop) {
        given += 1
        assert.ok(countOf(play(rules, after, hop), side) < countOf(after, side))
      }
      b = after
      side = other
    }
  }
  assert.ok(given > 50)
})

test("a board reads back from its text", () => {
  const b = startBoard(AMERICAN)
  assert.deepEqual(readBoard(boardText(b), 32), b)
  assert.equal(readBoard("mm", 32), null)
  assert.equal(readBoard("x".repeat(32), 32), null)
})
