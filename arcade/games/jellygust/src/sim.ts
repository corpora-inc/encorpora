// A child's visits, simulated through the real save: every session a new
// visit, pressing only Play, no points and no problems.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { Rng } from "../../../parts/rng/index.ts"
import { CHILDREN, type ChildName, choose } from "./core/children.ts"
import { FINDS, grown } from "./core/finds.ts"
import { BEYOND, LEVELS, levelOf, PLACES, placeOf, skyOf } from "./core/levels.ts"
import { bitOf, Seam, TWISTS, twistsOf } from "./game/seam.ts"
import { nextLevel } from "./save.ts"
import { WARDROBE } from "./wardrobe.ts"

export const ROUNDS = 3
export type Record3 = { won: number; lost: number }

export async function visits(who: ChildName, sessions: number, salt = 0): Promise<{ readonly career: Career; readonly record: readonly Record3[] }> {
  const record: Record3[] = []
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade),
    play: (seam, n) => {
      const today = { won: 0, lost: 0 }
      for (let i = 0; i < ROUNDS; i++) {
        const level = nextLevel(seam.save)
        for (const t of twistsOf(levelOf(level))) seam.see(bitOf(t))
        const seed = n * 101 + i * 7 + salt
        const board = seam.open(level, seed)
        const rng = new Rng(seed ^ 0x77)
        while (!board.over) {
          const [a, b] = choose(board, CHILDREN[who], rng)
          board.play(a, b)
          seam.keep(board, a, b)
        }
        if (board.won) seam.finish(board)
        else seam.runOut(board)
        today[board.won ? "won" : "lost"] += 1
      }
      record.push(today)
    },
    had: ({ save }) => {
      const reached = Array.from({ length: nextLevel(save) + 1 }, (_, n) => n)
      return {
        garden: [...new Set(reached.map((n) => (n < LEVELS ? PLACES[placeOf(n)] : BEYOND[skyOf(n)])?.id ?? ""))],
        jelly: [...new Set(reached.flatMap((n) => levelOf(n).cast.map(String)))],
        // What changes how it is played: a thing to do, or a way the wind blows.
        "changes play": TWISTS.filter((t) => (save.seen & bitOf(t)) !== 0),
        find: FINDS.slice(0, grown(save.seeds)),
        kite: [...WARDROBE.keys(save, new Set())],
        level: nextLevel(save),
      }
    },
    // A higher level is not something new by itself.
    notNews: ["level"],
  })
  return { career, record }
}
