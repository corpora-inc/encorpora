import assert from "node:assert/strict"
import { test } from "node:test"

import { came, enoughOf, guestsMet, nextGarden, SAVE, wishList } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { playAlong } from "./along.ts"
import { GARDENS } from "./gardens.ts"
import { LEAST } from "./run.ts"
import { Patience, WASTE } from "./patience.ts"

const WHO = ["careless", "middling", "careful"] as const
const FOLLOWS = [0, 0.5, 1] as const
const CHILDREN = 8
const RUNS = 45
/** Each child's first fifteen visits, three runs a visit: the waits, the paths, the wishes and the looks they bring. */
const table = WHO.flatMap((who) => FOLLOWS.map((follows) => {
  const waited = Array.from({ length: RUNS }, () => 0)
  const looks: number[] = []
  const guests: number[] = []
  let [most, wasted, taken, done, first, long, nearly] = [0, 0, 0, 0, 0, 0, 0]
  for (let c = 0; c < CHILDREN; c++) {
    const s = SAVE.empty()
    for (let r = 0; r < RUNS; r++) {
      const g = nextGarden(s)
      const garden = GARDENS[g] as (typeof GARDENS)[number]
      const a = playAlong({ garden, seed: c * 1000 + r + 1, pace: 0, wishes: wishList(s), enough: enoughOf(s) }, { who, follows, before: s.unused, met: s.knots })
      s.unused = a.patience.after(s.unused, a.guide.finished > 0)
      waited[r] = (waited[r] ?? 0) + a.patience.seconds / CHILDREN
      most = Math.max(most, a.patience.seconds)
      wasted = Math.max(wasted, a.patience.wasted)
      taken += a.taken
      done += a.done
      nearly += a.nearly / CHILDREN / RUNS
      long += a.run.longest / CHILDREN / RUNS
      if (r === 0 && a.run.met.length > 0) first += 1
      for (const k of a.run.met) s.knots[k] = (s.knots[k] ?? 0) + 1
      s.runs += 1
      came(s, a.run)
      if (s.runs === 30) guests.push(guestsMet(s))
      s.eaten += a.run.eaten
      s.plays[g] = (s.plays[g] ?? 0) + 1
      s.last = garden.id
    }
    looks.push(WARDROBE.items.filter((i) => i.earn && "wishes" in i.earn && WARDROBE.earned(s, i.earn)).length)
  }
  return { who, follows, waited, most, wasted, share: done / Math.max(1, taken), first, long, looks, guests, nearly }
}))
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length
if (process.env["TABLE"]) for (const t of table) console.log(t.who, t.follows, "waited", t.waited.slice(0, 3).map((x) => x.toFixed(1)).join(" "), "then", mean(t.waited.slice(3)).toFixed(1), "most", t.most.toFixed(1), "done", t.share.toFixed(2), "first run", t.first, "long", t.long.toFixed(1), "looks", t.looks.join(" "), "guests by visit 10", mean(t.guests).toFixed(1), "nearly", t.nearly.toFixed(2))

test("a child who only wants dumplings is let go: two waits wasted in a run at most, and fewer in the next", () => {
  for (const t of table) {
    assert.ok(t.wasted <= WASTE, `${t.who} ${t.follows}`)
    if (t.follows > 0) continue
    assert.ok(t.most <= 7, `${t.who}: ${t.most} s in one run`)
    assert.ok(mean(t.waited.slice(0, 3)) <= 2.4, `${t.who}: ${t.waited.slice(0, 3)}`)
    assert.ok(mean(t.waited.slice(3)) <= 0.8, `${t.who}: ${mean(t.waited.slice(3))} s a run after the first visit`)
  }
})

test("waits are used up, and come back for a child who draws", () => {
  const wait = (p: Patience) => {
    let steps = 0
    while (p.holds(true, 0, 0.1)) steps += 1
    return steps
  }
  const p = new Patience(0, true)
  assert.deepEqual([wait(p) > 0, wait(p) > 0, wait(p) > 0], [true, true, false])
  assert.equal(p.after(0, false), 1)
  const q = new Patience(1, true)
  assert.deepEqual([wait(q) > 0, wait(q) > 0], [true, false])
  assert.equal(q.after(1, false), 2)
  const r = new Patience(2, true)
  assert.equal(wait(r), 0)
  assert.ok(r.holds(true, 2, 0.1), "two turns made along a path: this child is drawing")
  assert.equal(r.after(2, true), 0)
  // Another way pressed, or straight on: off it goes, and that wait was wasted.
  const s = new Patience(0, true)
  assert.ok(s.holds(true, 0, 0.1))
  s.pressed(false)
  assert.equal(s.wasted, 1)
})

test("whoever takes the path can finish it: a careless child one in three at least, for every guest", () => {
  for (const t of table) if (t.follows > 0) {
    assert.ok(t.share >= { careless: 0.34, middling: 0.6, careful: 0.9 }[t.who], `${t.who} ${t.follows}: ${t.share}`)
    assert.ok(t.first >= CHILDREN - 1, `${t.who} ${t.follows}: ${t.first} of ${CHILDREN} in the first run`)
  }
})

test("following the path costs no length", () => {
  for (const who of WHO) {
    const [none, half, all] = table.filter((t) => t.who === who).map((t) => t.long) as [number, number, number]
    assert.ok(Math.min(half, all) >= none * 0.9 && none > LEAST + 6, `${who}: ${none} ${half} ${all}`)
  }
})

test("in fifteen visits every child who draws has all the looks for wishes but one, and one who never does has the first", () => {
  for (const t of table) assert.ok(Math.min(...t.looks) >= (t.follows > 0 ? 3 : 0) && mean(t.looks) >= (t.follows > 0 ? 3 : 1), `${t.who} ${t.follows}: ${t.looks}`)
})

test("by the tenth visit a careless child has met five of the six guests who have come, path or no path; one who takes the path, all", () => {
  for (const t of table) assert.ok(mean(t.guests) >= (t.follows === 1 ? 6 : 5), `${t.who} ${t.follows}: ${t.guests}`)
})

test("\"Nearly!\" is said to a child who is drawing, and not to one who only goes for dumplings", () => {
  for (const t of table) if (t.follows === 0) assert.ok(t.nearly <= 0.05, `${t.who}: ${t.nearly} a run`)
})
