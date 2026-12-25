import assert from "node:assert/strict"
import { test } from "node:test"

import { came, enoughOf, guestsMet, LEAST_PART, nextGarden, SAVE, wishList } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type Follower, playAlong } from "./along.ts"
import { GARDENS } from "./gardens.ts"
import { isKnot, KNOTS } from "./knots.ts"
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
  const each: number[] = []
  let [most, wasted, taken, done, first, long, nearly, wishes, parts] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  let lastFirst = 0
  for (let c = 0; c < CHILDREN; c++) {
    const s = SAVE.empty()
    let firstLook = 0
    for (let r = 0; r < RUNS; r++) {
      const g = nextGarden(s)
      const garden = GARDENS[g] as (typeof GARDENS)[number]
      const a = playAlong({ garden, seed: c * 1000 + r + 1, pace: 0, wishes: wishList(s), enough: enoughOf(s) }, { who, follows, unused: s.unused, takes: s.takes, met: s.knots })
      s.unused = a.patience.after(s.unused, a.guide.finished > 0)
      s.takes = Math.round(a.patience.takes * 10)
      came(s, a.guide, a.run.met, a.patience)
      parts += a.run.parts
      waited[r] = (waited[r] ?? 0) + a.patience.seconds / CHILDREN
      most = Math.max(most, a.patience.seconds)
      each.push(a.patience.seconds)
      wasted = Math.max(wasted, a.patience.wasted)
      taken += a.taken
      done += a.done
      nearly += a.nearly / CHILDREN / RUNS
      wishes += a.run.met.length / CHILDREN / RUNS
      long += a.run.longest / CHILDREN / RUNS
      if (r === 0 && a.run.met.length > 0) first += 1
      for (const k of a.run.met) s.knots[k] = (s.knots[k] ?? 0) + 1
      s.runs += 1
      if (firstLook === 0 && s.knots.reduce((x, y) => x + y, 0) >= 2) firstLook = r + 1
      if (s.runs === 30) guests.push(guestsMet(s))
      s.eaten += a.run.eaten
      s.plays[g] = (s.plays[g] ?? 0) + 1
      s.last = garden.id
    }
    lastFirst = Math.max(lastFirst, firstLook || 99)
    looks.push(WARDROBE.items.filter((i) => i.earn && "wishes" in i.earn && WARDROBE.earned(s, i.earn)).length)
  }
  return { who, follows, waited, most, wasted, share: done / Math.max(1, taken), first, long, looks, guests, nearly, wishes, parts, firstLook: lastFirst, each }
}))
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length
if (process.env["TABLE"]) for (const t of table) console.log(t.who, t.follows, "waited", t.waited.slice(0, 3).map((x) => x.toFixed(1)).join(" "), "then", mean(t.waited.slice(3)).toFixed(1), "most", t.most.toFixed(1), "done", t.share.toFixed(2), "first run", t.first, "long", t.long.toFixed(1), "looks", t.looks.join(" "), "guests by visit 10", mean(t.guests).toFixed(1), "nearly", t.nearly.toFixed(2), "wishes a run", t.wishes.toFixed(2), "parts in all", t.parts)

test("a child who only wants dumplings is let go: two waits wasted in a run at most, and fewer in the next", () => {
  for (const t of table) {
    assert.ok(t.wasted <= WASTE, `${t.who} ${t.follows}`)
    if (t.follows > 0) continue
    // One who happens to press the lit pads, a dozen and more in a run, is taken for a child who tries: that is rare.
    const often = t.each.sort((a, b) => a - b)[Math.floor(t.each.length * 0.95)] as number
    assert.ok(often <= 7, `${t.who}: ${often} s in one run of twenty`)
    assert.ok(mean(t.waited.slice(3)) <= 0.8, `${t.who}: ${mean(t.waited.slice(3))} s a run after the first visit`)
  }
})

