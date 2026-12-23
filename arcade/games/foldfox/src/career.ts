// A simulated career: a child who opens the game once a day and only ever taps
// Run, with no points and no problems, through the game's real save, missions
// and rules. What counts as new is what was put in front of that child: a
// prize a card drew and the runner then wore, a land run in, a shape folded.
// The tests hold it; `npm run career` prints it.

import { type Career, type Had, simulateVisits } from "../../../parts/career/index.ts"
import { BIOME_NAMES } from "./biomes.ts"
import { Seam } from "./game/seam.ts"
import { type Care, createChild } from "./sim/child.ts"
import { World } from "./sim/world.ts"
import { formsAt, type Shelf, SHELVES } from "./wardrobe.ts"

/** Seconds of a visit in which another run is begun, and the looking about after each: a child who runs far has fewer runs in it. */
const VISIT = 300
const BETWEEN = 15
export const SESSION = "five runs, tapping only Run"

export type RunNote = { readonly session: number; /** Minutes ever at the game when its card came up. */ readonly minute: number; readonly metres: number; readonly seconds: number; readonly steps: number; readonly folds: number; readonly pals: number; readonly stars: number; readonly score: number; readonly land: number; readonly gates: number; readonly missions: number; readonly furthest: boolean; readonly prizes: readonly string[]; /** Prizes won in it, on its card or not. */ readonly won: readonly string[]; readonly before: number }
export type Life = { readonly career: Career; readonly runs: readonly RunNote[] }

const names = (seam: Seam, shelf: Shelf) => SHELVES[shelf].filter((p) => p.earn !== null && seam.save.got.includes(`${shelf}:${p.id}`) && !seam.save.tell.includes(`${shelf}:${p.id}`)).map((p) => p.name)

/** What the child has met: every one of these was on a card, on the runner or under its feet. */
const had = (seam: Seam): Had => ({
  land: BIOME_NAMES.filter((_, i) => (seam.save.seen & (1 << i)) !== 0),
  shape: seam.save.folds > 0 ? formsAt(seam.save.folds) : [],
  animal: names(seam, "animals"),
  paper: names(seam, "papers"),
  trail: names(seam, "trails"),
  pal: names(seam, "pals"),
})

/** What a visit is: about six minutes, however many runs that takes, or five runs, however long they are. */
export type Visit = "minutes" | "runs"
const RUNS = 5

/** `care` null: whoever only taps Again, and presses nothing in a run. */
export async function life(care: Care | null, sessions: number, seed = 1, visit: Visit = "runs"): Promise<Life> {
  const runs: RunNote[] = []
  let n = seed * 1000
  let clock = 0
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade, { seed: () => ++n }),
    play: (seam, session) => {
      const end = clock + VISIT
      for (let i = 0; visit === "runs" ? i < RUNS : clock < end; i++) {
        const before = seam.save.far
        const start = seam.startRun()
        if (!start) break
        const had = seam.save.got.length
        const world = new World({ ...start })
        const child = care && createChild(world, care, start.seed)
        let t = 0
        while (world.status === "running" && t < 600) {
          child?.step(1 / 60)
          world.update(1 / 60)
          t += 1 / 60
          for (const e of world.drain()) if (e.type === "taught") seam.learned(e.move)
          if (Math.round(t * 60) % 15 === 0) seam.liveMissions(world)
        }
        const result = seam.finishRun(world, "crash")
        seam.told(result.prizes)
        clock += t + BETWEEN
        runs.push({ session, minute: clock / 60, metres: result.distance, seconds: t, steps: world.steps, folds: world.counts.folds, pals: world.counts.pals, stars: world.counts.stars, score: result.score, land: start.startLand, gates: world.counts.gates, missions: result.completed.length, furthest: result.furthest, prizes: result.prizes.map((p) => p.key), won: seam.save.got.slice(had), before })
      }
    },
    had,
  })
  return { career, runs }
}
