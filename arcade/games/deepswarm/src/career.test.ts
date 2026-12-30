import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { careerFaults, careerTable } from "../../../parts/career/index.ts"
import { readProgress } from "../../../../dynawalla/games/horde/src/game/progress.ts"
import { clearsOf, WATERS } from "../../../../dynawalla/games/horde/src/game/waters.ts"
import { career, type Child, like } from "./career.ts"
import measured from "./measured.json" with { type: "json" }
import mindless from "./mindless.json" with { type: "json" }
import { FULL } from "../tools/full-save.ts"
import { played } from "../tools/played.ts"

test("something new in each of the first ten sessions, and never ten without before the fiftieth, for every child", async () => {
  for (const child of ["careless", "middling", "careful"] as const) assert.deepEqual(careerFaults(await career(child)), [], child)
})

test("a thin stretch is rare whatever the luck: forty careers of each child", async () => {
  for (const [child, most] of [["careless", 8], ["middling", 2], ["careful", 6]] as const) {
    let thin = 0
    for (let seed = 1; seed <= 40; seed++) if (careerFaults(await career(child, 100, seed * 7 + 4)).length > 0) thin++
    assert.ok(thin <= most, `${child}: ${thin} of 40`)
  }
})

test("each measured dive was in the water it says: its own first creatures were there", () => {
  for (const c of measured as readonly { water: number; child: string; lit: Record<string, number | undefined> }[]) {
    const water = WATERS[c.water]
    for (const k of water?.cast.filter((x) => x.from === 0) ?? []) assert.ok((c.lit[k.key] ?? 0) > 0, `${c.child} in ${water?.name} met no ${k.key}`)
  }
  assert.equal(new Set(measured.map((c) => c.water)).size, WATERS.length)
})

test("much is still to be met after the twentieth session, and it is not counts going up", async () => {
  for (const child of ["careless", "middling", "careful"] as const) {
    const all = await career(child)
    const late = all.sessions.slice(20).flatMap((s) => s.new)
    // Another light in a known water, a second way it has, things to wear, trails.
    for (const kind of ["hour", "hat", "trail"]) assert.ok(late.some((n) => n.startsWith(`${kind} `)), `${child}: no ${kind}`)
    assert.ok(late.length >= 15, `${child}: ${late.length} new things after the twentieth`)
    assert.ok(!late.some((n) => /^(depth|lantern) /.test(n)))
  }
})

test("in every water a careful child does better than hands with no thought in them", () => {
  for (const [water, { name }] of WATERS.entries()) {
    const careful = measured.find((c) => c.child === "careful" && c.water === water && c.depth === 1)?.cleared ?? 0
    for (const h of mindless.filter((x) => x.water === water)) assert.ok(careful - h.cleared >= 0.3, `${name}: careful ${careful}, ${h.hand} ${h.cleared}`)
  }
  assert.equal(new Set(mindless.map((h) => h.hand)).size, 4)
})

for (const [child, room] of [["careless", 4], ["middling", 1], ["careful", 4]] as const) {
  test(`fifteen sessions of a ${child} child, really played: no depth is a wall, and every card is about its own dive`, () => {
    const { places, cards, deep } = played(child, 15, 1, room)
    for (const p of places) assert.ok(p.cleared || p.offered <= 8, `${WATERS[p.water]?.name} depth ${p.depth} was offered ${p.offered} times and never cleared`)
    assert.ok(clearsOf(deep.cleared) >= 15, `${clearsOf(deep.cleared)} depths cleared`)
    for (const [n, c] of cards.entries()) {
      const at = `dive ${n + 1}: ${c.line}`
      const name = `${WATERS[c.water]?.name}, DEPTH ${c.depth}`
      if (c.cleared) assert.equal(c.line, `${name}: CLEARED`, at)
      else {
        assert.ok(c.line !== "", at)
        assert.doesNotMatch(c.line, /CLEARED/, at)
      }
      // All it brought is on it, once, and nothing else is.
      const said = [...c.news, ...c.more].filter((x) => x.kind !== "best" && x.kind !== "wish").map((x) => x.says)
      assert.deepEqual([...said].sort(), [...c.brought].sort(), at)
      assert.ok(c.news.length <= room && c.more.length <= 16, `${at}: ${c.more.length} pictures`)
    }
  })
}

test("the README's table is the career", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8")
  assert.ok(readme.includes(careerTable(await career("middling"))), "run `npm run --silent career -- --table` and paste it into README.md")
})

test("the youngest lasts long enough to learn it, and can clear the first depth; nobody clears everything", () => {
  const first = (child: Child) => like(child, 0, 1)
  assert.ok(first("careless").seconds >= 75, `a careless child's first dives last ${first("careless").seconds} s`)
  assert.ok(first("careless").cleared >= 0.2)
  assert.ok(first("careful").seconds > first("careless").seconds)
  assert.ok(measured.some((c) => c.child === "careful" && c.cleared < 1))
  assert.ok(like("careful", 5, 14).cleared < 0.6, "the deep is still hard for the careful")
})

test("the full save is read back whole", () => {
  const read = readProgress(JSON.parse(JSON.stringify(FULL)))
  assert.deepEqual(read, FULL)
})
