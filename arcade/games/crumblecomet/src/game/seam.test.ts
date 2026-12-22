import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { PICTURES } from "../core/bakes.ts"
import { CHILDREN, Follower } from "../core/players.ts"
import { nextWall, SAVE, type SaveData } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { OVEN_EVERY, Seam } from "./seam.ts"
import { COLD, LINES, linesFor } from "./words.ts"

async function ready(options: FakeOptions = {}, save?: SaveData) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  if (save) fake.answers.load.push({ ok: true, save: { data: JSON.parse(JSON.stringify(save)), revision: 1 } })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const play = (fell = 0) => {
    const wall = seam.next(9)
    const round = seam.round(wall)
    seam.beginRound()
    round.fell = fell
    return seam.clear(wall, round)
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes here too, away from its default: the test says so if it is forgotten.
  const full: SaveData = { ...SAVE.empty(), pics: SAVE.empty().pics.map((_, i) => i % 4), walls: 31, buns: 70, caught: 12, since: 1, ease: 2, rests: 2, treats: 1, left: [{ id: "wild-3", seed: 77, hits: "10321", drops: 2, crumbs: 14, treat: 1 }, { id: "boat", seed: 4, hits: "1110", drops: 0, crumbs: 6, treat: 0 }], fresh: ["sky:frost"], seen: 1, own: ["cloud-loaf"], gifts: ["bird:owl"], cloud: "loaf", comet: "cherry", bird: "owl" }
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a wall is kept, reported and ended with its crumbs; buns are never taken back", async () => {
  const { seam, of, play } = await ready()
  assert.equal(play(0).buns, 3)
  assert.equal(seam.save.pics[0], 3)
  assert.deepEqual(of("report")[0]?.input, { name: "round-over", sky: 1, buns: 3 })
  assert.equal(of("round.begin").length, of("round.end").length)
  const wall = { ...seam.next(1), id: "heart", picture: 0 }
  const round = seam.round(wall)
  round.fell = 9
  seam.clear(wall, round)
  assert.equal(seam.save.pics[0], 3)
})

test("a hard time is met with a gentler comet, there tomorrow too, and one good wall takes back one step", async () => {
  const { seam, play, stored } = await ready()
  play(6)
  play(6)
  assert.equal(seam.save.ease, 2)
  await seam.settled()
  const next = await ready({}, stored<SaveData>())
  const round = next.seam.round(next.seam.next(3))
  const plain = (await ready()).seam
  const usual = plain.round(plain.next(3))
  assert.ok(round.half > usual.half && round.speed < usual.speed)
  next.play(0)
  assert.equal(next.seam.save.ease, 1)
})

test("the oven opens every few walls, over visits; a right answer gives the next look, and with every look had, a treat that is used", async () => {
  const { seam, play, stored } = await ready()
  for (let i = 1; i < OVEN_EVERY; i++) play()
  assert.equal(seam.onOffer, false)
  await seam.settled()
  const next = await ready({}, stored<SaveData>())
  next.play()
  assert.equal(next.seam.onOffer, true)
  assert.notEqual((await next.seam.openOven())?.given, null)
  assert.equal(next.seam.onOffer, false)
  const all = await ready({}, { ...SAVE.empty(), rests: 5, gifts: WARDROBE.items.filter((i) => i.earn).map((i) => `${i.shelf}:${i.id}`) })
  all.play()
  assert.equal((await all.seam.openOven())?.given, "treat")
  const treated = all.seam.round(all.seam.next(2))
  assert.ok(treated.for.wide > 0 && treated.comets.length === 2)
  // Looked in on and left: it is not spent.
  all.seam.keep(all.seam.next(2), treated)
  assert.equal(all.seam.save.treats, 1)
  // Put down after some play: the wall has it, and starts with it again.
  const wall = all.seam.next(2)
  const begun = all.seam.round(wall)
  begun.crumbs = 5
  all.seam.keep(wall, begun)
  assert.equal(all.seam.save.treats, 0)
  await all.seam.settled()
  const later = await ready({}, all.stored<SaveData>())
  const back = later.seam.round(later.seam.next(9))
  assert.ok(back.for.wide > 0 && back.comets.length === 2)
  // Baked again from whole: the treat comes back to the shelf.
  later.seam.again(later.seam.next(9))
  assert.equal(later.seam.save.treats, 1)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 1; i <= 9; i++) play()
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("bird").some((e) => e.item.earn && e.have), "a bird earned by play")
})

test("Play goes back to the wall put down last, and then through every picture", async () => {
  const { seam } = await ready()
  const wall = seam.next(41)
  const round = seam.round(wall)
  const hand = new Follower(CHILDREN.careless, 3)
  for (let i = 0; i < 2400; i++) {
    hand.update(round, 1 / 60)
    round.step()
  }
  seam.keep(wall, round)
  assert.equal(seam.next(99).seed, 41)
  assert.equal(seam.round(seam.next(99)).hits, round.hits)
  const s = SAVE.empty()
  const order: string[] = []
  for (let i = 0; i < 700; i++) {
    const next = nextWall(s, i)
    order.push(next.id)
    if (next.picture === null) s.since += 1
    else {
      s.pics[next.picture] = 3
      s.since = 0
    }
    s.walls += 1
  }
  assert.ok(PICTURES.every((p) => order.includes(p.id)))
})

test("after the last picture, the ones short of a bun come round in turn", () => {
  const s = { ...SAVE.empty(), pics: PICTURES.map((_, i) => (i < 5 ? 2 : 3)), walls: 700, since: 3 }
  const came = [0, 4, 8, 12, 16].map((n) => nextWall({ ...s, walls: 700 + n }, 1).id)
  assert.equal(new Set(came).size, 5, came.join())
})

test("what is said is true, comes in a dozen forms, and names no amount", () => {
  const base = { wall: nextWall(SAVE.empty(), 1), buns: 3, crumbs: 40, first: true, twins: 0 } as const
  assert.ok(linesFor({ ...base, fell: 0, chain: 2 }).length >= 12)
  assert.ok(linesFor({ ...base, fell: 1, chain: 2 }).length >= 12)
  assert.ok(COLD.length >= 12)
  for (const c of [{ ...base, fell: 0, twins: 1, chain: 9 }, { ...base, fell: 1, chain: 9 }, { ...base, fell: 6, chain: 9 }]) for (const l of linesFor(c)) assert.doesNotMatch(l, /never|not one|every catch|held it/i, l)
  for (const l of [...LINES.map((l) => l.text), ...COLD]) {
    assert.doesNotMatch(l, /\d|minute|second|point|hurry|quick/i)
    assert.ok(l.length <= 28, l)
  }
  assert.equal(new Set(LINES.map((l) => l.text)).size, LINES.length)
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
