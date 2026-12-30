import assert from "node:assert/strict"
import { test } from "node:test"

import { kindOf } from "../core/kinds.ts"
import { Match } from "../core/match.ts"
import { AMERICAN, type Board, readBoard, type Rules } from "../core/rules.ts"
import { ITEMS } from "../wardrobe.ts"
import { type Facts, type Scene, type State, stateOf, tensionOf } from "./scene.ts"
import { centsFromRatio, stepCents } from "../../../../parts/music/tuning.ts"
import { SCORE } from "../../../../parts/music/scores/hopcrown.ts"
import { type Band, keyOf, Sound } from "./sound.ts"

const at = (text: string, rules: Rules = AMERICAN) => new Match(rules, 1, readBoard(text, text.length) as Board)
const facts = (more: Partial<Facts>): Facts => ({ screen: "play", asking: false, match: null, puzzle: false, thinking: false, forced: false, moment: null, ...more })

test("a score is told every state play can be in", () => {
  const fresh = new Match(AMERICAN)
  assert.equal(stateOf(facts({ screen: "home" })), "title")
  assert.equal(stateOf(facts({ screen: "looks" })), "shelf")
  assert.equal(stateOf(facts({ match: fresh })), "calm")
  assert.equal(stateOf(facts({ match: fresh, thinking: true })), "thinking")
  assert.equal(stateOf(facts({ match: fresh, forced: true })), "forced")
  assert.equal(stateOf(facts({ match: fresh, moment: "multihop" })), "multihop")
  assert.equal(stateOf(facts({ match: fresh, moment: "crowning" })), "crowning")
  assert.equal(stateOf(facts({ puzzle: true })), "puzzle")
  assert.equal(stateOf(facts({ screen: "result", asking: true })), "problem")
  assert.equal(stateOf(facts({ screen: "result" })), "card")
  assert.equal(stateOf(facts({ screen: "end" })), "end")
  assert.equal(stateOf(facts({ match: at("rrrr.....................m......") })), "danger")
  for (const [winner, state] of [[1, "win"], [-1, "loss"], [0, "draw"]] as const) {
    const m = new Match(AMERICAN)
    m.over = { winner, why: "stuck" }
    assert.equal(stateOf(facts({ match: m })), state)
  }
})

test("behind means frogs lost, except where losing them wins", () => {
  const text = "r.....r........r..........m....."
  assert.equal(stateOf(facts({ match: at(text) })), "danger")
  assert.notEqual(stateOf(facts({ match: at(text, kindOf("topsy")?.rules as Rules) })), "danger")
})

test("tension rises as frogs go", () => {
  const start = new Match(AMERICAN)
  assert.ok(tensionOf(start) < 0.3)
  const late = new Match(AMERICAN)
  late.board = readBoard("M.............r............m....", 32) as Board
  assert.ok(tensionOf(late) > 0.7)
})

test("every action is told with its weight, sound on or off", () => {
  const sound = new Sound(null)
  const heard: string[] = []
  sound.onCue = (cue, scene) => heard.push(cue.act === "go" ? `go ${scene.pond}` : `${cue.act} ${cue.step} ${scene.pond}`)
  sound.scene({ state: "calm", pond: "rain", tension: 0 })
  sound.over(1, 0)
  sound.over(1, 1)
  sound.call()
  sound.tap("go")
  assert.deepEqual(heard, ["hop 0 rain", "hop 1 rain", "call 2 rain", "go rain"])
})

/** A band that writes down what it is asked. */
function listener() {
  const said: string[] = []
  const levels: Record<string, number> = {}
  const band: Band = {
    to: (state) => {
      said.push(`to ${state}`)
      return null
    },
    set: (l) => void Object.assign(levels, l),
    cue: (name) => void said.push(`cue ${name}`),
    sound: (name, how) => void said.push(`${name} ${how?.degree ?? 0}`),
    desk: () => null,
    beat: () => null,
  }
  return { said, levels, sound: new Sound(band) }
}
const scene = (state: State, more: Partial<Scene> = {}): Scene => ({ state, pond: "morning", tension: 0, ...more })

test("each pond has its own music, and it changes the moment another is worn", () => {
  const { said, sound } = listener()
  for (const pond of ITEMS.filter((i) => i.shelf === "ponds").map((i) => i.id)) {
    said.length = 0
    for (const state of ["calm", "thinking", "forced", "calm"] as const) sound.scene(scene(state, { pond }), 0.02)
    assert.deepEqual(said, [`to ${pond}`], "asked for once, whatever the turn brings")
  }
})

