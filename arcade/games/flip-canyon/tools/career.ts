#!/usr/bin/env node
// A simulated child's career, for the README and the acceptance check:
//
//     node tools/career.ts           JSON for a child who flips
//     node tools/career.ts --table   three kinds of child, as text
//
// A session is two minutes, one a day, with no points and no problems. The
// child presses Play, then Next, through the game's own rules and save.

import { careerReport, type CareerReport } from "../../../kit/src/career.ts"
import { DECALS, PAINTS, WHEELS } from "../src/game/theme.ts"
import { LEVELS, type LevelRef, trackOf } from "../src/levels.ts"
import { nextLevel, starsFor, totalStars } from "../src/progress.ts"
import { type Drive, drive } from "../src/sim/driver.ts"
import { TICK_HZ } from "../src/sim/sim.ts"
import { VEHICLES, type Vehicle } from "../src/sim/vehicles.ts"
import { wildLevel } from "../src/wild.ts"

export type Child = "careless" | "learner" | "careful"
export const CHILDREN: Record<Child, { readonly says: string; readonly flips: boolean; readonly error: number; readonly skip: number }> = {
  careless: { says: "presses anything in the air", flips: false, error: 0, skip: 1 },
  learner: { says: "tries a flip on one jump in three", flips: true, error: 0.12, skip: 0.67 },
  careful: { says: "flips wherever one fits", flips: true, error: 0.06, skip: 0 },
}

const SESSION = 120
/** The card and the start of the next level. */
const BETWEEN = 6
const scout = VEHICLES[0] as Vehicle
/** Runs are the slow part, and every canyon past here is driven alike: its length is taken as this. */
const DRIVEN = 12
const WILD_SECONDS = 32

const runs = new Map<string, Drive | null>()
function run(child: Child, level: LevelRef, attempt: number): Drive | null {
  // A try that went back to the start makes the next one a little more careful.
  const key = `${child}:${level.index}:${attempt % 6}`
  if (!runs.has(key)) {
    const how = CHILDREN[child]
    runs.set(key, drive(trackOf(level), scout, { flips: how.flips, fumbles: child === "careless", error: how.error, skip: attempt % 2 === 0 ? how.skip : Math.max(how.skip, 0.5), seed: level.index * 31 + (attempt % 6) + 1 }))
  }
  return runs.get(key) ?? null
}

export type Career = { readonly report: CareerReport; readonly stars: number; readonly wild: number; readonly at: ReadonlyMap<number, { stars: number; levels: number; wild: number }> }

export function career(child: Child, sessions = 100): Career {
  const records: Record<number, { stars: number; ticks: number }> = {}
  const news: { session: number; what: string }[] = []
  const at = new Map<number, { stars: number; levels: number; wild: number }>()
  let wild = 0
  let wildStars = 0
  /** Stars in the canyons really driven: the rest are taken to give as many each. */
  let usual = 0
  let stunts = 0
  let tries = 0
  for (let session = 1; session <= sessions; session++) {
    let left = SESSION
    while (left > 0) {
      const done = LEVELS.every((l) => (records[l.index]?.stars ?? 0) > 0)
      if (done && wild >= DRIVEN) {
        left -= WILD_SECONDS + BETWEEN
        if (left > -BETWEEN) {
          wild++
          wildStars += usual / DRIVEN
        }
      } else {
        const level = done ? wildLevel(wild + 1) : nextLevel(records)
        const ride = run(child, level, tries++)
        left -= (ride ? ride.ticks / TICK_HZ : 15) + BETWEEN
        // Time up in the middle of a run: it is driven again next time.
        if (left < -BETWEEN || !ride) continue
        stunts += ride.flips + ride.perfects
        if (done) {
          wild++
          usual += starsFor(level, ride.ticks)
          wildStars += starsFor(level, ride.ticks)
        }
        else {
          if (level.slot === 0) news.push({ session, what: level.worldData.name })
          news.push({ session, what: `level ${level.number}` })
          records[level.index] = { stars: starsFor(level, ride.ticks), ticks: ride.ticks }
        }
      }
      const stars = totalStars(records)
      const levels = Object.keys(records).length
      if (levels >= 3) news.push({ session, what: "wild canyons" })
      for (const v of VEHICLES) if (v.unlock > 0 && stars >= v.unlock) news.push({ session, what: v.name })
      for (const w of WHEELS) if (w.stars > 0 && stars >= w.stars) news.push({ session, what: `${w.name} wheels` })
      for (const p of PAINTS) if (p.wilds !== undefined ? wildStars >= p.wilds : p.stars > 0 && stars >= p.stars) news.push({ session, what: `${p.name} paint` })
      for (const d of DECALS) if (d.earn && ("levels" in d.earn ? levels >= d.earn.levels : stunts >= d.earn.stunts)) news.push({ session, what: `${d.name} sticker` })
    }
    at.set(session, { stars: totalStars(records), levels: Object.keys(records).length, wild })
  }
  return { report: careerReport({ game: "flip-canyon", session: "two minutes, about three levels", sessions, news }), stars: totalStars(records), wild, at }
}

function main(): void {
  if (!process.argv.includes("--table")) {
    console.log(JSON.stringify(career("careful").report))
    return
  }
  for (const child of Object.keys(CHILDREN) as Child[]) {
    const c = career(child)
    const cells = [1, 5, 10, 20, 50, 100].map((s) => {
      const a = c.at.get(s) as { stars: number; levels: number; wild: number }
      return `${s}: ${a.levels} levels, ${a.stars}★, ${a.wild} wild, ${c.report.marks.find((m) => m.session === s)?.total} new`
    })
    console.log(`${CHILDREN[child].says}\n  ${cells.join("\n  ")}\n  longest gap ${c.report.longestGap.sessions} sessions, after ${c.report.longestGap.after}`)
  }
}

if (import.meta.main) main()
