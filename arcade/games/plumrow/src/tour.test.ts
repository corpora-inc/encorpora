// Where Play leads, for a child who only ever taps it and the big button. The
// games are really played, and the save goes out and comes back between
// sessions (tools/rounds.ts).

import assert from "node:assert/strict"
import { test } from "node:test"

import { careerFaults, careerTable } from "../../../parts/career/index.ts"
import type { ChildId } from "../src/core/players.ts"
import { mood, rounds, sameAnimal } from "../tools/rounds.ts"
import { fakeArcade } from "../../../parts/seam/fake.ts"
import { Seam } from "./game/seam.ts"
import { ANIMALS, animalOf, DROWSY, eased } from "./core/animals.ts"
import { PACK } from "./core/puzzles.ts"
import { TWISTS, type TwistId, twistOf } from "./core/twists.ts"
import { beaten, emptySave, type SaveData, twistOpen, WON } from "./save.ts"
import { bigButton, easeOf, nextUp, type Plan, puzzleNext, puzzlesWelcome, struggling } from "./tour.ts"

const now = { day: "2030-06-01", daily: true }
const beatenTo = (n: number): SaveData => {
  const save = emptySave()
  for (const a of ANIMALS.slice(0, n)) save.animals[a.id] = { b: WON, w: 2, l: 1, s: 0, r: 0 }
  save.games = n * 3
  return save
}

test("tapping Play alone: something new in each of the first ten sessions, never ten without, and never one animal for days", async () => {
  for (const [child, sessions, seeds] of [["careless", 50, [1, 2, 3, 4, 5]], ["young", 12, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]], ["middle", 20, [1]], ["careful", 10, [2]]] as readonly (readonly [ChildId, number, readonly number[]])[]) {
    for (const seed of seeds) {
      const { career, told, save } = await rounds(child, sessions, seed)
      assert.deepEqual(careerFaults(career), [], `${child} ${seed}`)
      assert.ok(sameAnimal(told) < 3, `${child} ${seed}: one animal for ${sameAnimal(told)} sessions`)
      const met = new Set(told.map((t) => t.what.split(",")[0]))
      for (const t of TWISTS) if (sessions >= 20 && t.opens < 6) assert.ok(met.has(t.name), `${child} ${seed}: never led to ${t.name}`)
      for (const what of ["puzzle", "daily", "run"]) assert.ok([...met].some((m) => m?.startsWith(what)), `${child} ${seed}: never led to a ${what}`)
      if (sessions === 50) {
        assert.ok(beaten(save) >= 5, `${child} ${seed}: only ${beaten(save)} beaten`)
        if (seed === 1) console.log(careerTable(career))
      }
    }
  }
})

test("Play is kind to the child who wins least: about half of all games, all the way to the fiftieth session", async () => {
  for (const [child, least, mean] of [["careless", 0.44, 0.47], ["young", 0.41, 0.44]] as const) {
    const seeds = [1, 2, 11, 12, 13, 14]
    let sum = 0
    for (const seed of seeds) {
      const m = mood((await rounds(child, 50, seed)).told)
      const said = `${child} ${seed}: ${JSON.stringify({ ...m, all: m.wins(1, 50), early: m.wins(1, 10), late: m.wins(21, 50) })}`
      assert.ok(m.longest <= 4, `too long with nothing going well. ${said}`)
      assert.equal(m.bleak, 0, `a session with no win and no puzzle. ${said}`)
      assert.ok(m.wins(1, 50) >= least, said)
      assert.ok(m.wins(21, 50) >= m.wins(1, 10) - 0.1, `it sinks. ${said}`)
      assert.ok(m.backs === 0 || m.backsWon / m.backs >= 0.12, `taking it back only loses again. ${said}`)
      sum += m.wins(1, 50)
    }
    assert.ok(sum / seeds.length >= mean, `${child}: ${sum / seeds.length}`)
  }
})

