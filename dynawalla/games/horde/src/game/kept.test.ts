// What a child has earned stays earned: the guardian stays until it is sent
// home, the dive is kept as it happens, and a choice is a choice.
import assert from "node:assert/strict"
import { test } from "node:test"
import { E_INDEX, ENEMIES } from "./enemies.ts"
import { freshDeep } from "./deep.ts"
import { freshProgress, type Progress } from "./progress.ts"
import { headless, inside, type Insides } from "./headless.ts"

function guardians(g: Insides): number[] {
  const at: number[] = []
  for (let i = 0; i < g.E.pool.cap; i++) if (g.E.pool.alive[i] === 1 && ENEMIES[g.E.type[i]]!.elite) at.push(i)
  return at
}

test("swim away from a guardian for as long as you like: it comes after you, no healthier", () => {
  const h = headless({ seed: 2 })
  const g = inside(h)
  g.ui.onStart()
  g.build.stats.hp = g.build.stats.maxHp = 1e7
  g.build.weapons.length = 0
  g.shoaled = g.burst = true
  g.guardianComes(1)
  const [i] = guardians(g) as [number]
  g.E.hp[i] = 100
  g.input.stick.x = 1
  g.input.stick.mag = 1
  for (let k = 0; k < 60 * 20; k++) { g.step(1 / 60); g.levels.clear() }
  assert.deepEqual(guardians(g), [i], "the guardian was thrown away")
  assert.equal(g.E.hp[i], 100)
  assert.ok(Math.hypot(g.E.x[i] - g.px, g.E.y[i] - g.py) < (g.halfW + g.halfH) * 1.9)
})

function clearedAndFallen(offers: boolean) {
  const h = headless({ seed: 4, offers })
  const g = inside(h)
  g.ui.onStart()
  g.runT = 90
  g.guardianComes(1)
  g.slay(guardians(g)[0])
  return { h, g, saved: () => h.kept().deep }
}

test("a depth is kept the moment the screen says it is clear, and the dive when the diver falls", () => {
  const { h, g, saved } = clearedAndFallen(true)
  assert.equal(saved()?.cleared[0], 1, "closing now would lose the depth")
  g.kills = 77
  g.invuln = 0
  g.hurt(1e6)
  g.step(1 / 60)
  assert.equal(g.roundOpen, true, "RISE AGAIN is still on offer")
  assert.equal(h.kept().slain, g.kills)
  assert.equal(saved()?.lit["queen"], 1)
  // The news is on the card at once, not behind the problem.
  const extras = h.told.last("showOver")?.[2] as { news: { says: string }[]; revive: boolean }
  assert.equal(extras.revive, true)
  assert.ok(extras.news.some((n) => n.says === "KELP WOOD IS OPEN"))
})

test("kept five times over, a dive is counted once", () => {
  const { h, g } = clearedAndFallen(true)
  g.kills = 60
  g.keepDive(false)
  g.keepDive(false)
  g.invuln = 0
  g.hurt(1e6)
  g.wallT += 1; g.ui.onRestart()
  assert.equal(h.kept().runs, 1)
  assert.equal(h.kept().slain, 60)
  assert.equal(h.kept().deep?.cleared[0], 1)
  assert.equal(h.kept().deep?.lit["queen"], 1)
})

test("a wish is kept when it is granted", () => {
  const h = headless({ seed: 4 })
  const g = inside(h)
  g.ui.onStart()
  g.dive = { ...g.dive, wish: { kind: "gems", key: "", goal: 1, says: "GATHER 1 GEM" }, gems: 1 }
  g.waterStep(1 / 60, 0)
  assert.equal(h.kept().deep?.wishes, 1)
  assert.equal(h.kept().deep?.short[0], 0, "a dive still going is not yet a short one")
})

test("with RISE AGAIN on offer, the map still chooses the next dive", () => {
  const { g } = clearedAndFallen(true)
  g.progress = { ...g.progress, deep: { ...g.progress.deep, cleared: [3, 1, 0, 0, 0, 0] } }
  g.invuln = 0
  g.hurt(1e6)
  g.ui.onChooseWater(1)
  g.wallT += 1; g.ui.onRestart()
  assert.equal(g.dive.stage.water, 1)
})

test("a sun or a revive takes a third of a guardian; the farewell leaves it be, and clears nothing", () => {
  const h = headless({ seed: 2 })
  const g = inside(h)
  g.ui.onStart()
  g.runT = 60
  g.shoaled = g.burst = true
  g.build.weapons.length = 0
  g.director = () => {}
  g.guardianComes(1)
  const [i] = guardians(g) as [number]
  const near = () => { g.E.x[i] = g.px + 120; g.E.y[i] = g.py }
  const run = (n: number) => { for (let k = 0; k < n; k++) { near(); g.step(1 / 60) } }
  const full = g.E.hp[i]
  near()
  g.surge()
  run(60)
  assert.ok(Math.abs(g.E.hp[i] - (full * 2) / 3) < 1, `${g.E.hp[i]} of ${full}`)
  const left = g.E.hp[i]
  g.startFinale()
  run(130)
  assert.equal(g.E.hp[i], left)
  assert.equal(h.kept().deep?.cleared[0], 0, "running out of time cleared the depth")
})