test("in the first visit too: forty children who ignore the path are held up for less than three seconds a run", () => {
  let sum = 0
  for (let c = 0; c < 40; c++) {
    const s = SAVE.empty()
    for (let r = 0; r < 3; r++) {
      const a = playAlong({ garden: GARDENS[r] as (typeof GARDENS)[number], seed: c * 1000 + r + 1, pace: 0, wishes: wishList(s) }, { who: "careless", follows: 0, unused: s.unused, takes: s.takes, met: s.knots })
      s.unused = a.patience.after(s.unused, a.guide.finished > 0)
      s.takes = Math.round(a.patience.takes * 10)
      s.runs += 1
      sum += a.patience.seconds
    }
  }
  assert.ok(sum / 120 < 3, `${sum / 120} s a run`)
})

test("waits are used up, and come back for a child who draws, or tries", () => {
  const wait = (p: Patience) => {
    let steps = 0
    while (p.holds(1, 0, 0.1)) steps += 1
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
  assert.ok(r.holds(1, 2, 0.1), "two turns made along a path: this child is drawing")
  assert.equal(r.after(2, true), 0)
  // Another way pressed: off it goes, and that wait was wasted.
  const s = new Patience(0, true)
  assert.ok(s.holds(1, 0, 0.1))
  s.pressed(0, 1, true)
  assert.equal(s.wasted, 1)
  // Presses when a pad is lit, right or wrong, and not otherwise: trying.
  const hand = new Patience(2, true)
  for (const way of [1, 0, 2, 1, 1, 0, 1, 1] as const) hand.pressed(way, 1, true)
  assert.ok(hand.trying && hand.holds(1, 0, 0.1))
  // The first press of another pad while it waits only makes it shake its head; the second is obeyed.
  assert.ok(hand.forgives(0, 1))
  assert.ok(hand.holds(1, 0, 0.1))
  assert.ok(!hand.forgives(0, 1))
  // Presses at any time: not trying, however many of them were right.
  const chase = new Patience(0, true)
  for (let i = 0; i < 6; i++) {
    chase.pressed(1, 1, true)
    chase.pressed(0, null, true)
  }
  assert.ok(!chase.trying)
  // Late, but the way the path went: the next wait is long enough.
  const slow = new Patience(0, true)
  wait(slow)
  slow.passes(0.6)
  slow.pressed(1, null, true)
  assert.ok(slow.wait > 3, `${slow.wait}`)
  assert.equal(slow.after(1, true), 0)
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

test("a child who draws has the first look for wishes within three visits; a careless one still has the last to come after fifteen", () => {
  for (const t of table) if (t.follows > 0) assert.ok(Math.min(...t.looks) >= 1 && (t.who !== "careless" || Math.max(...t.looks) <= 3) && t.firstLook <= 9, `${t.who} ${t.follows}: ${t.looks}, the first by run ${t.firstLook}`)
})

test("by the tenth visit every child who takes the path, or half of them, has met five guests, by whole shapes", () => {
  for (const t of table) if (t.follows > 0) assert.ok(mean(t.guests) >= 5, `${t.who} ${t.follows}: ${t.guests}`)
})

test("a guest is glad of a part only from a child who was drawing it, twice in vain, for the first time, and never of less than most of it", () => {
  // A child who ignores every path is given nothing but whole shapes, drawn by chance now and then.
  for (const t of table) if (t.follows === 0) assert.equal(t.parts, 0, `${t.who}: ${t.parts} parts`)
  const careless = table.find((t) => t.who === "careless" && t.follows === 0)
  assert.ok((careless?.wishes ?? 9) <= 0.3, `${careless?.wishes} a run`)
  // As easy as it gets: nothing without drawing.
  const easy = KNOTS.map(() => LEAST_PART)
  for (const who of WHO) for (const follows of [0, 1]) for (let seed = 1; seed <= 12; seed++) {
    const a = playAlong({ garden: GARDENS[seed % 8] as (typeof GARDENS)[number], seed, pace: 0, wishes: [0, 1, 2, 3, 4, 5], enough: easy }, { who, follows, unused: 0, takes: 0, met: SAVE.empty().knots })
    assert.equal(a.wishes.length, a.run.met.length)
    for (const w of a.wishes) assert.ok(w.part === 1 ? isKnot(w.knot, w.moves) : w.part >= LEAST_PART, `${who} ${follows}, seed ${seed}`)
  }
  const drew = { shown: new Set([0]), tried: new Set([0]) }
  const letBe = { shown: new Set([0]), tried: new Set<number>() }
  const s = SAVE.empty()
  came(s, drew, [], { trying: true })
  assert.equal(enoughOf(s)[0], 1)
  came(s, letBe, [], { trying: true })
  assert.equal(enoughOf(s)[0], 1, "a path shown and let be: it starts again")
  came(s, drew, [], { trying: true })
  assert.equal(enoughOf(s)[0], 1)
  came(s, drew, [], { trying: true })
  assert.equal(enoughOf(s)[0], LEAST_PART)
  s.knots[0] = 1
  assert.equal(enoughOf(s)[0], 1, "met: all of the shape again")
})

/** Ten visits of `n` children, with a hand that varies from press to press. */
function visits(n: number, o: Pick<Follower, "who" | "follows" | "slow" | "wrong" | "aimless">) {
  const [guests, first]: [number[], number[]] = [[], []]
  let [parts, longest, waited] = [0, 0, 0]
  for (let c = 0; c < n; c++) {
    const s = SAVE.empty()
    let got = 99
    for (let r = 0; r < 30; r++) {
      const g = nextGarden(s)
      const a = playAlong({ garden: GARDENS[g] as (typeof GARDENS)[number], seed: c * 1000 + r + 1, pace: 0, wishes: wishList(s), enough: enoughOf(s) }, { ...o, unused: s.unused, takes: s.takes, met: s.knots })
      s.unused = a.patience.after(s.unused, a.guide.finished > 0)
      s.takes = Math.round(a.patience.takes * 10)
      came(s, a.guide, a.run.met, a.patience)
      for (const k of a.run.met) s.knots[k] = (s.knots[k] ?? 0) + 1
      if (a.run.met.length > 0) got = Math.min(got, r + 1)
      parts += a.run.parts
      longest = Math.max(longest, a.time)
      waited += a.patience.seconds / n / 30
      s.runs += 1
      s.eaten += a.run.eaten
      s.plays[g] = (s.plays[g] ?? 0) + 1
      s.last = (GARDENS[g] as (typeof GARDENS)[number]).id
    }
    guests.push(guestsMet(s))
    first.push(got)
  }
  const said = `guests ${mean(guests).toFixed(1)}, first by run ${first}, parts ${parts}, waited ${waited.toFixed(1)}, longest ${longest.toFixed(0)}`
  if (process.env["TABLE"]) console.log(JSON.stringify(o), said)
  return { guests: mean(guests), first: Math.max(...first), parts, longest, waited, said }
}

test("slow to press, 1.8, 2.4, 3 or 4 seconds and never twice the same: the first wish within three runs, for every child who takes the path; and no run is over two minutes", () => {
  for (const slow of [1.8, 2.4, 3, 4]) {
    const v = visits(8, { who: "careless", follows: 1, slow })
    assert.ok(v.first <= 3 && v.guests >= 5.5, `${slow} s: ${v.said}`)
    assert.ok(v.longest <= 120, `${slow} s: ${v.said}`)
  }
})

test("the wrong pad four or six times in ten is trying too: such a child meets as many guests by visit 10 as one who is lucky", () => {
  for (const [slow, wrong, least] of [[1, 0.4, 5.3], [1, 0.6, 4.7], [2.4, 0.4, 4.8]] as const) {
    const v = visits(8, { who: "careless", follows: 1, slow, wrong })
    assert.ok(v.guests >= least, `${slow} s, ${wrong} wrong: ${v.said}`)
    assert.ok(v.longest <= 120, v.said)
  }
})

test("hands with nothing in mind are not waited for, and are given nothing", () => {
  for (const aimless of [0.2, 0.8]) {
    const v = visits(6, { who: "careless", follows: 0, aimless })
    assert.ok(v.guests <= 0.2 && v.parts === 0 && v.waited < 1, `${aimless}: ${v.said}`)
  }
})

test("\"Nearly!\" is said to a child who is drawing, and not to one who only goes for dumplings", () => {
  for (const t of table) if (t.follows === 0) assert.ok(t.nearly <= 0.05, `${t.who}: ${t.nearly} a run`)
})
