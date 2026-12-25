// A hill left half done is kept by its seed, and dealt again from it. So a way
// of dealing, once a child has a hill of it in a save, is there for good.
//
// kept-at-first.json: every hill, by day and by moonlight, dealt gently the
// first way, played half through and kept, all by the code of that time
// (main at 8e0467eb4, 23 December 2026) and none of today's. Never write it anew.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Game, type GameData } from "./core/game.ts"
import { GENTLE, type Gentle, type Hill, HILLS, hillAt, MOON_HILLS, setupFor } from "./core/hills.ts"
import { CHILDREN, playAlone } from "./core/players.ts"
import { picKey } from "./core/pictures.ts"
import { emptySave, keepGame, readSave, type Resume, type SaveData } from "./save.ts"

type Fixture = { kept: { ref: { mode: "hill"; index: number; moon: boolean; seed: number; gentle: true }; game: GameData; mind: null }; set: string; pics: [number, number][]; found: number; scores: [number, number] }
const FIRST = JSON.parse(readFileSync(new URL("./kept-at-first.json", import.meta.url), "utf8")) as Fixture[]

/** As the game opens it (`plan` and `start` in app.ts): out of the save, dealt, and put back. */
function open(save: unknown): { resume: Resume; game: Game; restored: boolean } {
  const resume = readSave(JSON.parse(JSON.stringify(save))).kept[0] as Resume
  assert.ok(resume?.ref.mode === "hill")
  const game = new Game(setupFor(hillAt(resume.ref.index, resume.ref.moon) as Hill, resume.ref.seed, resume.ref.gentle))
  return { resume, game, restored: game.restore(resume.game) }
}
const saveOf = (kept: unknown): SaveData => ({ ...emptySave(), kept: [kept as Resume] })

test("a hill dealt gently the first way and left half done comes back with the same doors, pictures and pairs, and can be finished", () => {
  assert.equal(FIRST.length, 128)
  for (const f of FIRST) {
    const name = `hill ${f.kept.ref.index + 1}${f.kept.ref.moon ? " by moonlight" : ""}`
    const { resume, game, restored } = open(saveOf(f.kept))
    assert.ok(restored, `${name} is lost`)
    assert.deepEqual(resume.ref, f.kept.ref)
    assert.deepEqual(game.pics.map(picKey), f.pics.map(([i, tone]) => `${f.set}:${i}:${tone}`), `${name}: other pictures`)
    assert.deepEqual([game.at, game.done, game.seen.map(Number)], [f.kept.game.at, f.kept.game.done, f.kept.game.seen], `${name}: other doors`)
    assert.deepEqual([game.found, game.scores, game.slips, game.turns], [f.found, f.scores, f.kept.game.slips, f.kept.game.turns], name)
    assert.ok(game.found > 0 && game.left > 0, name)
    // Every pair still out can be found.
    while (!game.over) {
      const first = game.closed()[0] as number
      const mates = game.closed().filter((c) => game.mateOf[c] === game.mateOf[first])
      for (const c of mates) assert.ok(game.openDoor(c), name)
    }
    assert.equal(game.over, "done", name)
  }
})

test("a hill kept today, dealt gently or not, comes back as it was", () => {
  for (const hill of [...HILLS, ...MOON_HILLS]) {
    for (const gentle of [undefined, GENTLE] as const) {
      const seed = hill.index * 31 + 7
      const was = new Game(setupFor(hill, seed, gentle))
      const first = was.closed().filter((c) => was.mateOf[c] === 0)
      for (const c of first) was.openDoor(c)
      const save = emptySave()
      keepGame(save, { ref: { mode: "hill", index: hill.index, moon: hill.moon, seed, ...(gentle ? { gentle } : {}) }, game: was.toData(), mind: null })
      const { game, restored } = open(save)
      assert.ok(restored, hill.name)
      assert.deepEqual([game.pics, game.at, game.done], [was.pics, was.at, was.done], hill.name)
    }
  }
})

test("no way of dealing drifts: every hill of each, from its seed, has the doors it had on the day this was written", () => {
  const mark = (gentle?: Gentle) => {
    let n = 0x811c9dc5
    for (const hill of [...HILLS, ...MOON_HILLS]) {
      const g = new Game(setupFor(hill, hill.index * 101 + 3, gentle))
      for (const c of `${g.pics.map(picKey)}|${g.at}`) n = Math.imul(n ^ c.charCodeAt(0), 0x01000193) >>> 0
    }
    return n
  }
  // If one of these fails, children's kept hills are lost: give the new way of dealing a mark of its own (`Gentle`), and keep the old.
  assert.deepEqual([mark(), mark(true), mark(GENTLE)], [1098175894, 3374728404, 2590618662])
})

