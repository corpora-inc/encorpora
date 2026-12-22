import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { BOTS, type BotId } from "./core/bots.ts"
import { FEATS, type FeatId } from "./core/feats.ts"
import { KINDS } from "./core/kinds.ts"
import { Rng } from "./core/rng.ts"
import { bendAt, campOf } from "./core/upstream.ts"
import { movesFor } from "./core/rules.ts"
import { ALL_FLOWERS, emptySave, flowers, kindOpen, recordDaily, type SaveData, today } from "./save.ts"
import { GIFT_ORDER, haveKeys, ITEMS, itemKey, openRivals, progress, SKUS } from "./wardrobe.ts"

test("game.json sells exactly the wardrobe, and every look can be earned", () => {
  const manifest = JSON.parse(readFileSync(new URL("../game.json", import.meta.url), "utf8")) as { skus: Record<string, unknown> }
  assert.deepEqual(Object.keys(manifest.skus).sort(), [...SKUS].sort())
  for (const i of ITEMS) {
    if (!i.earn) continue
    const need = progress(emptySave(), i.earn)[1]
    const most = i.earn.by === "flowers" ? ALL_FLOWERS : i.earn.by === "feats" ? FEATS.length : i.earn.by === "puzzles" ? 64 : Number.POSITIVE_INFINITY
    assert.ok(need <= most, itemKey(i))
  }
  for (const key of GIFT_ORDER) assert.ok(ITEMS.some((i) => itemKey(i) === key), key)
})

test("rivals open one at a time, three to begin with", () => {
  const save = emptySave()
  assert.equal(openRivals(save).length, 3)
  save.fl["little:dabble"] = 1
  assert.equal(openRivals(save).length, 3)
  save.fl["dash:zizz"] = 1
  assert.equal(openRivals(save).length, 4)
  for (const b of BOTS) save.fl[`classic:${b.id}`] = 1
  assert.equal(openRivals(save).length, 8)
})

test("every bend of the river can be played, and it gets harder", () => {
  for (let seed = 1; seed <= 40; seed++) {
    let last = ""
    for (let n = 1; n <= 40; n++) {
      const b = bendAt(seed, n)
      assert.deepEqual(b, bendAt(seed, n))
      assert.ok(movesFor(b.rules, b.start, 1).length > 0 && movesFor(b.rules, b.start, -1).length > 0)
      if (n > 1 && n <= 16) assert.notEqual(b.twist, last, `bends ${n - 1} and ${n} differ`)
      last = b.twist
    }
  }
  assert.equal(bendAt(3, 1).bot.id, "dabble")
  assert.equal(bendAt(3, 30).bot.id, "moonfin")
  // A lost bend is free to try again from a camp no more than three bends back, with the same rival.
  for (let n = 1; n <= 40; n++) {
    assert.ok(campOf(n) <= n && n - campOf(n) <= 3, `${n}: ${campOf(n)}`)
    assert.equal(bendAt(1, campOf(n)).bot, bendAt(1, n).bot)
  }
})

/**
 * A child who comes back a hundred times: a session is three games (one of
 * them upstream), a puzzle or two and most days the daily one. They play the
 * hardest open rival or a pond not finished, win as `tools/ladder.ts` has a
 * thinking child win, and get a little better with each session.
 */
