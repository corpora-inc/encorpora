// Looking pays, and nothing else does (arcade/parts/children).

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { handsOf, ROUND_MOVES } from "./hands.ts"
import { KIDS, Player, playOut } from "./kids.ts"
import { RIVAL_IDS } from "./rivals.ts"
import { bodyOf, HAND, lob, PILE, Scuffle, type Setup, SPOTS } from "./sim.ts"
import { setupFor, YARDS } from "./yards.ts"

const table = (i: number, wins: number, losses: number, games = 40) =>
  playChildren({ name: `${YARDS[i]?.name}, ${wins} won, ${losses} lost`, games, hold: 1, most: ROUND_MOVES, start: (seed) => handsOf(setupFor(i, wins, losses, RIVAL_IDS.slice(0, Math.max(2, i)), seed * 7919 + i), seed) })

test("in every yard, new and with its wins in, thinking beats the best of the hands that do not", () => {
  for (const i of YARDS.keys()) for (const wins of [0, 20]) thinkingPays(table(i, wins, 0), { by: 0.2, measure: "wins" })
})

test("so too eased as far as it goes, where a careless child wins nearly always", () => {
  for (const [i, y] of YARDS.entries()) {
    const eased = table(i, 0, 5)
    firstIsKind(eased, { least: 0.9, measure: "wins" })
    // Not so in Two by Two: the friend on the child's side throws well enough for both when it is this easy (the README says so).
    if (!y.ally) thinkingPays(eased, { by: 0.2, measure: "wins" })
  }
})

test("the first yard is kind: a careless child wins it, and every child, even one who only taps, hits somebody in the first twenty seconds", () => {
  firstIsKind(table(0, 0, 0), { least: 0.9, measure: "wins" })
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

const one: Setup = { goal: 9, rivals: [{ kind: "badger", spot: 0 }], weather: "still", sled: false, bough: false, level: 0, seed: 5 }
const standing = (setup: Setup = one) => {
  const s = new Scuffle(setup)
  for (const r of s.rivals) Object.assign(r, { doing: "up", left: 99, up: 1 })
  return s
}
const wait = (s: Scuffle, seconds: number) => {
  const all: string[] = []
  for (let t = 0; t < seconds; t += 1 / 60) all.push(...s.step().map((h) => h.kind))
  return all
}

test("a click in the very same place, again and again, is leaned away from; a finger that wanders on them is not", () => {
  const tries = (wander: number) => {
    const s = standing()
    const out: string[] = []
    for (let n = 0; n < 4; n++) {
      Object.assign(s.rivals[0] as object, { doing: "up", left: 99, up: 1, here: 0 })
      s.pile = PILE.most
      s.pack()
      s.toss({ x: SPOTS[0].x + (n % 2 ? wander : -wander), y: SPOTS[0].y + 10 + n * wander * 0.5 })
      out.push(wait(s, 2.4).includes("lean") ? "lean" : "")
    }
    return out
  }
  assert.deepEqual(tries(0), ["", "", "lean", "lean"])
  assert.deepEqual(tries(2), ["", "", "", ""])
})

test("hit twice in one place, a friend comes up in another", () => {
  const s = standing()
  const r = s.rivals[0] as Scuffle["rivals"][number]
  for (let n = 0; n < 2; n++) {
    Object.assign(r, { doing: "up", left: 99, up: 1 })
    s.pack()
    s.hurl(lob(HAND, bodyOf(r), 1.2, 0))
    assert.ok(wait(s, 1.5).includes("hit"))
    assert.equal(r.spot, 0)
  }
  wait(s, 7)
  assert.notEqual(r.spot, 0)
})

test("the biggest ball is two snowballs: with one it does not grow so far; bobbing up and down makes none", () => {
  const s = standing({ ...one, rivals: [] })
  s.pack()
  wait(s, 1.5)
  s.hurl({ x: 40, y: 40 })
  assert.equal(s.balls[0]?.size, 3)
  assert.ok(s.pile <= PILE.most - 2 + 0.01)
  const t = standing({ ...one, rivals: [] })
  t.pile = 1
  t.pack()
  wait(t, 1.3)
  t.hurl({ x: 40, y: 40 })
  assert.equal(t.balls[0]?.size, 2)
  t.pile = 0
  for (let n = 0; n < 4; n++) {
    t.duck()
    wait(t, 0.3)
    t.pack()
    wait(t, 0.02)
    t.drop()
  }
  assert.ok(t.pile < 0.6, String(t.pile))
  t.duck()
  t.stay()
  for (let n = 0; n < 100; n++) {
    t.stay()
    t.step()
  }
  assert.ok(t.pile > 1, String(t.pile))
})

test("a tap at the hilltop goes past a full bough, not into it", () => {
  let hits = 0
  for (let seed = 1; seed <= 40; seed++) {
    const s = standing({ ...one, bough: true, rivals: [{ kind: "heron", spot: 2 }], seed })
    s.pack()
    s.toss({ x: SPOTS[2].x, y: SPOTS[2].y + 12 })
    const all = wait(s, 2.4)
    assert.ok(!all.includes("bough"), `seed ${seed}`)
    if (all.includes("hit")) hits += 1
  }
  assert.ok(hits >= 30, String(hits))
})
