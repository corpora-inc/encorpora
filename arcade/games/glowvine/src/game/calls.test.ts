import assert from "node:assert/strict"
import { test } from "node:test"

import { CALLS, type CallKind, Caller } from "./calls.ts"

test("each frequent moment has a dozen things to say, all short", () => {
  for (const kind of ["sweet", "perfect", "drop", "fling", "hoop", "back"] as const) assert.ok(new Set(CALLS[kind]).size >= 12, kind)
  for (const list of Object.values(CALLS)) for (const line of list) assert.ok(line.length <= 22, line)
})

test("nothing is said again until the rest have been", () => {
  let n = 7
  const caller = new Caller(() => {
    n = (n * 16807) % 2147483647
    return n / 2147483647
  })
  for (const kind of Object.keys(CALLS) as CallKind[]) {
    for (let round = 0; round < 3; round++) {
      const said = new Set(CALLS[kind].map(() => caller.say(kind)))
      assert.equal(said.size, CALLS[kind].length)
    }
  }
})
