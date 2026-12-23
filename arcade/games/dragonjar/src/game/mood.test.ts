// A trembling pile does not chop the music up: at most one change of state a
// bar, and danger, when it is real, is heard at once.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BAR, type Mood, MoodRing } from "./mood.ts"

const DT = 1 / 60

/** Plays `seconds` of a pile and writes down when the mood changes. */
function changes(seconds: number, pile: (t: number, frame: number) => readonly [danger: number, overflowing: number]): { at: number; mood: Mood }[] {
  const ring = new MoodRing()
  const out: { at: number; mood: Mood }[] = []
  let was = ring.mood
  for (let frame = 0; frame * DT < seconds; frame++) {
    const [danger, overflowing] = pile(frame * DT, frame)
    const mood = ring.feel(DT, danger, overflowing)
    if (mood !== was) out.push({ at: frame * DT, mood })
    was = mood
  }
  return out
}

/** Changes in every stretch a bar long. */
const mostInABar = (all: { at: number }[]) => Math.max(0, ...all.map((a) => all.filter((b) => b.at >= a.at && b.at < a.at + BAR - DT * 2).length))

test("a creature settling on the line, over it one frame and not the next, never flickers", () => {
  assert.deepEqual(changes(10, (_, f) => [1, f % 2 ? 0.01 : 0]).map((c) => c.mood), ["rising"])
})

test("a pile that trembles hard at the line changes the music once a bar at most", () => {
  const all = changes(40, (_, f) => [1, f % 7 < 3 ? 0.15 : 0])
  assert.ok(all.length > 2)
  assert.ok(mostInABar(all.slice(1)) <= 1, JSON.stringify(all.slice(0, 8)))
})

test("a pile that trembles about the rising height stays rising", () => {
  assert.deepEqual(changes(20, (_, f) => [f % 2 ? 0.46 : 0.4, 0]).map((c) => c.mood), ["rising"])
  assert.ok(mostInABar(changes(40, (_, f) => [f % 5 < 2 ? 0.6 : 0.2, 0])) <= 1)
})

test("real danger is heard at once, even just after the pile rose", () => {
  const all = changes(6, (t) => (t < 1 ? [0.2, 0] : t < 1.3 ? [0.6, 0] : [1, Math.min(1, (t - 1.3) / 2.2)]))
  assert.deepEqual(all.map((c) => c.mood), ["rising", "danger"])
  assert.ok((all[1]?.at ?? 9) < 1.6)
})

test("when the pile goes down the music comes down with it", () => {
  const all = changes(20, (t) => (t < 3 ? [1, 0.5] : [0.1, 0]))
  assert.deepEqual(all.map((c) => c.mood), ["danger", "calm"])
})
