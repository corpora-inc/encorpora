#!/usr/bin/env node
// A hundred sessions of a simulated child: about five minutes a day, no
// points, no problems, through the real physics, save and wardrobe.
//
//     npm run --silent career                 a learning child, as JSON
//     node tools/career.ts steady --table     another child, as a table

import { fileURLToPath } from "node:url"

import { careerReport, type CareerReport } from "../../../kit/src/career.ts"
import { LEVELS, waysOf, WORLDS } from "../src/levels.ts"
import { emptySave, finished, keepDrop, levelOpen, nextPlay, readSave, recordFinish, type SaveData } from "../src/save.ts"
import { EndlessGrower, emptyWorld } from "../src/sim/endless.ts"
import { learner, steady, young } from "../src/sim/pilot.ts"
import { Sim, TICK_HZ } from "../src/sim/sim.ts"
import { dayKey, specialOf, tonight } from "../src/sim/tonight.ts"
import { buildWorld, type World } from "../src/sim/world.ts"
import { fresh, itemKey } from "../src/wardrobe.ts"

const WHO = { steady, learner, young }
export type Child = keyof typeof WHO

const SESSION_S = 300
/** Cards read, a menu crossed. */
const BETWEEN_S = 8
const LIMIT_S = 200

/** How often each sees a moon drop ahead and flies for it. */
const EYE: Readonly<Record<Child, number>> = { steady: 0.95, learner: 0.7, young: 0.4 }

export type Visit = { readonly session: number; readonly played: readonly string[] }

/** Only the bright button: Play on the title, then Next on every card. The save is stored, and read back at the next visit, as the host does it. */
export function career(child: Child, sessions = 100, first = 1): CareerReport & { readonly visits: readonly Visit[]; readonly save: SaveData } {
  let kept = JSON.stringify(emptySave())
  const news: { session: number; what: string }[] = []
  const visits: Visit[] = []
  let seed = first * 1000
  const none = new Set<string>()
  const fly = (world: World, respawn: boolean, grower: EndlessGrower | null) => {
    const sim = new Sim(world, { respawn, grower })
    const press = WHO[child](++seed, EYE[child])
    let ticks = 0
    for (; ticks < LIMIT_S * TICK_HZ && sim.mode !== "done" && sim.mode !== "fallen"; ticks++) sim.step(press(sim))
    return { sim, seconds: ticks / TICK_HZ + BETWEEN_S }
  }
  for (let session = 1; session <= sessions; session++) {
    const save = readSave(JSON.parse(kept))
    const day = dayKey(new Date(2030, 0, session))
    const played: string[] = []
    const add = (what: string) => news.push({ session, what })
    const worlds = () => WORLDS.filter((_, i) => levelOpen(save, i * 5)).length
    for (let left = SESSION_S; left > 20; ) {
      const next = nextPlay(save, day)
      save.tour += 1
      if (next.play === "level") {
        const { index } = next
        played.push(String(index + 1))
        if (!finished(save, index)) {
          add(`level ${index + 1}`)
          if (index % 5 === 0) add(`a place: ${WORLDS[index / 5]?.name}`)
        }
        const world = buildWorld((LEVELS[index] as (typeof LEVELS)[number]).data)
        for (const d of world.drops) d.owned = (((save.lv[String(index)]?.d ?? 0) >> d.index) & 1) === 1
        const { sim, seconds } = fly(world, true, null)
        left -= seconds
        save.berries += sim.berriesTaken
        for (const d of sim.world.drops) if (d.taken) keepDrop(save, index, d.index)
        if (sim.mode === "done") recordFinish(save, index, sim.dropsTaken, sim.berriesTaken, sim.endTick - sim.startTick, sim.falls)
      } else if (next.play === "night") {
        const special = specialOf(save.nights)
        played.push(special ? special.id : "tonight")
        add(special ? `a garden: ${special.name}` : "Tonight's garden")
        const { sim, seconds } = fly(tonight(day, waysOf(worlds()), special), true, null)
        left -= seconds
        save.berries += sim.berriesTaken
        if (sim.mode === "done") {
          save.nights += 1
          save.night = { day, d: sim.dropsTaken, done: true }
        }
      } else {
        played.push("endless")
        add("Endless")
        const { sim, seconds } = fly(emptyWorld(), false, new EndlessGrower(seed + 1, { ways: waysOf(worlds()) }))
        left -= seconds
        save.berries += sim.berriesTaken
        save.best = Math.max(save.best, Math.floor(sim.maxX))
        save.runs += 1
      }
    }
    for (const item of fresh(save, none)) {
      save.known.push(itemKey(item))
      add(`${item.shelf}: ${item.id}`)
    }
    visits.push({ session, played })
    kept = JSON.stringify(save)
  }
  const report = careerReport({ game: "glowvine", session: "about five minutes, only the bright button: three or four levels, tonight's garden and Endless in turn", sessions, news })
  return { ...report, visits, save: readSave(JSON.parse(kept)) }
}

export function table(report: CareerReport): string {
  return ["| By session | New things so far | Come since the last row |", "|---|---|---|", ...report.marks.map((m) => `| ${m.session} | ${m.total} | ${m.since.join(", ") || "-"} |`)].join("\n")
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const child = (["steady", "young"] as const).find((c) => process.argv.includes(c)) ?? "learner"
  const { visits, save, ...report } = career(child)
  if (process.argv.includes("--table")) console.log(`${table(report)}\n\nlongest gap: ${report.longestGap.sessions} sessions after ${report.longestGap.after}\nbest ${save.best} m, ${visits.filter((v) => v.session > 20 && v.session <= 40).map((v) => v.played.join(" ")).join(" | ")}`)
  else console.log(JSON.stringify(report, null, 2))
}
