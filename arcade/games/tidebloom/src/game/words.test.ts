import assert from "node:assert/strict"
import { test } from "node:test"

import { Rng } from "../core/rng.ts"
import { type Facts, WHEN, WORDS, type WordKind, Words } from "./words.ts"

/** So many things are so that every line is true, but those of one piece alone. */
const ALL: Facts = { pieces: 2, cross: true, beside: true, friends: 3, asleep: 0, tiles: 0, open: 0, filled: 1, moves: 99, lines: 99 }
const kinds = Object.keys(WORDS) as WordKind[]

test("everything said often has a dozen forms or more, short enough for a small pool", () => {
  for (const kind of kinds) {
    const lines: readonly string[] = WORDS[kind]
    assert.ok(lines.length >= 12, kind)
    assert.equal(new Set(lines).size, lines.length, kind)
    for (const line of lines) assert.ok(line.length <= 24, line)
  }
})

test("no line comes again until all the others of its kind have been, nor twice running", () => {
  const rng = new Rng(5)
  const words = new Words(() => rng.next())
  for (const kind of kinds) {
    const n = WORDS[kind].filter((line) => WHEN[line]?.(ALL) ?? true).length
    const said = Array.from({ length: n * 20 }, () => words.say(kind, ALL))
    for (let round = 0; round < 20; round++) assert.equal(new Set(said.slice(round * n, round * n + n)).size, n, kind)
    for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1])
  }
})

test("with nothing special so, there are still a dozen true lines of each kind, none again until the others have been", () => {
  const rng = new Rng(8)
  const words = new Words(() => rng.next())
  for (const kind of kinds) {
    const plain = WORDS[kind].filter((line) => WHEN[line] === undefined)
    assert.ok(plain.length >= (kind === "double" ? 10 : 12), `${kind}: ${plain.length}`)
    const said = Array.from({ length: plain.length * 10 }, () => words.say(kind))
    for (let r = 0; r < 10; r++) assert.deepEqual(new Set(said.slice(r * plain.length, (r + 1) * plain.length)), new Set(plain))
    for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1], kind)
  }
})

test("each line that is not always true is said when it is, and never when it is not", () => {
  const lines = kinds.flatMap((kind) => WORDS[kind] as readonly string[])
  for (const line of Object.keys(WHEN)) assert.ok(lines.includes(line), line)
  const cases: [WordKind, Facts, string[], string[]][] = [
    ["double", { cross: true }, ["Criss-cross!"], ["Side by side!"]],
    ["double", { beside: true }, ["Side by side!"], ["Criss-cross!"]],
    ["double", {}, [], ["Side by side!", "Criss-cross!"]],
    ["won", { friends: 0, asleep: 0, tiles: 4 }, ["Hooray!"], ["Everyone's awake!", "Off they swim!", "Home to the cove!", "Wide awake!", "Fins up!", "All clear!"]],
    ["won", { friends: 1, asleep: 1, tiles: 4 }, ["Home to the cove!"], ["Everyone's awake!", "Off they swim!"]],
    ["won", { friends: 3, asleep: 0, tiles: 0 }, ["Everyone's awake!", "Off they swim!", "All clear!"], []],
    ["run", { moves: 9, lines: 1 }, ["What a swim!"], ["Good long swim!", "Waves and waves!", "A sea of splashes!", "Splashing run!"]],
    ["run", { moves: 90, lines: 30 }, ["Good long swim!", "A sea of splashes!"], []],
    ["full", { open: 20, filled: 0.6 }, ["No room!"], ["Not a gap left!", "Full to the brim!", "Packed in tight!", "What a full pool!"]],
    ["full", { open: 9, filled: 0.5, pieces: 1 }, ["This one won't fit!", "No room!"], ["None of these fit!", "These are too big!", "Too snug for these!"]],
    ["full", { open: 9, filled: 0.5, pieces: 2 }, ["None of these fit!"], ["This one won't fit!", "Where would it go?", "No gap this shape!"]],
    ["full", { open: 4, filled: 0.9 }, ["Packed in tight!"], ["Not a gap left!", "Wall to wall!"]],
  ]
  const words = new Words()
  for (const [kind, facts, yes, no] of cases) {
    const said = new Set(Array.from({ length: 100 }, () => words.say(kind, facts)))
    for (const line of yes) assert.ok(said.has(line), `${line} is true`)
    for (const line of no) assert.ok(!said.has(line), `${line} is not true`)
  }
})
