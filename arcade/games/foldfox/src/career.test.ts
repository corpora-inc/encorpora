// Three simulated children open the game once a day and only tap Run, with no
// points and no problems, through the game's real save and rules: the curve,
// what is new, and what they are told.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { type Life, life } from "./career.ts"
import { type Care, CHILDREN } from "./sim/child.ts"
import { World } from "./sim/world.ts"
import { PAPERS } from "./wardrobe.ts"

const played = new Map<string, Promise<Life>>()
const lived = (care: Care, seed = 1) => {
  const key = `${care.lapse}:${seed}`
  const known = played.get(key) ?? life(care, 60, seed)
  played.set(key, known)
  return known
}
const middle = (list: readonly number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0

for (const [name, care] of Object.entries(CHILDREN)) {
  test(`${name}: something new in each of the first ten sessions, and never ten without`, async () => {
    for (const seed of [1, 2, 3]) assert.deepEqual(careerFaults((await lived(care, seed)).career), [], `seed ${seed}`)
  })
}

test("the furthest is only ever said of a run further than all before it", async () => {
  for (const care of Object.values(CHILDREN)) {
    for (const seed of [1, 2, 3]) {
      const { runs } = await lived(care, seed)
      let far = 0
      for (const [i, r] of runs.entries()) {
        assert.equal(r.furthest, i > 0 && r.metres > far, `run ${i}: ${r.metres} m after ${far} m`)
        far = Math.max(far, r.metres)
      }
      assert.ok(runs.some((r) => r.furthest))
    }
  }
})

test("every prize is on a card once, in the run that won it", async () => {
  const { runs, career } = await lived(CHILDREN.young)
  const drawn = runs.flatMap((r) => r.prizes)
  assert.equal(new Set(drawn).size, drawn.length)
  const won = Object.entries(career.sessions.at(-1)?.totals ?? {}).filter(([kind]) => ["animal", "paper", "trail", "pal"].includes(kind))
  const pieces = drawn.filter((k) => !k.startsWith("land:") && !k.startsWith("form:"))
  assert.equal(
    pieces.length,
    won.reduce((n, [, count]) => n + count, 0),
  )
})

test("a young child runs into the second land in the first session, and into every one of the first five in ten", async () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { runs } = await life(CHILDREN.young, 1, seed)
    assert.ok(runs.some((r) => r.gates > 0), `seed ${seed}: ${runs.map((r) => r.metres).join(", ")} m`)
  }
  const { runs } = await lived(CHILDREN.young)
  const lands = new Set(runs.filter((r) => r.session <= 10).map((r) => r.land))
  for (const land of [0, 1, 2, 3, 4]) assert.ok(lands.has(land), `land ${land}`)
})

test("the curve: more care runs further, and the careful still crash at the fiftieth session", async () => {
  const typical = async (care: Care) => middle((await lived(care)).runs.map((r) => r.metres))
  const [young, middling, careful] = [await typical(CHILDREN.young), await typical(CHILDREN.middling), await typical(CHILDREN.careful)]
  assert.ok(young >= 230 && young < middling && middling * 1.5 < careful, `${young}, ${middling}, ${careful} m`)
  const late = (await lived(CHILDREN.careful)).runs.filter((r) => r.session >= 50)
  assert.ok(late.every((r) => r.seconds < 600), "every run ends")
  assert.ok(middle(late.map((r) => r.seconds)) < 150)
})

test("missions stay in reach: every child finishes some in every ten sessions", async () => {
  for (const [name, care] of Object.entries(CHILDREN)) {
    const { runs } = await lived(care)
    for (let from = 1; from <= 51; from += 10) {
      const n = runs.filter((r) => r.session >= from && r.session < from + 10).reduce((sum, r) => sum + r.missions, 0)
      assert.ok(n >= 5, `${name}, sessions ${from} on: ${n} missions`)
    }
  }
})

test("papers come from playing: no run ended at once brings them sooner", async () => {
  // Whoever presses nothing, with no wait at all between one crash and the next run but the look at a card.
  let clock = 0
  let steps = 0
  const idle: { minute: number; steps: number }[] = []
  for (let i = 0; i < 2500; i++) {
    const world = new World({ seed: i + 1, learned: ["jump", "slide", "lane"], ease: 1 })
    while (world.status === "running" && world.time < 600) world.update(1 / 60)
    steps += world.steps
    clock += world.time + 5
    idle.push({ minute: clock / 60, steps })
  }
  const paper = (at: number) => PAPERS.filter((p) => p.earn !== null && "steps" in p.earn)[at] as (typeof PAPERS)[number]
  const lives = await Promise.all(Object.values(CHILDREN).map((care) => lived(care)))
  let known = 0
  for (let i = 0; i < 12; i++) {
    const p = paper(i)
    const need = p.earn !== null && "steps" in p.earn ? p.earn.steps : 0
    const nothing = idle.find((x) => x.steps >= need)?.minute ?? Number.POSITIVE_INFINITY
    const minutes = lives.map(({ runs }) => {
      let run = 0
      // The same short look between runs as the one who does nothing takes.
      let at = 0
      for (const r of runs) {
        // Kept as the run goes: a long one brings its paper on the way.
        if (run + r.steps >= need) return (at + (r.seconds * (need - run)) / r.steps) / 60
        run += r.steps
        at += r.seconds + 5
      }
      return null
    })
    for (const m of minutes) {
      if (m === null) continue
      known++
      assert.ok(m < nothing, `${p.name}: ${m.toFixed(0)} minutes by playing, ${nothing.toFixed(0)} by doing nothing`)
    }
    const [careful, middling, young] = minutes
    if (careful != null && middling != null && young != null) {
      // Running well is never the slow way: a sheet folded stands still a moment, and no more than that is between them.
      assert.ok(careful <= Math.min(middling, young) * 1.1, `${p.name}: ${minutes.map((m) => m?.toFixed(0)).join(", ")} minutes, careful to young`)
    }
  }
  assert.ok(known >= 30, `${known} compared`)
})
