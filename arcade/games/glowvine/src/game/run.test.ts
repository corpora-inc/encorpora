// A whole flight as the game runs it, without a screen: what it calls out,
// what it tells a score, the song it leaves, and the places Endless passes.

import assert from "node:assert/strict"
import { test } from "node:test"

import { LEVELS, type LevelRef } from "../levels.ts"
import { endLine } from "./calls.ts"
import type { Frame } from "./camera.ts"
import { noHooks, PLACE_LONG, Run, type RunKind } from "./run.ts"
import { learner, steady } from "../sim/pilot.ts"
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
  assert.ok(run.song.length >= 15)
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

/** Fly as a child who looks: let go a quarter of a second after the sign, and touch nothing until the drop is past. */
function obey(n: number, seed: number, had: number, late = 0.25) {
  const run = new Run(level(n), { fur: FURS[0] as (typeof FURS)[number], hat: HATS[0] as (typeof HATS)[number] }, GLOWS[0] as (typeof GLOWS)[number], noHooks, new Sound(null), { calm: () => false }, undefined, had)
  run.teachAim = true
  const hand = seed % 2 ? steady(seed) : learner(seed)
  const signs: { length: number; took: boolean }[] = []
  let gold = 0
  let quiet = 0
  let before = 0
  let length = 0
  for (let i = 0; i < 150 * 60 && run.sim.mode !== "done"; i++) {
    // The hand goes by the sim twice a frame, as it would by the clock.
    hand(run.sim)
    let hold = hand(run.sim)
    if (quiet > 0) {
      quiet -= 1 / 60
      hold = run.sim.y < 2.5
      if (quiet <= 0) signs.push({ length, took: run.sim.dropsTaken !== before })
    } else if (run.aim) {
      hold = true
      if (run.aim.now) gold += 1 / 60
      if (gold >= late) {
        hold = false
        before = run.sim.dropsTaken
        length = gold
        gold = 0
        quiet = 1.4
      }
    } else gold = 0
    run.update(1 / 60, hold, FRAME)
  }
  return { signs, drops: run.sim.world.drops.filter((d) => d.taken).length }
}

test("the gold line can be seen and answered: a quarter of a second late takes the drop, four times in five on levels 1 to 6", () => {
  for (let n = 1; n <= 6; n++) {
    let signs = 0
    let took = 0
    for (let seed = 1; seed <= 16; seed++) for (const s of obey(n, seed, 0).signs) {
      signs += 1
      if (s.took) took += 1
    }
    assert.ok(signs >= 8, `level ${n}: ${signs} signs`)
    assert.ok(took / signs >= 0.8, `level ${n}: ${took} of ${signs}`)
  }
})

test("the sign lasts a third of a second and more, when nobody answers it", () => {
  const lengths: number[] = []
  for (let n = 1; n <= 6; n++) for (let seed = 1; seed <= 6; seed++) {
    const run = new Run(level(n), { fur: FURS[0] as (typeof FURS)[number], hat: HATS[0] as (typeof HATS)[number] }, GLOWS[0] as (typeof GLOWS)[number], noHooks, new Sound(null), { calm: () => false }, undefined, 0)
    run.teachAim = true
    const hand = steady(seed)
    let gold = 0
    for (let i = 0; i < 40 * 60 && run.sim.mode !== "done"; i++) {
      hand(run.sim)
      const hold = hand(run.sim) || run.aim !== null
      run.update(1 / 60, hold, FRAME)
      if (run.aim?.now) gold += 1 / 60
      else if (gold > 0) {
        lengths.push(gold)
        gold = 0
      }
    }
  }
  assert.ok(lengths.length >= 20)
  lengths.sort((a, b) => a - b)
  assert.ok((lengths[Math.floor(lengths.length * 0.1)] as number) >= 0.3, `${lengths.slice(0, 5).map((l) => l.toFixed(2))}`)
})

test("a child who answers the sign never ends the first five levels with three dark moons", () => {
  for (let n = 1; n <= 5; n++) for (let seed = 1; seed <= 16; seed++) assert.ok(obey(n, seed, Math.min(8, (n - 1) * 2)).drops > 0, `level ${n}, seed ${seed}`)
})

test("coming back from a pause in mid-swing, Bobbin waits on the vine for the hand, and the swing goes on", () => {
  let fell = 0
  let without = 0
  for (let n = 1; n <= 20; n++) for (let seed = 1; seed <= 5; seed++) for (const paused of [true, false]) {
    const run = new Run(level(n), { fur: FURS[0] as (typeof FURS)[number], hat: HATS[0] as (typeof HATS)[number] }, GLOWS[0] as (typeof GLOWS)[number], noHooks, new Sound(null), { calm: () => false })
    const hand = steady(seed)
    let i = 0
    const fly = () => {
      hand(run.sim)
      run.update(1 / 60, hand(run.sim), FRAME)
      i += 1
    }
    while (i < 400 + seed * 60 || (run.sim.mode !== "swing" && i < 3000)) fly()
    if (run.sim.mode !== "swing") continue
    if (paused) {
      run.holdStill()
      const at = [run.sim.x, run.sim.y, run.sim.vx, run.sim.tick]
      for (let k = 0; k < 180; k++) run.update(1 / 60, false, FRAME)
      assert.deepEqual([run.sim.x, run.sim.y, run.sim.vx, run.sim.tick], at, "still, for as long as the child likes")
      assert.equal(run.sim.mode, "swing")
      run.update(1 / 60, true, FRAME)
      assert.equal(run.waiting, null)
    }
    const falls = run.sim.falls
    for (let k = 0; k < 210; k++) fly()
    if (run.sim.falls > falls && paused) fell += 1
    else if (run.sim.falls > falls) without += 1
  }
  assert.ok(fell <= without + 4, `${fell} falls after a pause, ${without} without`)
})

test("coming back in the air, a tap sets the flight going and is not a catch", () => {
  const run = new Run(level(1), { fur: FURS[0] as (typeof FURS)[number], hat: HATS[0] as (typeof HATS)[number] }, GLOWS[0] as (typeof GLOWS)[number], noHooks, new Sound(null), { calm: () => false })
  const hand = steady(2)
  for (let i = 0; i < 3000 && !(run.sim.mode === "air" && run.sim.chain > 2); i++) run.update(1 / 60, hand(run.sim), FRAME)
  assert.equal(run.sim.mode, "air")
  run.holdStill()
  const x = run.sim.x
  for (let k = 0; k < 60; k++) run.update(1 / 60, false, FRAME)
  assert.equal(run.sim.x, x)
  for (let k = 0; k < 4; k++) run.update(1 / 60, true, FRAME)
  assert.equal(run.sim.mode, "air")
  assert.ok(run.sim.x > x)
})

test("the end card praises a flight, and nothing when nothing was flown", () => {
  assert.equal(endLine({ finished: 0, drops: 0, berries: 0, best: 0 }), null)
  assert.equal(typeof endLine({ finished: 0, drops: 0, berries: 3, best: 0 }), "string")
})
