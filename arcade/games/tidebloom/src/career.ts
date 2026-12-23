// Simulated children who come back every day and only tap Play, and Next on
// each card, through the game's real desk, save and rules: every visit opens
// the game again on what the last one stored. For `tools/career.ts` and
// `career.test.ts`; the game itself does not use it.

import { type Career, type Had, simulateVisits } from "../../../parts/career/index.ts"
import { friendOf, GLOW, SPECIES } from "./core/creatures.ts"
import { type Daily, makeDaily } from "./core/daily.ts"
import type { Game } from "./core/game.ts"
import { goalText } from "./core/goals.ts"
import { LEVELS, LEVELS_PER_WORLD, WORLDS } from "./core/levels.ts"
import { carefulMove, carelessMove, middleMove } from "./core/players.ts"
import { Rng } from "./core/rng.ts"
import { treasuresAt } from "./core/treasures.ts"
import { Desk } from "./game/desk.ts"
import { Seam } from "./game/seam.ts"
import { endlessOpen, friendsFreed, levelOpen, type SaveData, today, won } from "./save.ts"
import { haveKeys } from "./wardrobe.ts"

/** `young`: the careless one, in visits half as long. */
export type Child = "young" | "careless" | "middle" | "careful"

/** Pieces placed in a visit: a few minutes, two pools or so. */
export const PIECES = 40

/** What a child has, by name. A pool is new the first time it is won; a way to play, once it has been played. */
function had(save: SaveData): Had {
  return {
    look: [...haveKeys(save, new Set())],
    friend: SPECIES.flatMap((sp) => [...((save.cove[sp.id] ?? 0) > 0 ? [sp.name] : []), ...((save.glow[sp.id] ?? 0) > 0 ? [friendOf(sp.id + GLOW)?.name ?? ""] : [])]),
    treasure: treasuresAt(friendsFreed(save)).map((t) => t.name),
    place: WORLDS.filter((_, i) => levelOpen(save, i * LEVELS_PER_WORLD)).map((w) => w.name),
    way: [...(save.runs > 0 ? ["Endless"] : []), ...(save.daily.days > 0 ? ["Today's pool"] : [])],
    goal: endlessOpen(save) ? save.goals.list.map(goalText) : [],
    pool: LEVELS.filter((l) => won(save, l.index)).map((l) => l.data.name),
  }
}

export type Visited = { readonly career: Career; /** What was played, by visit: "level 4", "endless", "daily". */ readonly went: readonly (readonly string[])[]; /** Pools of the levels won by the end of each visit. */ readonly pools: readonly number[] }

/** A day's pool is the same for every child. */
const days = new Map<string, Daily>()
const dayPool = (n: number): Daily => {
  const date = today(new Date(2027, 0, n))
  const daily = days.get(date) ?? makeDaily(date)
  days.set(date, daily)
  return daily
}

export async function simulateChild(child: Child, sessions: number, luck = 41): Promise<Visited> {
  const rng = new Rng(luck)
  const pools: number[] = []
  const pick = (g: Game) => (child === "careful" ? carefulMove(g) : child === "middle" ? middleMove(g, rng) : carelessMove(g, rng))
  let seed = 500
  const went: string[][] = []
  const known = new Map<string, Set<string>>()
  const career = await simulateVisits<Seam>({
    sessions,
    open: (arcade) => new Seam(arcade, { wait: () => Promise.resolve() }),
    play: (seam, n) => {
      const desk = new Desk(seam, () => ++seed)
      desk.daily = dayPool(n)
      const here: string[] = []
      went.push(here)
      let left = child === "young" ? PIECES / 2 : PIECES
      while (left > 0) {
        // Play on the title, or Next on the card.
        desk.playNext()
        const { current } = desk
        here.push(current?.kind === "level" ? `level ${current.level.number}` : (current?.kind ?? "nothing"))
        while (left > 0 && desk.game && !desk.game.over) {
          const m = pick(desk.game)
          if (!m) break
          desk.settle(desk.game.play(m[0], m[1], m[2]))
          left -= 1
        }
        if (desk.game?.over === "stuck") desk.finish()
        if (desk.game?.over) desk.news()
      }
      desk.leave()
      pools.push(LEVELS.filter((l) => won(seam.save, l.index)).length)
    },
    // Goals come and go: one seen before is not new again.
    had: (seam) => {
      const now = had(seam.save)
      return Object.fromEntries(
        Object.entries(now).map(([kind, list]) => {
          const all = known.get(kind) ?? new Set<string>()
          known.set(kind, all)
          for (const x of list as readonly string[]) all.add(x)
          return [kind, [...all]]
        }),
      )
    },
  })
  return { career, went, pools }
}
