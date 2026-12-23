// The career, held: a child who only ever taps Play, opening the game anew
// each day, meets every jar, waits never ten visits for something new, and is
// told of everything it wins, once.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults, careerTable } from "../../../parts/career/index.ts"
import { JAR_IDS } from "../src/sim/jars.ts"
import type { Style } from "../src/sim/pilot.ts"
import { career, type PlayOnly } from "./career-sim.ts"

const SESSIONS = 60
const played = new Map<Style, Promise<PlayOnly>>()
const play = (style: Style) => {
  const known = played.get(style) ?? career(style, 2, SESSIONS, 5)
  played.set(style, known)
  return known
}

for (const style of ["middling", "clumsy"] as const) {
  test(`a ${style} child who only taps Play meets all six jars, and no one jar takes over`, async () => {
    const { visits, career } = await play(style)
    const told = JSON.stringify(visits)
    for (const id of JAR_IDS) assert.ok((visits[id] ?? 0) > 0, `never in ${id}: ${told}`)
    assert.ok((visits["daily"] ?? 0) >= SESSIONS / 2, `today's jar: ${told}`)
    const all = JAR_IDS.reduce((n, id) => n + (visits[id] ?? 0), 0)
    for (const id of JAR_IDS) assert.ok((visits[id] ?? 0) <= all * 0.45, `${id} takes over: ${told}`)
    assert.deepEqual(careerFaults(career), [], careerTable(career))
  })

  test(`a ${style} child is told of every look and every jar it wins, once`, async () => {
    const { told, has } = await play(style)
    assert.equal(new Set(told).size, told.length, "nothing twice")
    // What the last visits won may wait for the next card.
    const untold = has.filter((key) => !told.includes(key))
    assert.ok(untold.length <= 2, `never told: ${untold.join(", ")}`)
    assert.ok(has.length > 15, `${has.length}`)
  })
}
