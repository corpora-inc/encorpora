// A child's visits, simulated: two rounds each, tapping only Play, every
// stroke really rolled, the save stored and loaded between (arcade/parts/career).

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { holeAt, roundOf } from "./core/gardens.ts"
import { type Child, nudgeAfter, playHole } from "./core/mind.ts"
import { play } from "./core/sim.ts"
import { Seam } from "./game/seam.ts"

export const ROUNDS_A_VISIT = 2
export type Played = { readonly career: Career; readonly strokes: number; readonly holes: number; readonly nudges: number; readonly aces: number; readonly blooms: readonly [number, number, number] }

export async function visits(sessions: number, child: Child): Promise<Played> {
  let strokes = 0
  let holes = 0
  let nudges = 0
  let aces = 0
  const blooms: [number, number, number] = [0, 0, 0]
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      for (let r = 0; r < ROUNDS_A_VISIT; r++) {
        seam.beginRound()
        const before: number[] = []
        const { holes: many } = roundOf(seam.save.way)
        for (let i = 0; i < many; i++) {
          const at = seam.save.way
          const { hole, par } = holeAt(at)
          const done = playHole(hole, child, n * 1000 + r * 10 + i, { ease: seam.save.ease, nudge: true })
          let hops = 0
          let from = hole.tee
          let did = 0
          for (const s of done.strokes) {
            const roll = play(hole, from, s, s.tick, seam.save.ease, did)
            did = roll.did
            from = [roll.x, roll.y]
            if (roll.hopped) hops += 1
          }
          const won = seam.holed({ n: at, day: "", strokes: done.strokes.length, par, nudged: done.nudged, long: done.strokes.length > nudgeAfter(hole), hops, before })
          before.push(won.blooms)
          strokes += done.strokes.length
          holes += 1
          nudges += Number(done.nudged)
          aces += Number(done.strokes.length === 1)
          blooms[(won.blooms - 1) as 0 | 1 | 2] += 1
        }
        // The card: two things at most.
        seam.tell(seam.news().slice(0, 2))
      }
    },
    // Only what a card has shown is news to the child.
    had: ({ save }) => ({ plant: save.told.filter((k) => k.startsWith("plant")), look: save.told.filter((k) => k.startsWith("acorn") || k.startsWith("shell")), garden: save.told.filter((k) => k.startsWith("garden")), way: save.told.filter((k) => k.startsWith("way")), today: save.told.filter((k) => k.startsWith("today")), holes: save.holes }),
    notNews: ["holes"],
  })
  return { career, strokes, holes, nudges, aces, blooms }
}
