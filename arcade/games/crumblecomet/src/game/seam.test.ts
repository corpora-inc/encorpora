import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { PICTURES } from "../core/bakes.ts"
import { CHILDREN, Follower } from "../core/players.ts"
import { HZ } from "../core/round.ts"
import { fullSave } from "../full.ts"
import { isSecret, nextWall, SAVE, type SaveData, titleWall, wallOf } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { type Cleared, OVEN_EVERY, Seam } from "./seam.ts"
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
    // A hand was on it.
    round.steer(60)
    // With all that she wished for.
    round.gold = round.basket
    return seam.clear(wall, round)
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  // A new field in the save goes into `fullSave` too, away from its default: the test says so if it is forgotten.
  const full = fullSave()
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

test("what is said comes in a dozen forms and more, names no amount, and a tin never hears that nothing is left", () => {
  const base = { wall: nextWall(SAVE.empty(), 1), buns: 1, crumbs: 40, first: true, fell: 1, twins: 0, chain: 2, missed: 2, bites: 1, gold: 0, basket: 4, safe: true, full: false, tin: false } as const
  for (const c of [{ ...base, fell: 0 }, base, { ...base, twins: 1 }, { ...base, tin: true }, { ...base, tin: true, fell: 5 }]) assert.ok(linesFor(c).length >= 12)
  assert.ok(COLD.length >= 12)
  for (const l of [...LINES.map((l) => l.text), ...COLD]) {
    assert.doesNotMatch(l, /\d|minute|second|point|hurry|quick/i)
    assert.ok(l.length <= 28, l)
  }
  assert.equal(new Set(LINES.map((l) => l.text)).size, LINES.length)
})

test("every line is true of the wall it is said of: real walls, by three children, and what happened written down apart", async () => {
  const { seam } = await ready()
  const said = new Set<string>()
  for (const child of Object.values(CHILDREN)) for (const [i, pic] of PICTURES.entries()) for (const seed of [1, 2]) {
    const wall = wallOf(pic.id, seed * 31 + i) as NonNullable<ReturnType<typeof wallOf>>
    const round = seam.round(wall)
    const hand = new Follower(child, i * 7 + seed)
    const was = { fell: 0, missed: 0, caught: 0, gold: 0, run: 0, best: 0 }
    let falling = new Set<object>()
    let won: Cleared | null = null
    while (!round.over && round.time < 300) {
      hand.update(round, 2 / HZ)
      for (let k = 0; k < 2 && !round.over; k++) {
        const bites = round.bites
        round.step()
        const now = new Set<object>([...round.loose, ...round.drops])
        const landed = [...falling].filter((o) => !now.has(o)).length
        falling = now
        let caught = round.bites - bites
        for (const e of round.told.splice(0)) {
          if (e.t === "caught") caught += 1
          if (e.t === "bite" && e.gold) was.gold += 1
          if (e.t === "fell") was.fell += 1
          if (e.t === "cloud") was.run = 0
          if (e.t === "break") was.best = Math.max(was.best, ++was.run)
          if (e.t === "won") won = seam.clear(wall, round)
        }
        was.caught += caught
        was.missed += landed - caught
      }
    }
    if (!won || round.over !== "clear") continue
    const tin = pic.rows.some((r) => r.includes("T"))
    for (const l of linesFor(seam.landed(won, round))) {
      said.add(l)
      if (/never|all the way|under it every|stayed up|always|safe on|hat magic|steady|soft landings|no bird/i.test(l)) assert.equal(was.fell, 0, `${l} (${pic.id})`)
      if (/every catch|nothing got past|not a piece/i.test(l)) assert.ok(was.missed === 0 && was.caught >= 3, `${l} (${pic.id}): ${was.missed} missed`)
      if (/full of gold|asked for|delighted|catcher|brim/i.test(l)) assert.ok(was.gold >= round.basket, `${l} (${pic.id})`)
      if (/rally|on and on|storm|round and round/i.test(l)) assert.ok(was.best >= 7, `${l} (${pic.id})`)
      if (/clean|clear sky|nothing left|all gone|all crumbled|eaten up|down to crumbs/i.test(l)) assert.ok(!tin, `${l} (${pic.id})`)
      if (/tin|dough!|dough kept|hidden|what was in there|in there all along|shiny|cutter|now you can see/i.test(l) && !/steady/i.test(l)) assert.ok(tin, `${l} (${pic.id})`)
      if (/kept at it|back up|stayed with/i.test(l)) assert.ok(was.fell >= 4, `${l} (${pic.id})`)
    }
  }
  assert.ok(said.size > LINES.length - 4, `${said.size} of ${LINES.length} lines were tried`)
})

test("the title plays the wall that Play leads to, inside the sky, and tells no secret", async () => {
  const { seam } = await ready()
  const saves: SaveData[] = PICTURES.map((_, i) => ({ ...SAVE.empty(), pics: PICTURES.map((q, k) => (k < i || (q.from !== null && k < i) ? 3 : 0)), walls: 700, since: 9 }))
  saves.push(SAVE.empty(), { ...SAVE.empty(), walls: 2, pics: PICTURES.map((_, i) => (i < 2 ? 3 : 0)) }, { ...SAVE.empty(), pics: PICTURES.map(() => 3), walls: 701 })
  let secrets = 0
  for (const s of saves) {
    Object.assign(seam.save, s)
    const next = nextWall(s, 5)
    const wall = titleWall(s, 5)
    if (isSecret(s, next)) {
      secrets += 1
      assert.ok(!wall.rows.some((r) => r.includes("T")))
    } else assert.equal(wall.id, next.id)
    const round = seam.glance(wall)
    for (let i = 0; i < HZ * 20 && !round.over; i++) {
      round.step()
      for (const b of round.blocks) if (b.alive && b.vx === 0) assert.ok(b.x >= 0 && b.x + b.w <= 100, `${wall.id}: ${b.x}`)
    }
  }
  assert.ok(secrets > 5)
})

test("a cutter with a shape in its dough comes in the first visit, as gentle as the first sky", async () => {
  const { seam, play } = await ready()
  const came: string[] = []
  for (let i = 0; i < 12; i++) came.push(play().wall.id)
  assert.deepEqual(came.filter((id) => id.startsWith("tin")), ["tin-man", "tin-sock"])
  assert.equal(came.indexOf("tin-man"), 2)
  const sky = seam.sky(wallOf("tin-man", 1) as NonNullable<ReturnType<typeof wallOf>>)
  assert.deepEqual([sky.spare, sky.half], [null, 13])
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
