import assert from "node:assert/strict"
import { test } from "node:test"

import { saveFaults } from "../../../parts/save/index.ts"
import { twoVisits } from "../../../parts/seam/fake.ts"
import { jsonBytes } from "../../../kit/src/contract.ts"
import { fullSave } from "./full.ts"
import { Seam } from "./game/seam.ts"
import { emptySave, fitSave, mergeSaves, readSave, recordFinish, SAVE, SAVE_LIMIT } from "./save.ts"
import { PHYSICS_VERSION } from "./sim/tape.ts"

const ghost = (n: number) => ({ tape: Array.from({ length: n * 2 }, (_, i) => (i % 2 === 0 ? 3 + (i % 7) : (i / 2) % 3)), car: "scout", paint: "tomato", wheels: "classic", decal: "none", boost: 0 })

test("a stale save merges to the better of each", () => {
  const ours = emptySave()
  const theirs = emptySave()
  recordFinish(ours, 0, 2, 2000, ghost(10))
  recordFinish(theirs, 0, 3, 2100, ghost(12))
  recordFinish(theirs, 1, 1, 3000, ghost(5))
  ours.own.push("paint-lime")
  theirs.own.push("wheels-star")
  theirs.decals.push("bolt")
  ours.paint = "lime"
  theirs.paint = "grape"
  ours.hint = 1
  theirs.hint = 2
  const merged = mergeSaves(ours, theirs)
  assert.equal(merged.lv["0"]?.s, 3, "most stars")
  assert.equal(merged.lv["0"]?.t, 2000, "fastest time")
  assert.ok(merged.lv["0"]?.g, "with the fastest run's ghost")
  assert.equal(merged.lv["1"]?.t, 3000, "levels only one side has")
  assert.deepEqual([...merged.own].sort(), ["paint-lime", "wheels-star"])
  assert.ok(merged.decals.includes("bolt"))
  assert.equal(merged.paint, "lime", "our choices")
  assert.equal(merged.hint, 3)
})

test("a finish keeps the best time and never loses stars", () => {
  const save = emptySave()
  assert.equal(recordFinish(save, 3, 1, 3000, ghost(4)), true)
  assert.equal(recordFinish(save, 3, 3, 3100, ghost(4)), false)
  assert.equal(save.lv["3"]?.s, 3)
  assert.equal(save.lv["3"]?.t, 3000)
  assert.equal(recordFinish(save, 3, 2, 2900, ghost(4)), true)
  assert.equal(save.lv["3"]?.s, 3)
})

test("whatever is stored is read safely", () => {
  assert.deepEqual(readSave(null), emptySave())
  assert.deepEqual(readSave("nonsense"), emptySave())
  const odd = readSave({ lv: { "0": { s: 9, t: 100, g: "!!", gv: PHYSICS_VERSION }, "999": { s: 1, t: 1 }, x: 3 }, car: 7, own: ["a", 5, "a"], boost: 99 })
  assert.equal(odd.lv["0"]?.s, 3)
  assert.equal(odd.lv["0"]?.g, undefined, "a broken ghost is dropped")
  assert.equal(odd.lv["999"], undefined)
  assert.equal(odd.car, "scout")
  assert.deepEqual(odd.own, ["a"])
  assert.equal(odd.boost, 5)
  // Ghosts from older physics are dropped; the times stay.
  const old = readSave({ lv: { "2": { s: 2, t: 500, g: "4.8", gv: PHYSICS_VERSION + 1 } } })
  assert.equal(old.lv["2"]?.t, 500)
  assert.equal(old.lv["2"]?.g, undefined)
})

test("a full save of long ghosts fits under the kit's limit, keeping every star", () => {
  const save = emptySave()
  for (let i = 0; i < 24; i++) recordFinish(save, i, 3, 4000 + i, ghost(400))
  assert.ok(JSON.stringify(save).length > SAVE_LIMIT, "the test starts over the limit")
  const fitted = fitSave(save)
  assert.ok(new TextEncoder().encode(JSON.stringify(fitted)).length <= SAVE_LIMIT)
  for (let i = 0; i < 24; i++) assert.equal(fitted.lv[String(i)]?.s, 3)
  assert.ok(Object.values(fitted.lv).some((l) => l.g), "some ghosts stay")
})

