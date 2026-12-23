// The picture, drawn on a canvas that only checks what it is asked: a
// negative radius or a number that is not one stops a real canvas, and with it
// the game. Every hint of every kind of puzzle is shown on it from beginning
// to end, on a small frame and a large one, and everyone who lives here
// is drawn at every moment of their day.

import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS, kindKey } from "../core/bank.ts"
import { notesToShow, Play } from "../core/play.ts"
import { reasonFor } from "../core/reason.ts"
import { deal } from "../core/scramble.ts"
import { VISITORS } from "../core/visitors.ts"

/** Which arguments are radii: they may not be negative. */
const RADII: Readonly<Record<string, readonly number[]>> = { arc: [2], ellipse: [2, 3], createRadialGradient: [2, 5] }
let calls = 0
const context = (): unknown =>
  new Proxy({} as Record<string, unknown>, {
    get: (own, name: string) =>
      name in own
        ? own[name]
        : (...args: unknown[]) => {
            calls++
            const radii = RADII[name]
            for (let i = 0; i < args.length; i++) {
              const a = args[i]
              if (typeof a === "number" && !Number.isFinite(a)) assert.fail(`${name}: argument ${i} is ${a}`)
              if (radii?.includes(i) && (a as number) < 0) assert.fail(`${name}: a radius of ${a}`)
            }
            return name.startsWith("create") ? { addColorStop: () => {} } : undefined
          },
    set: (own, name: string, value) => {
      if (typeof value === "number" && !Number.isFinite(value)) assert.fail(`${name} = ${value}`)
      own[name] = value
      return true
    },
  })
const canvas = () => {
  const g = context()
  return { width: 1, height: 1, getContext: () => g } as unknown as HTMLCanvasElement
}
Object.assign(globalThis, { document: { createElement: canvas }, Path2D: class { moveTo() {} lineTo() {} } })
const { Stage } = await import("./stage.ts")
const { theme } = await import("./themes.ts")
const { drawVisitor } = await import("./visitor-art.ts")

test("every hint of every kind is drawn from beginning to end, and so is a win", () => {
  const seen = new Set<string>()
  for (const kind of KINDS) {
    for (const [w, h, size] of [kind.pattern === "plain" ? ([320, 524, 300] as const) : ([1280, 800, 740] as const)]) {
      const stage = new Stage(canvas(), theme("morning", "light"))
      stage.resize(w, h, 1)
      stage.place({ x: 10, y: 60, cell: size / kind.size, n: kind.size, size, edge: 6 }, { x: 60, y: 54, s: 46 })
      stage.guests = [{ id: "frog", x: 40, y: h - 4, s: 40, flip: false }]
      stage.dress(theme("morning", "light"), kind.size < 9 ? "flowers" : null, "lark")
      const d = deal(kind, 1, 33)
      const p = new Play(d.shape, d.givens, d.solution)
      stage.setPlay(p)
      while (!p.won) {
        const hint = p.hint()
        assert.ok(hint, kindKey(kind))
        const fresh = !seen.has(`${w}${hint.tech}`)
        seen.add(`${w}${hint.tech}`)
        if (fresh) {
          stage.hint = { cells: new Set(hint.look.cells), because: new Set(hint.why.cells), targets: new Set(hint.why.targets), notes: notesToShow(p.shape, p.val, p.removed, hint), digits: hint.why.digits, put: hint.step?.put ? 1 : 0 }
          stage.show(reasonFor(p.shape, p.val, hint), true)
          for (let t = 0; t < 8; t += 0.1) {
            stage.update(0.1)
            stage.draw()
          }
          stage.show(null)
          stage.hint = null
        }
        const out = p.follow(hint)
        if (out.bloomed.length > 0 && fresh) stage.bloom(out.bloomed, out.cell)
      }
      stage.finale(2.1)
      for (let t = 0; t < 2.8; t += 0.1) {
        stage.update(0.1)
        stage.draw()
      }
    }
  }
  assert.ok(seen.size >= 14, [...seen].join())
  assert.ok(calls > 10_000)
})

test("everyone who lives here is drawn at every moment", () => {
  const g = context() as CanvasRenderingContext2D
  for (const v of VISITORS) for (let t = 0; t < 12; t += 0.13) drawVisitor(g, v.id, 50, 50, 40, { t, blink: t % 2 < 0.2, hop: 0.1, look: Math.sin(t) }, t > 6)
})

test("one stage, a large board and then smaller ones, changed with a square chosen, a number in hand and a reason showing", () => {
  const stage = new Stage(canvas(), theme("morning", "light"))
  stage.resize(390, 800, 1)
  const step = () => {
    for (let t = 0; t < 1.2; t += 0.1) {
      stage.update(0.1)
      stage.draw()
    }
  }
  for (const kind of [...KINDS].reverse()) {
    const d = deal(kind, 2, 9)
    const p = new Play(d.shape, d.givens, d.solution)
    stage.place({ x: 10, y: 60, cell: 360 / kind.size, n: kind.size, size: 360, edge: 6 }, { x: 60, y: 54, s: 46 })
    stage.dress(theme("morning", "light"), kind.size < 9 ? "flowers" : null, "lark")
    stage.setPlay(p)
    assert.deepEqual([stage.chosen, stage.hand, stage.hover, stage.shown], [-1, 0, -1, null], "nothing of the last board is left")
    step()
    // Left in the middle of everything, at the far corner.
    const last = p.shape.cells - 1
    stage.choose(last)
    stage.hand = kind.size
    stage.hover = last
    stage.popped(last)
    stage.bloom([p.shape.units.length - 1], last)
    const hint = p.hint()
    if (hint) stage.show(reasonFor(p.shape, p.val, hint), true)
    stage.press = { x: 360, y: 400, held: 1, touch: true, slid: true }
    step()
  }
})
