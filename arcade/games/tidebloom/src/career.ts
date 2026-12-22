// Simulated children who come back every day, through the game's real desk,
// save and rules. For `tools/career.ts` and `career.test.ts`; the game itself
// does not use it.

import { friendOf, GLOW, SPECIES } from "./core/creatures.ts"
import { makeDaily } from "./core/daily.ts"
import type { Game } from "./core/game.ts"
import { goalText } from "./core/goals.ts"
import { LEVELS, LEVELS_PER_WORLD, WORLDS } from "./core/levels.ts"
import { carefulMove, carelessMove, middleMove } from "./core/players.ts"
import { Rng } from "./core/rng.ts"
import { treasuresAt } from "./core/treasures.ts"
import { Desk } from "./game/desk.ts"
import { fakeArcade } from "./game/fake.ts"
import { Seam } from "./game/seam.ts"
import { endlessOpen, friendsFreed, levelOpen, nextLevelIndex, today, won } from "./save.ts"
import { haveKeys } from "./wardrobe.ts"

export type Child = "careless" | "middle" | "careful"
export type News = { readonly session: number; readonly what: string }

/** Pieces placed in a session of about ten minutes. */
const PIECES = 100

export async function simulateCareer(child: Child, sessions: number): Promise<News[]> {
  const rng = new Rng(41)
  const pick = (g: Game) => (child === "careful" ? carefulMove(g) : child === "middle" ? middleMove(g, rng) : carelessMove(g, rng))
  const { arcade } = fakeArcade({ wallet: false, problems: false, saves: false })
  const seam = new Seam(arcade, { wait: () => Promise.resolve() })
  await seam.load()
  let seed = 500
  const desk = new Desk(seam, () => ++seed)
  const { save } = seam
  const news: News[] = []
  const seen = new Set<string>(["the first pool", ...[...haveKeys(save, new Set())].map((k) => `look ${k}`)])
  for (let session = 1; session <= sessions; session++) {
    const tell = (what: string) => {
      if (seen.has(what)) return
      seen.add(what)
      news.push({ session, what })
    }
    const look = () => {
      for (const key of haveKeys(save, new Set())) tell(`look ${key}`)
      for (const sp of SPECIES) {
        if ((save.cove[sp.id] ?? 0) > 0) tell(`friend ${sp.name}`)
        if ((save.glow[sp.id] ?? 0) > 0) tell(`friend ${friendOf(sp.id + GLOW)?.name}`)
      }
      for (const t of treasuresAt(friendsFreed(save))) tell(`treasure ${t.name}`)
      WORLDS.forEach((w, i) => {
        if (levelOpen(save, i * LEVELS_PER_WORLD)) tell(`place ${w.name}`)
      })
      if (endlessOpen(save)) {
        tell("way to play Endless")
        tell("way to play Today's pool")
        for (const goal of save.goals.list) tell(`goal ${goalText(goal)}`)
      }
      if (LEVELS.every((_, i) => won(save, i))) tell("every pool won")
    }
    let left = PIECES
    const play = () => {
      while (left > 0 && desk.game && !desk.game.over) {
        const m = pick(desk.game)
        if (!m) break
        desk.settle(desk.game.play(m[0], m[1], m[2]))
        left -= 1
      }
      if (desk.game?.over === "stuck") desk.finish()
      look()
    }
    look()
    if (endlessOpen(save)) {
      desk.daily = makeDaily(today(new Date(2027, 0, session)))
      desk.startDaily()
      play()
    }
    // Most of a visit goes to the next pools; every other one ends with a run.
    const forRun = endlessOpen(save) && session % 2 === 0 ? 35 : 0
    while (left > forRun && nextLevelIndex(save) !== null && !LEVELS.every((_, i) => won(save, i))) {
      desk.startLevel(LEVELS[nextLevelIndex(save) as number] as (typeof LEVELS)[number])
      play()
    }
    let tries = 0
    while (left > 0) {
      // Then endless, and now and then an old pool for the shells it still has.
      const short = nextLevelIndex(save)
      if (short !== null && !(session % 2 === 0 && tries === 0)) desk.startLevel(LEVELS[short] as (typeof LEVELS)[number])
      else desk.startEndless()
      tries += 1
      play()
    }
    desk.leave()
  }
  return news
}
