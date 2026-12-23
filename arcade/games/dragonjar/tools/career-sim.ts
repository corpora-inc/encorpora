// A child's career, simulated: a child who only ever taps Play (src/tour.ts),
// a visit a day, with no points and no problems. Every visit opens the game
// again and loads the save the last one stored. What the child has is what the
// save holds when it is opened once more, and the news is what the cards told.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { newsKey, Seam } from "../src/game/seam.ts"
import { easeOf, goalSet, jarOpen, type JarKey, keptJar, starsOf } from "../src/save.ts"
import { dailyFor } from "../src/sim/daily.ts"
import { Game } from "../src/sim/game.ts"
import { goalsOf, goalText, met, metBits, PER_SET } from "../src/sim/goals.ts"
import { JAR_IDS, JARS, type JarId, jarById } from "../src/sim/jars.ts"
import { KINDS, nameOf } from "../src/sim/kinds.ts"
import { AGE_NAMES, ageOf, TRICK_OF } from "../src/sim/mates.ts"
import { Pilot, type Style } from "../src/sim/pilot.ts"
import { suggest } from "../src/tour.ts"
import { ITEMS, itemKey } from "../src/wardrobe.ts"

export type PlayOnly = {
  readonly career: Career
  /** Runs, and those of them in each jar; today's jar by its own name. */
  readonly runs: number
  readonly visits: Readonly<Record<string, number>>
  readonly dragons: number
  /** The visit in which each jar was first played. */
  readonly first: Readonly<Record<string, number>>
  /** Every piece of news a card told, once for each telling. */
  readonly told: readonly string[]
  /** Looks and places the child has at the end. */
  readonly has: readonly string[]
}

const DT = 1 / 60
/** Pieces of news on one card. */
const ROOM = 2
/** Getting from one run to the next: the cards read, Play tapped. */
const BETWEEN = 8

/** Play a career. `minutes` a visit; `child` seeds everything. */
export async function career(style: Style, child: number, sessions: number, minutes: number): Promise<PlayOnly> {
  const visits: Record<string, number> = {}
  const first: Record<string, number> = {}
  const told: string[] = []
  let runs = 0
  let dragons = 0
  let has: string[] = []
  /** Twists of today's jar the child has played: each is new once. */
  const twists = new Set<string>()
  const day = (n: number) => dailyFor(new Date(2027, 0, n))
  const result = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade, { wait: () => Promise.resolve() }),
    play: (seam, n) => {
      const today = day(n)
      const card = () => {
        const news = seam.untold().slice(0, ROOM)
        told.push(...news.map(newsKey))
        seam.tell(news)
      }
      let left = minutes * 60
      while (left > 20) {
        const stop = suggest(seam.save, today)
        const { daily } = stop
        const jar = jarById(stop.jar)
        const key: JarKey = daily ? "daily" : jar.id
        visits[key] = (visits[key] ?? 0) + 1
        first[key] ??= n
        if (daily) twists.add(daily.twist.name)
        const kept = keptJar(seam.save, key, daily?.day)
        if (daily) seam.beginDaily(daily.day)
        const mate = kept ? kept.mate : daily ? "" : (seam.mate ?? "")
        const game = new Game({
          jar,
          seed: daily ? daily.seed : child * 100_003 + runs * 17,
          twist: daily?.twist.twist ?? null,
          nest: !kept && !daily && seam.nestLays(),
          trick: mate ? TRICK_OF[mate as JarId] : null,
          ease: daily ? 0 : easeOf(seam.save),
        })
        if (kept) game.resume(kept.game)
        const before = kept ?? { stars: starsOf(seam.save, jar.id), best: seam.save.best[jar.id] ?? 0, set: goalSet(seam.save, jar.id) }
        const record = { stars: before.stars, best: before.best, set: before.set }
        const pilot = new Pilot(style, child * 991 + runs)
        seam.beginRound()
        const start = game.seconds
        while (!game.over && game.seconds - start < left) {
          pilot.play(game, DT)
          game.update(DT)
          for (const e of game.events) {
            const tier = e.type === "drop" && "tier" in e.piece ? e.piece.tier : e.type === "merge" ? e.tier : -1
            if (tier >= 0) seam.meet(tier)
            if (e.type === "dragon") {
              dragons += 1
              seam.hatched(jar.id, !daily && game.nestHatched)
            }
          }
          game.events.length = 0
          if (!daily) seam.win(jar.id, metBits(goalsOf(jar.id, before.set), game.stats) << (before.set * PER_SET))
          else if (met(daily.goal, game.stats) && !seam.save.daily.done) seam.winToday(daily.day, game.stats.score)
        }
        left -= game.seconds - start + BETWEEN
        if (game.over) {
          runs += 1
          seam.finishRun({ jar: jar.id, stats: game.stats, seconds: game.seconds, daily, before: record, mate, full: true })
        } else seam.putAway(key, { day: daily?.day ?? "", ...record, mate, game: game.keep() })
        // A run's card, or the goodbye.
        card()
      }
      has = [...ITEMS.filter((i) => i.earn !== null && seam.has(i)).map(itemKey), ...JARS.filter((j) => j.opensAt > 0 && jarOpen(seam.save, j.id)).map((j) => `jar:${j.id}`)]
    },
    had: (seam) => {
      const { save } = seam
      const open = JAR_IDS.filter((id) => jarOpen(save, id))
      // A place is met by playing in it, and the goals of a set by being shown them there.
      const been = open.filter((id) => (save.last[id] ?? 0) > 0)
      return {
        place: been.map((id) => jarById(id).name),
        goal: been.flatMap((id) => goalsOf(id, goalSet(save, id)).map((g) => `${jarById(id).name}: ${goalText(g)}`)),
        page: KINDS.flatMap((_, i) => ((save.met >> i) & 1 ? [nameOf(i)] : [])),
        dragon: JAR_IDS.filter((id) => (save.dragons[id] ?? 0) > 0).map((id) => jarById(id).dragon),
        grown: JAR_IDS.flatMap((id) => (ageOf(save.grown[id] ?? 0) > 0 ? [`${jarById(id).dragon}, ${AGE_NAMES[ageOf(save.grown[id] ?? 0)]}`] : [])),
        look: ITEMS.filter((i) => i.earn !== null && seam.has(i)).map((i) => i.name),
        twist: [...twists],
      }
    },
  })
  return { career: result, runs, visits, first, dragons, told, has }
}
