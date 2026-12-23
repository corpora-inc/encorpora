import assert from "node:assert/strict"
import { test } from "node:test"

import { KINDS } from "../core/bank.ts"
import { Play } from "../core/play.ts"
import { Rng } from "../core/rng.ts"
import { deal } from "../core/scramble.ts"
import { digitsOf } from "../core/shape.ts"
import { hintKey, Speech } from "./speech.ts"

test("a hint is said another way each time, names its own number and its own group, and never one that is there", () => {
  const speech = new Speech(new Rng(4))
  const ways = new Map<string, Set<string>>()
  for (const kind of KINDS) {
    const d = deal(kind, 3, 12)
    const p = new Play(d.shape, d.givens, d.solution)
    let last = ""
    while (!p.won) {
      const h = p.hint()
      assert.ok(h)
      const key = hintKey(h)
      const look = speech.of(h, "look")
      const why = speech.of(h, "why")
      for (const say of [look, why]) assert.doesNotMatch(say, /\{[dw]\}|undefined/, say)
      if (key) {
        const digit = digitsOf(h.why.digits)[0] as number
        for (const m of `${look} ${why}`.matchAll(/\{(\d)\}/g)) assert.equal(Number(m[1]), digit)
        assert.notEqual(`${key}${look}`, last, "not the same twice running")
        last = `${key}${look}`
        ways.set(key, (ways.get(key) ?? new Set()).add(look.replace(/\{\d\}|row|column|box|patch|diagonal|window/g, "_")))
        // "All here but", "no such number yet": the group lacks it, and for the last one lacks only it.
        const unit = p.shape.units[h.step?.units[0] ?? -1]
        if (unit && (key === "last" || key === "place" || key === "alone")) {
          assert.ok(!unit.cells.some((c) => p.val[c] === digit))
          if (key === "last") assert.equal(unit.cells.filter((c) => !p.val[c]).length, 1)
        }
        if (key === "only") assert.equal(new Set(h.why.cells.map((c) => p.val[c])).size, kind.size - 1, "it sees every other number")
      }
      p.follow(h)
    }
  }
  for (const key of ["last", "place", "only"]) assert.ok((ways.get(key)?.size ?? 0) >= 10, `${key}: ${ways.get(key)?.size}`)
})

test("two alike, one lost and several lost are each called what they are", () => {
  const d = deal({ size: 6, pattern: "plain", tier: 1 }, 1, 12)
  const p = new Play(d.shape, d.givens, d.solution)
  const seen = new Set<string>()
  for (const cell of p.val.flatMap((v, c) => (v ? [] : [c]))) {
    for (let n = 1; n <= 6; n++) {
      if (n === p.solution[cell]) continue
      p.put(cell, n)
      const h = p.hint()
      assert.ok(h)
      const twins = (p.shape.peers[cell] as readonly number[]).some((q) => p.val[q] === n)
      assert.equal(hintKey(h), twins ? "twins" : "slip")
      seen.add(hintKey(h) as string)
      p.erase(cell)
    }
  }
  assert.equal(seen.size, 2)
  const holes = p.val.flatMap((v, c) => (v ? [] : [c]))
  for (const c of holes.slice(0, 2)) p.put(c, ((p.solution[c] as number) % 6) + 1)
  const h = p.hint()
  assert.equal(h ? hintKey(h) : null, "slips")
})
