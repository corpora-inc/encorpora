// The curve, held: the youngest child finishes what the game first gives
// them, the oldest still meets something they cannot do alone, and a child
// who leans on the bird gets a start that needs it less.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { paid, seedsFor } from "../save.ts"
import { type Kind, KINDS, kindKey } from "./bank.ts"
import { Rng } from "./rng.ts"
import { Play, WORKED } from "./play.ts"
import { toPlant } from "./planting.ts"
import { fakeArcade } from "../../../../parts/seam/fake.ts"
import { Seam } from "../game/seam.ts"
import { playAlone } from "./career.ts"
import { Hinting } from "./hinting.ts"
import { asChild, CARD_SECONDS, LEANING, mindless, playOut, rate, SOLVERS, type Solver, TRICKS } from "./players.ts"
import { deal } from "./scramble.ts"
import { bitCount, digitsOf } from "./shape.ts"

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

test("no trick, on any strength, wins or brings one seed, while the youngest child and the next do", () => {
  for (const k of KINDS) {
    for (const child of [five, eight]) for (let i = 0; i < 6; i++) assert.ok(paid(k, playOut(child, k, i, 50 + i).play, false) > 0, `${child.name}, ${kindKey(k)}, ${i}`)
    for (const how of TRICKS)
      for (let i = 0; i < 8; i++) {
        const { play } = mindless(how, k, i, 700 + i)
        if (play.won) assert.equal(paid(k, play, false), 0, `${how}, ${kindKey(k)}, ${i}: ${play.firstTry.toFixed(2)} at the first try, ${(play.seconds / play.open).toFixed(1)} seconds a square, ${play.wrongs} wrong`)
      }
  }
})

test("waiting between the hints, so that a board seems worked at, brings fewer seeds by the minute than the eight-year-old has", () => {
  for (const k of KINDS) {
    const child = { seeds: 0, seconds: 0 }
    const idle = { seeds: 0, seconds: 0 }
    for (let i = 0; i < 12; i++) {
      const r = playOut(eight, k, i, 50 + i)
      child.seeds += paid(k, r.play, false)
      child.seconds += r.seconds + CARD_SECONDS
      const { play } = mindless("takes every hint", k, i, 700 + i)
      play.seconds = Math.ceil(WORKED * play.open)
      idle.seeds += paid(k, play, false)
      idle.seconds += play.seconds + CARD_SECONDS
    }
    assert.ok(idle.seeds > 0 && idle.seeds / idle.seconds < child.seeds / child.seconds, `${kindKey(k)}: ${((idle.seeds / idle.seconds) * 60).toFixed(2)} a minute, and ${((child.seeds / child.seconds) * 60).toFixed(2)}`)
  }
})

test("a square the bulb has lit, or where a wrong number was tried, is not found at the first try; one the child then puts right costs no seed", () => {
  const d = deal(kind(4, 1), 1, 5)
  const p = new Play(d.shape, d.givens, d.solution)
  const bulb = new Hinting()
  const lit = bulb.tap(p)?.hint.step?.put
  assert.ok(lit)
  p.put(lit.cell, lit.digit)
  assert.deepEqual([p.filled, p.firstTry, p.helped], [1, 0, 0])
  const cell = p.val.indexOf(0)
  const right = p.solution[cell] as number
  p.put(cell, (right % 4) + 1)
  p.put(cell, right)
  assert.deepEqual([p.filled, p.firstTry], [2, 0])
  // Both on one square: the light, and then keys until one is right. That one is the bird's.
  bulb.drop()
  const next = bulb.tap(p)?.hint.step?.put
  assert.ok(next)
  p.put(next.cell, (next.digit % 4) + 1)
  p.put(next.cell, next.digit)
  assert.equal(p.filled, 2)
  const kept = new Play(d.shape, d.givens, d.solution)
  assert.ok(kept.restore(JSON.parse(JSON.stringify(p.toData()))))
  assert.deepEqual([kept.filled, kept.firstTry, kept.toData()], [p.filled, p.firstTry, p.toData()])
})

