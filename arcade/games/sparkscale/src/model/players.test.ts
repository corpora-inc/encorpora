// Three simulated players over a hundred eight-minute visits, hours away
// between, through the real save: nobody hits a wall, not everything can be
// bought at once, a mountain lasts a few visits, and something new keeps coming.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Kind, simulate } from "./players.ts"

for (const kind of ["careless", "middle", "careful"] as const satisfies readonly Kind[]) {
  test(`${kind}: a hundred visits, a choice in each, and something new all the way`, () => {
    const report = simulate(kind, { sessions: 100 })
    const s = report.sessions
    for (const r of s) {
      assert.ok(r.bought > 0, `session ${r.session} bought nothing`)
      assert.ok(r.longestDry < 100, `session ${r.session} waited ${r.longestDry} s with nothing to buy`)
      // A real choice: everything on sale is within reach only for moments.
      assert.ok(r.allShare < 0.4, `session ${r.session}: everything could be bought ${Math.round(r.allShare * 100)}% of the time`)
    }
    const all = s.reduce((n, r) => n + r.allShare, 0) / s.length
    assert.ok(all < 0.06, `everything could be bought ${Math.round(all * 100)}% of the time`)
    const early = Math.max(...s.slice(0, 2).map((r) => r.longestDry))
    assert.ok(early < 30, `early wait ${early} s`)
    assert.equal(report.firsts["rinse falls"]?.session, 1)
    assert.ok((report.firsts["move 1"]?.session ?? 99) <= 5)
    // A mountain is a place to live in: about a move a visit at the very most, and rarely two.
    let twice = 0
    for (let i = 6; i < s.length; i++) {
      const moves = (s[i] as (typeof s)[number]).mountain - (s[i - 1] as (typeof s)[number]).mountain
      assert.ok(moves <= 2, `session ${i + 1} moved ${moves} times`)
      if (moves === 2) twice += 1
    }
    assert.ok(twice <= 5, `${twice} visits with two moves`)
    // Something new in each of the first ten, and never ten in a row without, to the hundredth.
    // (A place seen before in another light does not count.)
    for (const r of s.slice(0, 10)) assert.ok(r.news.length > 0, `nothing new in session ${r.session}`)
    let gap = 0
    for (const r of s) {
      gap = r.news.length > 0 ? 0 : gap + 1
      assert.ok(gap < 10, `nothing new for ten sessions by ${r.session}`)
    }
    // The late surprises come late, and come to every child who stays. (From the twentieth visit: the mountains are a little quicker than when this said the twenty-fifth.)
    const when = (what: string) => s.find((r) => r.news.includes(what))?.session ?? 999
    assert.ok(when("the Sleeper's tail") >= 20 && when("the Sleeper wakes") <= 85, `tail ${when("the Sleeper's tail")}, wakes ${when("the Sleeper wakes")}`)
    assert.ok(when("mountain Moon Springs") <= 90)
  })
}
