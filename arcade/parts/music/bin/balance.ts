#!/usr/bin/env node
// Each layer and each of the hand's sounds alone: how loud it is and where it
// sits. For setting levels, and for finding what is in what's way.
//
//   node arcade/parts/music/bin/balance.ts <score> [--state play] [--seconds 32] [--intensity 0.8]

import { parseArgs } from "node:util"

import { Composer } from "../compose.ts"
import type { Layer } from "../score.ts"
import { find, withStudio } from "./render.ts"

process.removeAllListeners("warning")
const { values, positionals } = parseArgs({ allowPositionals: true, options: { state: { type: "string" }, seconds: { type: "string", default: "32" }, intensity: { type: "string", default: "0.8" } } })
await withStudio(async (render) => {
  for (const { file, which, score } of (await Promise.all(positionals.map(find))).flat()) {
    const state = values.state ?? (Object.keys(score.states)[1] as string)
    const seconds = Number(values.seconds)
    const row = (what: string, a: { lufs: number | null; peakDb: number; bands: Record<string, number> }) =>
      console.log(`  ${what.padEnd(16)} ${String(a.lufs ?? "none").padStart(6)} LUFS  peak ${String(a.peakDb).padStart(6)}   ${Object.entries(a.bands).map(([k, v]) => `${k} ${String(v).padStart(5)}`).join("  ")}`)
    const set = { at: 0, set: { intensity: Number(values.intensity), danger: Number(values.intensity), progress: 1 } }
    console.log(`\n${score.id}, ${state}`)
    row("all", (await render({ file, which, state, seconds, seed: 1, actions: [set] })).analysis)
    for (const [layer, l] of Object.entries<Layer>(score.layers)) if (Composer.in(l, state)) row(layer, (await render({ file, which, state, seconds, seed: 1, actions: [set], solo: [layer] })).analysis)
    for (const sound of Object.keys(score.sounds)) {
      const actions = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ at: 0.5 + i * 0.7, sound, degree: i, weight: 0.3 + 0.08 * i }))
      row(`(${sound})`, (await render({ file, which, state, seconds: 7, seed: 1, actions, solo: [`sound:${sound}`] })).analysis)
    }
  }
})
