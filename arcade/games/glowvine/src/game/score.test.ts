// What play says to the score: only names it has, a state once, and the
// signature in its two halves.

import assert from "node:assert/strict"
import { test } from "node:test"

import { SCORE } from "../../../../parts/music/scores/glowvine.ts"
import { type Band, PLACE_STATES, Player } from "./score.ts"
import { Sound } from "./sound.ts"
import { PALETTES, type Look } from "./theme.ts"

function listener(over = () => false) {
  const said: string[] = []
  const levels: Record<string, number>[] = []
  const known = (kind: "states" | "cues" | "sounds", name: string) => assert.ok(name in SCORE[kind], `${kind}: ${name}`)
  const band: Band = {
    to: (state) => {
      known("states", state)
      said.push(`to ${state}`)
      return null
    },
    set: (l) => {
      for (const v of Object.values(l)) assert.ok(v >= 0 && v <= 1)
      levels.push({ ...l })
    },
    cue: (name) => {
      known("cues", name)
      said.push(`cue ${name}`)
    },
    sound: (name, how) => {
      known("sounds", name)
      assert.ok(Number.isInteger(how?.degree ?? 0) && (how?.degree ?? 0) >= 0, name)
      assert.ok((how?.weight ?? 0) <= 1, name)
      said.push(how?.degree === undefined ? name : `${name} ${how.degree}`)
    },
  }
  return { said, levels, sound: new Sound(new Player(band, over, (run) => run())) }
}

test("a sweet release asks and the next catch answers; a plain one does not", () => {
  const { said, sound } = listener()
  sound.attach(1)
  sound.release(1, 1, 1)
  sound.attach(2)
  sound.release(0, 0, 2)
  sound.attach(3)
  sound.release(2, 1, 3)
  sound.attach(4)
  assert.deepEqual(said, ["catch 0", "sweet", "catch 2", "answer", "release", "catch 4", "perfect", "catch 3", "answer"])
})

test("no two places share a music, and tonight's garden has its own", () => {
  const states = Object.values(PLACE_STATES).map((p) => p.state)
  assert.equal(new Set(states).size, 9)
  for (const { state, octave } of Object.values(PLACE_STATES)) {
    const own = SCORE.states[state]
    assert.equal(("scale" in own ? own.scale : SCORE.scale).cents.length, octave, state)
  }
  const systems = states.map((state) => {
    const own = SCORE.states[state]
    return `${("scale" in own ? own.scale : SCORE.scale).name} ${"tempo" in own ? own.tempo : 1}`
  })
  assert.equal(new Set(systems).size, 9, "a system and a pace of its own")
})

test("every place has its music, asked for once however often play reports", () => {
  for (const look of Object.keys(PALETTES) as Look[]) {
    const { said, sound } = listener()
    for (let i = 0; i < 50; i++) sound.stage.state("streak", i / 50, { look, progress: i / 50 })
    assert.equal(said.length, 1, `${look}: ${said}`)
  }
})

test("a flight's states move the levels; the arrival leads itself in, and the flight comes back", () => {
  const { said, levels, sound } = listener()
  const where = { look: "meadow", progress: 0.2 } as const
  sound.stage.state("title")
  sound.stage.state("calm", 0, where)
  sound.stage.state("streak", 1, where)
  sound.stage.state("danger", 0, where)
  sound.stage.state("fall", 0, where)
  assert.deepEqual(levels.map((l) => [l["intensity"], l["danger"]]), [[0.25, 0], [1, 0], [0.25, 1], [0.1, 0]])
  sound.arrive([0, 2, 4, 3, 5, 4, 6, 7, 5, 8, 7])
  sound.stage.state("lantern", 0, where)
  sound.stage.state("results")
  assert.deepEqual(said, ["to dusk", "cue arrive", ...[4, 3, 5, 4, 6, 7, 5, 8, 7].map((d) => `echo ${d}`), "to results"])
})

test("every other thing the hand does is in the score, and none is the same twice running", () => {
  const { said, sound } = listener()
  for (let i = 0; i < 6; i++) {
    for (const act of ["hop", "bump", "puff", "fling", "hoop", "draft", "moonlight", "help", "respawn", "checkpoint", "best", "good", "soft", "click"] as const) sound[act]()
    sound.pop("thorn")
    sound.pop("mist")
    sound.bounce(i * 4)
    sound.berry(i + 1)
    sound.drop(i % 3)
    sound.milestone(i === 5)
  }
  for (const name of ["hop", "fling", "hoop", "draft", "moonlight", "help", "back", "pad", "soft", "thorn", "mist", "bounce"]) {
    const heard = said.filter((s) => s.startsWith(`${name} `))
    assert.equal(heard.length, 6, name)
    for (let i = 1; i < heard.length; i++) assert.notEqual(heard[i], heard[i - 1], name)
  }
})

test("after time is up nothing is asked of the band", () => {
  const { said, sound } = listener(() => true)
  sound.stage.state("shelf")
  sound.attach(1)
  sound.arrive([1, 2])
  assert.deepEqual(said, [])
})

test("at the lantern a flight's tune comes back in the scale it was played in, at every place", () => {
  for (const { state, lantern, arrive } of Object.values(PLACE_STATES)) {
    const [place, end] = [SCORE.states[state], SCORE.states[lantern]]
    const of = (s: object, key: "scale" | "shift") => (key in s ? (s as Record<string, unknown>)[key] : undefined)
    assert.deepEqual(of(end, "scale"), of(place, "scale"), state)
    assert.deepEqual(of(end, "shift"), of(place, "shift"), state)
    assert.equal(SCORE.cues[arrive].next, lantern)
  }
  const degrees = (s: string) => Number(s.split(" ")[1])
  for (const look of Object.keys(PALETTES) as Look[]) {
    const { said, sound } = listener()
    const where = { look, progress: 0.9 }
    sound.stage.state("calm", 0, where)
    const steps = [4, 3, 5, 4, 6, 7, 5, 8, 7]
    for (const step of steps) sound.stage.action({ a: "catch", step, chain: 1, answers: 0 } as never)
    sound.arrive(steps)
    assert.deepEqual(said.filter((s) => s.startsWith("echo ")).map(degrees), said.filter((s) => s.startsWith("catch ")).map(degrees), look)
  }
})
