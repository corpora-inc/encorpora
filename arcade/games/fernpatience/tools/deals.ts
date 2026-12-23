#!/usr/bin/env node
// Finds the gentle and kind deals and proves each one winnable.
//
//     node tools/deals.ts            writes src/core/deals.json and src/core/proofs.json
//     node tools/deals.ts tangle     only that patience; the others stay as they are
//
// Seeds are tried in order. The solver must find a way to win within a small
// budget (so the game can find it again in play); then the simple child
// (src/core/players.ts), who sees only the open cards and never undoes, plays
// it twenty times. A deal it wins often enough is gentle; any other solved one
// is kind. In two suits next to no plain shuffle is one a simple child wins,
// so Tangle's gentle deals come from a loose shuffle (`loose` in rules.ts). Both lists run from the easiest to the hardest.
//
// deals.json ships: seeds only. proofs.json does not: it holds the winning
// line of every deal, and `npm test` replays them all.

import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { deal, LOOSE, writeMoves } from "../src/core/rules.ts"
import { simpleWins } from "../src/core/players.ts"
import { solve } from "../src/core/solver.ts"
import { VARIANTS, type VariantId } from "../src/core/variants.ts"

const BUDGET = 2500
const TRIES = 20
const WANT: Record<VariantId, { gentle: number; kind: number; often: number; loose?: boolean }> = {
  classic: { gentle: 80, kind: 240, often: 0.6 },
  three: { gentle: 70, kind: 100, often: 0.1 },
  cobweb: { gentle: 70, kind: 80, often: 0.4 },
  windfall: { gentle: 70, kind: 80, often: 0.3 },
  burrows: { gentle: 70, kind: 80, often: 0.3 },
  tangle: { gentle: 70, kind: 80, often: 0.5, loose: true },
}

type Found = { seed: number; ease: number; line: string }
const out = (name: string) => fileURLToPath(new URL(`../src/core/${name}`, import.meta.url))
const only = process.argv[2]
const before = <T>(name: string): T => (only ? (JSON.parse(readFileSync(out(name), "utf8")) as T) : ({} as T))
const deals = before<Record<string, { gentle: number[]; kind: number[] }>>("deals.json")
const proofs = before<Record<string, Record<string, string>>>("proofs.json")

for (const v of VARIANTS) {
  if (only && v.id !== only) continue
  const want = WANT[v.id]
  const gentle: Found[] = []
  const kind: Found[] = []
  let tried = 0
  let solved = 0
  for (let seed = 1; ((gentle.length < want.gentle && !want.loose) || kind.length < want.kind) && seed < 20_000; seed++) {
    tried++
    const start = deal(v, seed)
    const { line } = solve(start, BUDGET)
    if (!line) continue
    solved++
    const ease = simpleWins(start, TRIES)
    const list = ease >= want.often && !want.loose ? gentle : kind
    if (list.length < (list === gentle ? want.gentle : want.kind)) list.push({ seed, ease, line: writeMoves(line) })
  }
  for (let seed = LOOSE + 1; want.loose && gentle.length < want.gentle && seed < LOOSE + 20_000; seed++) {
    const start = deal(v, seed)
    const ease = simpleWins(start, TRIES)
    const line = ease >= want.often ? solve(start, BUDGET).line : null
    if (line) gentle.push({ seed, ease, line: writeMoves(line) })
  }
  const order = (list: Found[]) => list.sort((a, b) => b.ease - a.ease || a.line.length - b.line.length || a.seed - b.seed)
  order(gentle)
  order(kind)
  deals[v.id] = { gentle: gentle.map((f) => f.seed), kind: kind.map((f) => f.seed) }
  proofs[v.id] = Object.fromEntries([...gentle, ...kind].map((f) => [f.seed, f.line]))
  const mean = (list: Found[]) => (list.reduce((n, f) => n + f.ease, 0) / Math.max(1, list.length)).toFixed(2)
  console.log(`${v.id}: ${gentle.length} gentle (simple child wins ${mean(gentle)}), ${kind.length} kind (${mean(kind)}); ${solved} of ${tried} seeds solved`)
}

writeFileSync(out("deals.json"), `${JSON.stringify(deals, null, 1).replace(/\n\s+(?=\d)/g, " ").replace(/(\d)\n\s+\]/g, "$1 ]")}\n`)
writeFileSync(out("proofs.json"), `${JSON.stringify(proofs, null, 1)}\n`)
