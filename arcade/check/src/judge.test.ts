import assert from "node:assert/strict"
import { test } from "node:test"

import { judgeSound } from "./judge.ts"
import type { SoundReport } from "./sound.ts"

const sound = (extra: Partial<SoundReport>): SoundReport => ({
  game: "g", seconds: 60, playSeconds: 50, peakDb: -9, clippedSamples: 0, lufs: -25, silentShare: 0.5, lostSeconds: 0, fingerprint: null, ...extra,
})

test("half of play silent passes a game of effects, and fails one that says it has a score", () => {
  assert.deepEqual(judgeSound({ sound: sound({}) }, {}).problems, [])
  assert.deepEqual(judgeSound({ sound: sound({}) }, { music: true }).problems, ["silent for 50% of play; at most 20% with a score"])
  assert.deepEqual(judgeSound({ sound: sound({ silentShare: 0.1 }) }, { music: true }).problems, [])
  assert.deepEqual(judgeSound({ sound: sound({ silentShare: 0.95 }) }, {}).problems, ["silent for 95% of play; at most 90%"])
})

test("clipping, and too quiet or too loud, are each said; too little play is not judged", () => {
  assert.match(judgeSound({ sound: sound({ clippedSamples: 3 }) }, {}).problems.join(), /^3 samples clipped/)
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -45 }) }, {}).problems, ["-45 LUFS is too quiet; at least -40"])
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -8 }) }, {}).problems, ["-8 LUFS is too loud; at most -12"])
  assert.match(judgeSound({ sound: sound({ playSeconds: 2, clippedSamples: 3 }) }, {}).problems.join(), /^only 2 s of play/)
})