test("the opening ring grants no wish by itself", () => {
  const g = inside(headless({ seed: 6 }))
  g.ui.onStart()
  for (let k = 0; k < 60 * 3; k++) g.step(1 / 60)
  assert.ok(g.kills >= 12)
  assert.equal(g.dive.bestBurst, 0)
})

const far: Progress = { ...freshProgress(), runs: 20, slain: 9000, start: "lance", deep: { ...freshDeep(), cleared: [3, 2, 0, 0, 0, 0], diver: "nib", picks: 1 } }
const settle = () => new Promise((r) => setTimeout(r, 0))

test("DIVE pressed before the save answers waits for it, then goes to the child's own water with their diver and light", async () => {
  let answer: (p: Progress) => void = () => {}
  const h = headless({ load: new Promise<Progress>((r) => (answer = r)) })
  const g = inside(h)
  g.ui.onStart()
  g.ui.onStart()
  assert.equal(g.mode, "title")
  assert.deepEqual(h.rounds, [])
  answer(far)
  await settle()
  assert.equal(g.mode, "play")
  assert.deepEqual(h.rounds, ["begin"])
  assert.deepEqual(g.dive.stage, { water: 2, depth: 1 })
  assert.equal(g.deep.diver, "nib")
  assert.ok(g.build.has("lance"))
})

test("a save that never comes does not keep a child on the title", () => {
  const h = headless({ load: new Promise<Progress>(() => {}) })
  const g = inside(h)
  g.ui.onStart()
  for (let i = 0; i < 60 * 4; i++) { g.lastT = 0; g.tick(1000 / 60) }
  assert.equal(g.mode, "title")
  for (let i = 0; i < 60 * 2; i++) { g.lastT = 0; g.tick(1000 / 60) }
  assert.equal(g.mode, "play")
  assert.deepEqual(h.rounds, ["begin"])
})

test("after a revive, the last card tells only what is new since the fallen one", async () => {
  const { h, g } = clearedAndFallen(true)
  const fall = () => { g.invuln = 0; g.hurt(1e6); g.step(1 / 60) }
  const news = () => (h.told.last("showOver")?.[2] as { news: { says: string }[] }).news.map((n) => n.says)
  fall()
  assert.ok(news().includes("KELP WOOD IS OPEN"))
  g.wallT += 1; g.ui.onRevive()
  await settle()
  g.endMoment(g.moment.id)
  g.dive.lit["husk"] = 1
  fall()
  assert.ok(!news().includes("KELP WOOD IS OPEN"))
  assert.ok(news().includes("YOU MET PUFFLE"))
})

test("a guardian that comes in a moment of danger leaves the music in danger", () => {
  const h = headless({ seed: 2 })
  const g = inside(h)
  g.ui.onStart()
  const said: string[] = []
  g.audio.listen((e: { kind: string; state?: string; act?: string }) => said.push(e.state ?? e.act ?? ""))
  g.build.stats.hp = 5
  g.tellMood()
  g.guardianComes(1)
  g.tellMood()
  assert.deepEqual(said.filter((x) => x === "danger" || x === "guardian-comes"), ["danger", "guardian-comes", "danger"])
})

test("a sun reaches a guardian whatever else is touching it: HALO's blades, or MAM's little one", () => {
  for (const how of ["halo", "mam"]) {
    for (let seed = 1; seed <= 12; seed++) {
      const g = inside(headless({ seed }))
      g.progress = { ...freshProgress(), start: how === "halo" ? "halo" : null, slain: 9000, deep: { ...freshDeep(), cleared: [9, 9, 9, 9, 9, 9, 9], diver: how === "mam" ? "mam" : "lumi" } }
      g.water = 0
      g.ui.onStart()
      g.shoaled = g.burst = true
      g.director = () => {}
      g.invuln = 99
      const i = g.spawnAt(g.px + 82, g.py, E_INDEX["queen"], 1)
      const hold = () => { g.E.x[i] = g.px + 82; g.E.y[i] = g.py; g.E.st[i] = 9 }
      for (let k = 0; k < 10 + seed * 3; k++) { hold(); g.step(1 / 60) }
      g.E.hp[i] = g.E.maxHp[i] = 900
      g.surge()
      let biggest = 0
      let hits = 0
      let last = 900
      for (let k = 0; k < 40; k++) { hold(); g.step(1 / 60); const lost = last - g.E.hp[i]; last = g.E.hp[i]; if (lost > 280) hits++; biggest = Math.max(biggest, lost) }
      assert.equal(hits, 1, `${how}, seed ${seed}: the sun landed ${hits} times`)
    }
  }
})

test("opening the shelf while DIVE waits for the save calls the dive off", async () => {
  let answer: (p: Progress) => void = () => {}
  const h = headless({ load: new Promise<Progress>((r) => (answer = r)) })
  const g = inside(h)
  g.ui.onStart()
  assert.deepEqual(h.told.last("setWaiting"), [true], "DIVE shows it was pressed")
  g.ui.onShelf(true)
  assert.deepEqual(h.told.last("setWaiting"), [false])
  answer(far)
  await settle()
  assert.equal(g.mode, "title")
  assert.deepEqual(h.rounds, [])
  g.ui.onShelf(false)
  g.ui.onStart()
  assert.equal(g.mode, "play")
})
