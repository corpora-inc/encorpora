// Where Play leads, for a child who only ever taps it and the big button. The
// games are really played, and the save goes out and comes back between
// sessions (tools/rounds.ts).

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults, careerTable } from "../../../parts/career/index.ts"
import type { ChildId } from "../src/core/players.ts"
import { rounds, sameAnimal } from "../tools/rounds.ts"
import { ANIMALS } from "./core/animals.ts"
import { PACK } from "./core/puzzles.ts"
import { TWISTS, type TwistId, twistOf } from "./core/twists.ts"
import { emptySave, type SaveData, WON } from "./save.ts"
import { bigButton, nextUp, type Plan } from "./tour.ts"

const now = { day: "2030-06-01", daily: true }
const beatenTo = (n: number): SaveData => {
  const save = emptySave()
  for (const a of ANIMALS.slice(0, n)) save.animals[a.id] = { b: WON, w: 2, l: 1, s: 0, r: 0 }
  save.games = n * 3
  return save
}

test("tapping Play alone: something new in each of the first ten sessions, never ten without, and never one animal for days", async () => {
  for (const [child, sessions, seeds] of [["careless", 50, [1, 2, 3]], ["middle", 20, [1]], ["careful", 10, [2]]] as readonly (readonly [ChildId, number, readonly number[]])[]) {
    for (const seed of seeds) {
      const { career, told, save } = await rounds(child, sessions, seed)
      assert.deepEqual(careerFaults(career), [], `${child} ${seed}`)
      assert.ok(sameAnimal(told) < 3, `${child} ${seed}: one animal for ${sameAnimal(told)} sessions`)
      const met = new Set(told.map((t) => t.what.split(",")[0]))
      for (const t of TWISTS) if (sessions >= 20 && t.opens < 6) assert.ok(met.has(t.name), `${child} ${seed}: never led to ${t.name}`)
      for (const what of ["puzzle", "daily", "run"]) assert.ok(met.has(what), `${child} ${seed}: never led to a ${what}`)
      if (sessions === 50) {
        assert.ok(ANIMALS.every((a) => save.animals[a.id].b & WON), `${child} ${seed}: an animal is a wall`)
        if (seed === 1) console.log(careerTable(career))
      }
    }
  }
})

test("all nine beaten is not the end: Play goes round the ways to play, and does not stay with the dormouse", () => {
  const save = beatenTo(9)
  save.run.best = 3
  save.run.runs = 1
  for (const t of TWISTS) if (t.id !== "classic") save.twists[t.id] = 1
  const kinds = new Set<string>()
  const who = new Map<string, number>()
  for (let i = 0; i < 48; i++) {
    const plan = nextUp(save, now)
    kinds.add(plan.kind === "game" ? `${plan.twist}${plan.bare ? " bare" : ""}` : plan.kind)
    if (plan.kind === "game") who.set(plan.who, (who.get(plan.who) ?? 0) + 1)
    save.games += 1
  }
  assert.ok(kinds.size >= 10, [...kinds].join(", "))
  assert.ok(who.size >= 3 && Math.max(...who.values()) <= 24, JSON.stringify([...who]))
})

test("with everything won there is still somewhere to go, and it is not always the same", () => {
  const save = beatenTo(9)
  const all = (1 << ANIMALS.length) - 1
  for (const a of ANIMALS) save.animals[a.id].b = 7
  for (const t of TWISTS) save.twists[t.id] = save.alone[t.id] = all
  save.solved = "1".repeat(PACK.length)
  save.daily = { date: now.day, streak: 1, days: 9 }
  save.run.runs = 9
  const seen = new Set<string>()
  for (let i = 0; i < 40; i++) {
    seen.add(JSON.stringify(nextUp(save, now)))
    save.games += 1
  }
  assert.ok(seen.size >= 12, `${seen.size}`)
})

test("a child who has beaten nobody is led to the first animal, and one who has lost twice running to something kinder", () => {
  assert.deepEqual(nextUp(emptySave(), now), { kind: "game", who: "nodkin", twist: "classic" })
  const save = beatenTo(4)
  save.animals.thumpkin.r = 2
  save.solved = `1${save.solved.slice(1)}`
  save.daily = { date: "2030-05-31", streak: 1, days: 1 }
  const lost = { result: "lost", mode: "game", who: "thumpkin", twist: "classic", canTakeBack: false, touring: true, opened: null, met: null } as const
  assert.deepEqual(bigButton(lost, save, now), { kind: "game", who: "nodkin", twist: "cones" })
  save.animals.thumpkin.r = 1
  assert.equal(bigButton(lost, save, now), "again")
  assert.equal(bigButton({ ...lost, canTakeBack: true }, save, now), "back", "the free way back comes first")
})

test("when a way to play opens, the big button on that card plays it, chosen in a menu or not", () => {
  for (const touring of [true, false]) {
    for (const t of TWISTS.filter((x) => x.id !== "classic")) {
      const save = beatenTo(t.opens)
      const who = (ANIMALS[t.opens - 1] as (typeof ANIMALS)[number]).id
      const big = bigButton({ result: "won", mode: "game", who, twist: "classic", canTakeBack: false, touring, opened: t.id, met: "hoolow" }, save, now) as Plan
      assert.equal(big.kind === "game" && big.twist, t.id as TwistId, twistOf(t.id)?.name)
      assert.ok(big.kind === "game" && save.animals[big.who].b & WON, "with somebody already beaten")
    }
  }
  const won = { result: "won", mode: "game", who: "pipwick", twist: "classic", canTakeBack: false, opened: null, met: null } as const
  assert.equal(bigButton({ ...won, touring: false }, beatenTo(5), now), "again", "what was chosen in a menu is stayed with")
  assert.notEqual(bigButton({ ...won, touring: true }, beatenTo(5), now), "again")
})
