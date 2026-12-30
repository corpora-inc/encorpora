import assert from "node:assert/strict"
import { test } from "node:test"

import { orchard } from "../../../../parts/music/scores/plumrow.ts"
import { ITEMS } from "../wardrobe.ts"
import { type Band, Sound } from "./sound.ts"

/** A band that writes down what it was asked, and knows the score's names. */
function listening() {
  const told: string[] = []
  const heard = new Set<string>()
  const score = orchard("morning")
  const known = (kind: "states" | "cues" | "sounds", name: string) => assert.ok(Object.hasOwn(score[kind], name), `the score has no ${kind} "${name}"`)
  const sound = new Sound((id) => {
    told.push(`orchard ${id}`)
    return {
      to: (s) => {
        known("states", s)
        told.push(`to ${s}`)
        return null
      },
      set: (levels) => {
        for (const v of Object.values(levels)) assert.ok(v >= 0 && v <= 1)
      },
      cue: (c) => {
        known("cues", c)
        // Which of its several ways has nothing to say here.
        heard.add(c)
        told.push(`cue ${c.replace(/\d$/, "")}`)
      },
      sound: (s, how) => {
        known("sounds", s)
        told.push(`${s}${how?.degree === undefined ? "" : ` ${how.degree}`}`)
      },
      stop: () => {
        told.push("stop")
      },
      dispose: () => {
        told.push("let go")
      },
      desk: () => null,
    } satisfies Band
  })
  return { sound, told, heard }
}

test("a moment that comes often never sounds the same twice running", () => {
  const { sound } = listening()
  const ways = ["a", "b", "c"]
  const seen = new Set<string>()
  let last = ""
  for (let i = 0; i < 200; i++) {
    const way = sound.way("win", ways)
    assert.notEqual(way, last)
    last = way
    seen.add(way)
  }
  assert.equal(seen.size, 3)
})

test("a loss has three tunes, as a win has, and what comes at every new game is not one tune either", () => {
  const { sound, heard } = listening()
  sound.setTune("morning")
  sound.setState("calm")
  for (let i = 0; i < 60; i++) for (const act of ["win", "lose", "shared", "tumble", "gift"] as const) sound[act]()
  const ways = (name: string) => [...heard].filter((c) => c.replace(/\d$/, "") === name).length
  assert.deepEqual(["win", "lose", "shared", "tumble", "gift"].map(ways), [3, 3, 2, 3, 2])
})

test("every action has its sound in the score", () => {
  const { sound, told } = listening()
  sound.setTune("morning")
  sound.setState("calm")
  told.length = 0
  sound.land(2, 9, true, 1)
  sound.land(2, 1, false, -1)
  for (const act of ["drop", "no", "pull", "dew", "undo", "hint", "tumble", "gift", "soft", "click", "win", "lose", "shared"] as const) sound[act]()
  sound.bounce(1)
  sound.aim(8)
  sound.jar(23)
  sound.place(0, 3, false, true)
  sound.place(2, 3, true, false)
  sound.speak("nodkin", "Zzz")
  assert.equal(told.length, 20)
  assert.deepEqual(told.slice(-2), ["place 6", "their-place 8"], "a level row runs along; any other goes as the row does")
})

test("the music follows the game, and an ending is danced once, not again after a problem", () => {
  const { sound, told } = listening()
  sound.setTune("morning")
  sound.setState("calm")
  sound.setState("calm")
  sound.setState("danger")
  sound.lose()
  const answered = sound.ask()
  answered()
  sound.setState("calm")
  assert.deepEqual(told, ["orchard morning", "to title", "to calm", "to danger", "cue lose", "to asking", "to after", "to calm"])
  sound.setState("end")
  assert.equal(told.at(-1), "stop")
})

test("the title's own game ends without a dance, and a new orchard takes over where the old one stood", () => {
  const { sound, told } = listening()
  sound.setTune("morning")
  sound.win()
  sound.lose()
  sound.setState("shelf")
  sound.setTune("morning")
  sound.setTune("frost")
  assert.deepEqual(told, ["orchard morning", "to title", "to shelf", "let go", "orchard frost", "to shelf"])
  sound.setTune("morning")
  assert.deepEqual(told.slice(6), ["let go", "orchard morning", "to shelf"], "never more than one is held")
})

test("every orchard a child can put on has a home of its own", () => {
  const orchards = ITEMS.filter((i) => i.shelf === "orchard")
  assert.equal(new Set(orchards.map((i) => orchard(i.id).tonic)).size, orchards.length)
})

test("an orchard won from the basket plays at once, however the game ended", () => {
  for (const end of ["win", "lose", "shared"] as const) {
    const { sound, told } = listening()
    sound.setTune("morning")
    sound.setState("calm")
    sound[end]()
    sound.ask()()
    told.length = 0
    sound.gift()
    sound.setTune("frost")
    assert.deepEqual(told, ["cue gift", "let go", "orchard frost", "to after"], end)
  }
  const { sound, told } = listening()
  sound.setTune("morning")
  sound.setState("end")
  sound.setTune("frost")
  assert.equal(told.filter((t) => t.startsWith("to ")).length, 1, "and nothing begins once time is up")
})
