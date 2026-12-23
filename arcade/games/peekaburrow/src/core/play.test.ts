// The hills and the friends, measured with simulated children.

import assert from "node:assert/strict"
import { test } from "node:test"

import { errandText, firstErrands, nextErrand, progress } from "./errands.ts"
import { EASED_BY, eased, FRIENDS, matchSetup, type YardId } from "./friends.ts"
import { allowance, daisiesFor, dailyHill, dealt, gentler, HILLS, LANTERNS, MOON_HILLS, petalsLeft, walkSetup, WORLDS } from "./hills.ts"
import { Game } from "./game.ts"
import { best, value } from "./mind.ts"
import { CHILDREN, type Child, playAlone, playMatch } from "./players.ts"

const wins = (who: Child, friend: number, yard: YardId, n = 120) => {
  const f = FRIENDS[friend] as (typeof FRIENDS)[number]
  let won = 0
  for (let i = 0; i < n; i++) if (playMatch(matchSetup(f, yard, i * 31 + 7), CHILDREN[who], f.traits, i).winner === 0) won += 1
  return won / n
}

test("every hill, by day and by moonlight, is finished by a young child, and never slipped on by a perfect memory", () => {
  for (const h of [...HILLS, ...MOON_HILLS]) {
    assert.ok(h.setup.cells <= 36)
    assert.equal(playAlone(h.setup, CHILDREN.young, 3).over, "done", h.name)
    const p = playAlone(h.setup, CHILDREN.perfect, 3)
    assert.equal(p.slips, 0, h.name)
    assert.equal(daisiesFor(h.setup, p.slips), 3)
    const a = allowance(h.setup)
    assert.ok(a.three >= 1 && a.two > a.three)
  }
})

test("no hill is a wall to a young child: at most twice the turns of the longest near it, and threes come in gently", () => {
  const turns = (index: number, moon: boolean) => {
    const h = (moon ? MOON_HILLS : HILLS)[index] as (typeof HILLS)[number]
    return Array.from({ length: 41 }, (_, i) => playAlone(dealt(h.setup, i * 91 + 7), CHILDREN.young, i).turns).sort((a, b) => a - b)
  }
  HILLS.forEach((h, i) => {
    const t = turns(i, false)
    const before = i < 8 ? 40 : Math.max(...HILLS.slice(i - 8, i).map((_, k) => turns(i - 8 + k, false)[20] as number))
    assert.ok((t[20] as number) <= 80 && (t[20] as number) <= before * 2, `${h.name}: ${t[20]} turns, ${before} before it`)
    assert.ok((t[39] as number) <= 100, `${h.name}: ${t[39]} at worst`)
    if (h.setup.group === 3) assert.ok((t[20] as number) <= 30, `${h.name}: ${t[20]}`)
  })
})

test("moonlight is harder: a middling child earns fewer daisies there in every world", () => {
  const world = (list: typeof HILLS, w: number) => {
    let n = 0
    for (const h of list.slice(w * 8, w * 8 + 8)) for (let i = 0; i < 40; i++) n += daisiesFor(h.setup, playAlone(dealt(h.setup, i * 91 + h.index), CHILDREN.middle, i).slips)
    return n / 320
  }
  for (let w = 0; w < WORLDS.length; w++) assert.ok(world(MOON_HILLS, w) < world(HILLS, w) - 0.08, `${WORLDS[w]?.name}: ${world(HILLS, w)} by day, ${world(MOON_HILLS, w)} by moonlight`)
})

test("a slip always costs a petal while the last daisy has any, and the daisies counted are those with petals", () => {
  for (const h of [...HILLS, ...MOON_HILLS])
    for (let slips = 0; slips < 12; slips++) {
      const left = petalsLeft(h.setup, slips)
      assert.equal(left.filter((n) => n > 0).length, daisiesFor(h.setup, slips), `${h.name}, ${slips}`)
      if (left[2] > 0) assert.ok(petalsLeft(h.setup, slips + 1)[2] < left[2])
    }
})

test("daisies tell memories apart: more for a better one", () => {
  const mean = (who: Child) => {
    let n = 0
    for (const h of HILLS) for (let i = 0; i < 4; i++) n += daisiesFor(h.setup, playAlone(dealt(h.setup, i * 91 + h.index), CHILDREN[who], i).slips)
    return n / (HILLS.length * 4)
  }
  const [young, middle, keen] = [mean("young"), mean("middle"), mean("keen")]
  assert.ok(young < 1.7 && young > 1, `young ${young}`)
  assert.ok(middle > 2.3 && middle < 2.95, `middle ${middle}`)
  assert.ok(keen > middle, `keen ${keen}`)
})

test("a walk goes further the better the memory, and always ends for the young", () => {
  const walk = (who: Child, seed: number) => {
    let lanterns = LANTERNS
    let pairs = 0
    for (let stage = 0; stage < 120; stage++) {
      const g = playAlone(walkSetup(seed, stage, lanterns), CHILDREN[who], seed + stage)
      pairs += g.found
      if (g.over === "dark") break
      lanterns = Math.min(LANTERNS, (g.lanterns as number) + (g.slips === 0 ? 1 : 0))
    }
    return pairs
  }
  const median = (who: Child) => Array.from({ length: 31 }, (_, i) => walk(who, i + 1)).sort((a, b) => a - b)[15] as number
  assert.ok(median("young") < median("middle"))
  assert.ok(median("middle") * 2 < median("keen"))
})

