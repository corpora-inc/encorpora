import assert from "node:assert/strict"
import { test } from "node:test"

import { type TierName, TierGovernor, tier } from "./tiers.ts"

/** Feed frames; the tier changes seen, with the frame time at which each came. */
function feed(gov: TierGovernor, frames: readonly number[], clock = { ms: 0 }) {
  const changes: { to: TierName; at: number }[] = []
  for (const dt of frames) {
    clock.ms += dt
    const to = gov.sample(dt)
    if (to) changes.push({ to, at: clock.ms })
  }
  return changes
}
const frames = (n: number, ms: number) => Array.from({ length: n }, () => ms)

test("sustained long frames step down within about half a second, one tier at a time", () => {
  const gov = new TierGovernor("ultra")
  const clock = { ms: 0 }
  feed(gov, frames(60, 16), clock)
  const start = clock.ms
  const changes = feed(gov, frames(40, 50), clock)
  assert.deepEqual(changes.map((c) => c.to), ["mid", "low"])
  const first = (changes[0]?.at ?? 0) - start
  assert.ok(first >= 500 && first <= 600, `stepped after ${first} ms of long frames`)
  assert.ok((changes[1]?.at ?? 0) - (changes[0]?.at ?? 0) >= 500, "the second step waits for its own evidence")
})

test("a hitch now and then is not a burst", () => {
  const gov = new TierGovernor("ultra")
  // One in fifteen: under the 90th percentile, so only a burst rule could react.
  const hitchy = Array.from({ length: 2000 }, (_, k) => (k % 15 === 14 ? 70 : 16))
  assert.deepEqual(feed(gov, hitchy), [])
})

test("the first frames after loading are not evidence", () => {
  const gov = new TierGovernor("ultra")
  assert.deepEqual(feed(gov, [...frames(10, 200), ...frames(200, 16)]), [])
})

test("a slow average still steps down, as before", () => {
  const gov = new TierGovernor("ultra")
  // 27 ms is never a long frame, but its 90th percentile is over ultra's 26.
  const changes = feed(gov, frames(1200, 27))
  assert.deepEqual(changes.map((c) => c.to), ["mid"])
})

test("good frames bring the tier back slowly, never above where it started", () => {
  const gov = new TierGovernor("ultra")
  const clock = { ms: 0 }
  feed(gov, [...frames(60, 16), ...frames(12, 50)], clock)
  assert.equal(gov.current, "mid")
  const stepped = clock.ms
  const changes = feed(gov, frames(Math.ceil(60_000 / 16), 16), clock)
  assert.deepEqual(changes.map((c) => c.to), ["ultra"])
  const after = (changes[0]?.at ?? 0) - stepped
  assert.ok(after >= 20_000 && after <= 21_000, `came back after ${after} ms`)
})

test("a tier that falls again soon after coming back waits twice as long the next time", () => {
  const gov = new TierGovernor("ultra")
  const clock = { ms: 0 }
  feed(gov, [...frames(60, 16), ...frames(12, 50)], clock)
  feed(gov, frames(Math.ceil(20_500 / 16), 16), clock)
  assert.equal(gov.current, "ultra")
  feed(gov, frames(12, 50), clock)
  assert.equal(gov.current, "mid")
  const fell = clock.ms
  const changes = feed(gov, frames(Math.ceil(60_000 / 16), 16), clock)
  const after = (changes[0]?.at ?? 0) - fell
  assert.ok(after >= 40_000 && after <= 41_000, `came back after ${after} ms`)
})

test("the low tier drops the halos, and only the low tier", () => {
  assert.equal(tier("low").halos, false)
  assert.equal(tier("mid").halos, true)
  assert.equal(tier("ultra").halos, true)
})

test("the arcade opens on the barest tier, and takes the device's own after ten calm frames", () => {
  const gov = new TierGovernor("ultra", "bare", true)
  assert.equal(gov.current, "bare")
  assert.deepEqual(feed(gov, frames(10, 16)).map((c) => c.to), ["ultra"])
})

