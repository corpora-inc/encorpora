// Three simulated players over thirty eight-minute sessions with hours away
// between them: nobody hits a wall, every session buys something, the waits
// stay short, a mountain lasts a few visits once the first few are behind,
// and something new keeps coming: a garden place, a kind, a sparkle, a look.
// `node tools/simulate.ts` prints the tables.

import assert from "node:assert/strict"
import { test } from "node:test"

import { type Kind, simulate } from "./players.ts"

for (const kind of ["careless", "middle", "careful"] as const satisfies readonly Kind[]) {
  test(`${kind}: no wall over thirty sessions`, () => {
    const report = simulate(kind)
    const s = report.sessions
    assert.equal(s.length, 30)
    for (const r of s) assert.ok(r.bought > 0, `session ${r.session} bought nothing`)
    // Waits with nothing to buy: short early, never long late.
    const early = Math.max(...s.slice(0, 3).map((r) => r.longestDry))
    const late = Math.max(...s.slice(3).map((r) => r.longestDry))
    assert.ok(early < 30, `early wait ${early.toFixed(1)} s`)
    assert.ok(late < 120, `late wait ${late.toFixed(1)} s`)
    // The place keeps growing: every five sessions it moves on or earns more.
    for (let i = 5; i < s.length; i += 5) {
      const a = s[i - 5] as (typeof s)[number]
      const b = s[i] as (typeof s)[number]
      assert.ok(b.mountain > a.mountain || b.income > a.income, `stalled from session ${a.session} to ${b.session}`)
    }
    // The second station in the first session, the first move within the first five.
    assert.equal(report.firsts["rinse falls"]?.session, 1)
    assert.ok((report.firsts["move 1"]?.session ?? 99) <= 5)
    // Late in the game there is still something to reach.
    const last = s[s.length - 1] as (typeof s)[number]
    assert.ok(last.goalsDone >= 1)
    assert.ok(last.mountain >= 10 && last.mountain <= 22, `mountain ${last.mountain} at session 30`)
    // From the seventh session on, never more than one move a session: a mountain is a place to live in.
    for (let i = 6; i < s.length; i++) {
      const a = s[i - 1] as (typeof s)[number]
      const b = s[i] as (typeof s)[number]
      assert.ok(b.mountain - a.mountain <= 1, `session ${b.session} moved ${b.mountain - a.mountain} times`)
    }
    // Something new in most late sessions, and never three in a row without.
    const later = s.slice(10)
    assert.ok(later.filter((r) => r.news.length > 0).length >= 14)
    let gap = 0
    for (const r of later) {
      gap = r.news.length > 0 ? 0 : gap + 1
      assert.ok(gap < 3, `nothing new for three sessions by ${r.session}`)
    }
  })
}
