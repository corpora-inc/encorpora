import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { fakeArcade, type FakeOptions, twoVisits } from "../../../../parts/seam/fake.ts"
import { saveFaults } from "../../../../parts/save/index.ts"
import { missingTokens } from "../../../../parts/shell/tokens.ts"
import { Child, CHILDREN, playRun } from "../core/child.ts"
import { GARDENS } from "../core/gardens.ts"
import { Run } from "../core/run.ts"
import { fullSave } from "../full.ts"
import { gardenOpen, nextGarden, SAVE, wishList } from "../save.ts"
import { WARDROBE } from "../wardrobe.ts"
import { POT_EVERY, Seam } from "./seam.ts"

async function ready(options: FakeOptions = {}) {
  const fake = fakeArcade({ skus: WARDROBE.skus, ...options })
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  const play = (seed: number, who: keyof typeof CHILDREN = "middling") => {
    seam.beginRound()
    seam.begin()
    return seam.finish(playRun(seam.specFor(nextGarden(seam.save), seed), new Child(CHILDREN[who], seed)))
  }
  return { ...fake, seam, play }
}

test("everything a child has is there on the next visit", async () => {
  const full = fullSave()
  assert.deepEqual(saveFaults(SAVE, full), [])
  assert.deepEqual(await twoVisits(full, (arcade) => new Seam(arcade)), full)
})

test("a run is kept, reported and ended with how long it grew", async () => {
  const { seam, of, play } = await ready()
  const done = play(1)
  assert.equal(seam.save.runs, 1)
  assert.equal(seam.save.best[0], done.long)
  assert.equal(seam.save.eaten, done.eaten)
  assert.deepEqual(of("round.end").map((c) => c.input), [done.long])
  assert.deepEqual(of("report")[0]?.input, { name: "round-over", garden: "broth", length: done.long, wishes: done.met.length, peppers: 0 })
})

test("kept at each lantern and again at the end, a dumpling is counted once", async () => {
  const { seam } = await ready()
  seam.beginRound()
  seam.begin()
  const run = new Run({ ...seam.specFor(0, 5), wishes: [0, 1] })
  const child = new Child(CHILDREN.careful, 5)
  while (!run.over) {
    const d = child.press(run)
    if (d !== null) run.turn(d)
    if (run.step().length > 0) seam.bank(run)
    assert.equal(seam.save.eaten, run.eaten)
  }
  seam.finish(run)
  assert.equal(seam.save.eaten, run.eaten)
  assert.equal(seam.save.knots.reduce((a, b) => a + b, 0), run.met.length)
  assert.ok(run.met.length > 0)
})

test("a longest is said only when it is one, though the run was kept on the way", async () => {
  const { seam } = await ready()
  const run = (who: keyof typeof CHILDREN, seed: number) => {
    seam.beginRound()
    seam.begin()
    const r = playRun(seam.specFor(0, seed), new Child(CHILDREN[who], seed))
    seam.markBest(r)
    seam.bank(r)
    return seam.finish(r)
  }
  assert.equal(run("careless", 1).best, false, "a first run has nothing to be longer than")
  assert.equal(run("careful", 2).best, true)
  assert.equal(run("careless", 3).best, false)
})

test("Play goes to a garden never seen first, and then round all that are open", async () => {
  const { play } = await ready()
  const been: number[] = []
  for (let i = 0; i < 300; i++) been.push(play(i + 1, "careless").garden)
  for (const [i, g] of GARDENS.entries()) assert.equal(been.indexOf(i), g.opens, g.name)
  assert.ok(been.every((g, i) => i === 0 || i === 1 || g !== been[i - 1]), "no garden twice running once there are two")
  assert.equal(new Set(been.slice(-GARDENS.length)).size, GARDENS.length)
})

test("never pressing does not open the gardens; steering without care does, on time", async () => {
  const { seam } = await ready()
  for (let i = 0; i < 60; i++) {
    seam.beginRound()
    seam.begin()
    seam.finish(playRun(seam.specFor(nextGarden(seam.save), i + 1), null))
  }
  const open = GARDENS.filter((_, i) => gardenOpen(seam.save, i)).length
  assert.ok(open >= 2 && open <= 4, `${open} open to a child who never pressed in twenty visits`)
})

test("a guest not met wishes first, and those not met take turns", () => {
  const s = { ...SAVE.empty(), runs: 1 }
  assert.deepEqual(wishList(s), [0])
  s.knots[0] = 3
  s.runs = 3
  assert.deepEqual(wishList(s), [1, 0])
  const first = new Set<number>()
  for (s.runs = 20; s.runs < 24; s.runs++) first.add(wishList(s)[0] as number)
  assert.deepEqual([...first].sort(), [1, 2, 3, 4])
  assert.deepEqual(wishList(SAVE.empty()), [0], "one comes in the first run")
})

test("a child who bumps and bumps meets a slower wyrm, still slower the next day; a careful one a quicker", async () => {
  const { seam, play } = await ready()
  for (let i = 0; i < 12; i++) play(i, "careful")
  const quick = seam.save.pace
  assert.ok(quick >= 2, `${quick}`)
  for (let i = 0; i < 20; i++) play(i, "careless")
  const slow = seam.save.pace
  assert.ok(slow < quick)
  const next = await twoVisits(seam.save, (arcade) => new Seam(arcade))
  assert.equal(next.pace, slow)
})

test("a middling child too meets a quicker wyrm in time, and grows no shorter for it", async () => {
  const { seam, play } = await ready()
  let [quick, slow, paces] = [0, 0, 0]
  for (let i = 0; i < 100; i++) {
    // The same run at the first pace of all.
    if (i >= 60) {
      paces += seam.save.pace
      slow += playRun({ ...seam.specFor(nextGarden(seam.save), i), pace: 0 }, new Child(CHILDREN.middling, i)).longest
    }
    const { long } = play(i)
    if (i >= 60) quick += long
  }
  assert.ok(paces / 40 >= 0.5, `pace ${paces / 40}`)
  assert.ok(quick >= slow * 0.95, `${quick / 40} long, and ${slow / 40} at the first pace`)
})

test("a pot comes every few runs, and a right answer gives the next look", async () => {
  const { seam, play } = await ready()
  for (let i = 1; i <= POT_EVERY; i++) play(i)
  assert.equal(seam.onOffer, true)
  assert.ok((await seam.openPot())?.given)
  assert.equal(seam.onOffer, false)
})

test("with points and problems off the game is whole", async () => {
  const { seam, of, play } = await ready({ wallet: false, problems: false })
  for (let i = 1; i <= 12; i++) play(i)
  assert.equal(of("problem.ask").length, 0)
  assert.ok(seam.rack.shop("noodle").some((e) => e.item.earn && e.have), "a look earned by play")
})

test("what opens waits on the list until a card has shown it", async () => {
  const { seam, play } = await ready()
  play(1)
  play(2)
  assert.ok(seam.save.news.includes("garden:stones"))
  const all = seam.save.news.length
  assert.equal(seam.takeNews(1).length, 1)
  assert.equal(seam.save.news.length, all - 1)
})

test("game.json sells exactly what the wardrobe does, and the theme is whole", () => {
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  assert.deepEqual(Object.keys((JSON.parse(read("game.json")) as { skus: object }).skus).sort(), [...WARDROBE.skus].sort())
  assert.deepEqual(missingTokens(read("src/style.css")), [])
})
