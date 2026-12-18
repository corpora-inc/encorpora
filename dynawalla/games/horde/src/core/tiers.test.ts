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
