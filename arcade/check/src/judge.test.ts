import assert from "node:assert/strict"
import { test } from "node:test"

import { judgeOffers, judgePilot, judgeSound, pilotRounds, pilotSeconds } from "./judge.ts"
import type { Summary } from "./play.ts"
import type { SoundReport } from "./sound.ts"

const sound = (extra: Partial<SoundReport>): SoundReport => ({
  game: "g", seconds: 60, playSeconds: 50, peakDb: -9, clippedSamples: 0, lufs: -25, silentShare: 0.5, lostSeconds: 0, fingerprint: null, ...extra,
})

test("half of play silent passes a game of effects, and fails one that says it has a score", () => {
  assert.deepEqual(judgeSound({ sound: sound({}) }, {}).problems, [])
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -20 }) }, { music: true }).problems, ["silent for 50% of play; at most 20% with a score"])
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -20, silentShare: 0.1 }) }, { music: true }).problems, [])
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -20, silentShare: 0.95 }) }, {}).problems, ["silent for 95% of play; at most 90%"])
})

test("games with a score are as loud as each other: 3 dB either side of -20", () => {
  const judged = (lufs: number) => judgeSound({ sound: sound({ lufs, silentShare: 0 }) }, { music: true }).problems
  assert.deepEqual([-23, -20, -17].flatMap(judged), [])
  assert.deepEqual(judged(-25), ["-25 LUFS is too quiet; at least -23 with a score, so that no game is louder than the next"])
  assert.deepEqual(judged(-16.3), ["-16.3 LUFS is too loud; at most -17 with a score, so that no game is louder than the next"])
})

test("clipping, and too quiet or too loud, are each said; too little play is not judged", () => {
  assert.match(judgeSound({ sound: sound({ clippedSamples: 3 }) }, {}).problems.join(), /^3 samples clipped/)
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -45 }) }, {}).problems, ["-45 LUFS is too quiet; at least -40"])
  assert.deepEqual(judgeSound({ sound: sound({ lufs: -8 }) }, {}).problems, ["-8 LUFS is too loud; at most -12"])
  assert.match(judgeSound({ sound: sound({ playSeconds: 2, clippedSamples: 3 }) }, {}).problems.join(), /^only 2 s of play/)
})

test("a pilot is watched for as long as its rounds need, and asked for as many as fit", () => {
  const asked = (round: number) => [pilotSeconds(round), pilotRounds(round, pilotSeconds(round))]
  assert.deepEqual(asked(30), [90, 2])
  assert.deepEqual(asked(120), [300, 2])
  assert.deepEqual(asked(240), [360, 1])
  assert.deepEqual(asked(300), [360, 1])
  assert.deepEqual(asked(480), [360, 0])
})

test("a pilot that scores nothing, or is hardly in play, is not playing", () => {
  const run = (scores: number[], playSeconds: number) =>
    ({ seconds: 90, errors: [], blank: [], scrolled: [], rounds: { begun: 3, ended: scores.length, scores, playSeconds } }) as unknown as Summary
  assert.deepEqual(judgePilot(run([0, 4], 80), 30, 90).problems, [])
  assert.match(judgePilot(run([0, 0], 80), 30, 90).problems.join(), /^every round the pilot played ended with 0/)
  assert.match(judgePilot(run([3, 4], 9), 30, 90).problems.join(), /^the pilot was in play for 10% of the time; at least 40%/)
  assert.match(judgePilot(run([3], 80), 30, 90).problems.join(), /^the pilot ended 1 rounds in 90 s; at least 2/)
})

test("an offer that did not say so fails; a reason never asked for is said, not passed", () => {
  const fault = 'the game logged an error: a problem was asked for (chest) by "Open the box": it does not wear the mark'
  assert.deepEqual(judgeOffers([{ asked: ["chest"], errors: [] }], ["chest"]), { ok: true, detail: "chest asked for 1 times", problems: [] })
  assert.deepEqual(judgeOffers([{ asked: ["chest"], errors: [fault, "another"] }, { asked: ["chest"], errors: [fault] }], ["chest"]).problems, [fault])
  assert.deepEqual(judgeOffers([{ asked: ["chest"], errors: [fault] }], []).problems, [fault])
  assert.match(judgeOffers([{ asked: ["chest"], errors: [] }], ["chest", "revive"]).partial ?? "", /^offers: revive never asked for/)
})