test("the music follows the game: behind, a crown near, a win, the card, a problem", () => {
  const { said, levels, sound } = listener()
  sound.scene(scene("title"), 0.02)
  sound.scene(scene("calm"), 0.02)
  assert.equal(levels["danger"], 0)
  for (let i = 0; i < 150; i++) sound.scene(scene("danger", { tension: 0.6 }), 1 / 60)
  assert.equal(levels["danger"], 1)
  assert.ok((levels["intensity"] as number) > 0.7)
  sound.scene(scene("calm", { crowning: true }), 0.02)
  assert.equal(levels["progress"], 1)
  sound.win()
  sound.scene(scene("win"), 0.02)
  sound.scene(scene("card"), 0.02)
  sound.scene(scene("problem"), 0.02)
  sound.scene(scene("card"), 0.02)
  sound.scene(scene("calm"), 0.02)
  assert.deepEqual(said, ["to title", "to morning", "cue win", "to problem", "to shelf", "to morning"])
})

test("the rival's hops have a voice of their own, and every action is in the score", () => {
  const { said, sound } = listener()
  sound.over(1, 2)
  sound.over(-1, 0)
  sound.land(-1, 1)
  sound.crown(-1)
  assert.deepEqual(said, ["hop 2", "hop-far 0", "land-far 4", "cue crown-far"])
  for (const [name, act] of Object.entries({ pick: () => sound.pick(1), down: () => sound.down(), call: () => sound.call(), leap: () => sound.leap(1, 1), splash: () => sound.splash(true), dry: () => sound.dry(), grand: () => sound.grand(3), sing: () => sound.chorus(2), no: () => sound.no(), stuck: () => sound.stuck(1), tie: () => sound.tie(), water: () => sound.plip(), back: () => sound.back(), hint: () => sound.hint(), loss: () => sound.lose(), flower: () => sound.flower(1), gift: () => sound.good(), soft: () => sound.soft(), step: () => sound.step(), on: () => sound.tap("on"), off: () => sound.tap("off"), go: () => sound.tap("go") })) {
    said.length = 0
    act()
    assert.equal(said.length, 1, name)
  }
})

test("every croak and every rival's voice is a note of what is playing: on each pond, in its own key and scale, and after a win or a loss", () => {
  const { sound } = listener()
  const sung: number[] = []
  sound.onSung = (from, to) => sung.push(from, to)
  // Heard where there is a desk to sing into: here one that goes nowhere.
  const param = () => new Proxy({ value: 0 }, { get: () => () => param() })
  const node = (): unknown => new Proxy({}, { get: (_t, k) => (k === "connect" ? () => node() : k === "disconnect" || k === "start" || k === "stop" ? () => {} : param()), set: () => true })
  const ctx = { currentTime: 0, createOscillator: node, createGain: node, createBiquadFilter: node }
  ;(sound as unknown as { band: { desk: () => unknown } }).band.desk = () => ({ ctx, effects: node(), room: node() })
  const all = () => {
    for (let i = 0; i < 12; i++) {
      sound.pick(1)
      sound.pick(-1)
      sound.call()
      sound.dry()
      sound.no()
      sound.stuck(-1)
      sound.chorus(5)
      sound.crown(1)
      sound.grand(4)
      for (const id of ["dabble", "dozer", "zizz", "nibble", "mossback", "tumble", "duskwing", "moonfin"] as const) sound.speak(id)
    }
  }
  const inKey = (state: keyof typeof SCORE.states) => {
    const s = SCORE.states[state] as { scale?: typeof SCORE.scale; shift?: number }
    const scale = s.scale ?? SCORE.scale
    const steps = Array.from({ length: 5 }, (_, i) => stepCents(scale, i))
    assert.ok(sung.length > 500)
    for (const hz of sung) {
      const cents = (((centsFromRatio(hz, SCORE.tonic) - (s.shift ?? 0)) % 1200) + 1200) % 1200
      assert.ok(steps.some((x) => Math.min(Math.abs(cents - x), 1200 - Math.abs(cents - x)) < 1), `${state}: ${Math.round(hz)} Hz is ${Math.round(cents)} cents over its home`)
    }
    sung.length = 0
  }
  const homes = new Set<number>()
  for (const pond of ITEMS.filter((i) => i.shelf === "ponds").map((i) => i.id)) {
    sound.scene(scene("calm", { pond }), 0.02)
    all()
    inKey(pond as keyof typeof SCORE.states)
    homes.add(Math.round(keyOf(pond).home))
  }
  assert.ok(homes.size >= 6, "the home note moves from pond to pond")
  // Another pond is put on: until its music comes in, the old one's key holds.
  const heard = (sound as unknown as { band: { beat: () => { state: string } | null } }).band
  heard.beat = () => ({ state: "morning" })
  sound.scene(scene("calm", { pond: "spring" }), 0.02)
  sung.length = 0
  all()
  inKey("morning")
  heard.beat = () => null
  sound.lose()
  sound.scene(scene("loss"), 0.02)
  sung.length = 0
  all()
  inKey("loss")
  sound.win()
  sound.scene(scene("win"), 0.02)
  sung.length = 0
  all()
  inKey("win")
})
