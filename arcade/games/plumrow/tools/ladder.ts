#!/usr/bin/env node
// Measures the animals: each plays the one below it, and three simulated
// children (src/core/players.ts), half the games from each side.
//
//     node tools/ladder.ts [games a pair] [--write] [--eased]
//
// --write keeps the result in src/core/measured.json, which the tests read.
// --eased measures only the children who have lost several in a row, and keeps
// the rest as it was.

import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { ANIMALS, type Animal } from "../src/core/animals.ts"
import { Position } from "../src/core/board.ts"
import { CHILDREN, type ChildId, playOut } from "../src/core/players.ts"
import { rulesFor, type TwistId } from "../src/core/twists.ts"

const path = fileURLToPath(new URL("../src/core/measured.json", import.meta.url))
const onlyEased = process.argv.includes("--eased")
const games = Number(process.argv[2] ?? 100)

type Tally = { win: number; loss: number; shared: number }

/** `a` against `b`, the first move taken in turns. */
function match(a: Animal, b: Animal, count: number, twist: TwistId, salt: number, losses = 0): Tally {
  const t: Tally = { win: 0, loss: 0, shared: 0 }
  for (let g = 0; g < count; g++) {
    const p = new Position(rulesFor(twist, g + salt))
    const aFirst = g % 2 === 0
    const r = aFirst ? playOut(p, a, b, salt * 1000 + g, [0, losses]) : playOut(p, b, a, salt * 1000 + g, [losses, 0])
    if (r === 2) t.shared += 1
    else if ((r === 0) === aFirst) t.win += 1
    else t.loss += 1
  }
  return t
}

const pct = (n: number, of: number) => Math.round((100 * n) / of)
const show = (t: Tally, of: number) => `${String(pct(t.win, of)).padStart(3)}% won ${String(pct(t.loss, of)).padStart(3)}% lost ${String(pct(t.shared, of)).padStart(3)}% shared`

const steps: { up: string; down: string; win: number; loss: number }[] = []
if (!onlyEased) console.log(`each against the one below, ${games} games`)
for (let i = 1; !onlyEased && i < ANIMALS.length; i++) {
  const up = ANIMALS[i] as Animal
  const down = ANIMALS[i - 1] as Animal
  const n = up.mind.nodes > 200_000 ? Math.min(games, 40) : games
  const started = performance.now()
  const t = match(up, down, n, "classic", i)
  steps.push({ up: up.id, down: down.id, win: pct(t.win, n), loss: pct(t.loss, n) })
  console.log(`  ${up.name.padEnd(11)} v ${down.name.padEnd(11)} ${show(t, n)}   ${Math.round((performance.now() - started) / n)} ms a game`)
}

const children: Record<string, number[]> = {}
for (const id of onlyEased ? [] : (["careless", "middle", "careful"] as ChildId[])) {
  console.log(`a ${id} child, ${games} games`)
  children[id] = ANIMALS.map((animal, i) => {
    const n = animal.mind.nodes > 200_000 ? Math.min(games, 40) : games
    const t = match(CHILDREN[id], animal, n, "classic", 50 + i)
    console.log(`  v ${animal.name.padEnd(11)} ${show(t, n)}`)
    return pct(t.win, n)
  })
}

// And after losing to it so many times in a row.
const eased: Record<string, Record<string, number[]>> = {}
for (const losses of [4, 8]) {
  eased[losses] = {}
  for (const id of ["careless", "middle", "careful"] as ChildId[]) {
    const n = Math.min(games, 80)
    const list = ANIMALS.map((animal, i) => pct(match(CHILDREN[id], animal, n, "classic", 80 + i, losses).win, n))
    ;(eased[losses] as Record<string, number[]>)[id] = list
    console.log(`  a ${id} child after ${losses} losses: ${list.join(" ")}`)
  }
}

if (process.argv.includes("--write")) {
  const kept = JSON.parse(readFileSync(path, "utf8")) as object
  writeFileSync(path, `${JSON.stringify(onlyEased ? { ...kept, eased } : { games, steps, children, eased }, null, 1)}\n`)
  console.log(`written: ${path.split("/").slice(-3).join("/")}`)
}
