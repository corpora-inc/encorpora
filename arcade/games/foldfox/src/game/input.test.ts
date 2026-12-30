// The hand: one swipe is one move, whatever its length, speed or lift; a tap
// jumps. Swipes are replayed as a phone reports them, 60 samples a second,
// slowing towards the end.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Action } from "../sim/physics.ts"
import { createControls } from "./input.ts"

type Handler = (event: Record<string, unknown>) => void

/** The game's own controls on a pretend screen with a clock of its own. */
function hand(width = 390, height = 844) {
  const on: Record<string, Handler> = {}
  const keys: Record<string, Handler> = {}
  ;(globalThis as { window?: unknown }).window = { innerWidth: width, innerHeight: height, addEventListener: (type: string, f: Handler) => (keys[type] = f) }
  const target = { addEventListener: (type: string, f: Handler) => (on[type] = f), setPointerCapture: () => {} }
  const sent: Action[] = []
  const holds: number[] = []
  let now = 1000
  /** What a jump would do now, for the thumb that rests. */
  const ahead: { jump: "good" | "last" | null } = { jump: null }
  /** Time passes, a frame of the game at a time. */
  const pass = (ms: number) => {
    const end = now + ms
    while (now < end) {
      now = Math.min(end, now + 1000 / 60)
      controls.step()
    }
  }
  const controls = createControls(target as unknown as HTMLElement, () => true, (action) => sent.push(action), () => now, () => ahead.jump, () => holds.push(now))
  const at = (type: string, x: number, y: number) => on[type]?.({ pointerId: 1, pointerType: "touch", button: 0, clientX: x, clientY: y })
  return {
    sent,
    holds,
    ahead,
    down: (x = 180, y = 500) => at("pointerdown", x, y),
    up: (x: number, y: number) => at("pointerup", x, y),
    /** Move from one place to another over `ms`, easing out. */
    move(x0: number, y0: number, x1: number, y1: number, ms: number, hz = 60, pace: "easing" | "steady" | "gathering" = "easing") {
      const n = Math.max(2, Math.round((ms * hz) / 1000))
      for (let i = 1; i <= n; i++) {
        const u = i / n
        const e = pace === "steady" ? u : pace === "gathering" ? u * u * (3 - 2 * u) : 1 - (1 - u) ** 2
        pass(ms / n)
        at("pointermove", x0 + (x1 - x0) * e, y0 + (y1 - y0) * e)
      }
    },
    wait: pass,
    key: (key: string, repeat = false) => keys["keydown"]?.({ key, repeat, preventDefault: () => {} }),
  }
}

const WAYS = [
  ["left", -1, 0],
  ["right", 1, 0],
  ["jump", 0, -1],
  ["slide", 0, 1],
] as const

test("one swipe is one move: every way, 30 to 320 px, quick and slow, on a phone and a tablet", () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 800],
  ] as const) {
    for (const [action, dx, dy] of WAYS) {
      for (const px of [30, 45, 60, 70, 90, 100, 140, 180, 240, 320]) {
        for (const ms of [50, 90, 160, 280, 450]) {
          const f = hand(w, h)
          f.down()
          f.move(180, 500, 180 + dx * px, 500 + dy * px, ms)
          f.up(180 + dx * px, 500 + dy * px)
          assert.deepEqual(f.sent, [action], `${px} px ${action} in ${ms} ms at ${w}x${h}`)
        }
      }
    }
  }
})

test("however slow and however long: one gesture is one move, at 60 and 120 samples a second", () => {
  const more: string[] = []
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [768, 1024],
  ] as const) {
    for (const hz of [60, 120]) {
      for (const pace of ["steady", "easing", "gathering"] as const) {
        for (const [action, dx, dy] of WAYS) {
          for (const px of [40, 70, 100, 180, 300]) {
            for (const ms of [120, 250, 400, 600, 900, 1200, 2000, 3500, 6000]) {
              const f = hand(w, h)
              f.down(400, 500)
              f.move(400, 500, 400 + dx * px, 500 + dy * px, ms, hz, pace)
              f.up(400 + dx * px, 500 + dy * px)
              if (f.sent.length !== 1 || f.sent[0] !== action) more.push(`${px} px ${action} in ${ms} ms, ${pace}, ${hz} Hz: ${f.sent.join(" ")}`)
            }
          }
        }
      }
    }
  }
  assert.deepEqual(more, [])
})

