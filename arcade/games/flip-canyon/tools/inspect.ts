#!/usr/bin/env node
// Look at levels without a browser.
//
//     node tools/inspect.ts 1 2 3        print what happens, write .check/levels/level-N.svg
//
// For each level it drives three runs through the simulation: holding gas the
// whole way, and the two recorded replays (if there are any). It prints the
// time, every jump, stunt and crash, and draws the track with each run's path
// over it, so a jump that falls short or a landing on a flat is plain to see.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { LEVELS, type LevelRef, trackOf } from "../src/levels.ts"
import { createSim, GAS, type Sim, step, TICK_HZ } from "../src/sim/sim.ts"
import { decodeTape, type Tape, TapePlayer } from "../src/sim/tape.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"

const HERE = fileURLToPath(new URL("..", import.meta.url))
const OUT = join(HERE, ".check", "levels")

type Path = { name: string; colour: string; points: number[]; status: string; ticks: number; log: string[] }

function drive(level: LevelRef, vehicle: Vehicle, name: string, colour: string, input: (tick: number) => number, limit: number): Path {
  const sim: Sim = createSim(trackOf(level), vehicle)
  const points: number[] = []
  const log: string[] = []
  let crashes = 0
  for (let t = 0; t < limit && sim.status !== "finished"; t++) {
    step(sim, input(t))
    if (t % 6 === 0) points.push(sim.chassis.x, sim.chassis.y)
    for (const e of sim.events) {
      const at = `${(sim.tick / TICK_HZ).toFixed(2)}s x=${sim.chassis.x.toFixed(0)}`
      if (e.kind === "land" && e.air > 30) log.push(`${at} land after ${(e.air / TICK_HZ).toFixed(2)} s, impact ${e.impact.toFixed(1)}`)
      else if (e.kind === "stunt") log.push(`${at} STUNT flips=${e.flips}${e.back ? " back" : ""}${e.perfect ? " perfect" : ""}`)
      else if (e.kind === "crash") {
        crashes += 1
        log.push(`${at} CRASH ${e.why}`)
      } else if (e.kind !== "land") log.push(`${at} ${e.kind}`)
    }
    sim.events.length = 0
    if (crashes > 12) break
  }
  return { name, colour, points, status: sim.status, ticks: sim.status === "finished" ? sim.finishTick : sim.tick, log }
}

function tapeInput(tape: Tape): (tick: number) => number {
  const player = new TapePlayer(tape)
  return () => player.next()
}

function svg(level: LevelRef, paths: Path[]): string {
  const track = trackOf(level)
  const x0 = -10
  const x1 = track.endX + 2
  const y0 = track.minY - 4
  const y1 = track.maxY + 14
  const scale = 6
  const W = (x1 - x0) * scale
  const H = (y1 - y0) * scale
  const X = (x: number) => ((x - x0) * scale).toFixed(1)
  const Y = (y: number) => ((y1 - y) * scale).toFixed(1)
  const parts: string[] = []
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(0)}" height="${H.toFixed(0)}" style="background:#cfe8ff;font:12px sans-serif">`)
  for (let gx = Math.ceil(x0 / 10) * 10; gx < x1; gx += 10) parts.push(`<line x1="${X(gx)}" y1="0" x2="${X(gx)}" y2="${H}" stroke="#0001"/><text x="${X(gx)}" y="12">${gx}</text>`)
  for (const s of track.segments) {
    const colour = s.surface === 1 ? "#39f" : s.surface === 2 ? "#f80" : s.surface === 3 ? "#0c4" : s.layer === 1 ? "#a0a" : s.layer === 2 ? "#0aa" : "#532"
    parts.push(`<line x1="${X(s.ax)}" y1="${Y(s.ay)}" x2="${X(s.bx)}" y2="${Y(s.by)}" stroke="${colour}" stroke-width="3"/>`)
  }
  for (const p of track.planks) parts.push(`<line x1="${X(p.ax)}" y1="${Y(p.y)}" x2="${X(p.bx - 0.1)}" y2="${Y(p.y)}" stroke="#b77b45" stroke-width="5"/>`)
  for (const m of track.movers) {
    parts.push(`<rect x="${X(m.x)}" y="${Y(m.y)}" width="${(m.width * scale).toFixed(1)}" height="4" fill="#fc3"/>`)
    parts.push(`<rect x="${X(m.x + m.dx)}" y="${Y(m.y + m.dy)}" width="${(m.width * scale).toFixed(1)}" height="4" fill="#fc38"/>`)
  }
  for (const s of track.seesaws) parts.push(`<line x1="${X(s.px - s.half)}" y1="${Y(s.py - s.half * s.limit)}" x2="${X(s.px + s.half)}" y2="${Y(s.py + s.half * s.limit)}" stroke="#c84" stroke-width="5"/>`)
  for (const c of track.checkpoints) parts.push(`<line x1="${X(c.x)}" y1="${Y(c.y)}" x2="${X(c.x)}" y2="${Y(c.y + 4)}" stroke="#0a0" stroke-width="3"/>`)
  parts.push(`<line x1="${X(track.finishX)}" y1="${Y(track.finishY)}" x2="${X(track.finishX)}" y2="${Y(track.finishY + 5)}" stroke="#000" stroke-width="4"/>`)
  let row = 28
  for (const p of paths) {
    const d = []
    for (let i = 0; i < p.points.length; i += 2) d.push(`${i === 0 ? "M" : "L"}${X(p.points[i] as number)},${Y(p.points[i + 1] as number)}`)
    parts.push(`<path d="${d.join("")}" fill="none" stroke="${p.colour}" stroke-width="2"/>`)
    parts.push(`<text x="8" y="${row}" fill="${p.colour}">${p.name}: ${p.status} ${(p.ticks / TICK_HZ).toFixed(2)} s</text>`)
    row += 16
  }
  parts.push("</svg>")
  return parts.join("\n")
}

function main(): void {
  const wanted = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)
  const levels = wanted.length > 0 ? LEVELS.filter((l) => wanted.includes(l.number)) : LEVELS
  const replays = JSON.parse(readFileSync(join(HERE, "src", "levels", "replays.json"), "utf8")) as Record<string, { finish: string; three: string }>
  const vehicle = VEHICLES[0] as Vehicle
  mkdirSync(OUT, { recursive: true })
  for (const level of levels) {
    const track = trackOf(level)
    console.log(`\nlevel ${level.number} ${level.data.name}: ${track.finishX.toFixed(0)} m, stars [${level.data.stars.join(", ")}]`)
    const paths: Path[] = [drive(level, vehicle, "hold gas", "#d00", () => GAS, 120 * TICK_HZ)]
    const kept = replays[String(level.index)]
    if (kept) {
      const finish = decodeTape(kept.finish)
      const three = decodeTape(kept.three)
      if (finish) paths.push(drive(level, vehicle, "finish", "#06c", tapeInput(finish), 150 * TICK_HZ))
      if (three) paths.push(drive(level, vehicle, "three", "#080", tapeInput(three), 150 * TICK_HZ))
    }
    for (const p of paths) {
      console.log(`  ${p.name}: ${p.status} at ${(p.ticks / TICK_HZ).toFixed(2)} s`)
      for (const line of p.log) console.log(`    ${line}`)
    }
    writeFileSync(join(OUT, `level-${level.number}.svg`), svg(level, paths))
  }
}

main()
