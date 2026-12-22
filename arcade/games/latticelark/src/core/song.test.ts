import assert from "node:assert/strict"
import { test } from "node:test"

import { Deck } from "./deck.ts"
import { Rng } from "./rng.ts"
import { makeSong, SCALES, SING_BACK, singBack } from "./song.ts"
import { LINES, START } from "../game/lines.ts"

test("every puzzle's tune is its own, comes home at the end, and stays in every bird's voice", () => {
  const seen = new Set<string>()
  for (let seed = 0; seed < 300; seed++) {
    for (const length of [12, 14, 18, 27, 29, 31]) {
      const song = makeSong(seed, length)
      assert.equal(song.length, length)
      assert.ok(song.every((n) => Number.isInteger(n.step) && n.step >= 0 && n.beats > 0))
      for (const scale of Object.values(SCALES)) assert.ok(song.every((n) => scale[n.step] !== undefined))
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

test("nothing the bird says comes back soon", () => {
  const rng = new Rng(6)
  for (const [name, list] of [...Object.entries(LINES), ...Object.entries(START)]) {
    assert.equal(new Set(list).size, list.length, name)
    const deck = new Deck<string>(list)
    const last = new Map<string, number>()
    for (let i = 0; i < 400; i++) {
      const said = deck.draw(rng)
      const gap = i - (last.get(said) ?? Number.NEGATIVE_INFINITY)
      assert.ok(gap > Math.min(list.length - 1, Math.floor(list.length * 0.7)), `${name}: "${said}" after ${gap}`)
      last.set(said, i)
    }
  }
  const all = Object.values(LINES).flat().length + Object.values(START).flat().length
  assert.ok(all >= 60, `${all} lines`)
  for (const say of [...Object.values(LINES).flat(), ...Object.values(START).flat()]) assert.ok(say.length <= 50, `${say.length}: ${say}`)
})
