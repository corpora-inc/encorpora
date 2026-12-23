import assert from "node:assert/strict"
import { test } from "node:test"

import { type BitKind, ease, Particles, Pops, type PopStyle, Shake, Spring, Squash, Tween } from "./index.ts"

const run = (seconds: number, step: (dt: number) => void, fps = 60) => {
  for (let i = 0; i < seconds * fps; i++) step(1 / fps)
}

test("every ease begins at nothing and ends at all of it", () => {
  for (const f of Object.values(ease)) {
    assert.ok(Math.abs(f(0)) < 1e-9)
    assert.ok(Math.abs(f(1) - 1) < 1e-9)
  }
  assert.ok(Math.max(...[0.5, 0.6, 0.7, 0.8].map((t) => ease.over(t))) > 1)
})

test("a tween gets there exactly, and turns round from where it is", () => {
  const t = new Tween(0)
  t.to(10, 0.5)
  run(0.25, (dt) => t.update(dt))
  assert.ok(t.value > 3 && t.value < 7)
  const at = t.value
  t.to(0, 0.5)
  assert.equal(t.value, at)
  run(0.6, (dt) => t.update(dt))
  assert.equal(t.value, 0)
  assert.ok(t.done)
  t.to(4, 0)
  assert.equal(t.value, 4)
})

test("a spring settles, is much the same at any frame rate, and never blows up on a stall", () => {
  const at = (fps: number) => {
    const s = new Spring(0, 300, 0.4)
    s.goal = 1
    run(0.2, (dt) => s.update(dt), fps)
    return s
  }
  assert.ok(Math.abs(at(30).value - at(120).value) < 0.02)
  const s = at(60)
  for (let i = 0; i < 50; i++) s.update(2)
  assert.ok(s.still && Math.abs(s.value - 1) < 1e-2)
})

test("a squash keeps its weight, comes back, and does nothing with reduced motion", () => {
  const s = new Squash(400, 0.35)
  s.hit(0.4)
  assert.ok(s.y < 1 && s.x > 1 && Math.abs(s.x * s.y - 1) < 1e-9)
  run(2, (dt) => s.update(dt))
  assert.ok(Math.abs(s.y - 1) < 1e-2)
  s.hit(0.4)
  s.update(1 / 60, true)
  assert.equal(s.y, 1)
})

test("a shake stays inside its most, fades, and is nothing with reduced motion", () => {
  const s = new Shake({ most: 10, turn: 0.05, fade: 0.5 })
  s.add(0.8)
  s.add(0.8)
  let far = 0
  run(0.2, (dt) => {
    s.update(dt)
    far = Math.max(far, Math.abs(s.x), Math.abs(s.y))
  })
  assert.ok(far > 1 && far <= 10)
  run(0.5, (dt) => s.update(dt))
  assert.deepEqual([Math.abs(s.x), Math.abs(s.y), Math.abs(s.turn)], [0, 0, 0])
  s.add(1)
  s.update(1 / 60, true)
  assert.equal(Math.abs(s.x), 0)
})

const falls: BitKind = { colors: ["red", "blue"], gravity: 100, drag: { x: 0, y: 0 }, draw: () => {} }
const floats: BitKind = { colors: ["white"], gravity: 0, drag: { x: 2, y: 2 }, draw: () => {} }

test("bits move as their kind does, and go when their time is up", () => {
  const p = new Particles({ falls, floats }, 10)
  const a = p.add("falls", 0, 0, 10, 0, 1, 2)
  const b = p.add("floats", 0, 0, 10, 0, 2, 2)
  run(0.5, (dt) => p.update(dt))
  assert.ok(a.y > 5 && a.vx === 10)
  assert.ok(b.y === 0 && b.vx < 5)
  assert.equal(p.live, 2)
  run(1, (dt) => p.update(dt))
  assert.equal(p.live, 1)
  p.clear()
  p.update(0.01)
  assert.equal(p.live, 0)
})