test("a best time carries its physics version: under new physics the first finish is the new best, with its ghost; stars stay", () => {
  const save = readSave({ lv: { "4": { s: 3, t: 1000, tv: PHYSICS_VERSION - 1 } } })
  assert.equal(save.lv["4"]?.tv, PHYSICS_VERSION - 1, "the version is read back")
  assert.equal(recordFinish(save, 4, 1, 3000, ghost(6)), true, "slower, but the old time was other physics")
  assert.equal(save.lv["4"]?.t, 3000)
  assert.equal(save.lv["4"]?.tv, PHYSICS_VERSION)
  assert.equal(save.lv["4"]?.gv, PHYSICS_VERSION, "its ghost is recorded")
  assert.ok(save.lv["4"]?.g)
  assert.equal(save.lv["4"]?.s, 3, "stars stay")
  assert.equal(recordFinish(save, 4, 1, 3100, ghost(6)), false, "now times compare as usual")

  // A save from before versions were kept on times: its ghost's version stands for it, else none.
  const older = readSave({ lv: { "1": { s: 2, t: 900, g: "4.8", gv: PHYSICS_VERSION }, "2": { s: 2, t: 900 } } })
  assert.equal(older.lv["1"]?.tv, PHYSICS_VERSION)
  assert.equal(older.lv["2"]?.tv, undefined)
  assert.equal(recordFinish(older, 2, 1, 5000, ghost(3)), true)
})

test("a merge keeps the time from the current physics over a faster one from older physics", () => {
  const ours = emptySave()
  recordFinish(ours, 0, 1, 3000, ghost(4))
  const theirs = readSave({ lv: { "0": { s: 3, t: 1000, tv: PHYSICS_VERSION - 1 } } })
  const merged = mergeSaves(ours, theirs)
  assert.equal(merged.lv["0"]?.t, 3000)
  assert.equal(merged.lv["0"]?.s, 3)
  assert.equal(mergeSaves(theirs, ours).lv["0"]?.t, 3000, "either way round")
})

test("stunts landed are kept and merged", () => {
  const save = readSave({ stunts: 12 })
  assert.equal(save.stunts, 12)
  assert.equal(readSave({ stunts: -4 }).stunts, 0)
  const other = emptySave()
  other.stunts = 30
  assert.equal(mergeSaves(save, other).stunts, 30)
})

test("a save from before the wild canyons still loads, whole", () => {
  const old = { v: 1, lv: { "0": { s: 3, t: 1950, tv: 3, g: "6o9", gv: 3, gc: "hopper" }, "7": { s: 2, t: 5000, tv: 3 } }, car: "hopper", paint: "lime", wheels: "star", decal: "bolt", own: ["paint-lime"], decals: ["none", "bolt"], hint: 3, boost: 1.5, stunts: 31 }
  const save = readSave(old)
  assert.equal(save.wild, 0)
  assert.equal(save.lv["0"]?.s, 3)
  assert.equal(save.lv["7"]?.s, 2)
  assert.equal(save.lv["0"]?.g, undefined, "a ghost from older physics is let go")
  assert.deepEqual([save.car, save.paint, save.wheels, save.decal, save.stunts], ["hopper", "lime", "star", "bolt", 31])
  assert.equal(mergeSaves({ ...save, wild: 4 }, save).wild, 4)
})