test("the first friend loses often, even to a young child; the last is hard for a perfect memory", () => {
  assert.ok(wins("young", 0, "small") > 0.6)
  assert.ok(wins("middle", 0, "small") > 0.9)
  assert.ok(wins("middle", 6, "middle") < 0.3)
  assert.ok(wins("perfect", 6, "large", 200) < 0.5, "knowing when to keep a door secret beats remembering alone")
})

test("each friend is harder than the last but one", () => {
  const rate = FRIENDS.map((_, i) => (wins("middle", i, "middle") + wins("keen", i, "middle")) / 2)
  for (let i = 2; i < rate.length; i++) assert.ok((rate[i] as number) < (rate[i - 2] as number) + 0.02, `${FRIENDS[i]?.name}: ${rate.join(" ")}`)
})

test("the odds: with everything known the rest is taken; six left and one known is the rare case of one new door", () => {
  assert.equal(value(4, 4), 4)
  assert.equal(best(6, 1), 1)
  assert.equal(best(8, 0), 2)
})

test("today's hill is the same for everyone on a date, differs between days, and is always sound", () => {
  assert.deepEqual(dailyHill("2027-03-09"), dailyHill("2027-03-09"))
  const seeds = new Set<number>()
  for (let i = 0; i < 400; i++) {
    const date = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)
    const d = dailyHill(date)
    seeds.add(d.setup.seed)
    assert.equal(playAlone(d.setup, CHILDREN.middle, i).over, "done")
  }
  assert.equal(seeds.size, 400)
  assert.equal(dailyHill("2027-03-09").name, "Triplet Tuesday")
})

test("errands: never two of a kind, never of what is shut, met once, and longer as they go", () => {
  let list = firstErrands()
  const shut = { friends: false, walk: false }
  for (let done = 0; done < 80; done++) {
    const open = done > 10 ? { friends: true, walk: true } : shut
    const slot = done % 3
    const e = nextErrand(done, list.filter((_, i) => i !== slot), open)
    if (done <= 10) assert.ok(e.k !== "friend" && e.k !== "walk")
    list = list.map((x, i) => (i === slot ? e : x))
    assert.equal(new Set(list.map((x) => x.k)).size, 3)
    assert.ok(errandText(e).length <= 26, errandText(e))
  }
  const run = firstErrands()
  assert.deepEqual(progress(run, { pairs: 5 }), [])
  assert.deepEqual(progress(run, { pairs: 1, streak: 2 }), [0, 1])
  assert.deepEqual(progress(run, { pairs: 9, streak: 4 }), [], "met once")
})

test("a child who keeps losing to a friend wins before long; one who has just won meets the friend as ever", () => {
  for (const f of FRIENDS) {
    assert.equal(eased(f, 0), f.traits)
    assert.equal(eased(f, 4), FRIENDS[0]?.traits, "like Dabble after four")
    let most = 0
    let total = 0
    for (let child = 0; child < 60; child++) {
      let run = 0
      while (playMatch(matchSetup(f, "small", child * 101 + run * 7), CHILDREN.young, eased(f, run), child + run).winner !== 0) {
        run += 1
        assert.ok(run < 25, f.name)
      }
      most = Math.max(most, run)
      total += run
    }
    assert.ok(total / 60 < 4.5 && most < 16, `${f.name}: ${total / 60} lost on average, ${most} at most`)
  }
})

test("golden daisies are for a good memory: out of reach of none, and never given away", () => {
  const share = (who: Child, hills: typeof HILLS) => {
    let n = 0
    for (const h of hills) for (let i = 0; i < 20; i++) if (playAlone(dealt(h.setup, i * 91 + h.index), CHILDREN[who], i).slips === 0) n += 1
    return n / (hills.length * 20)
  }
  const [middle, keen] = [share("middle", HILLS), share("keen", HILLS)]
  assert.ok(middle > 0.15 && middle < 0.5, `middle ${middle}`)
  assert.ok(keen > 0.55 && keen < 0.85, `keen ${keen}`)
  assert.ok(share("keen", MOON_HILLS.slice(40, 48)) < 0.6)
})

test("a hill named for a thing has that thing on it", () => {
  for (const h of [...HILLS, ...MOON_HILLS]) {
    if (h.setup.star === undefined) continue
    for (let seed = 1; seed < 12; seed++) assert.ok(new Game(dealt(h.setup, seed)).pics.some((p) => p.i === h.setup.star), h.name)
  }
})

test("for a young child who finds hills long, every hill fits a sitting", () => {
  for (const h of [...HILLS, ...MOON_HILLS]) {
    const turns = Array.from({ length: 41 }, (_, i) => playAlone(dealt(gentler(h.setup), i * 91 + 7), CHILDREN.young, i).turns).sort((a, b) => a - b)[20] as number
    assert.ok(turns <= 50, `${h.name}: ${turns} turns`)
  }
})

test("the match after a win is one a young child may win too", () => {
  for (const f of FRIENDS.slice(3)) {
    let after = 0
    let won = 0
    for (let child = 0; child < 40; child++) {
      let run = 0
      let last = false
      for (let m = 0; m < 60; m++) {
        const { winner } = playMatch(matchSetup(f, "small", child * 977 + m * 13), CHILDREN.young, eased(f, run), child * 60 + m)
        if (last) {
          after += 1
          if (winner === 0) won += 1
        }
        last = winner === 0
        if (winner === 0) run = Math.max(0, Math.min(run, EASED_BY) - 1)
        else if (winner === 1) run += 1
      }
    }
    assert.ok(won / after > 0.22, `${f.name}: ${won / after} of the matches after a win`)
  }
})
