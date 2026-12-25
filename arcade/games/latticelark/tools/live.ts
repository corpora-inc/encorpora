#!/usr/bin/env node
// Writes tools/live.json: what an earlier version of the game paid for boards
// played by the simulated children, and saves that version wrote. The tests
// hold this version to it: no child earns less for the same play, and no
// visitor leaves (players.test.ts, seam.test.ts).
//
// The rules, the pay and the saves come from the earlier version's own code; only the
// children (SOLVERS, LEANING) are this version's. The file in the
// repository was made from dae6eb06c, the game first published. To make it again, from
// the top of the repository, with an empty folder of your own as OLD:
//
//     git archive dae6eb06c arcade/games/latticelark arcade/parts arcade/kit | tar x -C OLD
//     node arcade/games/latticelark/tools/live.ts OLD out.json
//
// Then compare out.json with tools/live.json: only the day in each save's `met` may differ.

import { writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { LEANING, type Solver, SOLVERS } from "../src/core/players.ts"

const [from, to] = process.argv.slice(2)
if (!from || !to) throw new Error("node tools/live.ts OLD out.json")
const old = <T>(path: string) => import(pathToFileURL(join(resolve(from), "arcade", path)).href) as Promise<T>
const game = "games/latticelark/src"
const { Play } = await old<typeof import("../src/core/play.ts")>(`${game}/core/play.ts`)
const { KINDS, kindKey } = await old<typeof import("../src/core/bank.ts")>(`${game}/core/bank.ts`)
const { deal } = await old<typeof import("../src/core/scramble.ts")>(`${game}/core/scramble.ts`)
const { Rng } = await old<typeof import("../src/core/rng.ts")>(`${game}/core/rng.ts`)
const { nextStep, TIER } = await old<typeof import("../src/core/teach.ts")>(`${game}/core/teach.ts`)
const { emptySave, recordWin } = await old<typeof import("../src/save.ts")>(`${game}/save.ts`)
const { Seam } = await old<typeof import("../src/game/seam.ts")>(`${game}/game/seam.ts`)
const { ITEMS } = await old<typeof import("../src/catalog.ts")>(`${game}/catalog.ts`)
const { fakeArcade } = await old<typeof import("../../../parts/seam/fake.ts")>("parts/seam/fake.ts")
type Kind = import("../src/core/bank.ts").Kind

/** One board, played as `playOn` plays it, and what it paid. There the bird puts in the number it has told. */
function pays(child: Solver, kind: Kind, turn: number, seed: number, notes: boolean): number {
  const d = deal(kind, turn, seed)
  const p = new Play(d.shape, d.givens, d.solution)
  if (notes) p.fillNotes()
  const rng = new Rng(seed)
  let vain = 0
  for (let n = 0; n < 20_000 && !p.won; n++) {
    const twins = p.clashes().flatMap((yes, c) => (yes && !p.isGiven(c) && p.val[c] !== 0 ? [c] : []))
    if (twins.length > 0 && rng.next() < 0.6) {
      const wrong = twins.find((c) => p.val[c] !== p.solution[c]) ?? (twins[0] as number)
      p.erase(rng.next() < 0.7 ? wrong : rng.pick(twins), notes)
      p.removed.fill(0)
      continue
    }
    const step = nextStep(p.shape, p.val, p.removed)
    if (step && rng.next() < (child.sees[TIER[step.tech] - 1] as number)) {
      vain = 0
      if (step.put) {
        const { cell } = step.put
        let { digit } = step.put
        if (rng.next() < child.slip) {
          const other = Array.from({ length: kind.size }, (_, i) => i + 1).filter((x) => x !== digit && !(p.shape.peers[cell] as readonly number[]).some((q) => p.val[q] === x))
          if (other.length > 0) digit = rng.pick(other)
        }
        p.put(cell, digit, notes)
      }
      for (const o of step.out) p.removed[o.cell] = (p.removed[o.cell] as number) | o.bits
      continue
    }
    if (++vain < child.patience && step) continue
    vain = 0
    const hint = p.hint()
    if (!hint) break
    p.follow(hint)
    if (hint.clear >= 0) p.removed.fill(0)
  }
  if (!p.won) throw new Error(`${child.name} did not finish ${kindKey(kind)}, ${turn}`)
  return recordWin(emptySave(1), kind, p.helped === 0, "", p.helped > 0 ? p.own : 1).seeds
}

const table: Record<string, Record<string, number[]>> = {}
for (const k of KINDS) {
  const row: Record<string, number[]> = {}
  for (const [i, child] of [...SOLVERS, ...LEANING].entries()) for (const notes of [false, true]) row[`${i}${notes ? "n" : ""}`] = Array.from({ length: 10 }, (_, turn) => pays(child, k, turn, 50 + turn, notes))
  table[kindKey(k)] = row
}

/** A first day of small puzzles, won alone, until so many seeds are in; the last with one hint where only one is wanted. */
const saves = []
for (const seeds of [30, 46, 100, 174, 300]) {
  const seam = new Seam(fakeArcade().arcade, { wait: () => Promise.resolve(), salt: 7 })
  await seam.load()
  const small = { size: 4, pattern: "plain", tier: 1 } as const
  for (let turn = 0; seam.save.seeds < seeds; turn++) {
    const d = deal(small, turn, 7)
    const p = new Play(d.shape, d.givens, d.solution)
    for (const [c, v] of d.solution.entries()) if (!p.val[c]) p.put(c, v)
    if (seam.save.seeds === seeds - 1) p.helped = 1
    seam.beginRound()
    seam.win("4", small, "", p, 1)
  }
  await seam.settled()
  const visitors = ITEMS.filter((i) => i.shelf === "visitor" && seam.has(i)).map((i) => i.id)
  saves.push({ seeds: seam.save.seeds, visitors, save: { ...JSON.parse(JSON.stringify(seam.save)), unnamed: [] } })
}
writeFileSync(to, JSON.stringify({ pays: table, saves }))
console.log(`${Object.values(table).reduce((n, row) => n + Object.values(row).flat().length, 0)} boards and ${saves.length} saves in ${to}`)
