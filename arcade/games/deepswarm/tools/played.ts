// A child's first sessions, really played: every dive of them in the game, the
// next always the one it offers, what each brings kept. What the career
// (src/career.ts) draws from a few dives in each place, this finds out.
//
//     node tools/played.ts [careless|middling|careful] [sessions] [seed]

import { type Deep, freshDeep, joinNews, recordDive } from "../../../../dynawalla/games/horde/src/game/deep.ts"
import { freshProgress, type Progress, recordRun } from "../../../../dynawalla/games/horde/src/game/progress.ts"
import { type Dived, dive } from "../../../../dynawalla/games/horde/src/game/simulate.ts"
import { nextStage, WATERS } from "../../../../dynawalla/games/horde/src/game/waters.ts"
import type { Child } from "../src/career.ts"

/** As the career counts it: ten minutes, and about half a minute between two dives. */
const SESSION = 600
const BETWEEN = 35

export type Place = { readonly water: number; readonly depth: number; offered: number; readonly seconds: number[]; cleared: boolean }

/** One dive's end card, and what the dive did. */
export type Card = Dived["card"] & { readonly water: number; readonly depth: number; readonly cleared: boolean; readonly brought: readonly string[] }

export function played(child: Child, sessions: number, seed: number, room = 4): { places: Place[]; cards: Card[]; deep: Deep } {
  const cards: Card[] = []
  let progress: Progress = { ...freshProgress(), deep: freshDeep() }
  const places: Place[] = []
  let n = 0
  for (let s = 0; s < sessions; s++) {
    for (let left = SESSION; left > 40; ) {
      const deep = progress.deep as Deep
      const { water, depth } = nextStage(deep.cleared, deep.tries)
      const d = dive({ child, seed: seed * 1000 + ++n, water, deep, slain: progress.slain, start: progress.start, cap: Math.min(left, 300), w: 390, h: 800, room })
      let at = places.find((p) => p.water === water && p.depth === depth)
      if (!at) {
        at = { water, depth, offered: 0, seconds: [], cleared: false }
        places.push(at)
      }
      at.offered++
      at.seconds.push(Math.round(d.seconds))
      at.cleared ||= d.cleared
      const run = recordRun(progress, { slain: d.awake, seconds: d.seconds, level: d.level })
      const dived = recordDive(deep, { water, depth, seconds: d.seconds, cleared: d.cleared, wish: d.wished, lost: d.lost, lit: d.lit })
      cards.push({ ...d.card, water, depth, cleared: d.cleared, brought: [...joinNews(dived.news).filter((x) => x.kind !== "depth").map((x) => x.says), ...run.earned.map((name) => `${name} DIVES WITH YOU NOW`)] })
      progress = { ...run.progress, deep: dived.deep }
      left -= d.seconds + BETWEEN
    }
  }
  return { places, cards, deep: progress.deep as Deep }
}

if (import.meta.main) {
  const [child = "careless", sessions = "15", seed = "1"] = process.argv.slice(2)
  const { places, deep } = played(child as Child, Number(sessions), Number(seed))
  for (const p of places) console.log((WATERS[p.water]?.name ?? "").padEnd(15), "depth", String(p.depth).padEnd(3), "offered", String(p.offered).padEnd(3), p.cleared ? "cleared" : "       ", p.seconds.join(" "))
  console.log("cleared", deep.cleared.join(" "))
}
