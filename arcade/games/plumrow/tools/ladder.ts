#!/usr/bin/env node
// Measures the animals: each plays the one below it, and three simulated
// children (src/core/players.ts), half the games from each side.
//
//     node tools/ladder.ts [games a pair] [--write]
//
// --write keeps the result in src/core/measured.json, which the tests read.

import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { ANIMALS, type Animal } from "../src/core/animals.ts"
import { Position } from "../src/core/board.ts"
import { CHILDREN, type ChildId, playOut } from "../src/core/players.ts"
import { rulesFor, type TwistId } from "../src/core/twists.ts"

const games = Number(process.argv[2] ?? 100)

type Tally = { win: number; loss: number; shared: number }

/** `a` against `b`, the first move taken in turns. */
function match(a: Animal, b: Animal, count: number, twist: TwistId, salt: number): Tally {
  const t: Tally = { win: 0, loss: 0, shared: 0 }
  for (let g = 0; g < count; g++) {
    const p = new Position(rulesFor(twist, g + salt))
    const aFirst = g % 2 === 0
    const r = aFirst ? playOut(p, a, b, salt * 1000 + g) : playOut(p, b, a, salt * 1000 + g)
    if (r === 2) t.shared += 1
    else if ((r === 0) === aFirst) t.win += 1
    else t.loss += 1
  }
  return t
}

const pct = (n: number, of: number) => Math.round((100 * n) / of)
const show = (t: Tally, of: number) => `${String(pct(t.win, of)).padStart(3)}% won ${String(pct(t.loss, of)).padStart(3)}% lost ${String(pct(t.shared, of)).padStart(3)}% shared`

const steps: { up: string; down: string; win: number; loss: number }[] = []
console.log(`each against the one below, ${games} games`)
for (let i = 1; i < ANIMALS.length; i++) {
  const up = ANIMALS[i] as Animal
  const down = ANIMALS[i - 1] as Animal
  const n = up.mind.nodes > 200_000 ? Math.min(games, 40) : games
  const started = performance.now()
  const t = match(up, down, n, "classic", i)
  steps.push({ up: up.id, down: down.id, win: pct(t.win, n), loss: pct(t.loss, n) })
  console.log(`  ${up.name.padEnd(11)} v ${down.name.padEnd(11)} ${show(t, n)}   ${Math.round((performance.now() - started) / n)} ms a game`)
}

const children: Record<string, number[]> = {}
for (const id of ["careless", "middle", "careful"] as ChildId[]) {
  console.log(`a ${id} child, ${games} games`)
  children[id] = ANIMALS.map((animal, i) => {
    const n = animal.mind.nodes > 200_000 ? Math.min(games, 40) : games
    const t = match(CHILDREN[id], animal, n, "classic", 50 + i)
    console.log(`  v ${animal.name.padEnd(11)} ${show(t, n)}`)
    return pct(t.win, n)
  })
}

if (process.argv.includes("--write")) {
  const path = fileURLToPath(new URL("../src/core/measured.json", import.meta.url))
  writeFileSync(path, `${JSON.stringify({ games, steps, children }, null, 1)}\n`)
  console.log(`written: ${path.split("/").slice(-3).join("/")}`)
}