/** What the game paid for the same boards, played the same way, before any of this (`tools/live.json`, written by that version's own code). */
const live = JSON.parse(readFileSync(new URL("../../tools/live.json", import.meta.url), "utf8")) as { pays: Record<string, Record<string, number[]>> }
test("no child earns less for the same play than the game paid before: on every kind of board, with notes filling in or not, and with a great deal of help", () => {
  const less: string[] = []
  for (const k of KINDS)
    for (const [i, child] of [...SOLVERS, ...LEANING].entries())
      for (const notes of [false, true])
        for (const [turn, was] of ((live.pays[kindKey(k)] as Record<string, number[]>)[`${i}${notes ? "n" : ""}`] as number[]).entries()) {
          const { play } = playOut(child, k, turn, 50 + turn, 0, notes)
          const now = paid(k, play, false)
          if (now < was || !play.worked) less.push(`${child.name}, ${kindKey(k)}${notes ? ", notes filling in" : ""}, ${turn}: ${now} seeds, and ${was} before`)
        }
  assert.deepEqual(less, [])
})

test("a few hints and a slip or two, or every hint watched, is play: a win and a seed on every kind of board", () => {
  for (const k of KINDS)
    for (const [hints, slips, pace] of [[3, 2, 2], [4, 2, 2], [5, 2, 2], [99, 0, 5]] as const)
      for (let i = 0; i < 10; i++) {
        const d = deal(k, i, 400 + i)
        const p = new Play(d.shape, d.givens, d.solution)
        const rng = new Rng(i)
        // Which of the squares, in the order they go in, are told, and which go wrong first.
        const order: number[] = []
        for (const left = Array.from({ length: p.open }, (_, n) => n); left.length > 0; ) order.push(...left.splice(rng.int(left.length), 1))
        for (let n = 0; !p.won; n++) {
          const hint = p.hint()
          assert.ok(hint)
          p.seconds += hint.step?.put ? pace : 0
          if (!hint.step?.put) {
            p.follow(hint)
            n--
            continue
          }
          const { cell, digit } = hint.step.put
          const at = order.indexOf(n)
          if (at < hints) p.reveal(hint)
          else if (at < hints + slips) {
            p.put(cell, (digit % k.size) + 1)
            p.erase(cell)
          }
          p.put(cell, digit)
        }
        assert.ok(p.worked && paid(k, p, false) >= 1, `${kindKey(k)}, ${i}: ${hints} hints, ${slips} slips, ${pace} seconds a square`)
      }
})

test("one who works every square out with notes filling in has every seed; one who only taps the lone notes has none; and a note the child ruled out is the child's", () => {
  const sure = { name: "sees everything", sees: [1, 1, 1, 1, 1], look: { 4: 2, 6: 2, 9: 2 }, slip: 0, patience: 99 } as const
  for (const k of KINDS)
    for (let i = 0; i < 6; i++) {
      const { play } = playOut(sure, k, i, 300 + i, 0, true)
      assert.ok(play.theirs, `${kindKey(k)}, ${i}`)
      assert.equal(paid(k, play, false), seedsFor(k, true, false), `${kindKey(k)}, ${i}`)
    }
  const d = deal(kind(9, 4), 0, 3)
  const p = new Play(d.shape, d.givens, d.solution)
  p.fillNotes()
  p.seconds = 1
  const cell = p.note.findIndex((n) => bitCount(n) === 2)
  const other = digitsOf(p.note[cell] as number).find((n) => n !== d.solution[cell]) as number
  p.pencil(cell, other)
  p.put(cell, d.solution[cell] as number, true)
  assert.ok(p.firstTry > 0)
})

test("one who needs a great deal of help grows a bed and has a seed for every board finished", async () => {
  for (const child of [...LEANING, five]) {
    for (let seed = 1; seed <= 4; seed++) {
      await playAlone(child, 30, seed, (_, r, before) => {
        assert.ok(r.wins > before && r.seeds > 0, `${child.name}, seed ${seed}: a board worked at to its end brought no bed or no seed`)
      })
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
