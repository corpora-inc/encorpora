#!/usr/bin/env node
// A hundred sessions of a simulated child: about five minutes a day, no
// points, no problems, through the real physics, save and wardrobe.
//
//     npm run --silent career                 a learning child, as JSON
//     node tools/career.ts steady --table     another child, as a table

import { fileURLToPath } from "node:url"

import { careerReport, type CareerReport } from "../../../kit/src/career.ts"
import { LEVELS, waysOf, WORLDS } from "../src/levels.ts"
import { emptySave, endlessOpen, keepDrop, levelOpen, nextLevelIndex, finished, recordFinish, tonightOpen } from "../src/save.ts"
import { EndlessGrower, emptyWorld } from "../src/sim/endless.ts"
import { learner, steady, young } from "../src/sim/pilot.ts"
import { Sim, TICK_HZ } from "../src/sim/sim.ts"
import { dayKey, tonight } from "../src/sim/tonight.ts"
import { buildWorld, type World } from "../src/sim/world.ts"
import { fresh, itemKey } from "../src/wardrobe.ts"

const WHO = { steady, learner, young }
export type Child = keyof typeof WHO

const SESSION_S = 300
/** Cards read, a menu crossed. */
const BETWEEN_S = 8
const LIMIT_S = 200

export function career(child: Child, sessions = 100, first = 1): CareerReport {
  const save = emptySave()
  const news: { session: number; what: string }[] = []
  let seed = first * 1000
  const none = new Set<string>()
  const fly = (world: World, respawn: boolean, grower: EndlessGrower | null) => {
    const sim = new Sim(world, { respawn, grower })
    const press = WHO[child](++seed)
    let ticks = 0
    for (; ticks < LIMIT_S * TICK_HZ && sim.mode !== "done" && sim.mode !== "fallen"; ticks++) sim.step(press(sim))
    return { sim, seconds: ticks / TICK_HZ + BETWEEN_S }
  }
  for (let session = 1; session <= sessions; session++) {
    let left = SESSION_S
    const add = (what: string) => news.push({ session, what })
    const worlds = () => WORLDS.filter((_, i) => levelOpen(save, i * 5)).length
    const level = (index: number) => {
      const { sim, seconds } = fly(buildWorld((LEVELS[index] as (typeof LEVELS)[number]).data), true, null)
      left -= seconds
      save.berries += sim.berriesTaken
      for (const d of sim.world.drops) if (d.taken) keepDrop(save, index, d.index)
      if (sim.mode === "done") recordFinish(save, index, sim.dropsTaken, sim.berriesTaken, sim.endTick - sim.startTick, sim.falls)
    }
    // Tonight's garden first, when it is open; it is a new one every day.
    if (tonightOpen(save)) {
      const day = dayKey(new Date(2030, 0, session))
      const { sim, seconds } = fly(tonight(day, waysOf(worlds())), true, null)
      left -= seconds
      save.berries += sim.berriesTaken
      if (sim.mode === "done") save.nights += 1
    }
    let turn = session
    while (left > 20) {
      const next = nextLevelIndex(save)
      turn += 1
      if (!finished(save, next) && (turn % 3 !== 0 || !endlessOpen(save))) {
        if (levelOpen(save, next)) add(`level ${next + 1}`)
        if (next % 5 === 0) add(`a place: ${WORLDS[next / 5]?.name}`)
        level(next)
      } else if (turn % 2 === 0) {
        add("Endless")
        const { sim, seconds } = fly(emptyWorld(), false, new EndlessGrower(seed + 1, { ways: waysOf(worlds()) }))
        left -= seconds
        save.berries += sim.berriesTaken
        save.best = Math.max(save.best, Math.floor(sim.maxX))
      } else {
        // Back to a level with a drop or a golden lantern still to be had.
        const open = LEVELS.filter((l) => finished(save, l.index) && ((save.lv[String(l.index)]?.d ?? 0) !== 7 || !save.lv[String(l.index)]?.g))
        const pick = open[seed % Math.max(1, open.length)] ?? LEVELS[seed % LEVELS.length]
        level((pick as (typeof LEVELS)[number]).index)
      }
    }
    if (tonightOpen(save)) add("Tonight's garden")
    for (const item of fresh(save, none)) {
      save.known.push(itemKey(item))
      add(`${item.shelf}: ${item.id}`)
    }
  }
  return careerReport({ game: "glowvine", session: "about five minutes: tonight's garden, then three or four levels or an endless flight", sessions, news })
}

export function table(report: CareerReport): string {
  return ["| By session | New things so far | Come since the last row |", "|---|---|---|", ...report.marks.map((m) => `| ${m.session} | ${m.total} | ${m.since.join(", ") || "-"} |`)].join("\n")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const child = (["steady", "young"] as const).find((c) => process.argv.includes(c)) ?? "learner"
  const report = career(child)
  if (process.argv.includes("--table")) console.log(`${table(report)}\n\nlongest gap: ${report.longestGap.sessions} sessions after ${report.longestGap.after}`)
  else console.log(JSON.stringify(report, null, 2))
}
