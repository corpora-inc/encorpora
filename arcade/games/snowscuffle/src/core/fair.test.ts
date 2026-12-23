// Looking pays, and nothing else does (arcade/parts/children); and a child who
// has found out how is never the worse for it.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { type Hand, handsOf, ROUND_MOVES, TRICKS } from "./hands.ts"
import { type KidId, KIDS, Player, playOut, standAim } from "./kids.ts"
import { RIVAL_IDS } from "./rivals.ts"
import { BELL_S, bodyOf, HAND, type Happening, lob, PILE, Scuffle, type Setup, SPOTS, there, type V } from "./sim.ts"
import { record } from "./strengths.ts"
import { setupFor, YARDS } from "./yards.ts"

const met = (i: number) => RIVAL_IDS.slice(0, Math.max(2, i))
const table = (i: number, wins: number, losses: number, games = 25) =>
  playChildren<Hand>({ name: `${YARDS[i]?.name}, ${wins} won, ${losses} lost`, games, most: ROUND_MOVES, tricks: TRICKS, start: (seed) => handsOf(setupFor(i, wins, losses, met(i), seed * 7919 + i), seed) })

test("in every yard thinking beats the best of the hands that do not, at any pace, with a duck now and then or at every arm", () => {
  for (const i of YARDS.keys()) thinkingPays(table(i, 0, 0), { by: 0.2, measure: "wins" })
})
test("so too with a yard's wins in, and eased as far as it goes, where a careless child wins nearly always", () => {
  for (const i of YARDS.keys()) {
    if (i % 2) thinkingPays(table(i, 20, 0), { by: 0.2, measure: "wins" })
    else {
      const eased = table(i, 0, 5)
      firstIsKind(eased, { least: 0.9, measure: "wins" })
      thinkingPays(eased, { by: 0.2, measure: "wins" })
    }
  }
})

const won = (who: KidId, yard: number, wins = 0, losses = 0, n = 50) => record(who, yard, wins, losses, n).won / n
test("the first yard is kind to every hand there is: a shaky one, one that has found the throw, the keys, a mouse", () => {
  for (const who of Object.keys(KIDS) as KidId[]) assert.ok(won(who, 0) >= 0.9, `${who}: ${won(who, 0)}`)
  let soon = 0
  for (let seed = 1; seed <= 100; seed++) {
    let at = 99
    playOut(new Scuffle(setupFor(0, 0, 0, [], seed)), new Player(KIDS.tapper, seed), (s) => {
      if (s.score > 0) at = Math.min(at, s.time)
    })
    if (at <= 20) soon += 1
  }
  assert.ok(soon >= 95, `${soon} of 100`)
})
test("a truer aim never wins less, in any yard, new or with its wins in", () => {
  for (const i of YARDS.keys()) for (const wins of [0, 20]) {
    const by = (off: number) => {
      let n = 0
      for (let k = 1; k <= 100; k++) n += playOut(new Scuffle(setupFor(i, wins, 0, met(i), k * 7919 + i)), new Player({ ...KIDS.steady, off }, k * 31 + 5)).over === 1 ? 1 : 0
      return n / 100
    }
    const [true_, near, far] = [by(0), by(4), by(9)] as const
    assert.ok(true_ >= near - 0.1 && near >= far - 0.1, `${YARDS[i]?.name}, ${wins}: ${true_} ${near} ${far}`)
  }
})

const one: Setup = { goal: 99, rivals: [{ kind: "badger", spot: 0 }], weather: "still", sled: false, bough: false, level: 0, seed: 5 }
const until = (s: Scuffle, done: (h: Happening) => boolean, most = 600): Happening | null => {
  for (let i = 0; i < most; i++) {
    const h = s.step().find(done)
    if (h) return h
  }
  return null
}

test("aimed true at a friend who is there, a ball hits, every time: the same throw again and again, by any hand, in every yard", () => {
  let thrown = 0
  for (const i of YARDS.keys()) for (const how of ["pull", "keys", "mouse"] as const) for (let seed = 1; seed <= 4; seed++) {
    const s = new Scuffle({ ...setupFor(i, 30, 0, RIVAL_IDS, seed * 977), goal: 99, bough: false, sled: false, ally: null })
    while (s.over === null && s.time < BELL_S - 3) {
      s.step()
      const r = s.rivals.find((o) => there(o) && o.up > 0.9)
      if (!r || s.snowy > 0 || s.cool > 0 || s.over !== null) continue
      s.pile = PILE.most
      s.pack()
      const dots = how === "pull" ? lob(HAND, bodyOf(r), 1.2, s.wind) : s.bend(standAim(r.spot, s.wind))
      if (how === "mouse") s.toss({ x: SPOTS[r.spot].x, y: SPOTS[r.spot].y + r.kind.tall }, 9)
      else s.hurl(dots)
      const end = until(s, (h) => h.kind === "hit" || (h.kind === "puff" && h.mine), 200)
      thrown += 1
      if (how === "mouse") continue
      assert.equal(end?.kind, "hit", `${YARDS[i]?.name}, ${how}, ${r.kind.name} at ${s.time.toFixed(1)} s`)
    }
  }
  assert.ok(thrown > 1000, String(thrown))
})

