// How long a mountain lasts. About twenty minutes of play for a middling
// child, on the first and on the fortieth, for a child who begins today and
// for one who comes back to a save from before; and never by leaning on the
// quiet help, which is for those who are stuck.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LIVE_SAVES } from "./live-saves.ts"
import { simulate } from "./players.ts"
import { readSave } from "./save.ts"
import { buy, HELP_AFTER, move, moveChoices, moveReady, newState, purchases, type State, startSession, tick } from "./state.ts"

/** The longest any mountain may be for a middling child, minutes. */
const LONGEST = 25

const said = (all: readonly { mountain: number; minutes: number }[]) => all.map((m) => `${m.mountain}: ${Math.round(m.minutes)}`).join(", ")
const mean = (all: readonly { minutes: number }[]) => all.reduce((n, m) => n + m.minutes, 0) / all.length

for (const from of [5, 14, 24, 41]) {
  test(`a save from before, on mountain ${from}: this one and the next two are about twenty minutes each`, () => {
    const state = readSave(structuredClone(LIVE_SAVES[from])).state
    assert.equal(state.mountain, from)
    const { minutesOn } = simulate("middle", { from: state, sessions: 40, moves: 3 })
    assert.equal(minutesOn.length, 3, said(minutesOn))
    for (const m of minutesOn) assert.ok(m.minutes <= LONGEST, said(minutesOn))
    const on = mean(minutesOn.slice(1))
    assert.ok(on >= 14 && on <= 24, said(minutesOn))
  })
}

test("a new child's first twelve mountains: none over twenty-five minutes, and the first few quick", () => {
  assert.ok(HELP_AFTER / 60 >= LONGEST, "no middling child needs the help")
  for (const seed of [1, 2, 3]) {
    const { minutesOn } = simulate("middle", { sessions: 60, moves: 12, seed })
    assert.equal(minutesOn.length, 12, said(minutesOn))
    for (const m of minutesOn) assert.ok(m.minutes <= LONGEST, said(minutesOn))
    assert.ok(mean(minutesOn.slice(5)) >= 15, said(minutesOn))
  }
})

test("no wall for any child: the careless one is never forty minutes on a mountain", () => {
  const { minutesOn } = simulate("careless", { sessions: 120, moves: 30 })
  assert.equal(minutesOn.length, 30)
  for (const m of minutesOn) assert.ok(m.minutes < 40, said(minutesOn))
})

/** Ten visits of a child who buys only one sort of thing. The goals met. */
function onlyBuys(wants: (kind: string, station: number, s: State) => boolean): number {
  const s: State = newState(6)
  for (let visit = 0; visit < 10; visit++) {
    startSession(s)
    for (let t = 0; t < 480; t += 2) {
      tick(s, 2, { taps: t % 6 === 0 ? 2 : 0, crates: false })
      const can = purchases(s).find((p) => p.price <= s.run.pearls && wants(p.id.kind, "station" in p.id ? p.id.station : -1, s))
      if (can) buy(s, can.id)
      if (moveReady(s)) move(s, moveChoices(s)[0]?.id ?? "")
    }
  }
  return s.life.goals
}

test("a goal a child never does is never in the way: whoever does one thing only still meets goals at every visit", () => {
  const pool = onlyBuys((kind, station) => station === 0 && (kind === "level" || kind === "otter"))
  const levels = onlyBuys((kind, station, s) => kind === "level" || (kind === "otter" && station === 0 && s.run.ot[0] === 0))
  if (process.env["TABLE"]) console.log(`only the pool ${pool}, only levels ${levels}`)
  // Under the rules before, where every visit began with new goals: 9 and 3.
  assert.ok(pool >= 9, `only the pool: ${pool} goals in ten visits`)
  assert.ok(levels >= 9, `only levels: ${levels} goals in ten visits`)
})
