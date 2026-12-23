// Three simulated children open the game once a day and only tap Run, with no
// points and no problems, through the game's real save and rules: the curve,
// what is new, and what they are told.

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults } from "../../../parts/career/index.ts"
import { type Life, life } from "./career.ts"
import { type Care, CHILDREN, NEWEST } from "./sim/child.ts"
import { keyOf, PAPERS, prizesAt, type Progress } from "./wardrobe.ts"

const played = new Map<string, Promise<Life>>()
const lived = (care: Care, seed = 1) => {
  const key = `${care.lapse}:${seed}`
  const known = played.get(key) ?? life(care, 60, seed)
  played.set(key, known)
  return known
}
const middle = (list: readonly number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0

const surprises = new Set(PAPERS.filter((p) => p.earn !== null && "surprise" in p.earn).map(keyOf))

for (const [name, care] of Object.entries({ ...CHILDREN, ...NEWEST })) {
  test(`${name}: something new in each of the first ten sessions, and never ten without`, async () => {
    for (const seed of [1, 2, 3, 4]) {
      const { career, runs } = await lived(care, seed)
      assert.deepEqual(careerFaults(career), [], `seed ${seed}`)
      // The surprises are on top of what the same runs always brought: nothing else gives way to them.
      const others = runs.flatMap((r) => r.won).filter((k) => !surprises.has(k))
      const last = runs.at(-1)?.totals
      assert.deepEqual([...others].sort(), prizesAt(last as Progress).sort(), `seed ${seed}`)
    }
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

test("whoever presses nothing is never surprised, and every child who plays is, now and then", async () => {
  assert.deepEqual((await life(null, 60)).runs.flatMap((r) => r.won).filter((k) => surprises.has(k)), [])
  for (const [name, care] of Object.entries({ ...CHILDREN, ...NEWEST })) {
    const came = (await lived(care)).runs.flatMap((r, i) => r.won.filter((k) => surprises.has(k)).map(() => i + 1))
    assert.ok(came.length >= 2 && (came[0] as number) <= 75, `${name}: after ${came.join(", ")} runs`)
  }
})

test("nine prizes in ten are on the card of the run that won them, and the rest on the next or the one after", async () => {
  for (const [name, care] of Object.entries(CHILDREN)) {
    const waits: number[] = []
    for (const seed of [1, 2, 3]) {
      const { runs } = await lived(care, seed)
      waits.push(...runs.flatMap((r, i) => r.won.map((key) => runs.findIndex((x) => x.prizes.includes(key)) - i)))
    }
    assert.ok(waits.every((w) => w >= 0 && w <= 2), `${name}: ${Math.max(...waits)} runs late`)
    const late = waits.filter((w) => w > 0).length
    assert.ok(late <= waits.length / 10, `${name}: ${late} of ${waits.length} told late`)
  }
})
