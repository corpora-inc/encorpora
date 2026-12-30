// A round left part-way comes back as it was, plays on to the same end, fits
// in the save, and a damaged one is dropped.

import assert from "node:assert/strict"
import { test } from "node:test"

import { RoundLog } from "../goals.ts"
import { botsFor, buildLineup } from "../lineup.ts"
import { emptySave, readSave } from "../save.ts"
import { HeldInput, Match } from "../sim/match.ts"
import { createRound } from "../sim/sim.ts"
import { holdRound, readHeld } from "./held.ts"

function playing(mode: "scramble" | "cup" | "splash", rounds: number, ticks: number) {
  const save = emptySave()
  save.rounds = rounds
  save.wins = 9
  const lineup = buildLineup(save, { mode, arena: mode === "splash" ? "pond" : "factory", perk: null }, 11)
  const match = new Match(createRound(lineup.cfg, lineup.seed), botsFor(lineup).map((b) => b ?? new HeldInput()))
  const log = new RoundLog(match.state, 0)
  for (let i = 0; i < ticks; i++) log.add(match.state, match.tick())
  return { lineup, match, log, state: match.state, goalsMet: [true, false, false] }
}

test("kept, saved, read back: the same towers, clock and goals", () => {
  for (const [mode, rounds] of [
    ["scramble", 99],
    ["cup", 80],
    ["splash", 40],
  ] as const) {
    const r = playing(mode, rounds, 3000)
    const held = holdRound(r)
    assert.ok(held, mode)
    const save = emptySave()
    save.held = held
    const text = JSON.stringify(save)
    assert.ok(text.length < 28_000, `${mode}: ${text.length} bytes`)
    const back = readHeld(readSave(JSON.parse(text)).held)
    assert.ok(back, mode)
    assert.deepEqual(back.resume.state.cs.map((c) => c.stack), r.state.cs.map((c) => c.stack))
    assert.equal(back.resume.state.left, r.state.left)
    assert.deepEqual(back.resume.met, [true, false, false])
    assert.deepEqual(back.lineup.goals, r.lineup.goals)
    assert.equal(back.resume.minds.length, r.state.cs.length)
  }
})

test("a finished round is not kept; a damaged one is dropped without a throw", () => {
  const r = playing("scramble", 20, 100_000)
  assert.equal(r.state.phase, "done")
  assert.equal(holdRound(r), null)
  const warn = console.warn
  console.warn = () => {}
  try {
    const good = holdRound(playing("scramble", 20, 900))
    assert.ok(good && readHeld(good))
    const { state } = good
    for (const bad of [null, {}, 7, "round", { v: 1 }, { ...good, state: {} }, { ...good, state: { ...state, cs: [] } }, { ...good, state: { ...state, cfg: { ...state.cfg, arena: "moon" } } }, { ...good, lineup: { ...good.lineup, seats: [] } }, { ...good, state: { ...state, cs: state.cs.map((c) => ({ ...c, x: null })) } }, { ...good, state: { ...state, phase: "done" } }]) assert.equal(readHeld(bad), null)
  } finally {
    console.warn = warn
  }
})