test("a child who does not care for puzzles is not held at one: Play goes on to a game it can win", async () => {
  for (const [child, solves, dry, games] of [["careless", 0, 6, 240], ["careless", 0.4, 5, 240], ["young", 0, 6, 240]] as const) {
    for (const seed of [11, 12, 13]) {
      const { career, told } = await rounds(child, 50, seed, solves)
      const m = mood(told)
      const said = `${child} who solves ${solves}, ${seed}: ${JSON.stringify(m)}`
      assert.equal(m.again, 0, `the same puzzle twice running. ${said}`)
      assert.ok(m.games >= games, said)
      assert.ok(m.longest <= dry, said)
      assert.ok(m.bleak <= 1, said)
      assert.ok(m.wins(1, 50) >= 0.42, said)
      assert.deepEqual(careerFaults(career), [], said)
    }
  }
})

test("leaving a puzzle is written down: another comes next time, not soon, and later still after two", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  Object.assign(seam.save, beatenTo(3))
  seam.save.form = "lll"
  const first = nextUp(seam.save, { ...now, daily: false })
  assert.equal(first.kind, "puzzle")
  const index = first.kind === "puzzle" ? first.index : -1
  // Led there, and the page is closed, or Home is tapped: nothing more is said.
  seam.tryPuzzle(index, now.day)
  assert.equal(nextUp(seam.save, now).kind, "game")
  assert.ok(easeOf(seam.save, "nodkin", true) >= DROWSY, "and the animal is as sleepy as can be")
  for (let i = 0; i < 6; i++) seam.save.form += i % 2 ? "w" : "l"
  assert.equal(puzzlesWelcome(seam.save), true)
  assert.notEqual(puzzleNext(seam.save), index, "nor is it the same one")
  seam.tryPuzzle(null, now.day)
  seam.save.form += "wwwwww"
  assert.equal(puzzlesWelcome(seam.save), false, "two left: longer")
  // Solved, it was never left.
  const before = seam.save.left.n
  seam.tryPuzzle(7, now.day)
  seam.finishPuzzle(7, "win", 3)
  assert.equal(seam.save.left.n, before)
  assert.ok(seam.save.form.endsWith("p") && !seam.save.left.puzzles.includes(7))
})

test("three bad endings put nobody to sleep but the easiest friend Play leads to: from the menu every animal is met as it is", () => {
  const save = beatenTo(9)
  for (const form of ["lll", "wllsllql", "lsq", "llllllllllll"]) {
    save.form = form
    for (const [i, a] of ANIMALS.entries()) {
      for (const lost of [0, 1, 3, 8]) {
        save.animals[a.id] = { b: WON, w: 9, l: lost, s: 0, r: lost }
        // The losses to this one animal, and nothing else: the mind it has always had.
        assert.equal(easeOf(save, a.id, false), lost, `${a.name} from the menu, ${form}`)
        assert.deepEqual(eased(a.mind, easeOf(save, a.id, false)), eased(a.mind, lost))
        const led = easeOf(save, a.id, true)
        if (i === 0) assert.ok(led >= DROWSY, "the one Play leads to is as sleepy as can be")
        else assert.ok(led <= lost + 2, `${a.name}, where Play leads, ${form}: ${led}`)
        save.animals[a.id] = { b: WON, w: 9, l: 0, s: 0, r: 0 }
      }
    }
    for (const who of ["russetail", "hoolow"] as const) {
      const { mind } = animalOf(who) as NonNullable<ReturnType<typeof animalOf>>
      assert.deepEqual(eased(mind, easeOf(save, who, false)), mind, `${who} is wide awake`)
    }
  }
  const plan = nextUp(save, { ...now, daily: false })
  save.form = "wwwwwwwqlll"
  const kind = nextUp(save, now)
  assert.ok(plan.kind !== "run" && kind.kind === "game" && kind.who === "nodkin", JSON.stringify(kind))
  // One game of it: a win, and it is itself again.
  save.form += "w"
  assert.ok(easeOf(save, "nodkin", true) <= 2)
})

