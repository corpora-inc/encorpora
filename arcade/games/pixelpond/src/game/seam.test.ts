import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { parseManifest } from "../../../../kit/src/manifest.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { contrast } from "../../../../parts/grid/index.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { CHILDREN, playOut } from "../core/players.ts"
import { pondAt, PONDS } from "../core/ponds.ts"
import { clueOf, linesOf } from "../core/logic.ts"
import { PICTURES } from "../core/pictures.ts"
import { nextId, playId, SAVE, type SaveData, TOUR } from "../save.ts"
import { fullSave } from "../full.ts"
import { WARDROBE } from "../wardrobe.ts"
import { PAD_EDGE, PALETTE } from "./art.ts"
import { GATHERINGS } from "./gather.ts"
import { BASKET_EVERY, Seam } from "./seam.ts"
import { asideOf, clueAt, layTable, loupeAt, numberAt } from "./table.ts"
import { BACK, CLEAN, FOUND, LIT, NEW, said, UNAIDED, WOKEN } from "./words.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const play = (id = playId(seam.save), slips = 0) => {
    seam.beginRound()
    const round = seam.round(id)
    for (let i = 0; i < round.cells.length && round.slips < slips; i++) if (!round.answer[i]) round.plant(i)
    round.answer.forEach((on, i) => {
      if (!on) return
      round.plant(i)
      round.strokeWell()
    })
    return seam.finish(round)
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes into fullSave too, away from its default: the test says so if it is forgotten.
  const full = fullSave()
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a pond is kept, reported and ended, and is not left open", async () => {
  const { seam, of, play } = await ready()
  const won = play("frog")
  assert.deepEqual(won, { glow: 3, first: true })
  assert.equal(seam.save.met["frog"], 3)
  assert.deepEqual(of("report")[0]?.input, { name: "round-over", size: 5, glow: 3, stranger: 0, colors: 1 })
  assert.equal(of("round.begin").length, of("round.end").length)
  assert.equal(play("frog", 9).glow, 1)
  assert.equal(seam.save.met["frog"], 3, "the best is kept")
})

test("a pond put down is there to go on with, and Play goes there first", async () => {
  const { seam, stored } = await ready()
  const round = seam.round("koi")
  seam.keep(round)
  assert.equal(seam.save.open.length, 0, "one not touched is not in the way")
  seam.save.ease = 2
  seam.keep(seam.round("grebe"))
  assert.equal(seam.save.open.length, 0, "nor one that began gently and was only looked at")
  round.pebble(0)
  seam.keep(round)
  await seam.settled()
  assert.equal(stored<SaveData>()?.open[0]?.id, "koi")
  assert.equal(playId(seam.save), "koi")
  assert.deepEqual(seam.round("koi").cells, round.cells)
})

test("a hard pond makes the next begin gently, and a good one takes back one step", async () => {
  const { seam, play } = await ready()
  play("frog", 9)
  play("crab", 9)
  assert.equal(seam.save.ease, 2)
  assert.ok(seam.round("jelly").share > 0.1)
  assert.equal(seam.round("jelly").slips, 0)
  play("moth")
  assert.equal(seam.save.ease, 1)
})

test("someone else: the pond waits, Play leaves it alone, and choosing it brings it back as it was", async () => {
  const { seam, play } = await ready()
  play("spark")
  play("shell")
  const id = playId(seam.save)
  const round = seam.round(id)
  round.pebble(0)
  seam.putAside(round)
  assert.notEqual(playId(seam.save), id)
  play()
  assert.notEqual(playId(seam.save), id)
  const back = seam.round(id)
  assert.deepEqual(back.cells, round.cells)
  back.pebble(1)
  seam.keep(back)
  assert.equal(playId(seam.save), id)
})

