// The tallest tower wins, so the tower with the higher score always stands
// higher, on every screen, whatever it is made of.

import assert from "node:assert/strict"
import { test } from "node:test"

import { ARENA_ORDER, arenaFor } from "../sim/arenas.ts"
import { GOLD, STAR, worth } from "../sim/sim.ts"
import { drawTower, layerWidth } from "./art.ts"
import { bodyHeight, layerHeights, outline, type Tall, tallFor, towerLayers } from "./tall.ts"
import { type Frame, zoomRange } from "./view.ts"

/** Phones both ways up, small and large, tablets and a laptop, as the game frames them. */
const FRAMES: readonly Frame[] = [[320, 568], [568, 276], [390, 844], [844, 390], [768, 1024], [820, 1180], [1180, 820], [1366, 768]].map(([width, height]) => ({ width: width as number, height: height as number, top: 58, bottom: 8, left: 0, right: 0 }))
const height = (stack: readonly number[], tall: Tall) => layerHeights(towerLayers(stack, GOLD), tall).reduce((a, b) => a + b, 0)
const score = (stack: readonly number[]) => stack.reduce((n, k) => n + worth(k), 0)
/** Every zoom the camera can take on a frame. */
const curves = FRAMES.flatMap((f) => ARENA_ORDER.flatMap((a) => {
  const { scale, near } = zoomRange(arenaFor(a), f)
  return [scale, (scale + near) / 2, near].map((unit) => ({ f, unit, tall: tallFor(unit, f.height - f.top) }))
}))

test("one jelly more always stands higher, from none to three hundred, at every size and zoom", () => {
  for (const { f, unit, tall } of curves) {
    let was = 0
    for (let n = 1; n <= 300; n++) {
      const now = height(Array(n).fill(1), tall)
      assert.ok(now > was + 0.05, `${f.width}x${f.height} at ${unit}: ${n} stands ${now}, ${n - 1} stands ${was}`)
      was = now
    }
  }
})

test("two towers side by side: the higher score stands higher, gold and tens and all", () => {
  let z = 7
  const r = () => {
    z = (Math.imul(z, 1664525) + 1013904223) >>> 0
    return z / 2 ** 32
  }
  const stack = () => Array.from({ length: Math.floor(r() * r() * 90) }, () => (r() < 0.12 ? GOLD : r() < 0.02 ? STAR : Math.floor(r() * 6)))
  for (let i = 0; i < 4000; i++) {
    const { tall } = curves[i % curves.length] as (typeof curves)[number]
    const [a, b] = [stack(), stack()]
    const by = Math.sign(score(a) - score(b))
    const seen = height(a, tall) - height(b, tall)
    assert.ok(by === 0 ? Math.abs(seen) < 1e-6 : Math.sign(seen) === by, `${score(a)} stands ${height(a, tall)}, ${score(b)} stands ${height(b, tall)}`)
  }
})

test("a close round reads: ten against seven is a jelly or more, and a big tower still fits a phone on its side", () => {
  for (const { f, unit, tall } of curves) {
    assert.ok(tall(10) - tall(7) >= unit * 0.14, `${f.width}x${f.height}: ${tall(10) - tall(7)}`)
    assert.ok(tall(1) <= unit * 0.3 + 0.01, "no jelly is stretched to fill the room")
    assert.ok(tall(60) <= Math.max(unit * 1.5, (f.height - f.top) * 0.46), `${f.width}x${f.height}: ${tall(60)}`)
  }
})

test("a ten is one block, as high as its ten jellies, and gold when there is gold in it", () => {
  const layers = towerLayers([...Array(9).fill(2), GOLD, 1, 1, STAR], GOLD)
  assert.deepEqual(layers.map((l) => [l.k, l.tier, l.worth]), [[GOLD, 1, 12], [1, 0, 1], [1, 0, 1], [STAR, 0, 5]])
  const [ten, one] = layerHeights(layers, (n) => n * 2)
  assert.deepEqual([ten, one], [24, 2])
})

/** The highest line painted, on a canvas that only listens. */
function painted(stack: readonly number[], w: number, tall: Tall): number {
  let top = 0
  let path = 0
  const g = new Proxy({ lineWidth: 1 } as Record<string, unknown>, {
    get: (t, name) =>
      name in t ? t[name as string]
      : name === "beginPath" ? () => void (path = 0)
      : name === "moveTo" || name === "lineTo" ? (_x: number, y: number) => void (path = Math.min(path, y))
      : name === "quadraticCurveTo" ? (_a: number, _b: number, _x: number, y: number) => void (path = Math.min(path, y))
      : name === "stroke" ? () => void (top = Math.min(top, path - (t["lineWidth"] as number) / 2))
      : () => {},
  }) as unknown as CanvasRenderingContext2D
  drawTower(g, stack, 0, 0, w, tall)
  return -top
}

test("as painted, lids and lines and all: one more never stands lower, in play or on a card", () => {
  for (const { f, unit, tall } of curves) {
    const w = Math.max(10, unit * 0.72)
    let was = 0
    for (let n = 1; n <= 130; n++) {
      const now = painted(Array(n).fill(1), w, tall)
      assert.ok(now > was, `${f.width}x${f.height} at ${unit}: ${n} is painted ${now} high, ${n - 1} ${was}`)
      was = now
    }
  }
  for (const most of [8, 60, 97, 200]) for (let n = 2; n <= most; n++) {
    const card = (k: number) => painted(Array(k).fill(1), 21.6, (score) => (score * 42) / most)
    assert.ok(card(n) > card(n - 1), `${n} of ${most} on a card`)
  }
})

test("in play too: a layer's painted top is the same way over its height, block or jelly", () => {
  for (const base of [16, 36, 52, 90]) for (const high of [0.3, 2, 14, 90]) {
    const over = [0, 1].map((tier) => bodyHeight(high, base, layerWidth(tier, base)) + outline(layerWidth(tier, base)) / 2 - high)
    assert.ok(Math.abs((over[0] as number) - (over[1] as number)) < 1e-9, `${base} wide, ${high} high: ${over}`)
  }
})