function career(seed: number, sessions: number): { save: SaveData; news: Map<number, string[]> } {
  const rng = new Rng(seed)
  const save = emptySave()
  const news = new Map<number, string[]>()
  let day = new Date(2027, 0, 4)
  let skill = 1.5
  const feat = (id: FeatId, chance: number) => {
    if (!save.feats.includes(id) && rng.next() < chance) save.feats.push(id)
  }
  for (let s = 1; s <= sessions; s++) {
    const before = haveKeys(save, new Set())
    const rivals = openRivals(save).length
    const ponds = KINDS.filter((k) => kindOpen(save, k.id)).length
    const said: string[] = []
    const had = flowers(save)
    const bends = save.up.best
    for (let g = 0; g < 3; g++) {
      save.games += 1
      if (g === 2) {
        let n = 0
        while (rng.next() < 1 / (1 + Math.exp((n / 3 - skill) * 1.1)) && n < 60) n += 1
        save.up.best = Math.max(save.up.best, n)
        continue
      }
      const open = KINDS.filter((k) => kindOpen(save, k.id))
      const list = openRivals(save)
      const wants = open.flatMap((k) => list.map((b) => ({ k, b, bits: save.fl[`${k.id}:${b}`] ?? 0 }))).filter((x) => x.bits !== 7 && BOTS.findIndex((b) => b.id === x.b) <= skill + 1.5)
      const pick = wants.length > 0 ? rng.pick(wants) : { k: rng.pick(open), b: rng.pick(list) as BotId, bits: 0 }
      const rank = BOTS.findIndex((b) => b.id === pick.b)
      if (rng.next() < 1 / (1 + Math.exp((rank - skill) * 1.2))) {
        save.wins += 1
        const key = `${pick.k.id}:${pick.b}`
        save.fl[key] = (save.fl[key] ?? 0) | 1 | (rng.next() < 0.5 ? 2 : 0) | (rng.next() < 0.6 ? 4 : 0)
        for (const f of ["double", "crown", "hop-crown", "crown-hop", "triple"] as const) feat(f, 0.4)
        for (const f of ["three-crowns", "quick", "dry", "last-frog", "comeback", "no-crown", "crowd", "long", "four"] as const) feat(f, 0.03)
        if (pick.b === "moonfin" && pick.k.id === "classic") feat("moonfin", 1)
      }
    }
    for (let p = 0; p < 2; p++) if (save.puz.length < 64 && rng.next() < 0.7) save.puz.push(save.puz.length)
    if (rng.next() < 0.8) recordDaily(save, today(day))
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
    skill = Math.min(6.6, skill + 0.055)
    if (openRivals(save).length > rivals) said.push("a rival")
    if (KINDS.filter((k) => kindOpen(save, k.id)).length > ponds) said.push("a pond's rule")
    for (const k of haveKeys(save, new Set())) if (!before.has(k)) said.push(k)
    if (flowers(save) > had) said.push(`${flowers(save) - had} flowers`)
    if (save.up.best > bends) said.push(`bend ${save.up.best}`)
    news.set(s, said)
  }
  return { save, news }
}

test("a hundred sessions in there is still something new, and something left", () => {
  let looksLate = 0
  let finished = 0
  for (let seed = 1; seed <= 20; seed++) {
    const { save, news } = career(seed, 100)
    const unlocks = (from: number, to: number) => {
      let n = 0
      for (let s = from; s <= to; s++) n += (news.get(s) ?? []).filter((x) => !/flowers|^bend /.test(x)).length
      return n
    }
    assert.ok(unlocks(1, 5) >= 4, `seed ${seed}: ${unlocks(1, 5)} new things in five sessions`)
    assert.ok(unlocks(6, 20) >= 5, `seed ${seed}: ${unlocks(6, 20)} from six to twenty`)
    assert.ok(unlocks(21, 50) >= 2, `seed ${seed}: ${unlocks(21, 50)} from 21 to 50`)
    looksLate += unlocks(51, 100)
    let quiet = 0
    let most = 0
    for (let s = 1; s <= 100; s++) {
      quiet = (news.get(s) ?? []).length === 0 ? quiet + 1 : 0
      most = Math.max(most, quiet)
    }
    assert.ok(most <= 14, `seed ${seed}: ${most} sessions with nothing new`)
    if (flowers(save) === ALL_FLOWERS) finished += 1
  }
  assert.ok(looksLate >= 20, `${looksLate} looks and rivals after session fifty, over twenty children`)
  assert.ok(finished <= 5, `${finished} of twenty children had every flower`)
})

export { career }
