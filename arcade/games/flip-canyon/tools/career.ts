#!/usr/bin/env node
// A simulated child's career, for the README and the acceptance check:
//
//     node tools/career.ts           JSON for a child who flips
//     node tools/career.ts --table   three kinds of child, for people
//
// A session is two minutes, one a day, with no points and no problems. The
// child presses Play, then Next. Every run is really driven, through the
// game's own rules; every session opens the game again and loads the save the
// last one stored (`simulateVisits`, ../../../parts/career).

import { type Career, type Had, printCareer, simulateVisits } from "../../../parts/career/index.ts"
import { Lesson } from "../src/game/lesson.ts"
import { Seam } from "../src/game/seam.ts"
import { trackOf, WORLDS } from "../src/levels.ts"
import { totalStars, vehicleOpen, worldOpen } from "../src/progress.ts"
import { childHands, driveWith, type Hands, seeded } from "../src/sim/driver.ts"
import { BACK, GAS, TICK_HZ } from "../src/sim/sim.ts"
import { VEHICLES } from "../src/sim/vehicles.ts"
import { FINDS } from "../src/wild.ts"

/** Turns over wherever there is room, as the hand on the pad once showed: a little late, and in some jumps not at all. */
function shown(skip: number): (random: () => number) => Hands {
  return (random) => {
    const lesson = new Lesson()
    let late = 0
    let wants = true
    return (sim) => {
      if (sim.wheelAir === 1) {
        late = Math.floor(random() * 18)
        wants = random() >= skip
      }
      const pad = lesson.pad(sim, false, true)
      if (!wants || sim.wheelAir < 15 + late) return GAS
      return pad === "left" ? GAS | BACK : GAS
    }
  }
}

export type Child = "careless" | "learner" | "careful"
export const CHILDREN: Record<Child, { readonly says: string; readonly hands: (random: () => number) => Hands }> = {
  careless: { says: "presses anything in the air", hands: (random) => childHands({ flips: false, fumbles: true }, random) },
  learner: { says: "tries a flip in one jump in three", hands: shown(0.67) },
  careful: { says: "flips wherever there is room", hands: shown(0) },
}

const SESSION = 120
/** The card, and the start of the next level. */
const BETWEEN = 6
/** A run that went back to the very start took about this long. */
const FALSE_START = 9

const had = (seam: Seam): Had => {
  const records = seam.records()
  const place = (kind: string) => FINDS.filter((f) => f.kind === kind && f.at <= seam.save.wild + 1).map((f) => f.id)
  const shop = seam.shop()
  const mine = (items: readonly { readonly id: string; readonly have: boolean }[]) => items.filter((i) => i.have).map((i) => i.id)
  return {
    level: Object.keys(seam.save.lv).map((index) => String(Number(index) + 1)),
    world: WORLDS.filter((_, i) => worldOpen(records, i)).map((w) => w.id),
    buggy: VEHICLES.filter((v) => vehicleOpen(records, v)).map((v) => v.id),
    "wild canyons": seam.wildOpen() ? ["open"] : [],
    place: place("place"),
    stretch: place("stretch"),
    gates: place("gates"),
    paint: mine(shop.paints),
    wheels: mine(shop.wheels),
    sticker: mine(shop.stickers),
    star: totalStars(records),
    canyon: seam.save.wild,
  }
}
/** Stars and canyons driven are counts going up; a paint is something new, and only a paint. */
const NOT_NEWS = ["star", "canyon"]

export function career(child: Child, sessions = 100): Promise<Career> {
  let tries = 0
  return simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    had,
    notNews: NOT_NEWS,
    play: (seam) => {
      let left = SESSION
      let next = seam.upNext()
      while (left > 0) {
        tries++
        const vehicle = seam.currentVehicle()
        const run = driveWith(trackOf(next), vehicle, CHILDREN[child].hands(seeded(tries * 31 + 7)), { gateMisses: seam.save.miss })
        left -= (run ? run.ticks / TICK_HZ : FALSE_START) + BETWEEN
        // Time up in the middle of a run: it is driven again tomorrow.
        if (left < -BETWEEN || !run) continue
        seam.misses(run.misses)
        for (let i = 0; i < run.flips + run.perfects; i++) seam.stunt({ flips: 1, back: true, perfect: false, air: 1 })
        const result = seam.finish(next, { ticks: run.ticks, tape: run.tape, attempts: 1, flips: run.flips, perfects: run.perfects, bestAir: 1, startBoost: 0 }, { car: vehicle.id, paint: "tomato", wheels: "classic", decal: "none" })
        seam.told(result.won.slice(0, 4))
        next = seam.after(next) ?? seam.upNext()
      }
    },
  })
}
/** What is new and is not only another colour, by session. */
export const besidesPaint = (c: Career): readonly (readonly string[])[] => c.sessions.map((s) => s.new.filter((what) => !what.startsWith("paint ")))

if (import.meta.main) {
  const of = { game: "flip-canyon", session: "two minutes, about three levels" }
  if (!process.argv.includes("--table")) printCareer(await career("careful"), of)
  else
    for (const child of Object.keys(CHILDREN) as Child[]) {
      console.log(`\n${CHILDREN[child].says}\n`)
      printCareer(await career(child), of)
    }
}
