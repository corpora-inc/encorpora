import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Deck } from "./deck.ts"
import { Rng } from "./rng.ts"
import { makeSong, SING_BACK, singBack } from "./song.ts"
import { HINTS, LINES, RULE, START } from "../game/lines.ts"

test("every puzzle's tune is its own, comes home at the end, and stays in every bird's voice", () => {
  const seen = new Set<string>()
  for (let seed = 0; seed < 300; seed++) {
    for (const length of [12, 14, 18, 27, 29, 31]) {
      const song = makeSong(seed, length)
      assert.equal(song.length, length)
      assert.ok(song.every((n) => Number.isInteger(n.step) && n.step >= 0 && n.beats > 0))
      assert.ok(song.every((n) => n.step <= 12))
      assert.equal(song[length - 1]?.step, 5)
      if (length === 27) seen.add(song.map((n) => n.step).join())
    }
  }
  assert.ok(seen.size > 285, `${seen.size} different`)
  assert.deepEqual(makeSong(4, 27), makeSong(4, 27))
})

test("the song grows by one note for each group, and the bird sings back the end of it", () => {
  const song = makeSong(3, 27)
  assert.deepEqual(singBack(song, 1), song.slice(0, 1))
  assert.deepEqual(singBack(song, 3), song.slice(0, 3))
  assert.deepEqual(singBack(song, 20), song.slice(20 - SING_BACK, 20))
})

const SAID: readonly (readonly [string, readonly string[]])[] = [...Object.entries(LINES), ...Object.entries(RULE), ["start", START], ...Object.entries(HINTS).flatMap(([k, h]) => [[`${k} look`, h.look], [`${k} why`, h.why]] as const)]

test("the bird says everything it has to say before it says any of it again", () => {
  const rng = new Rng(6)
  for (const [name, list] of SAID) {
    assert.equal(new Set(list).size, list.length, name)
    const deck = new Deck<string>(list)
    let before = ""
    for (let round = 0; round < 60; round++) {
      const said = list.map(() => deck.draw(rng))
      assert.equal(new Set(said).size, list.length, `${name}: one said twice in a round`)
      if (list.length > 1) assert.notEqual(said[0], before, name)
      before = said[said.length - 1] as string
    }
  }
})

test("a dozen or more ways to say everything the bird says often, each short enough for its bubble", () => {
  for (const [name, list] of [...Object.entries(LINES).filter(([k]) => k !== "flew"), ["start", START] as const]) assert.ok(list.length >= 12, `${name}: ${list.length}`)
  // The plain rule is said for three wins and no more; the others go on being said.
  for (const [name, list] of Object.entries(RULE)) assert.ok(list.length >= (name === "plain" ? 6 : 12), `${name}: ${list.length}`)
  for (const [name, h] of Object.entries(HINTS)) assert.ok(Math.min(h.look.length, h.why.length) >= (name === "noted" || name === "alone" ? 6 : 12), name)
  for (const [name, list] of Object.entries(LINES)) if (name !== "flew") for (const say of list) assert.doesNotMatch(say, /\b(I flew|I fly|I will fly)\b/i, "only where the bird does fly")
  for (const [name, list] of SAID) for (const say of list) assert.ok(say.length <= 50, `${name}, ${say.length}: ${say}`)
})

test("the game names no amount of time and no amount of points, in any line or any screen", () => {
  const TIME = /\b(minutes?|seconds?|hours?|half an hour|moments? left|points|a day left|hurry up|quick(ly)?|last chance)\b/i
  for (const [, list] of SAID) for (const say of list) assert.doesNotMatch(say, TIME)
  // Every text in the screens' own source, on whatever line it is.
  const source = readFileSync(new URL("../game/app.ts", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "")
  const texts = [...source.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)].map((m) => (m[1] ?? m[2] ?? "").replace(/\$\{[^}]*\}/g, "")).filter((t) => /^[A-Z]/.test(t))
  assert.ok(texts.length > 40, `${texts.length} texts read`)
  for (const text of texts) assert.doesNotMatch(text, /\b(minutes?|seconds?|hours?)\b/i)
})