test("a run stopped past a flag goes on exactly where it was; a broken one is let go", async () => {
  const { LevelRun } = await import("./game/play.ts")
  const { Sound } = await import("./game/sound.ts")
  const { LEVELS } = await import("./levels.ts")
  const { VEHICLES } = await import("./sim/vehicles.ts")
  const { PAINTS, WHEELS } = await import("./game/theme.ts")
  const { decodeTape, encodeTape } = await import("./sim/tape.ts")
  const quiet = new Sound(null)
  const look = { paint: PAINTS[0] as (typeof PAINTS)[number], wheels: WHEELS[0] as (typeof WHEELS)[number], decal: "none" }
  const frame = { width: 390, height: 844, safeTop: 0, safeBottom: 0 }
  const level = LEVELS[1] as (typeof LEVELS)[number]
  let kept = ""
  let where = 0
  let colours = -1
  const hooks = { onFinish: () => {}, onStunt: () => {}, onCrash: () => {}, onStart: () => {}, onGate: () => {}, onSettled: () => {}, others: () => [], onCheckpoint: () => {} }
  const first: InstanceType<typeof LevelRun> = new LevelRun(level, VEHICLES[0] as (typeof VEHICLES)[number], look, 0, null, { ...hooks, onCheckpoint: () => {
    kept ||= encodeTape(first.tape)
    where ||= first.state.x
    if (colours < 0) colours = first.ribbon.colours
  } }, quiet, { reducedMotion: () => true })
  for (let t = 0; t < 60 * 60 && !kept; t++) first.update(1 / 60, 1, t * 16, frame)
  assert.ok(kept)
  const save = readSave({ ...emptySave(), mid: { i: 1, g: kept, gv: PHYSICS_VERSION, gc: "scout", gb: 0, n: 2 } })
  const tape = decodeTape(save.mid?.g ?? "")
  assert.ok(tape)
  const again = new LevelRun(level, VEHICLES[0] as (typeof VEHICLES)[number], look, 0, null, hooks, quiet, { reducedMotion: () => true }, { tape, attempts: 2 })
  assert.ok(Math.abs(again.state.x - where) < 0.5, `at ${again.state.x}, was at ${where}`)
  assert.ok(colours > 0 && again.ribbon.colours === colours, `a ribbon of ${colours}, and ${again.ribbon.colours} on coming back`)
  const still = again.state.x
  again.update(1 / 60, 0, 0, frame)
  assert.equal(again.state.x, still, "it waits for a pedal")
  for (let t = 1; t < 30; t++) again.update(1 / 60, 1, t * 16, frame)
  assert.ok(again.state.x > still + 1)
  assert.equal(readSave({ ...emptySave(), mid: { i: 1, g: "!!", gv: PHYSICS_VERSION } }).mid, null)
  assert.equal(readSave({ ...emptySave(), mid: { i: 1002, g: kept, gv: PHYSICS_VERSION } }).mid, null)
  assert.equal(readSave({ ...emptySave(), mid: { i: 1, g: kept, gv: PHYSICS_VERSION - 2 } }).mid, null)
  // From the roads before these: the flag is kept where the same drive still ends on one.
  const before = readSave({ ...emptySave(), mid: { i: 1, g: kept, gv: PHYSICS_VERSION - 1, gc: "scout", gb: 0, n: 2 } }).mid
  assert.ok(before, "it is still there to be tried")
  const goOn = (inputs: readonly number[]) => new LevelRun(level, VEHICLES[0] as (typeof VEHICLES)[number], look, 0, null, hooks, quiet, { reducedMotion: () => true }, { tape: inputs, attempts: 2, before: true })
  const same = goOn(tape)
  assert.ok(same.held && !same.newRoad && Math.abs(same.state.x - where) < 0.5, "set down at the same flag")
  // A drive that ended on a flag of the old road, and ends between flags on this one.
  const moved = goOn([(tape[0] as number) + 90, 1])
  assert.ok(moved.newRoad && !moved.held && moved.state.x < 1, "at the start, with the sign")
  assert.equal(moved.missesAtStart, 0)
})

test("the finish is reported on the tick the flag is crossed, before the flourish and the card", async () => {
  const { LevelRun } = await import("./game/play.ts")
  const { Sound } = await import("./game/sound.ts")
  const { LEVELS } = await import("./levels.ts")
  const { VEHICLES } = await import("./sim/vehicles.ts")
  const { PAINTS, WHEELS } = await import("./game/theme.ts")
  const look = { paint: PAINTS[0] as (typeof PAINTS)[number], wheels: WHEELS[0] as (typeof WHEELS)[number], decal: "none" }
  let finished = 0
  let settled = 0
  const run = new LevelRun(LEVELS[0] as (typeof LEVELS)[number], VEHICLES[0] as (typeof VEHICLES)[number], look, 0, null, { onFinish: () => finished++, onSettled: () => settled++, onStunt: () => {}, onCrash: () => {}, onStart: () => {}, onGate: () => {}, onCheckpoint: () => {}, others: () => [] }, new Sound(null), { reducedMotion: () => true })
  const frame = { width: 390, height: 844, safeTop: 0, safeBottom: 0 }
  let now = 1000
  const frames = (input: number) => {
    now += 1000 / 60
    run.update(1 / 60, input, now, frame)
  }
  while (run.status !== "finished" && now < 90_000) frames(1)
  // The page closes here, or the child taps away: the win is already in hand.
  assert.deepEqual([finished, settled], [1, 0])
  for (let t = 0; t < 120; t++) frames(0)
  assert.deepEqual([finished, settled], [1, 1])
})

test("nothing a child has or chose is lost between two visits, a refused store or a failed load", async () => {
  assert.deepEqual(saveFaults(SAVE, fullSave()), [])
  const held = await twoVisits(fullSave(), (arcade) => new Seam(arcade))
  assert.deepEqual(JSON.parse(JSON.stringify(held)), JSON.parse(JSON.stringify(fullSave())))
})

test("the host takes every save there is: plain JSON, for a new child, after a finish and with everything set", () => {
  const finished = emptySave()
  recordFinish(finished, 0, 2, 2000, ghost(10))
  for (const save of [emptySave(), readSave({}), readSave({ mid: "nonsense" }), finished, fitSave(finished), fullSave(), mergeSaves(emptySave(), fullSave())]) assert.ok(jsonBytes(save) !== null, JSON.stringify(save).slice(0, 200))
})