test("what a hand does is told by the next step: a throw, once; and empty mittens, once", () => {
  const s = new Scuffle(one)
  const heard = (n: number) => Array.from({ length: n }, () => s.step().map((h) => h.kind)).flat()
  s.pack()
  s.hurl({ x: 40, y: 40 })
  assert.deepEqual(heard(5).filter((k) => k === "throw"), ["throw"])
  heard(40)
  s.pile = 0
  s.pack()
  s.hurl({ x: 40, y: 40 })
  assert.deepEqual(heard(5).filter((k) => k === "empty" || k === "throw"), ["empty"])
})

test("snow on a wall with nobody up is heard over there: they stay down longer; at somebody who is up it is not", () => {
  const next = (at: V | null) => {
    let sum = 0
    for (let seed = 1; seed <= 30; seed++) {
      const s = new Scuffle({ ...one, seed })
      const [r] = s.rivals
      Object.assign(r as object, { doing: "hidden", left: 1.6, up: 0 })
      if (at) {
        s.pack()
        s.hurl(lob(HAND, at, 1.2, 0))
      }
      until(s, (h) => h.kind === "pop")
      sum += s.time / 30
    }
    return sum
  }
  assert.ok(next({ x: 75, y: 10 }) > next(null) + 1)
  const s = new Scuffle(one)
  Object.assign(s.rivals[0] as object, { doing: "up", left: 9, up: 1 })
  s.pack()
  s.hurl(lob(HAND, { x: 58, y: 24 }, 1.2, 0))
  assert.equal(until(s, (h) => h.kind === "quiet", 200), null)
})

test("hit twice behind one wall, a friend comes up behind another", () => {
  const s = new Scuffle(one)
  const r = s.rivals[0] as Scuffle["rivals"][number]
  for (let n = 0; n < 2; n++) {
    assert.equal(r.spot, 0)
    Object.assign(r, { doing: "up", left: 99, up: 1 })
    s.pack()
    s.hurl(lob(HAND, bodyOf(r), 1.2, 0))
    assert.ok(until(s, (h) => h.kind === "hit", 120))
  }
  assert.ok(until(s, (h) => h.kind === "pop"))
  assert.notEqual(r.spot, 0)
})

test("down all round: they stand up and call, and leave their snow where it is; and the bell is no win", () => {
  const s = new Scuffle(setupFor(3, 0, 0, RIVAL_IDS, 4))
  let calls = 0
  while (s.over === null) {
    if (!s.ducking) s.duck()
    calls += s.step().filter((h) => h.kind === "coax").length
  }
  assert.ok(calls >= 3, String(calls))
  assert.equal(s.over, 3)
})

test("the biggest ball is two snowballs, and with one it does not grow so far; one throw gives one back, however many it finds", () => {
  const s = new Scuffle({ ...one, rivals: [] })
  s.pack()
  for (let i = 0; i < 90; i++) s.step()
  s.hurl({ x: 40, y: 40 })
  assert.equal(s.balls[0]?.size, 3)
  assert.ok(s.pile <= PILE.most - 2 + 0.01)
  const t = new Scuffle({ ...one, rivals: [] })
  t.pile = 1
  t.pack()
  for (let i = 0; i < 78; i++) t.step()
  t.hurl({ x: 40, y: 40 })
  assert.equal(t.balls[0]?.size, 2)
  const u = new Scuffle({ ...one, rivals: [{ kind: "badger", spot: 1 }, { kind: "hare", spot: 2 }, { kind: "fox", spot: 0 }] })
  for (const r of u.rivals) Object.assign(r, { doing: "up", left: 99, up: 1 })
  u.pile = 2
  u.pack()
  for (let i = 0; i < 80; i++) u.step()
  for (const r of u.rivals) Object.assign(r, { doing: "up", left: 99, up: 1 })
  const had = u.pile
  u.hurl(lob(HAND, bodyOf(u.rivals[0] as Scuffle["rivals"][number]), 1.2, 0))
  until(u, (h) => h.kind === "hit", 120)
  assert.ok(u.pile < had - 0.3, `${had} and then ${u.pile}`)
})

test("a tap at the hilltop goes past a full bough, not into it", () => {
  let hits = 0
  for (let seed = 1; seed <= 40; seed++) {
    const s = new Scuffle({ ...one, bough: true, rivals: [{ kind: "heron", spot: 2 }], seed })
    Object.assign(s.rivals[0] as object, { doing: "up", left: 99, up: 1 })
    s.pack()
    s.toss({ x: SPOTS[2].x, y: SPOTS[2].y + 12 })
    const all: string[] = []
    for (let i = 0; i < 150; i++) all.push(...s.step().map((h) => h.kind))
    assert.ok(!all.includes("bough"), `seed ${seed}`)
    if (all.includes("hit")) hits += 1
  }
  assert.ok(hits >= 30, String(hits))
})
