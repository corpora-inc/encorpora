// A whole flight as the game runs it, without a screen: what it calls out,
// what it tells a score, the song it leaves, and the places Endless passes.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef } from "../levels.ts"
import type { Frame } from "./camera.ts"
import { noHooks, PLACE_LONG, Run, type RunKind } from "./run.ts"
import type { StageAction, StageState } from "./score.ts"
import { Sound } from "./sound.ts"
import { FURS, GLOWS, HATS } from "./theme.ts"

const FRAME: Frame = { width: 390, height: 800, safeTop: 56, safeBottom: 0 }

function fly(kind: RunKind, seconds: number, seed = 3) {
  const sound = new Sound(null)
  const states: StageState[] = []
  const actions: StageAction[] = []
  sound.stage.listener = { state: (s) => states.push(s), action: (a) => actions.push(a) }
  const calls: string[] = []
  let finished = 0
  const run = new Run(kind, { fur: FURS[0] as (typeof FURS)[number], hat: HATS[0] as (typeof HATS)[number] }, GLOWS[0] as (typeof GLOWS)[number], { ...noHooks, onCall: (t) => calls.push(t), onFinish: () => finished++ }, sound, { calm: () => false })
  run.flySelf(seed, true)
  const looks = new Set<string>()
  for (let i = 0; i < seconds * 60; i++) {
    run.update(1 / 60, false, FRAME)
    looks.add(run.scene.look)
  }
  return { run, states, actions, calls, looks, finished: () => finished }
}

const level = (n: number): RunKind => ({ kind: "level", level: LEVELS[n - 1] as LevelRef })

test("a sweet release names the note waiting, and the next catch plays it and answers", () => {
  const { actions } = fly(level(1), 40)
  let answered = 0
  for (const [i, a] of actions.entries()) {
    if (a.a !== "release" || a.quality === 0) continue
    const next = actions.slice(i + 1).find((b) => b.a === "catch" || b.a === "pop" || b.a === "arrive")
    if (next?.a !== "catch") continue
    assert.equal(next.step, a.next, "the note it leaned toward")
    assert.equal(next.answers, a.quality)
    answered += 1
  }
  assert.ok(answered >= 8, `${answered} releases answered`)
})

test("a flight ends at the lantern: told once, its song kept, its card after", () => {
  const { run, states, actions, finished } = fly(level(1), 70)
  assert.equal(run.sim.mode, "done")
  assert.equal(finished(), 1)
  assert.equal(states.filter((s) => s === "lantern").length, 1)
  const arrive = actions.filter((a) => a.a === "arrive")
  assert.equal(arrive.length, 1)
  assert.deepEqual(arrive[0]?.a === "arrive" ? arrive[0].steps : [], run.song.map((n) => n.step))
  assert.equal(run.song.length, actions.filter((a) => a.a === "catch").length, "a note for every catch")
  assert.ok(run.song.length >= 12)
  assert.ok(states.includes("calm") && states.includes("streak"))
})

test("no call comes twice in a row, and a level hears many", () => {
  for (const n of [1, 12, 23, 37]) {
    const { calls } = fly(level(n), 60)
    for (let i = 1; i < calls.length; i++) assert.notEqual(calls[i], calls[i - 1])
    assert.ok(new Set(calls).size >= Math.min(6, calls.length), `level ${n}: ${calls.join(" ")}`)
  }
})

test("Endless passes from place to place, each in view before it comes", () => {
  const { run, looks } = fly({ kind: "endless", seed: 1, places: ["meadow", "falls", "peaks"], ways: ["breezes"] }, 60)
  assert.ok(run.metres > PLACE_LONG, `${run.metres} m`)
  assert.ok(looks.size >= 2, [...looks].join())
})

test("the dotted line is honest: let go when it turns gold and the moon drop is taken", () => {
  let gold = 0
  let had = 0
  for (let flown = 0; flown < 48; flown++) {
    const n = 1 + (flown % 8)
    const run = new Run(level(n), { fur: FURS[0] as (typeof FURS)[number], hat: HATS[0] as (typeof HATS)[number] }, GLOWS[0] as (typeof GLOWS)[number], noHooks, new Sound(null), { calm: () => false })
    run.teachAim = true
    run.flySelf(flown, true)
    for (let i = 0; i < 60 * 60 && run.sim.mode !== "done"; i++) {
      run.update(1 / 60, false, FRAME)
      if (!run.aim?.hits) continue
      // Let go here, in a copy of the sky, and touch nothing until the drop is past.
      const kept = run.sim.snapshot()
      const before = run.sim.dropsTaken
      for (let t = 0; t < 150; t++) run.sim.step(false)
      gold += 1
      if (run.sim.dropsTaken !== before) had += 1
      run.sim.restore(kept)
    }
  }
  assert.ok(gold >= 20, `${gold} golden moments`)
  assert.ok(had / gold > 0.95, `${had} of ${gold}`)
})
