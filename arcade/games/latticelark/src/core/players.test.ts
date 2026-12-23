// The curve, held: the youngest child finishes what the game first gives
// them, the oldest still meets something they cannot do alone, and a child
// who leans on the bird gets a start that needs it less.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { paid } from "../save.ts"
import { type Kind, KINDS, kindKey } from "./bank.ts"
import { Play } from "./play.ts"
import { toPlant } from "./planting.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { Seam } from "../game/seam.ts"
import { playAlone } from "./career.ts"
import { Hinting } from "./hinting.ts"
import { asChild, CARD_SECONDS, LEANING, mindless, playOut, rate, SOLVERS, type Solver, TAPS_A_SECOND, TRICKS } from "./players.ts"
import { deal } from "./scramble.ts"

const ready = async () => {
  const seam = new Seam(fakeArcade({ saves: false }).arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  return { seam }
}
const [five, eight, twelve] = SOLVERS as [Solver, Solver, Solver]
const kind = (size: Kind["size"], tier: Kind["tier"]): Kind => ({ size, pattern: "plain", tier })

test("the youngest wins the first puzzles, most of them alone, in a few minutes each", () => {
  const r = rate(five, kind(4, 1), 100)
  assert.equal(r.won, 1)
  assert.ok(r.alone > 0.75, `${r.alone}`)
  assert.ok(r.minutes < 4, `${r.minutes}`)
})

test("no trick, on any strength, comes near the youngest child or the next by the minute: in wins in full, or in seeds", () => {
  for (const k of KINDS) {
    const honest = [five, eight].map((child) => {
      const sum = { wins: 0, seeds: 0, seconds: 0 }
      for (let i = 0; i < 16; i++) {
        const r = playOut(child, k, i, 50 + i)
        sum.wins += r.play.theirs ? 1 : 0
        sum.seeds += paid(k, r.play, false)
        sum.seconds += r.seconds + CARD_SECONDS
      }
      return { name: child.name, wins: (sum.wins / sum.seconds) * 60, seeds: (sum.seeds / sum.seconds) * 60 }
    })
    for (const how of TRICKS) {
      const mine = { wins: 0, seeds: 0, seconds: 0 }
      for (let i = 0; i < 8; i++) {
        const { play, taps } = mindless(how, k, i, 700 + i)
        mine.wins += play.won && play.theirs ? 1 : 0
        mine.seeds += play.won ? paid(k, play, false) : 0
        mine.seconds += taps / TAPS_A_SECOND + CARD_SECONDS
      }
      for (const child of honest) {
        const at = `${how}, ${kindKey(k)}, against ${child.name}`
        assert.ok((mine.wins / mine.seconds) * 60 < child.wins / 2, `${at}: ${((mine.wins / mine.seconds) * 60).toFixed(2)} wins a minute, and ${child.wins.toFixed(2)}`)
        assert.ok((mine.seeds / mine.seconds) * 60 < child.seeds / 2, `${at}: ${((mine.seeds / mine.seconds) * 60).toFixed(2)} seeds a minute, and ${child.seeds.toFixed(2)}`)
      }
    }
  }
})

test("a square the bulb has lit is not the child's finding, right at once or not; nor is one where a wrong number was tried", () => {
  const d = deal(kind(4, 1), 1, 5)
  const p = new Play(d.shape, d.givens, d.solution)
  const bulb = new Hinting()
  const lit = bulb.tap(p)?.hint.step?.put
  assert.ok(lit)
  p.put(lit.cell, lit.digit)
  assert.equal(p.filled, 0)
  const cell = p.val.indexOf(0)
  const right = p.solution[cell] as number
  p.put(cell, (right % 4) + 1)
  p.put(cell, right)
  assert.equal(p.filled, 0)
  const next = p.val.indexOf(0)
  p.put(next, p.solution[next] as number)
  assert.equal(p.filled, 1)
})

test("a finished board always leaves something to keep, whatever help was taken; and one who needs a great deal of it sees a bed grow every day", async () => {
  for (const child of [...LEANING, five]) {
    for (let seed = 1; seed <= 4; seed++) {
      const grew = new Map<number, boolean>()
      await playAlone(child, 30, seed, (session, r, before) => {
        assert.ok(r.wins > before || r.clover > 0, `${child.name}: a board that left nothing`)
        assert.ok(r.wins > before === r.seeds > 0, "a bed grows with a seed")
        grew.set(session, (grew.get(session) ?? false) || r.wins > before)
      })
      assert.ok(grew.size > 15, `${child.name}: finished a board on ${grew.size} days of 30`)
      for (const [session, yes] of grew) assert.ok(yes, `${child.name}, seed ${seed}: no bed grew on day ${session}`)
    }
  }
})

test("a trick gains one bed and one seed a day, however long it goes on; after that, clovers", async () => {
  const { seam } = await ready()
  for (let i = 0; i < 40; i++) {
    const { play } = mindless("takes every hint", kind(4, 1), i, 30 + i)
    const r = seam.win("4", kind(4, 1), "", play, 1)
    assert.equal(r.clover, i + 1)
    assert.equal(r.seeds, i === 0 ? 1 : 0)
  }
  assert.deepEqual([seam.save.wins["4-plain-1"], seam.save.seeds, seam.save.clover["4-plain-1"]], [1, 1, 40])
})

test("the bulb alone, however often it is tapped, never fills a square", () => {
  for (const k of KINDS) {
    const { play } = mindless("taps the bulb", k, 1, 5)
    assert.equal(play.won, false, kindKey(k))
    assert.deepEqual(play.val, play.givens, kindKey(k))
  }
})

test("thinking pays and the hint does not play, by the arcade's own children", () => {
  for (const [k, games, name] of [[kind(4, 1), 60, "the first board"], [kind(6, 3), 40, "6x6 Bud"], [kind(9, 2), 30, "9x9 Sprout"]] as const) {
    const table = playChildren({ name: `Latticelark, ${name}`, games, most: 900, start: (seed) => asChild(k, seed) })
    hintDoesNotPlay(table, { below: 0.9, measure: "wins" })
    hintDoesNotPlay(table, { below: 1, measure: "rewards" })
    thinkingPays(table, { by: 0.5, measure: "wins" })
    if (k.size === 4) firstIsKind(table, { least: 0.2, measure: "wins" })
  }
})

test("a child with one slip among many good numbers keeps all the good ones", () => {
  const d = deal(kind(9, 1), 2, 5)
  const p = new Play(d.shape, d.givens, d.solution)
  const holes = p.val.flatMap((v, c) => (v ? [] : [c]))
  for (const c of holes.slice(0, 20)) p.put(c, p.solution[c] as number)
  const at = holes[20] as number
  p.put(at, ((p.solution[at] as number) % 9) + 1)
  const h = p.hint()
  assert.ok(h)
  p.follow(h)
  assert.equal(p.filled, 20)
  assert.equal(p.helped, 1, "but the bird did help")
  const kept = new Play(d.shape, d.givens, d.solution)
  assert.ok(kept.restore(JSON.parse(JSON.stringify(p.toData()))))
  assert.deepEqual([kept.filled, kept.helped], [20, 1])
})

test("every puzzle can be finished by every child: there is no dead end, whatever goes in wrong", () => {
  for (const child of SOLVERS) for (const k of [kind(6, 3), kind(9, 5)]) assert.equal(rate(child, k, 25).won, 1, `${child.name}, ${k.size}-${k.tier}`)
})

test("there is a step up for everyone: the eight-year-old's is Bud and Bloom, the twelve-year-old's is Briar", () => {
  assert.ok(rate(eight, kind(9, 1), 40).alone > 0.9)
  assert.ok(rate(eight, kind(9, 4), 40).alone < 0.6)
  const top = rate(twelve, kind(9, 5), 60)
  assert.ok(top.alone < 0.8, `${top.alone}: the last strength is still hard for an old hand`)
  assert.ok(rate(twelve, kind(9, 3), 40).alone > 0.9)
})

test("a gentle start needs the bird less than half as often", () => {
  for (const k of [kind(6, 2), kind(6, 3), kind(9, 3)]) {
    const plain = rate(five, k, 50).hints
    const gentle = rate(five, k, 50, (open) => Math.round(open * 0.42)).hints
    assert.ok(gentle < plain / 2, `${k.size}-${k.tier}: ${plain} and ${gentle}`)
  }
})

test("what the bird plants is right, and leaves the child a puzzle", () => {
  for (const count of [0, 1, 4, 99]) {
    const d = deal(kind(4, 1), 3, 5)
    const cells = toPlant(d, count)
    assert.equal(new Set(cells).size, cells.length)
    assert.ok(cells.every((c) => d.givens[c] === 0))
    assert.ok(cells.length <= count && d.givens.filter((v) => !v).length - cells.length >= 4)
  }
})
