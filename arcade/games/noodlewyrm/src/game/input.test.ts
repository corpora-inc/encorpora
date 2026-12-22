// Fingers on the soup and the pads: one stroke is one turn.

import assert from "node:assert/strict"
import { test } from "node:test"

import { Gestures } from "../../../../parts/input/index.ts"
import type { Dir } from "../core/run.ts"
import { Steering } from "./input.ts"
import { playView } from "./view.ts"

function hands(size: readonly [number, number] = [320, 568]) {
  const view = playView(size[0], size[1], { top: 0, right: 0, bottom: 0, left: 0 })
  const told: Dir[] = []
  const taps: number[] = []
  const steering = new Steering(() => view.pads, (d) => told.push(d), (x) => taps.push(x))
  const fingers = new Gestures((act) => steering.hand(act))
  /** A stroke through these places, `hz` samples a second at `speed` pixels a second. */
  const stroke = (points: readonly (readonly [number, number])[], speed: number, hz = 60) => {
    let now = 0
    const [first] = points
    let [x, y] = first as readonly [number, number]
    fingers.press(1, x, y, "touch", now)
    for (const [tx, ty] of points.slice(1)) {
      const n = Math.max(1, Math.round((Math.hypot(tx - x, ty - y) / speed) * hz))
      const [fx, fy] = [x, y]
      for (let i = 1; i <= n; i++) {
        now += 1 / hz
        fingers.move(1, fx + ((tx - fx) * i) / n, fy + ((ty - fy) * i) / n)
      }
      ;[x, y] = [tx, ty]
    }
    fingers.release(1, x, y, now)
  }
  return { view, told, taps, stroke, fingers }
}

test("one swipe is one turn: short or long, quick or slow, straight or a little slanted", () => {
  for (const [dx, dy, dir] of [[1, 0, 1], [-1, 0, 3], [0, 1, 2], [0, -1, 0]] as const)
    for (const long of [30, 90, 250]) for (const speed of [60, 400, 1500]) for (const slant of [-0.4, 0, 0.4]) for (const hz of [60, 120]) {
      const { told, stroke } = hands()
      stroke([[150, 200], [150 + dx * long + (dx === 0 ? slant * long : 0), 200 + dy * long + (dy === 0 ? slant * long : 0)]], speed, hz)
      assert.deepEqual(told, [dir], `${long} px at ${speed}, slant ${slant}`)
    }
})

test("a finger that stays down and turns the corner has turned twice, in order", () => {
  for (const speed of [120, 700]) {
    const { told, stroke } = hands()
    stroke([[60, 120], [180, 120], [180, 220]], speed)
    assert.deepEqual(told, [1, 2])
  }
})

test("a pad turns as it is pressed, once, and sliding off it turns nothing more", () => {
  for (const size of [[320, 568], [390, 844], [568, 276], [844, 390], [768, 1024], [1280, 800]] as const) {
    const { view, told, stroke } = hands(size)
    view.pads.forEach((r, i) => {
      told.length = 0
      stroke([[r.x + r.w / 2, r.y + r.h / 2], [r.x + r.w / 2 + 60, r.y + r.h / 2]], 300)
      assert.deepEqual(told, [i])
    })
  }
})

test("a short flick turns, and once: nothing between a tap and a swipe is lost", () => {
  for (const [dx, dy, dir] of [[1, 0, 1], [-1, 0, 3], [0, 1, 2], [0, -1, 0]] as const) for (const long of [15, 17, 19, 21, 23, 26]) {
    const { told, taps, stroke } = hands()
    stroke([[150, 200], [150 + dx * long, 200 + dy * long]], 500)
    assert.deepEqual(told, [dir], `${long} px`)
    assert.equal(taps.length, 0)
  }
})

test("a tap beside the wyrm is a tap, and not a swipe", () => {
  const { told, taps, stroke } = hands()
  stroke([[100, 200], [104, 203]], 100)
  assert.equal(told.length, 0)
  assert.equal(taps.length, 1)
})