test("a machine that draws without a GPU is never asked for more than it can do", () => {
  for (const ms of [45, 90, 400, 2500]) {
    const gov = new TierGovernor("mid", "bare", true)
    assert.deepEqual(feed(gov, frames(60, ms)), [], `${ms} ms a frame`)
    assert.equal(gov.current, "bare")
  }
})

/** Frames `gap` apart, each with `work` in it. */
function run(gov: TierGovernor, n: number, gap: number, work: number) {
  const changes: TierName[] = []
  for (let i = 0; i < n; i++) {
    const to = gov.sample(gap, work)
    if (to) changes.push(to)
  }
  return changes
}

test("a display that shows 30 frames a second, with time to spare, gets the sharp picture and keeps it", () => {
  for (const gap of [1000 / 60, 1000 / 30]) {
    const gov = new TierGovernor("ultra", "bare", true)
    assert.deepEqual(run(gov, 10, gap, 6), ["ultra"], `${gap.toFixed(1)} ms between frames`)
    assert.equal(gov.settled, true)
    assert.deepEqual(run(gov, 5 * 60 * 30, gap, 9), [], "and never leaves it")
  }
})

test("30 frames a second that are all work are not a slow display", () => {
  const gov = new TierGovernor("ultra", "bare", true)
  assert.deepEqual(run(gov, 600, 1000 / 30, 31), [])
  assert.equal(gov.current, "bare")
})

test("a 60 Hz display that drops to 30 under too rich a picture steps down", () => {
  const gov = new TierGovernor("ultra", "bare", true)
  run(gov, 60, 1000 / 60, 5)
  assert.equal(gov.current, "ultra")
  assert.equal(run(gov, 40, 1000 / 30, 24)[0], "mid")
})

test("a phone that goes to 30 a second to save its battery gets its picture back by itself", () => {
  const gov = new TierGovernor("mid", "bare", true)
  run(gov, 3600, 1000 / 60, 5)
  run(gov, 30 * 60, 1000 / 30, 5)
  assert.equal(gov.current, "mid")
})

test("a device that can hold low and not mid shows a child two tries at most, not one every minute", () => {
  const gov = new TierGovernor("mid", "bare", true)
  let changes = 0
  for (let i = 0; i < 5 * 60 * 60; i++) {
    const rich = gov.current === "mid"
    if (gov.sample(rich ? 50 : 1000 / 60, rich ? 48 : 8)) changes++
  }
  assert.ok(changes <= 5, `${changes} changes in five minutes`)
  assert.notEqual(gov.current, "mid")
})

test("a picture that stops moving gives up everything it can within three frames", () => {
  const gov = new TierGovernor("ultra", "bare", true)
  feed(gov, frames(200, 16))
  assert.equal(gov.current, "ultra")
  assert.equal(feed(gov, frames(3, 900)).at(-1)?.to, "bare")
})

test("one long frame, or a tab that was away, is no evidence", () => {
  const gov = new TierGovernor("ultra", "bare", true)
  feed(gov, frames(200, 16))
  assert.deepEqual(feed(gov, [30_000, ...frames(60, 16)]), [])
})

test("Dynawalla's governor is as it was: no lower than low, and no proving", () => {
  const gov = new TierGovernor("mid")
  assert.equal(gov.current, "mid")
  feed(gov, frames(400, 300))
  assert.equal(gov.current, "low")
})

test("the barest tier draws well under half the pixels of low, and only the arcade's floor is plain", () => {
  assert.ok((tier("bare").renderScale * tier("bare").maxDpr) ** 2 < 0.5 * (tier("low").renderScale * tier("low").maxDpr) ** 2)
  for (const name of ["low", "mid", "ultra"] as const) assert.notEqual(tier(name).plainFloor, true)
})