test("a swipe that hooks at its end, or drifts as it goes, is still one move", () => {
  for (const [bx, by] of [
    [12, 60],
    [-14, 40],
    [30, -50],
  ] as const) {
    const f = hand()
    f.down()
    f.move(180, 500, 270, 510, 110)
    f.move(270, 510, 270 + bx, 510 + by, 60)
    f.up(270 + bx, 510 + by)
    assert.deepEqual(f.sent, ["right"])
  }
})

test("a thumb that stays down can swipe again: after resting, or by turning back", () => {
  const rest = hand()
  rest.down(100, 500)
  rest.move(100, 500, 180, 500, 100)
  rest.wait(220)
  rest.move(180, 500, 260, 500, 100)
  assert.deepEqual(rest.sent, ["right", "right"])
  const back = hand()
  back.down(100, 500)
  back.move(100, 500, 190, 500, 100)
  back.move(190, 500, 100, 500, 100)
  assert.deepEqual(back.sent, ["right", "left"])
})

test("a tap jumps, a short flick goes where it points", () => {
  const tap = hand()
  tap.down()
  tap.wait(80)
  tap.up(183, 502)
  assert.deepEqual(tap.sent, ["jump"])
  const flick = hand(768, 1024)
  flick.down()
  flick.move(180, 500, 195, 501, 60)
  flick.up(195, 501)
  assert.deepEqual(flick.sent, ["right"], "15 px to the right is not a jump")
})

test("keys: one press is one move, and holding a key is not two", () => {
  const f = hand()
  f.key("ArrowLeft")
  f.key("ArrowLeft", true)
  f.key("d")
  f.key(" ")
  f.key("ArrowDown")
  assert.deepEqual(f.sent, ["left", "right", "jump", "slide"])
})

test("a press of any length is one jump when it is lifted, and a slow one is seen before that", () => {
  for (const ms of [30, 60, 100, 170, 200, 350, 400, 600, 1000, 3000]) {
    const f = hand()
    f.down()
    f.wait(ms)
    assert.deepEqual(f.sent, [], "it may yet be a swipe")
    assert.equal(f.holds.length, ms >= 200 ? 1 : 0, `${ms} ms: wound up`)
    f.up(180, 500)
    f.wait(500)
    assert.deepEqual(f.sent, ["jump"], `${ms} ms`)
  }
  // A thumb that trembles is still pressing.
  const f = hand()
  f.down()
  f.move(180, 500, 183, 501, 400)
  f.up(183, 501)
  assert.deepEqual(f.sent, ["jump"])
})

test("a thumb that rests before it swipes makes the one move, and no jump", () => {
  for (const rest of [100, 180, 260, 600, 2000]) {
    for (const [action, dx, dy] of WAYS) {
      const f = hand()
      f.down()
      f.wait(rest)
      f.move(180, 500, 180 + dx * 100, 500 + dy * 100, 120)
      f.up(180 + dx * 100, 500 + dy * 100)
      f.wait(400)
      assert.deepEqual(f.sent, [action], `${rest} ms, then ${action}`)
    }
  }
})

test("a still thumb with a hedge ahead jumps at the time a slow press always did, or at the last moment, and once", () => {
  const f = hand()
  f.ahead.jump = "good"
  f.down()
  f.wait(160)
  assert.deepEqual(f.sent, [])
  f.wait(40)
  assert.deepEqual(f.sent, ["jump"], "before it is lifted")
  f.wait(4000)
  f.ahead.jump = "last"
  f.wait(4000)
  f.up(180, 500)
  assert.deepEqual(f.sent, ["jump"], "one press, one jump, however long and whatever comes")
  // It rested before the hedge came: the last moment to clear it is taken.
  const late = hand()
  late.down()
  late.wait(130)
  late.ahead.jump = "last"
  late.wait(20)
  assert.deepEqual(late.sent, ["jump"])
  // A thumb that trembles rests too.
  const shaky = hand()
  shaky.ahead.jump = "good"
  shaky.down()
  shaky.move(180, 500, 184, 502, 210)
  assert.deepEqual(shaky.sent, ["jump"])
})

test("a swipe under way with a hedge ahead is its own move, and no jump comes before it", () => {
  for (const ahead of ["good", "last"] as const) {
    for (const [action, dx, dy] of WAYS) {
      for (const ms of [50, 90, 160, 280, 450]) {
        const f = hand()
        f.ahead.jump = ahead
        f.down()
        f.move(180, 500, 180 + dx * 90, 500 + dy * 90, ms)
        f.up(180 + dx * 90, 500 + dy * 90)
        assert.deepEqual(f.sent, [action], `${ahead}, ${action} in ${ms} ms`)
      }
    }
  }
})