test("swiping the large ponds with no look seldom makes the next one easier; a careless child's hard pond does", async () => {
  const { seam } = await ready()
  let eased = 0
  const large = PICTURES.filter((p) => p.rows.length > 5)
  for (const { id } of large) {
    seam.save.ease = 0
    const round = seam.round(id)
    playOut(round, CHILDREN.swiper, new Rng(1))
    seam.finish(round)
    eased += seam.save.ease
  }
  assert.ok(eased < large.length / 4, `${eased} of ${large.length}`)
  let [hard, helped] = [0, 0]
  for (let k = 0; k < 200; k++) {
    seam.save.ease = 0
    const round = seam.round(large[k % large.length]?.id as string)
    playOut(round, CHILDREN.careless, new Rng(k))
    seam.finish(round)
    if (!round.hard) continue
    hard += 1
    helped += seam.save.ease
  }
  assert.ok(hard > 5 && helped > hard * 0.7, `${helped} of ${hard}`)
})

test("the same creature again is not a new friend: it opens nothing", async () => {
  const { seam, play } = await ready()
  for (let i = 0; i < 30; i++) play("spark")
  assert.deepEqual(seam.save.news, ["pad:heart", "pad:lotus"])
})

test("the tour goes to every creature once, then to strangers for ever", async () => {
  const { seam, play } = await ready()
  const went = new Set<string>()
  for (let i = 0; i < TOUR.length + 20; i++) {
    const id = playId(seam.save)
    assert.ok(!went.has(id), id)
    went.add(id)
    play()
  }
  assert.match(nextId(seam.save), /^[vusrq]\d/)
})

test("what opens is told, once, and never lost for want of room", async () => {
  const { seam, play } = await ready()
  const told: string[] = []
  for (let i = 0; i < 380; i++) {
    play()
    if (i % 3 === 0) told.push(...seam.tellNews(2))
  }
  while (seam.save.news.length > 0) told.push(...seam.tellNews(2))
  assert.equal(new Set(told).size, told.length)
  assert.equal(told.length, PONDS.length - 1 + WARDROBE.items.length - 1 + GATHERINGS.length)
})

test("a basket comes every few ponds; a right answer gives the next pad, and a koi once all are had", async () => {
  const { seam, play, answers } = await ready()
  for (let i = 0; i < BASKET_EVERY; i++) play()
  assert.equal(seam.onOffer, true)
  assert.equal((await seam.openBasket())?.given?.look?.id, "heart")
  assert.equal(seam.onOffer, false)
  seam.save.gifts = WARDROBE.items.map((i) => `pad:${i.id}`)
  for (let i = 0; i < BASKET_EVERY; i++) play()
  assert.equal((await seam.openBasket())?.given?.look, null)
  assert.equal(seam.save.koi, 1)
  for (let i = 0; i < BASKET_EVERY; i++) play()
  answers.ask.push({ outcome: "incorrect", secondsAdded: 0 })
  assert.equal((await seam.openBasket())?.given, null)
  assert.equal(seam.save.koi, 1)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 0; i < 14; i++) play()
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("pad").some((e) => e.item.earn && e.have), "a pad earned by play")
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  const manifest = parseManifest(JSON.parse(read("game.json")))
  assert.ok(manifest.ok, JSON.stringify(manifest))
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})

test("the numbers can be read in every pond, and a pad stands out from its bed", () => {
  for (const p of PONDS) {
    const c = PALETTE[p.id]
    for (const water of [c.far, c.near]) {
      assert.ok(contrast(c.ink, water) >= 4.5, `${p.id}: ink ${contrast(c.ink, water).toFixed(1)}`)
      assert.ok(contrast(c.light, water) >= 4.5, `${p.id}: light ${contrast(c.light, water).toFixed(1)}`)
    }
    // Some part of every pad, its rim or its leaf, stands out from every bed.
    for (const [id, edge] of Object.entries(PAD_EDGE)) assert.ok(contrast(edge, c.bed) >= 2.4, `${id} in ${p.id}: ${contrast(edge, c.bed).toFixed(1)}`)
  }
  assert.equal(pondAt(0).id, "reed")
  assert.equal(pondAt(6).id, "plum")
})

