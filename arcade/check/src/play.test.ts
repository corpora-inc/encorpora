// The play probe's parts that need no browser. The probe itself is tried on a
// fixture in `check.test.ts`, through the rules that run it.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Control, matchControl } from "./controls.ts"
import { createMonkey } from "./monkey.ts"
import { readMemory } from "./play.ts"
import { seeded } from "./random.ts"
import { parseScript } from "./script.ts"
import { longestStill, type Message, timelineOf } from "./timeline.ts"

const control = (label: string, extra: Partial<Control> = {}): Control => ({
  label, tag: "button", role: null, x: 10, y: 10, width: 100, height: 50, hit: { width: 100, height: 50 }, press: { x: 60, y: 35 },
  disabled: false, covered: false, cut: false, ...extra,
})

test("the same seed makes the same choices, and another seed others", () => {
  const acts = (seed: number) => {
    const monkey = createMonkey(seeded(seed))
    return Array.from({ length: 200 }, (_, i) => monkey.next([control("Play"), control("Shop")], { width: 390, height: 844 }, i * 0.3).act)
  }
  assert.deepEqual(acts(7), acts(7))
  assert.notDeepEqual(acts(7), acts(8))
  // Every kind of thing a child does, and every interruption a host makes.
  assert.deepEqual([...new Set(acts(7).map((act) => act.do))].sort(), ["double-tap", "drag", "key", "motion-off", "pause", "resize", "sound-off", "tap"])
  assert.ok(acts(7).some((act) => act.do === "tap" && act.on === "Shop"))
})

test("it never aims at a greyed or covered button", () => {
  const monkey = createMonkey(seeded(3))
  for (let i = 0; i < 200; i++) {
    const { act } = monkey.next([control("Off", { disabled: true }), control("Under", { covered: true })], { width: 390, height: 844 }, 0)
    assert.ok(act.do !== "tap" || act.on === undefined)
  }
})

test("a script's steps are read, and every mistake is named with how to write it", () => {
  const { steps, problems } = parseScript(["tap 0.5 0.25", 'tapText "Play again"', "key ArrowLeft 0.4", { at: 12, do: "drag 0 0 1 1" }, 'set {"next":"declined"}', "resize 320x568", "time-up"])
  assert.deepEqual(problems, [])
  assert.deepEqual(steps.map((step) => step.do), ["tap", "tapText", "key", "drag", "set", "resize", "time-up"])
  assert.equal(steps[1]?.do === "tapText" && steps[1].text, "Play again")
  assert.equal(steps[3]?.at, 12)
  const wrong = parseScript(["tap 100 200", "jump", 'set {"colour":1}', 4, "wait"]).problems
  assert.equal(wrong.length, 5)
  assert.match(wrong[0] ?? "", /^step 1: "tap 100 200": write tap <x> <y>, x and y from 0 to 1$/)
  assert.match(wrong[1] ?? "", /one of: tap <x> <y>; double-tap/)
  assert.match(wrong[2] ?? "", /the host has no dial colour/)
})

test("words find the closest control: the same, then the start, then any part; an open one first", () => {
  const controls = [control("Play again"), control("Play", { disabled: true }), control("How to play"), control("Shop", { covered: true })]
  assert.equal(matchControl(controls, "play again")?.label, "Play again")
  assert.equal(matchControl(controls, "PLAY")?.label, "Play")
  assert.equal(matchControl(controls, "how")?.label, "How to play")
  assert.equal(matchControl(controls, "to play")?.label, "How to play")
  assert.equal(matchControl(controls, "Shop"), null)
})

const game = (at: number, method: string, params: object = {}): Message => ({ at, from: "game", data: { id: "1", method, params } })
const host = (at: number, event: string, data: object = {}): Message => ({ at, from: "host", data: { event, data } })

test("play is a round open with nothing paused; it is heard while sound is on", () => {
  const timeline = timelineOf(
    [
      { at: 0, from: "host", data: { event: "connect", paused: false, over: false, settings: { sound: true } } },
      game(100, "round.begin"),
      host(200, "pause"),
      host(300, "resume"),
      host(400, "settings", { sound: false }),
      host(500, "settings", { sound: true }),
      game(600, "round.end", { score: 9 }),
      game(700, "round.begin"),
      host(800, "time-up"),
    ],
    1_000,
  )
  assert.deepEqual(timeline.rounds, [{ begunAt: 100, endedAt: 600, score: 9 }, { begunAt: 700, endedAt: null, score: null }])
  assert.deepEqual(timeline.play, [{ from: 100, to: 200 }, { from: 300, to: 600 }, { from: 700, to: 800 }])
  assert.deepEqual(timeline.audible, [{ from: 100, to: 200 }, { from: 300, to: 400 }, { from: 500, to: 600 }, { from: 700, to: 800 }])
})

test("a game started again loses the round it had open", () => {
  const again: Message = { at: 300, from: "host", data: { event: "connect", paused: false, over: false } }
  assert.deepEqual(timelineOf([game(100, "round.begin"), again], 500).play, [{ from: 100, to: 300 }])
})

test("the longest stillness counts only whole looks inside play", () => {
  const looks = [0, 1, 2, 3, 4, 5, 6].map((at) => ({ at, changed: at === 3 }))
  assert.equal(longestStill(looks, [{ from: 0, to: 6 }]), 3)
  assert.equal(longestStill(looks, [{ from: 0, to: 5 }]), 2)
  assert.equal(longestStill(looks, []), 0)
})

/** A session whose page frees its audio nodes a moment after the collection that lets them go, as Chromium's audio thread does. */
function freeing(held: number, garbage: number) {
  let collected = Number.POSITIVE_INFINITY
  const cdp = {
    send: async (method: string) => {
      if (method === "HeapProfiler.collectGarbage") collected = Math.min(collected, performance.now())
      if (method !== "Performance.getMetrics") return {}
      return { metrics: [{ name: "AudioHandlers", value: performance.now() - collected > 150 ? held : held + garbage }] }
    },
    detach: async () => {},
  }
  return { context: { newCDPSession: async () => cdp }, game: { frame: { evaluate: async () => 0 } }, page: {} } as unknown as Parameters<typeof readMemory>[0]
}

test("audio nodes are counted once the garbage among them is gone; what a game holds still counts", async () => {
  assert.equal((await readMemory(freeing(110, 335), 20)).audioNodes, 110)
  assert.equal((await readMemory(freeing(900, 0), 20)).audioNodes, 900)
})
