#!/usr/bin/env node
// Make the open sea: six places of eight pools each, past the four worlds
// drawn by hand. Each place has its own shapes, its own pieces and one thing
// it is about. A pool is drawn from a seed with a mirror's symmetry, and kept
// only if the careful player finishes it with no tide, a middling child is not
// swamped, and the solver finds a line of a fair length. Written to
// src/core/sea.json; then prove them all:
//
//     node tools/sea.ts            every place (a few minutes)
//     node tools/sea.ts 7          only the seventh world (the others are kept)
//     node tools/solve.ts 33 34 …  their proofs
//
// A pool once shipped is in children's saves by its number: change one only
// where its number keeps its place.

import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { SPECIES } from "../src/core/creatures.ts"
import { Game } from "../src/core/game.ts"
import { goalsOf, type LevelDef } from "../src/core/levels.ts"
import { carefulMove, middleMove } from "../src/core/players.ts"
import { parsePool } from "../src/core/pool.ts"
import { hashSeed, Rng } from "../src/core/rng.ts"
import { POOLS } from "../src/core/shapes.ts"
import { solve } from "../src/core/solver.ts"

const OUT = fileURLToPath(new URL("../src/core/sea.json", import.meta.url))

type Mark = "@" | "*" | "x" | "X" | "c" | "C" | "~" | "o"
type Place = {
  readonly world: number
  readonly names: readonly string[]
  readonly pool: LevelDef["pool"]
  readonly puffer?: number
  readonly shapes: readonly (readonly string[])[]
  /** What pool n (0 to 7) holds. */
  readonly marks: (n: number) => Partial<Record<Mark, number>>
  readonly goals: (n: number) => LevelDef["goals"]
}

const open = (w: number, h: number) => Array.from({ length: h }, () => ".".repeat(w))
const goal = (...kinds: ("free" | "bloom" | "crust" | "kelp" | "pearl")[]): LevelDef["goals"] => kinds.map((kind) => ({ kind }))

const PLACES: readonly Place[] = [
  {
    // Small pieces in a wide pool.
    world: 4,
    names: ["Low Sun", "Wide Water", "Orange Ripples", "Sandbar", "Evening Swim", "Warm Stones", "Long Shadows", "Last Light"],
    pool: "tiny",
    shapes: [open(9, 9), ["##.....##", "#.......#", ...open(9, 5), "#.......#", "##.....##"], [...open(9, 4), "...###...", ...open(9, 4)], ["....#....", ...open(9, 7), "....#...."]],
    marks: (n) => ({ "@": 2 + (n >> 2) * 2, "*": 2 + (n % 3) * 2 }),
    goals: () => goal("free", "bloom"),
  },
  {
    // Hard crusts, and friends locked in under them.
    world: 5,
    names: ["Broken Mast", "Rusty Hold", "Captain's Table", "Sunken Deck", "Porthole", "Cargo", "The Bow", "Safe Harbour"],
    pool: "easy",
    shapes: [open(8, 8), ["##....##", ...open(8, 6), "##....##"], ["#......#", ...open(8, 6), "#......#"], [...open(8, 3), "#......#", "#......#", ...open(8, 3)]],
    marks: (n) => ({ X: 2 + (n >> 1), c: 2, C: n > 4 ? 2 : 0 }),
    goals: () => goal("crust", "free"),
  },
  {
    // Narrow water between the ice, and larger pieces.
    world: 6,
    names: ["Thin Ice", "Snow Drift", "Two Floes", "Frosty Ring", "Blue Hole", "Cold Corners", "Iceberg Alley", "The Big Thaw"],
    pool: "full",
    shapes: [
      ["##....##", "#......#", ...open(8, 4), "#......#", "##....##"],
      ["...##...", ...open(8, 6), "...##..."],
      [...open(8, 3), "...##...", "...##...", ...open(8, 3)],
      ["#..##..#", ...open(8, 6), "#..##..#"],
      ["........", ".#....#.", ...open(8, 4), ".#....#.", "........"],
    ],
    marks: (n) => ({ "@": 2 + (n >> 1), "*": n % 2 === 0 ? 2 : 0, x: n % 2 === 1 ? 2 : 0 }),
    goals: (n) => (n % 2 === 0 ? goal("free", "bloom") : goal("free", "crust")),
  },
  {
    // Pearls to gather.
    world: 7,
    names: ["First Pearl", "Pearl Pairs", "Dark Water", "String of Pearls", "Quiet Deep", "Glimmer", "Oyster Bed", "Queen's Necklace"],
    pool: "full",
    shapes: [open(8, 8), ["#......#", ...open(8, 6), "#......#"], [...open(8, 3), "...##...", "...##...", ...open(8, 3)], ["##....##", ...open(8, 6), "##....##"]],
    marks: (n) => ({ o: 4 + (n >> 1), x: n > 1 ? 2 : 0, "@": n > 3 ? 2 : 0 }),
    goals: (n) => (n > 3 ? goal("pearl", "free") : goal("pearl")),
  },
  {
    // Kelp everywhere, and puffers to sweep it.
    world: 8,
    names: ["Green Gate", "Puff!", "Tangle", "Leafy Lane", "Hide and Peek", "Swaying Hall", "Thick and Thin", "Forest Heart"],
    pool: "easy",
    puffer: 0.34,
    shapes: [open(8, 8), ["#......#", ...open(8, 6), "#......#"], ["...##...", ...open(8, 6), "...##..."], ["##....##", ...open(8, 6), "##....##"]],
    marks: (n) => ({ "~": 6 + 2 * (n >> 1), "@": 2 }),
    goals: () => goal("kelp", "free"),
  },
  {
    // Everything the sea has.
    world: 9,
    names: ["Whale Song", "Blue Miles", "Swell and Swing", "Deep Breath", "Tail Splash", "Starlit Swim", "The Long Way Home", "All Friends"],
    pool: "full",
    puffer: 0.12,
    shapes: [open(8, 8), ["##....##", "#......#", ...open(8, 4), "#......#", "##....##"], ["#..##..#", ...open(8, 6), "#..##..#"], [...open(8, 3), "#......#", "#......#", ...open(8, 3)]],
    marks: (n) => ({ "@": 2 + 2 * (n >> 2), "*": 2, "~": n > 1 ? 4 : 2, x: n % 2 ? 2 : 0, c: n % 2 ? 0 : 2, o: 2 }),
    goals: () => goal("free", "bloom", "crust", "kelp"),
  },
]

