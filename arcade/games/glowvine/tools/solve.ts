#!/usr/bin/env node
// Proves each level can be played: a beam search over when to press and how
// long to hold, through the real physics, for two runs per level: the
// quickest that finishes without a fall, and one that also takes all three
// moon drops. Writes src/levels/replays.json, which levels.test.ts replays.
//
//     node tools/solve.ts            every level
//     node tools/solve.ts 3 7        levels 3 and 7 (1-based)
//     node tools/solve.ts --quiet

import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { LEVELS } from "../src/levels.ts"
import { Sim } from "../src/sim/sim.ts"
import { replay, type Tape } from "../src/sim/tape.ts"
import { buildWorld, type LevelData } from "../src/sim/world.ts"

const OUT = fileURLToPath(new URL("../src/levels/replays.json", import.meta.url))

/** Ticks let go before the next press. */
const WAITS = [1, 4, 8, 12, 17, 23, 30, 38, 48, 60, 75]
/** Ticks held: from a quick catch to a long swing. */
const HOLDS = [6, 10, 14, 18, 22, 26, 30, 35, 40, 46, 52, 59, 66, 74, 83, 93, 104, 116, 130, 150]
/** Runs kept at each step: few first, more only for a level that needs them. */
const BEAMS = [16, 60, 200]
const MAX_DEPTH = 120

type Node = { readonly snap: number[]; readonly tape: number[]; readonly score: number }
type Goal = "finish" | "drops"

export function solve(level: LevelData, goal: Goal): Tape | null {
  for (const beam of BEAMS) {
    const tape = search(level, goal, beam)
    if (tape) return tape
  }
  return null
}

function search(level: LevelData, goal: Goal, width: number): Tape | null {
  // Berries change nothing about a flight, and leaving them out makes the search several times quicker.
  const sim = new Sim(buildWorld({ ...level, berries: [] }), { respawn: true, kind: false })
  const drops = sim.world.drops
  const scoreOf = () => {
    let s = sim.x + sim.vx * 0.3
    if (sim.y < 3) s -= 4
    if (goal === "drops") for (const d of drops) if (d.taken) s += 40
    return s
  }
  /** A run that has flown past a drop without it can never take them all. */
  const hopeless = () => {
    if (goal !== "drops") return false
    for (const d of drops) if (!d.taken && sim.x > d.x + 7) return true
    return false
  }
  const done = () => sim.mode === "done" && (goal === "finish" || drops.every((d) => d.taken))
  const solutions: { tape: number[]; ticks: number }[] = []

  // The first press: hop, catch, hold.
  let beam: Node[] = []
  const root = sim.snapshot()
  for (const h of HOLDS) {
    sim.restore(root)
    let ok = true
    for (let i = 0; i < h; i++) {
      sim.step(true)
      if (sim.mode === "popped" || sim.falls > 0) {
        ok = false
        break
      }
      if (done()) solutions.push({ tape: [i + 1], ticks: sim.tick })
    }
    if (ok && sim.mode === "swing") beam.push({ snap: sim.snapshot(), tape: [h], score: scoreOf() })
  }

  for (let depth = 0; depth < MAX_DEPTH && beam.length > 0; depth++) {
    const children: Node[] = []
    for (const node of beam) {
      for (const w of WAITS) {
        sim.restore(node.snap)
        let dead = false
        for (let i = 0; i < w; i++) {
          sim.step(false)
          if (sim.falls > 0 || sim.mode === "popped") {
            dead = true
            break
          }
          if (done()) {
            solutions.push({ tape: [...node.tape, i + 1], ticks: sim.tick })
            dead = true
            break
          }
          if (sim.mode === "done") {
            dead = true
            break
          }
        }
        if (dead || hopeless()) continue
        const attachesBefore = sim.tick
        let caught = false
        let held = 0
        for (const h of HOLDS) {
          while (held < h) {
            sim.step(true)
            held++
            if (sim.events.some((e) => e.k === "attach")) caught = true
            if (sim.falls > 0 || sim.mode === "popped") break
            if (done()) {
              solutions.push({ tape: [...node.tape, w, held], ticks: sim.tick })
              break
            }
            if (sim.mode === "done") break
          }
          if (sim.falls > 0 || sim.mode === "popped" || sim.mode === "done") break
          if (!caught) continue
          if (hopeless()) break
          children.push({ snap: sim.snapshot(), tape: [...node.tape, w, h], score: scoreOf() })
        }
        void attachesBefore
      }
    }
    if (solutions.length > 0 && depth > 0) break
    children.sort((a, b) => b.score - a.score)
    const seen = new Set<string>()
    beam = []
    for (const c of children) {
      const [x, y, vx, vy] = [c.snap[3] as number, c.snap[4] as number, c.snap[5] as number, c.snap[6] as number]
      const key = `${Math.round(x * 2)}:${Math.round(y * 2)}:${Math.round(vx)}:${Math.round(vy)}:${c.snap[2]}`
      if (seen.has(key)) continue
      seen.add(key)
      beam.push(c)
      if (beam.length >= width) break
    }
  }
  if (solutions.length === 0) return null
  solutions.sort((a, b) => a.ticks - b.ticks)
  return (solutions[0] as { tape: number[] }).tape
}

type Replays = Record<string, { finish: Tape; drops: Tape | null }>

function main(): void {
  const args = process.argv.slice(2)
  const quiet = args.includes("--quiet")
  const only = args.filter((a) => /^\d+$/.test(a)).map(Number)
  let replays: Replays = {}
  try {
    replays = JSON.parse(readFileSync(OUT, "utf8")) as Replays
  } catch (error) {
    console.error(`no replays read from ${OUT}; solving every level fresh`, error)
    replays = {}
  }
  let failed = 0
  for (const level of LEVELS) {
    if (only.length > 0 && !only.includes(level.number)) continue
    const started = Date.now()
    const finish = solve(level.data, "finish")
    const drops = solve(level.data, "drops")
    const ms = Date.now() - started
    if (!finish) {
      failed++
      console.log(`level ${level.number} ${level.data.name}: NO RUN FOUND (${ms} ms)`)
      continue
    }
    const a = replay(level.data, finish)
    const b = drops ? replay(level.data, drops) : null
    replays[String(level.index)] = { finish, drops }
    // Kept as it goes: a run stopped half way has not lost the levels it proved.
    const sorted: Replays = {}
    for (const key of Object.keys(replays).sort((x, y) => Number(x) - Number(y))) sorted[key] = replays[key] as Replays[string]
    writeFileSync(OUT, `${JSON.stringify(sorted)}\n`)
    if (!a.finished || !b || b.drops < 3) failed++
    if (!quiet) {
      console.log(
        `level ${String(level.number).padStart(2)} ${level.data.name.padEnd(18)} finish ${a.seconds.toFixed(1)}s (${a.berries} berries)  drops ${b ? `${b.drops}/3 in ${b.seconds.toFixed(1)}s` : "NOT ALL"}  ${ms} ms`,
      )
    }
  }
  if (failed > 0) process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