test("on a small phone a small pond's squares fit a finger, and every number has its room", async () => {
  const { seam } = await ready()
  const phone = { x: 4, y: 68, w: 312, h: 414 }
  const side = { x: 155, y: 9, w: 402, h: 262 }
  for (const stop of [...TOUR, "w9x10"]) {
    if (typeof stop !== "string") continue
    const { clues, n } = seam.round(stop)
    for (const area of [phone, side]) {
      const t = layTable(clues, area)
      const most = Math.max(...clues.rows.map((c) => c.length))
      const deep = Math.max(...clues.cols.map((c) => c.length))
      assert.ok(t.grid.box.x - most * t.across - t.font * 0.2 >= area.x - 1, `${stop}: a row's numbers leave the frame`)
      assert.ok(t.grid.box.y - deep * t.down - t.font * 0.1 >= area.y - 1, `${stop}: a column's numbers leave the frame`)
      assert.ok(t.font >= 12 && t.grid.cw * 0.95 > t.font * 0.9, `${stop}: numbers run together`)
      if (n <= 5 && area === phone) assert.ok(!t.grid.tight, `${stop}: ${t.grid.cw.toFixed(1)} px`)
    }
  }
})

test("the magnifier and the count never cover a number, and a finger on a number is not on a square", async () => {
  const { seam } = await ready()
  const phone = { x: 4, y: 68, w: 312, h: 414 }
  for (const p of PICTURES.filter((x) => x.rows.length > 5)) {
    const { clues, n } = seam.round(p.id)
    const t = layTable(clues, phone)
    const { box, cw } = t.grid
    for (let cell = 0; cell < n * n; cell++) {
      const { x, y } = loupeAt(t, n, cell, 86)
      assert.ok(x - 43 >= box.x - 0.5 && y - 43 >= box.y - 0.5, `${p.id}: square ${cell}`)
      assert.ok(x + 43 <= 320 && y + 43 <= 568, `${p.id}: square ${cell} is off the screen`)
      const [cx, cy] = [box.x + ((cell % n) + 0.5) * cw, box.y + (Math.floor(cell / n) + 0.5) * cw]
      assert.ok(Math.abs(x - cx) >= 43 || Math.abs(y - cy) >= 43 + cw / 2, "it covers its own square")
    }
    const count = asideOf(t, clues, phone)
    assert.ok(count.r >= 14 && (count.y + count.r <= box.y || count.x + count.r <= box.x) && count.y - count.r >= phone.y - 0.5, `${p.id}: ${JSON.stringify(count)}`)
    for (const line of linesOf(n)) {
      const clue = clueOf(clues, line)
      clue.forEach((_, k) => {
        const at = clueAt(t, line, k, clue.length)
        assert.ok(Math.hypot(at.x - count.x, at.y - count.y) > count.r + t.font * 0.3, `${p.id}: the count is on a number`)
      })
    }
    for (let at = 0; at < n; at++) {
      for (const [k, clue] of [["row", clues.rows[at]], ["col", clues.cols[at]]] as const) {
        const last = clueAt(t, { axis: k, at }, (clue ?? []).length - 1, (clue ?? []).length)
        assert.deepEqual(numberAt(t.grid, last.x, last.y), { axis: k, at })
      }
    }
  }
})

test("praise is true, comes in many forms, and names no amount", () => {
  const was = { alone: false, glow: 3, tipped: 0, woken: 0 } as const
  assert.deepEqual(said({ ...was, alone: true }, true), [...CLEAN, ...UNAIDED])
  assert.equal(said({ ...was, alone: true, tipped: 1 }, true), CLEAN, "the game had shown a square")
  assert.equal(said(was, false), LIT)
  assert.equal(said({ ...was, woken: 1 }, false), WOKEN)
  assert.doesNotMatch(CLEAN.join(" "), /yourself|worked it out|alone|nobody helped/i)
  assert.doesNotMatch(WOKEN.join(" "), /never|stayed/i)
  assert.deepEqual(said({ ...was, glow: 1 }, true), [...FOUND, ...NEW])
  assert.deepEqual(said({ ...was, glow: 1 }, false), [...FOUND, ...BACK])
  // What only a first meeting makes true is said of nothing else.
  assert.doesNotMatch([...CLEAN, ...LIT, ...FOUND, ...BACK].join(" "), /new|one more|not met/i)
  assert.ok([CLEAN, FOUND, LIT, WOKEN].every((l) => new Set(l).size >= 12))
  for (const line of [...CLEAN, ...UNAIDED, ...LIT, ...WOKEN, ...FOUND, ...NEW, ...BACK]) assert.doesNotMatch(line, /minute|second|point|\d|hurry|quick|fast/i)
})