test("a pool never grows: the oldest makes way", () => {
  const p = new Particles({ falls }, 5)
  for (let i = 0; i < 50; i++) p.add("falls", i, 0, 0, 0, 9, 1)
  p.update(0.01)
  assert.equal(p.live, 5)
})

test("fewer on a slow device, fewer still with reduced motion", () => {
  const p = new Particles({ falls }, 5)
  assert.equal(p.many(16, 4), 16)
  p.budget = 0.5
  assert.equal(p.many(16, 4), 8)
  p.calm = true
  assert.equal(p.many(16, 4), 2)
})

test("each bit is drawn where it is, and the canvas is left as it was", () => {
  const drawn: number[] = []
  const g = { globalAlpha: 1, depth: 0, save() { this.depth += 1 }, restore() { this.depth -= 1 }, translate(x: number) { drawn.push(x) } }
  const p = new Particles({ falls }, 5)
  p.add("falls", 7, 0, 0, 0, 1, 1)
  p.update(0.5)
  p.draw(g as unknown as CanvasRenderingContext2D)
  assert.deepEqual([drawn, g.depth, g.globalAlpha], [[7], 0, 1])
})

const style: PopStyle = { font: "900 {px} sans-serif", fill: "#fff", edge: "#000", edgeWidth: 0.2 }
function paper() {
  const words: { text: string; x: number; y: number; px: number }[] = []
  const g = {
    font: "",
    globalAlpha: 1,
    px() {
      return Number.parseFloat(this.font.slice(4))
    },
    measureText(text: string) {
      return { width: text.length * this.px() * 0.6 }
    },
    strokeText() {},
    fillText(text: string, x: number, y: number) {
      words.push({ text, x, y, px: this.px() })
    },
  }
  return { words, g: g as unknown as CanvasRenderingContext2D }
}

test("numbers rise and go; one of a key replaces the last; headlines take turns", () => {
  const pops = new Pops()
  pops.add("+1", 100, 100, 20, style, { key: "score" })
  pops.add("+2", 100, 100, 20, style, { key: "score" })
  assert.equal(pops.showing, 1)
  pops.add("Bravo", 100, 100, 30, style, { big: true })
  pops.add("Again", 100, 100, 30, style, { big: true })
  pops.update(0.2)
  const { words, g } = paper()
  pops.draw(g, 300)
  assert.deepEqual(words.map((w) => w.text), ["+2", "Bravo"])
  run(0.9, (dt) => pops.update(dt))
  words.length = 0
  pops.draw(g, 300)
  assert.deepEqual(words.map((w) => w.text), ["Bravo", "Again"])
  run(3, (dt) => pops.update(dt))
  assert.equal(pops.showing, 0)
})

test("a word never runs off a phone, and stays put with reduced motion", () => {
  const pops = new Pops()
  pops.add("Every single door!", 5, 20, 60, style, { big: true })
  pops.update(0.4)
  const { words, g } = paper()
  pops.draw(g, 320, 30)
  const w = words[0] as (typeof words)[number]
  const half = (w.text.length * w.px * 0.6) / 2
  assert.ok(w.x - half >= 0 && w.x + half <= 320, `${w.x} ${half}`)
  assert.ok(w.y - w.px / 2 >= 30 - 1e-9)
  pops.clear()
  pops.calm = true
  pops.add("+1", 100, 100, 20, style)
  pops.update(0.5)
  words.length = 0
  pops.draw(g, 320)
  assert.equal(words[0]?.y, 100)
})

test("every curve begins at exactly 0 and ends at exactly 1, so a size made from one is never below 0", () => {
  for (const curve of [ease.in, ease.out, ease.inOut, ease.over, (t: number) => ease.over(t, 2.5)]) {
    assert.equal(curve(0), 0)
    assert.equal(curve(1), 1)
    for (let t = 0; t <= 1; t += 0.01) assert.ok(curve(t) >= 0)
  }
})