/** Hills dealt gently as now, half done, each once read and stored by the code from before their mark (main at 8e0467eb4), as a page still open from then does. */
const THROUGH_OLD = JSON.parse(readFileSync(new URL("./kept-through-old.json", import.meta.url), "utf8")) as { ref: { mode: "hill"; index: number; moon: boolean; seed: number }; game: GameData }[]

test("a hill dealt gently comes back as it was though a page from before its mark has stored the save since", () => {
  assert.equal(THROUGH_OLD.length, 128)
  for (const kept of THROUGH_OLD) {
    const hill = hillAt(kept.ref.index, kept.ref.moon) as Hill
    assert.ok(!("gentle" in kept.ref), "that page drops the mark")
    const { resume, game, restored } = open(saveOf(kept))
    assert.ok(restored, `${hill.name} is lost`)
    const was = new Game(setupFor(hill, kept.ref.seed, GENTLE))
    assert.deepEqual([game.pics, game.at, game.done], [was.pics, kept.game.at, kept.game.done], hill.name)
    assert.deepEqual(resume.ref, { ...kept.ref, gentle: GENTLE })
    // Without what the game itself says, its doors still tell, where no other way of dealing has so many.
    const { gentle: _, ...bare } = kept.game
    if (was.setup.cells !== hill.setup.cells) assert.ok(open(saveOf({ ...kept, game: bare })).restored, `${hill.name}, by its doors`)
  }
})

test("a plain hill is never taken for a gentle one", () => {
  for (const hill of [...HILLS, ...MOON_HILLS]) {
    const game = new Game(setupFor(hill, 77)).toData()
    const { resume, restored } = open(saveOf({ ref: { mode: "hill", index: hill.index, moon: hill.moon, seed: 77 }, game, mind: null }))
    assert.ok(restored && !("gentle" in resume.ref), hill.name)
  }
})

test("a gentle hill kept before its game said so says so once this page has read it, whether or not it is opened", () => {
  for (const hill of [...HILLS, ...MOON_HILLS]) {
    const ref = { mode: "hill", index: hill.index, moon: hill.moon, seed: 77, gentle: GENTLE } as const
    const setup = setupFor(hill, 77, GENTLE)
    const save = readSave(JSON.parse(JSON.stringify(saveOf({ ref, game: new Game(setup).toData(), mind: null }))))
    // Stored again as it is; then a page from before the mark drops it from the `ref`, and leaves the game alone.
    const { gentle: _, ...bare } = (save.kept[0] as Resume).ref as typeof ref
    const { restored, game, resume } = open({ ...save, kept: [{ ...save.kept[0], ref: bare }] })
    assert.ok(restored, hill.name)
    assert.deepEqual([game.pics, resume.ref], [new Game(setup).pics, ref], hill.name)
  }
})

test("a mark no one knows is not guessed at, however many doors it has", () => {
  const hill = HILLS[40] as Hill
  const game = new Game(setupFor(hill, 5, GENTLE)).toData()
  assert.notEqual(game.at.length, hill.setup.cells)
  const ref = { mode: "hill", index: 40, moon: false, seed: 5 }
  for (const kept of [{ ref: { ...ref, gentle: 9 }, game }, { ref, game: { ...game, gentle: 9 } }]) assert.deepEqual(readSave(JSON.parse(JSON.stringify(saveOf({ ...kept, mind: null })))).kept[0]?.ref, ref)
})

test("a mark no one knows is a hill dealt as ever", () => {
  const ref = { mode: "hill", index: 40, moon: false, seed: 5, gentle: 9 }
  const kept = readSave(JSON.parse(JSON.stringify(saveOf({ ref, game: new Game(setupFor(HILLS[40] as Hill, 5)).toData(), mind: null })))).kept[0]
  assert.deepEqual(kept?.ref, { mode: "hill", index: 40, moon: false, seed: 5 })
  assert.equal(playAlone(setupFor(HILLS[40] as Hill, 5), CHILDREN.middle, 5).over, "done")
})
