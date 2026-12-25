// An errand asks for what play brings. Children who only press Play walk the
// hills in order, through the real save, deals and rounds, and every errand
// for an animal must move and be met on the hills in front of them.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Json } from "../../../kit/src/index.ts"
import { fakeArcade } from "../../../parts/seam/fake.ts"
import { askedFor, type Errand, nextErrand } from "./core/errands.ts"
import { Game } from "./core/game.ts"
import { daisiesFor, GENTLE, type Hill, HILLS, seedWith, setupFor } from "./core/hills.ts"
import { familyOf, FOLK } from "./core/pictures.ts"
import { type Child, CHILDREN, playAlone } from "./core/players.ts"
import { Seam } from "./game/seam.ts"
import { emptySave, errandsOpen, findsItLong, helpNext, hostKept, keepGame, keptGame, readSave, type Resume, type SaveData } from "./save.ts"
import { SKUS } from "./wardrobe.ts"

export type Asked = { hills: number; still: number; met: number[]; open: number }

/** One child, hills 1 to `last` in order: on how many hills an errand for an animal was open, on how many it stood still, and how many hills each took. */
async function walkHills(child: Child, first: number, last = 60): Promise<Asked> {
  const seam = new Seam(fakeArcade({ game: "peekaburrow", skus: SKUS }).arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const s = seam.save
  const out: Asked = { hills: 0, still: 0, met: [], open: 0 }
  let since = 0
  for (const hill of HILLS.slice(0, last)) {
    const errand = s.errands.find((e) => e.k === "folk")
    const had = errand?.have ?? 0
    const seed = first * 1009 + hill.index * 31
    const gentle = findsItLong(s, hill.index, false) ? GENTLE : undefined
    const at = seedWith(askedFor(s.errands), seed, (n) => setupFor(hill, n, gentle))
    const host = helpNext(s, at)
    const g = playAlone(setupFor(hill, at, gentle), CHILDREN[child], seed)
    for (let c = 0; c < g.done.length; c += g.setup.group) if (g.done[c] === 1) seam.matched(g.pics[c] as Game["pics"][number], host, g.bestStreak)
    if (errand) {
      out.hills += 1
      since += 1
      if (errand.have === had) out.still += 1
      if (errand.have >= errand.need) {
        out.met.push(since)
        since = 0
      }
    }
    seam.finishHill(hill, daisiesFor(g.setup, g.slips), g.slips, g)
  }
  if (since > 0) out.open += 1
  return out
}

test("an errand for an animal moves on the hills Play leads to, and is met within a few", async () => {
  const all: Asked = { hills: 0, still: 0, met: [], open: 0 }
  for (let n = 0; n < 40; n++) {
    const one = await walkHills((["young", "middle", "keen", "middle"] as const)[n % 4] as Child, n + 1)
    all.hills += one.hills
    all.still += one.still
    all.open += one.open
    all.met.push(...one.met)
  }
  const met = all.met.sort((a, b) => a - b)
  const at = (share: number) => met[Math.floor((met.length - 1) * share)] as number
  const said = `${all.hills} hills with one open, still on ${all.still}; ${met.length} met, in ${at(0.5)} hills at the middle, ${at(0.9)} for one in ten, ${at(1)} at the most; ${all.open} open at the end`
  // Before 25 December 2026: still on 1,073 of 1,281; met in 11 at the middle, 30 at the most.
  assert.ok(all.still / all.hills <= 0.1, said)
  assert.ok(met.length >= 120 && at(0.5) <= 3 && at(1) <= 9, said)
})

test("an errand kept from before goes on: the same animal, the same number, the count it had", () => {
  const old = { ...emptySave(), errands: [{ k: "folk", need: 5, have: 3, who: 6 }, { k: "pairs", need: 20, have: 4, who: 0 }, { k: "streak", need: 3, have: 1, who: 0 }] satisfies Errand[] }
  const back = readSave(JSON.parse(JSON.stringify(old)) as Json) as SaveData
  assert.deepEqual(back.errands, old.errands)
  assert.equal(askedFor(back.errands), 6)
  for (let seed = 0; seed < 8; seed++) assert.equal(helpNext(back, seed), 6, "every hill of things is its hill")
})

test("a hill left half done is still the same animal's when it is gone on with, though the errand has made way since", () => {
  const s = emptySave()
  const hill = HILLS[4] as Hill
  const ref = { mode: "hill", index: 4, moon: false, seed: 77 } as const
  s.errands[2] = { k: "folk", need: 6, have: 5, who: 3 }
  const host = helpNext(s, ref.seed)
  assert.equal(host, 3)
  keepGame(s, { ref, game: { ...new Game(setupFor(hill, ref.seed)).toData(), host }, mind: null })
  s.errands[2] = { k: "clean", need: 1, have: 0, who: 0 }
  const back = readSave(JSON.parse(JSON.stringify(s)) as Json) as SaveData
  const kept = keptGame(back, ref)
  assert.equal(hostKept(kept, helpNext(back, ref.seed)), 3)
  // Kept before hills said so, or said wrongly: chosen as ever.
  assert.equal(hostKept(null, 8), 8)
  for (const bad of [undefined, 20, -1, 1.5, "3"]) assert.equal(hostKept({ ...(kept as Resume), game: { ...(kept as Resume).game, host: bad as number } }, 8), 8)
})

test("the next errand for an animal is for the family helped least; a hill with none open is hosted as ever", () => {
  const s = emptySave()
  s.village = s.village.map((_, i) => (i === 13 ? 2 : 40 + i))
  const next = Array.from({ length: 6 }, (_, done) => nextErrand(done, [], errandsOpen(s))).find((e) => e.k === "folk")
  assert.equal(next?.who, 13)
  assert.equal(askedFor(s.errands), null)
  assert.deepEqual([0, 1, 2, 3].map((seed) => helpNext(s, seed)), [13, 0, 1, 2])
})

test("a fresh hill is dealt with the animal asked for, and what any seed deals is untouched", () => {
  for (const hill of HILLS) {
    const deal = (seed: number) => setupFor(hill as Hill, seed)
    const on = (seed: number, who: number) => new Game(deal(seed)).pics.some((p) => familyOf(p) === who)
    if (hill.setup.set !== "folk") {
      if (hill.setup.set !== "hats" && hill.setup.set !== "moods") assert.equal(seedWith(4, 99, deal), 99, hill.name)
      continue
    }
    for (const who of [0, 4, 19]) assert.ok(on(seedWith(who, 99, deal), who), `${hill.name}: no ${who}`)
    assert.equal(seedWith(null, 99, deal), 99)
  }
  // Seeds with none for more than eighty after them.
  const has = (hill: Hill, seed: number, who: number, gentle?: typeof GENTLE) => new Game(setupFor(hill, seedWith(who, seed, (n) => setupFor(hill, n, gentle)), gentle)).pics.some((p) => familyOf(p) === who)
  assert.ok(has(HILLS[37] as Hill, 10561, FOLK.indexOf("ladybird"), GENTLE))
  assert.ok(has(HILLS[0] as Hill, 81659, FOLK.indexOf("skunk")))
})