test("a visit well under way with nothing new in it gets something that was kept back", async () => {
  const fake = fakeArcade()
  const seam = new Seam(fake.arcade, { wait: () => Promise.resolve() })
  await seam.load()
  Object.assign(seam.save, beatenTo(1))
  seam.save.animals.nodkin.b = 7
  seam.save.jars = seam.save.jars.map(() => 20)
  const lost = { who: "pipwick", twist: "classic", won: false, shared: false, dirs: [], rows: 0, longest: 0, mine: 8, total: 16, second: false, helped: true, close: false, trap: false, pulled: false, dewdrop: false, floor: false, top: false, corner: false, winsOver: 0 } as const
  const news = Array.from({ length: 7 }, () => seam.finishGame(lost, "game"))
  assert.deepEqual(news.map((n) => n.twist), [null, null, null, null, "cones", null, null], "once, on the fifth card, and said there")
  assert.equal(twistOpen(seam.save, "cones"), true)
  assert.equal(twistOpen(seam.save, "pull"), false)
})

test("after two losses, whoever they were to, Play offers a friend or a puzzle; after a win, something new again", () => {
  for (let extra = 0; extra < 12; extra++) {
    const save = beatenTo(6)
    save.games += extra
    // The first two are beaten most times, the others were beaten once.
    for (const [i, a] of ANIMALS.slice(0, 6).entries()) save.animals[a.id] = { b: WON, w: i < 2 ? 9 : 1, l: i < 2 ? 3 : 8, s: 0, r: 0 }
    save.solved = `1${save.solved.slice(1)}`
    save.form = "wwwwwwll"
    assert.equal(struggling(save), true)
    for (const who of ["hazelnip", "mumble"] as const) {
      const big = bigButton({ result: "lost", mode: "game", who, twist: "cones", backHelps: false, touring: true, opened: null, met: null }, save, now) as Plan
      assert.ok(big.kind !== "game" || ["nodkin", "pipwick"].includes(big.who), JSON.stringify(big))
      assert.notEqual(big.kind, "run")
    }
    save.form = "wwwwwlll"
    assert.ok(["puzzle", "daily"].includes(nextUp(save, now).kind))
    save.form = "wwwwwllw"
    assert.equal(struggling(save), false)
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
  const lost = { result: "lost", mode: "game", who: "thumpkin", twist: "classic", backHelps: false, touring: true, opened: null, met: null } as const
  assert.deepEqual(bigButton(lost, save, now), { kind: "game", who: "nodkin", twist: "cones" })
  save.animals.thumpkin.r = 1
  assert.equal(bigButton(lost, save, now), "again")
  assert.equal(bigButton({ ...lost, backHelps: true }, save, now), "back", "the free way back comes first")
})

test("when a way to play opens, the big button on that card plays it, chosen in a menu or not", () => {
  for (const touring of [true, false]) {
    for (const t of TWISTS.filter((x) => x.id !== "classic")) {
      const save = beatenTo(t.opens)
      const who = (ANIMALS[t.opens - 1] as (typeof ANIMALS)[number]).id
      const big = bigButton({ result: "won", mode: "game", who, twist: "classic", backHelps: false, touring, opened: t.id, met: "hoolow" }, save, now) as Plan
      assert.equal(big.kind === "game" && big.twist, t.id as TwistId, twistOf(t.id)?.name)
      assert.ok(big.kind === "game" && save.animals[big.who].b & WON, "with somebody already beaten")
    }
  }
  const won = { result: "won", mode: "game", who: "pipwick", twist: "classic", backHelps: false, opened: null, met: null } as const
  assert.equal(bigButton({ ...won, touring: false }, beatenTo(5), now), "again", "what was chosen in a menu is stayed with")
  assert.notEqual(bigButton({ ...won, touring: true }, beatenTo(5), now), "again")
})
