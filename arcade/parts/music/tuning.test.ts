import assert from "node:assert/strict"
import { test } from "node:test"

import { aeolian, ionian, maqamRast, thaatBhairav } from "./book/modes.ts"
import { centsBetween, centsToRatio, freqFromCents, midiToFreq } from "./book/tuning.ts"
import { asWritten, centsFromRatio, EQUAL, inShruti, JUST, MEANTONE, PYTHAGOREAN, PYTHAGOREAN_COMMA, pureChord, ratios, rotated, roughness, SYNTONIC_COMMA, stepCents, tuned, VALLOTTI, WERCKMEISTER } from "./tuning.ts"
import * as world from "./world.ts"

const near = (a: number, b: number, by = 0.01, what = "") => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`)

test("the textbook's intervals", () => {
  near(centsFromRatio(3, 2), 701.955, 0.001)
  near(centsFromRatio(5, 4), 386.3137, 0.001)
  near(centsFromRatio(81, 64), 407.82, 0.001)
  near(centsFromRatio(7, 4), 968.8259, 0.001)
  near(PYTHAGOREAN_COMMA, 23.46, 0.001)
  near(SYNTONIC_COMMA, 21.5063, 0.001)
  near(centsToRatio(centsFromRatio(7, 6)), 7 / 6, 1e-12)
  near(midiToFreq(60), 261.6256, 0.001)
  near(centsBetween(440, freqFromCents(701.955, 440)), 701.955, 1e-9)
})

test("the old temperaments, against their published cents", () => {
  const twelve = (t: { semitone: (n: number) => number }) => Array.from({ length: 12 }, (_, i) => t.semitone(i))
  const same = (got: number[], want: number[], what: string) => {
    for (const [i, w] of want.entries()) near(got[i] as number, w, 0.06, `${what} ${i}`)
  }
  // Werckmeister III and quarter-comma meantone as every table has them.
  same(twelve(WERCKMEISTER), [0, 90.225, 192.18, 294.135, 390.225, 498.045, 588.27, 696.09, 792.18, 888.27, 996.09, 1092.18], "Werckmeister")
  same(twelve(MEANTONE), [0, 76.05, 193.16, 310.26, 386.31, 503.42, 579.47, 696.58, 772.63, 889.74, 1006.84, 1082.89], "meantone")
  same(twelve(VALLOTTI), [0, 94.135, 196.09, 298.045, 392.18, 501.955, 592.18, 698.045, 796.09, 894.135, 1000, 1090.225], "Vallotti")
  same(twelve(EQUAL), [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100], "equal")
  near(PYTHAGOREAN.semitone(4), 407.82)
  near(JUST.semitone(16), 1200 + 386.314)
})

test("a mode takes a temperament, a maqam keeps its own notes", () => {
  near(tuned(ionian, JUST).cents[2] as number, 386.314)
  near(tuned(aeolian, PYTHAGOREAN).cents[2] as number, 294.135)
  assert.throws(() => tuned(maqamRast, JUST), /asWritten/)
  // Rast's third is neither major nor minor.
  near(asWritten(maqamRast).cents[2] as number, 350)
  near(inShruti(thaatBhairav).cents[1] as number, 111.731)
  assert.throws(() => ratios("wrong", [[1, 1], [3, 2], [5, 4]]), /go up/)
})

test("steps go on above the octave and below the tonic, and a scale turns", () => {
  const s = tuned(ionian, JUST)
  near(stepCents(s, 7), 1200)
  near(stepCents(s, -1), 1088.269 - 1200)
  near(rotated(s, 5).cents[2] as number, 315.641)
  near(stepCents(world.bohlenPierce, 9), centsFromRatio(3, 1))
})

test("a chord is pure, and stays where the scale's notes are", () => {
  const s = tuned(ionian, JUST)
  const is = (steps: number[], want: readonly (readonly [number, number])[]) => {
    for (const [i, c] of pureChord(s, steps, 5).entries()) near(c, centsFromRatio(...(want[i] as [number, number])), 0.001, `${steps} ${i}`)
  }
  is([0, 2, 4], [[1, 1], [5, 4], [3, 2]])
  is([3, 5, 7], [[4, 3], [5, 3], [2, 1]])
  // The second step's minor chord: its root gives way by a comma, to 10/9, so that the other two need not.
  is([1, 3, 5], [[10, 9], [4, 3], [5, 3]])
  // A fifth chord with its seventh takes the harmonic seventh when sevens are allowed.
  near((pureChord(s, [4, 6, 8, 10], 7)[3] as number) - (pureChord(s, [4, 6, 8, 10], 7)[0] as number), centsFromRatio(7, 4), 0.001)
})

test("round and round the comma's trap, the key does not drift", () => {
  const s = tuned(ionian, JUST)
  for (let i = 0; i < 100; i++) for (const c of [[0, 2, 4], [5, 7, 9], [1, 3, 5], [4, 6, 8]]) pureChord(s, c, 5)
  near(pureChord(s, [0, 2, 4], 5)[0] as number, 0, 1e-9)
})

test("a neutral scale's chords are left as they are", () => {
  const s = world.slendro
  const [root, , top] = pureChord(s, [0, 2, 3], 7)
  near(root as number, 0, 40)
  assert.ok(Number.isFinite(top))
})

test("pure is smoother than a piano, by the ear's own measure", () => {
  const chord = (cents: number[]) => roughness(cents.map((c) => freqFromCents(c, 262)))
  assert.ok(chord([0, 386.314, 701.955]) < chord([0, 400, 700]) * 0.9)
})

test("every system in the world goes up from 1/1 and stays within its period", () => {
  for (const [name, s] of Object.entries(world)) {
    if (typeof s === "function") continue
    assert.equal(s.cents[0], 0, name)
    for (let i = 1; i < s.cents.length; i++) assert.ok((s.cents[i] as number) > (s.cents[i - 1] as number), name)
    assert.ok((s.cents.at(-1) as number) < s.period, name)
  }
  near(world.pelog.cents[6] as number, 968.826)
  near(world.slendro.cents[3] as number, 764.916)
})
