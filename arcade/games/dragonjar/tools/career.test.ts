// The career, held: a child who only ever taps Play, opening the game anew
// each day, meets every jar in good time, waits never ten visits for something
// new, finishes its jars, and is told of everything it wins, once. For five
// minutes a day, and for two: a jar takes a child of short visits two or three
// days, and whatever is left in the middle must be there the next.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults, careerTable } from "../../../parts/career/index.ts"
import { JAR_IDS } from "../src/sim/jars.ts"
import type { Style } from "../src/sim/pilot.ts"
import { career, type PlayOnly } from "./career-sim.ts"

const DAYS = 60
const played = new Map<string, Promise<PlayOnly>>()
const play = (style: Style, minutes: number) => {
  const key = `${style} ${minutes}`
  const known = played.get(key) ?? career(style, 2, DAYS, minutes)
  played.set(key, known)
  return known
}

for (const minutes of [5, 2]) {
  for (const style of ["middling", "clumsy"] as const) {
    const who = `a ${style} child, ${minutes} minutes a day, only tapping Play`
    test(`${who}, meets all six jars in good time, finishes them, and no one jar takes over`, async () => {
      const { visits, first, runs, career } = await play(style, minutes)
      const told = `goes ${JSON.stringify(visits)}, first met ${JSON.stringify(first)}, ${runs} runs finished`
      for (const id of JAR_IDS) assert.ok((visits[id] ?? 0) > 0, `never in ${id}: ${told}`)
      // The first four by the end of the second week, and today's jar.
      for (const id of ["pantry", "teacup", "moon", "storm", "daily"]) assert.ok((first[id] ?? 99) <= 14, `${id} late: ${told}`)
      const all = Object.values(visits).reduce((a, b) => a + b, 0)
      for (const [id, n] of Object.entries(visits)) assert.ok(n <= all * 0.5, `${id} takes over: ${told}`)
      // Most of the time goes into runs that come to their end: about five minutes each.
      assert.ok(runs >= (DAYS * minutes) / 9, told)
      assert.deepEqual(careerFaults(career), [], careerTable(career))
    })

    test(`${who}, is told of every look and every jar it wins, once`, async () => {
      const { told, has } = await play(style, minutes)
      assert.equal(new Set(told).size, told.length, "nothing twice")
      // What the last visits won may wait for the next card.
      const untold = has.filter((key) => !told.includes(key))
      assert.ok(untold.length <= 2, `never told: ${untold.join(", ")}`)
      assert.ok(has.length > 15, `${has.length}`)
    })
  }
}

test("ten visits of two minutes bring something new each, to child after child", async () => {
  for (const style of ["middling", "clumsy"] as const) {
    for (let child = 3; child <= 8; child++) {
      const { career: ten } = await career(style, child, 10, 2)
      assert.deepEqual(careerFaults(ten), [], `${style} child ${child}\n${careerTable(ten)}`)
    }
  }
})
