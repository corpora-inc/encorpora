#!/usr/bin/env node
// Every score, held to the bar: five minutes of play with a child playing,
// then every state and cue in turn. Prints what is wrong and exits 1.
//
//   node arcade/parts/music/bin/hear.ts [score ...] [--seconds 300] [--out dir]
//
// --out writes the WAVs and, for `arcade/check/bin/sound-compare.ts`, a
// sound.json beside each. It ends by holding a real AudioContext as the kit
// does on a pause, and seeing that not a block more is played.

import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { wav } from "../../../check/src/sound.ts"
import { type Analysis, played, tour } from "./analyze.ts"
import { type Found, find, type Result, withStudio } from "./render.ts"
import { scoreFiles } from "./serve.ts"

/** What a score must meet. Loudness is with a child playing: a game sits well under a film, and well over a fan. */
const BAR = { quietest: -26, loudest: -16, peakDb: -0.9, silent: 0.02, monoLoss: 2.5, again: 0.05 }

export function faults(a: Analysis, make: Result["make"]): string[] {
  const out: string[] = []
  const say = (wrong: boolean, what: string) => {
    if (wrong) out.push(what)
  }
  say(a.clipped > 0, `${a.clipped} samples clipped`)
  say(a.peakDb > BAR.peakDb, `peaks at ${a.peakDb} dB, over the ceiling`)
  say(a.lufs === null || a.lufs < BAR.quietest || a.lufs > BAR.loudest, `${a.lufs} LUFS, not ${BAR.quietest} to ${BAR.loudest}: change trim`)
  say(a.silent > BAR.silent, `silent for ${(a.silent * 100).toFixed(1)}% of it`)
  say(a.monoLoss > BAR.monoLoss, `${a.monoLoss} dB lost on one speaker`)
  say(a.longestSame > 2, `a bar comes ${a.longestSame} times running`)
  say(a.soundsOutOfKey > 0, `${a.soundsOutOfKey} of ${a.sounds} sounds out of the harmony`)
  say(a.latestSoundMs > 24, `a sound came ${a.latestSoundMs} ms late`)
  say(make.missed > 0, `${make.missed} notes had no instrument`)
  for (const l of a.landings) say(!l.onBar && l.at < a.seconds, `the change to ${l.state} at ${l.asked.toFixed(1)} did not land on a bar`)
  return out
}

if (import.meta.main) {
  process.removeAllListeners("warning")
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { seconds: { type: "string", default: "300" }, out: { type: "string" } } })
  const seconds = Number(values.seconds)
  const list: Found[] = []
  for (const name of positionals.length > 0 ? positionals : scoreFiles().map((f) => resolve(import.meta.dirname, "../../..", f))) list.push(...(await find(name)))
  if (values.out) mkdirSync(values.out, { recursive: true })
  await withStudio(async (render, held) => {
    for (const { file, which, score } of list) {
      const several = list.filter((x) => x.file === file).length > 1
      const called = several ? `${score.id}-${which + 1}` : score.id
      const play = Object.keys(score.states)[1] as string
      for (const [what, plan] of [["play", { state: play, actions: played(score, seconds, 1) }], ["tour", tour(score, Math.min(seconds, 240), 2)]] as const) {
        const long = what === "play" ? seconds : Math.min(seconds, 240)
        const { recording, analysis, make } = await render({ file, which, state: plan.state, seconds: long, seed: 1, actions: plan.actions })
        const wrong = faults(analysis, make)
        const { fingerprint, byLayer, byState, landings: _, ...rest } = analysis
        console.log(`\n${called}, ${what}: ${wrong.length === 0 ? "good" : wrong.join("; ")}`)
        console.log(`  ${rest.lufs} LUFS (${rest.quiet} to ${rest.loud}), peak ${rest.peakDb} dB, silent ${(rest.silent * 100).toFixed(1)}%, one speaker loses ${rest.monoLoss} dB`)
        console.log(`  bands ${Object.entries(rest.bands).map(([k, v]) => `${k} ${v}`).join(", ")}`)
        console.log(`  ${rest.bars} bars, ${rest.barsHeardBefore} heard before, longest same ${rest.longestSame}; ${rest.notesASecond} notes a second, at most ${make.most} sounding, ${make.stolen} let go`)
        console.log(`  roughness ${rest.roughness}, on a piano ${rest.roughnessOnAPiano}; ${rest.sounds} sounds, ${rest.soundsOutOfKey} out of key, latest ${rest.latestSoundMs} ms`)
        console.log(`  voices ${(make.bytes / 1e6).toFixed(1)} MB, ${make.ms.toFixed(0)} ms to make`)
        if (what === "tour") console.log(`  states ${byState.map((s) => `${s.state} ${s.lufs}`).join(", ")}`)
        else console.log(`  layers ${Object.entries(byLayer).map(([k, v]) => `${k} ${v}`).join(", ")}`)
        if (values.out) {
          writeFileSync(join(values.out, `${called}-${what}.wav`), wav(recording))
          writeFileSync(join(values.out, `${called}-${what}.json`), JSON.stringify({ game: `${called}-${what}`, fingerprint, ...rest }, null, 2))
        }
        if (wrong.length > 0) process.exitCode = 1
      }
    }
    const pause = await held((list[0] as { file: string }).file)
    const ok = pause.moved < 1e-9 && pause.written === 0 && pause.playedBefore > 0
    console.log(`\nheld: ${pause.playedBefore} notes sounding, then ${(pause.moved * 1000).toFixed(2)} ms more of sound and ${pause.written} notes written; ${ok ? "good" : "it must be none"}`)
    if (!ok) process.exitCode = 1
  })
}
