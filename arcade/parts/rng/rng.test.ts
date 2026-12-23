import assert from "node:assert/strict"
import { test } from "node:test"

import { Bag, dailySeed, dayBefore, dayKey, Fresh, hashSeed, Rng, stream } from "./index.ts"

test("a seed is the same everywhere and for good: these numbers are in children's saves", () => {
  const r = new Rng(12345)
  assert.deepEqual([r.int(1000), r.int(1000), r.int(1000)], [979, 306, 484])
  // FNV-1a's own published values.
  assert.equal(hashSeed(""), 0x811c9dc5)
  assert.equal(hashSeed("a"), 0xe40c292c)
})

test("the state goes into a save and comes back", () => {
  const a = new Rng(7)
  for (let i = 0; i < 20; i++) a.next()
  const b = new Rng(JSON.parse(JSON.stringify(a.state)) as number)
  assert.deepEqual([b.next(), b.next()], [a.next(), a.next()])
})

test("every way of drawing stays in its bounds and reaches both ends", () => {
  const r = new Rng(3)
  const seen = new Set<number>()
  for (let i = 0; i < 4000; i++) {
    seen.add(r.between(2, 5))
    const x = r.range(-1, 1)
    assert.ok(x >= -1 && x < 1)
    assert.ok(r.int(3) < 3)
    assert.ok(Math.abs(r.normal()) <= 4.3)
  }
  assert.deepEqual([...seen].sort(), [2, 3, 4, 5])
})

test("weights are kept, and a weight of nothing never comes", () => {
  const r = new Rng(9)
  const counts = [0, 0, 0]
  for (let i = 0; i < 9000; i++) {
    const k = r.weighted([1, 0, 2])
    counts[k] = (counts[k] as number) + 1
  }
  assert.equal(counts[1], 0)
  assert.ok(Math.abs((counts[2] as number) / (counts[0] as number) - 2) < 0.2)
})

test("a shuffle keeps everything and is fair to every place", () => {
  const r = new Rng(1)
  const first = [0, 0, 0, 0]
  for (let i = 0; i < 8000; i++) {
    const s = r.shuffle([0, 1, 2, 3])
    assert.equal(s.length, 4)
    first[s[0] as number] = (first[s[0] as number] as number) + 1
  }
  for (const n of first) assert.ok(Math.abs(n - 2000) < 200, String(n))
})

test("streams do not lean on each other, and close seeds do not start alike", () => {
  const deal = stream(5, "deal").next()
  stream(5, "wind").next()
  assert.equal(stream(5, "deal").next(), deal)
  assert.notEqual(stream(5, "wind").next(), deal)
  const starts = Array.from({ length: 50 }, (_, i) => stream(i, "deal").next())
  assert.ok(Math.max(...starts) > 0.9 && Math.min(...starts) < 0.1)
})

test("days: a key, the day before across a month and a leap year, a seed of each game's own", () => {
  assert.equal(dayKey(new Date(2027, 2, 1, 23, 59)), "2027-03-01")
  assert.equal(dayBefore("2027-03-01"), "2027-02-28")
  assert.equal(dayBefore("2028-03-01"), "2028-02-29")
  assert.notEqual(dailySeed("a", "2027-03-01"), dailySeed("b", "2027-03-01"))
})

test("a bag gives each once before any again, and never one twice running", () => {
  const bag = new Bag(["a", "b", "c"], new Rng(2))
  let last = ""
  for (let round = 0; round < 200; round++) {
    const got = [bag.draw(), bag.draw(), bag.draw()]
    assert.deepEqual([...got].sort(), ["a", "b", "c"])
    assert.notEqual(got[0], last)
    last = got[2] as string
  }
})

test("a line is not said again until the others have been", () => {
  const lines = ["a", "b", "c", "d", "e"]
  const fresh = new Fresh(26, () => 0.99)
  const first = Array.from({ length: 5 }, () => fresh.from(lines))
  assert.equal(new Set(first).size, 5)
  for (let i = 0; i < 40; i++) {
    const said = fresh.from(lines)
    assert.notEqual(said, first.at(-1))
    first.push(said)
  }
})
