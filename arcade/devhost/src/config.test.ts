import assert from "node:assert/strict"
import { test } from "node:test"

import { configFrom, DEFAULTS, withDials } from "./config.ts"

test("with nothing given, the defaults", () => {
  assert.deepEqual(configFrom({}), { config: DEFAULTS, problems: [] })
})

test("the page address wins over the stored panel", () => {
  const { config, problems } = configFrom({
    stored: { remaining: 30, sound: false, rooms: ["school"] },
    params: new URLSearchParams("remaining=5&layout=frame&rooms=everyone,class&next=correct&viewport=1366x768"),
  })
  assert.deepEqual(problems, [])
  assert.equal(config.remaining, 5)
  assert.equal(config.sound, false)
  assert.equal(config.layout, "frame")
  assert.deepEqual(config.rooms, ["class", "everyone"])
  assert.equal(config.next, "correct")
  assert.equal(config.viewport, "1366x768")
})

test("what does not fit is named and skipped", () => {
  const { config, problems } = configFrom({ params: new URLSearchParams("remaining=-1&sound=maybe&rooms=moon&colour=red&viewport=1x1") })
  assert.equal(config.remaining, DEFAULTS.remaining)
  assert.equal(config.sound, DEFAULTS.sound)
  assert.deepEqual(problems, [
    'page address: remaining cannot be "-1"',
    'page address: sound cannot be "maybe"',
    'page address: rooms cannot be "moon"',
    "page address: no setting colour",
    'page address: viewport cannot be "1x1"',
  ])
})

test("a stored panel never sets the layout", () => {
  assert.equal(configFrom({ stored: { layout: "frame" } }).config.layout, "panel")
})

test("the burn rate is the game's own, or any number from 0 to 4", () => {
  assert.equal(DEFAULTS.rate, "manifest")
  assert.equal(configFrom({ params: new URLSearchParams("rate=2.5") }).config.rate, 2.5)
  assert.equal(configFrom({ params: new URLSearchParams("rate=0") }).config.rate, 0)
  assert.equal(configFrom({ params: new URLSearchParams("rate=manifest") }).config.rate, "manifest")
  assert.equal(configFrom({ stored: { rate: 0.75 } }).config.rate, 0.75)
  const { config, problems } = configFrom({ params: new URLSearchParams("rate=4.5&rate=fast") })
  assert.equal(config.rate, "manifest")
  assert.deepEqual(problems, ['page address: rate cannot be "4.5"', 'page address: rate cannot be "fast"'])
})

test("the award cap is off by default and set from the address", () => {
  assert.equal(DEFAULTS.capped, false)
  assert.equal(configFrom({ params: new URLSearchParams("capped=1") }).config.capped, true)
})

test("a dial set to what does not fit keeps the value it had, not the default", () => {
  const now = { ...DEFAULTS, rate: 2.5, remaining: 30 }
  const { config, problems } = withDials(now, { rate: 9, remaining: 45 })
  assert.equal(config.rate, 2.5)
  assert.equal(config.remaining, 45)
  assert.deepEqual(problems, ["panel: rate cannot be 9"])
  assert.equal(now.remaining, 30, "the config given is not changed")
})

test("?play=1 is the player's page: ten metered minutes, 3,000 points, sample problems, kept saves, the whole window", () => {
  const { config, problems } = configFrom({ stored: { remaining: 30, balance: 5 }, params: new URLSearchParams("play=1") })
  assert.deepEqual(problems, [])
  assert.equal(config.layout, "play")
  assert.equal(config.viewport, "fill")
  assert.equal(config.metered, true)
  assert.equal(config.remaining, 600)
  assert.equal(config.balance, 3000)
  assert.equal(config.problems, true)
  assert.equal(config.next, "ask")
  assert.equal(config.saves, true)
  // The address still sets any dial on top.
  assert.equal(configFrom({ params: new URLSearchParams("play=1&remaining=90&scheme=light") }).config.remaining, 90)
  assert.equal(configFrom({ params: new URLSearchParams("play=0") }).config.layout, "panel")
})

test("a save loads at once unless a delay is asked for", () => {
  assert.equal(DEFAULTS.loadDelay, 0)
  assert.equal(configFrom({ params: new URLSearchParams("loadDelay=1500") }).config.loadDelay, 1500)
  assert.equal(configFrom({ params: new URLSearchParams("loadDelay=-1") }).config.loadDelay, 0)
})

test("pilot is off unless asked for", () => {
  assert.equal(DEFAULTS.pilot, false)
  assert.equal(configFrom({ params: new URLSearchParams("pilot=1") }).config.pilot, true)
})

test("stress is off unless asked for", () => {
  assert.equal(DEFAULTS.stress, false)
  assert.equal(configFrom({ params: new URLSearchParams("stress=1") }).config.stress, true)
})