function draw(place: Place, n: number, rng: Rng): LevelDef {
  const shape = place.shapes[(n + rng.int(2)) % place.shapes.length] as readonly string[]
  const h = shape.length
  const w = (shape[0] as string).length
  const cells = shape.map((row) => [...row])
  const mirror = rng.int(3)
  const twin = (x: number, y: number): [number, number] => (mirror === 0 ? [w - 1 - x, y] : mirror === 1 ? [x, h - 1 - y] : [w - 1 - x, h - 1 - y])
  const put = (mark: Mark, count: number) => {
    let left = count
    for (let t = 0; t < 400 && left > 0; t++) {
      const x = rng.int(w)
      const y = rng.int(h)
      const [x2, y2] = twin(x, y)
      if (cells[y]?.[x] !== "." || cells[y2]?.[x2] !== "." || (x === x2 && y === y2)) continue
      ;(cells[y] as string[])[x] = mark
      ;(cells[y2] as string[])[x2] = mark
      left -= 2
    }
  }
  for (const [mark, count] of Object.entries(place.marks(n))) put(mark as Mark, count)
  const art = cells.map((row) => row.join(""))
  const sleepers = [...art.join("")].filter((c) => c === "@" || c === "c" || c === "C").length
  // The open sea has friends from everywhere, the deep ones more often the further out.
  const who = Array.from({ length: sleepers }, () => (SPECIES[rng.int(SPECIES.length)] as (typeof SPECIES)[number]).key)
  return { name: place.names[n] as string, art, ...(who.length > 0 ? { who } : {}), goals: place.goals(n), pool: place.pool, seed: 1 + rng.int(0x7ffffffe), ...(place.puffer ? { puffer: place.puffer } : {}), fixed: true }
}

const fresh = (def: LevelDef) => {
  const board = parsePool(def.art, def.who ?? [])
  return new Game({ mode: "level", board, goals: goalsOf(def, board), budget: null, pool: POOLS[def.pool], seed: def.seed, puffer: def.puffer ?? 0 })
}

function make(place: Place, n: number): LevelDef {
  // Later pools in a place ask for more moves.
  const least = 6 + Math.floor(n * 0.8)
  const most = 12 + n
  for (let t = 0; t < 2000; t++) {
    const def = draw(place, n, new Rng(hashSeed(`tidebloom:sea:${place.world}:${n}:${t}`)))
    const careful = fresh(def)
    while (!careful.over && careful.moves < 34 && careful.tides === 0) {
      const m = carefulMove(careful)
      if (!m) break
      careful.playAhead(m[0], m[1], m[2])
    }
    if (careful.over !== "won" || careful.tides > 0 || careful.moves <= least) continue
    // A middling child: never more than a tide or two, and not for ever.
    let tides = 0
    let moves = 0
    for (let r = 0; r < 8; r++) {
      const g = fresh(def)
      const rng = new Rng(900 + r * 77)
      while (!g.over && g.moves < 120) {
        const m = middleMove(g, rng)
        if (!m) break
        g.playAhead(m[0], m[1], m[2])
      }
      tides += g.tides
      moves += g.moves
    }
    if (tides / 8 > 1.5 || moves / 8 > 38) continue
    const found = solve(fresh(def), { beam: 80, maxMoves: most })
    if (!found || found.moves.length < least) continue
    console.log(`  ${place.world * 8 + n + 1}  ${def.name.padEnd(18)} par ${found.moves.length}  hint ${careful.moves}  middle ${(moves / 8).toFixed(0)} moves, ${(tides / 8).toFixed(1)} tides  (try ${t + 1})`)
    return def
  }
  throw new Error(`no pool for ${place.names[n]}`)
}

const only = process.argv.slice(2).map(Number)
const kept = JSON.parse(readFileSync(OUT, "utf8")) as LevelDef[]
const all = PLACES.flatMap((place, i) => (only.length > 0 && !only.includes(place.world + 1) ? kept.slice(i * 8, i * 8 + 8) : place.names.map((_, n) => make(place, n))))
writeFileSync(OUT, `[\n${all.map((d) => `  ${JSON.stringify(d)}`).join(",\n")}\n]\n`)
