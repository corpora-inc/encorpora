// A child's career, simulated: a session a day through the game's real save,
// rules and physics, with no points and no problems. A session is ten minutes:
// today's jar once, then the jars with stars still to win, each carried on
// where it was left. The dragon the child hatched last comes along.

import type { Arcade, Json } from "../../../kit/src/index.ts"
import { Seam } from "../src/game/seam.ts"
import { easeOf, goalSet, jarOpen, type JarKey, keptJar, starsOf } from "../src/save.ts"
import { type Daily, dailyFor } from "../src/sim/daily.ts"
import { Game } from "../src/sim/game.ts"
import { goalsOf, goalText, met, metBits, PER_SET, starsIn } from "../src/sim/goals.ts"
import { type Jar, JARS, jarById } from "../src/sim/jars.ts"
import { DRAGON, nameOf } from "../src/sim/kinds.ts"
import { AGE_NAMES, TRICK_OF } from "../src/sim/mates.ts"
import { Pilot, type Style } from "../src/sim/pilot.ts"
import { ITEMS } from "../src/wardrobe.ts"

/** A host with saves and nothing else: no wallet, no problems. */
function quietHost(): Arcade {
  let kept: { data: Json; revision: number } | null = null
  return {
    game: "dragonjar",
    settings: { sound: false, reducedMotion: false, scheme: "dark", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true },
    avatar: null,
    clock: { remaining: null, rate: 1, grace: false },
    paused: false,
    over: false,
    on: () => () => {},
    round: { begin() {}, end() {} },
    problems: { available: false, remaining: null, ask: async () => ({ outcome: "unavailable", secondsAdded: 0 }) },
    wallet: { balance: null, price: () => null, owned: [], ownedKnown: false, spend: async () => ({ ok: false, code: "unavailable" }), award: async () => ({ ok: false, code: "unavailable" }) },
    saves: {
      available: true,
      load: async () => ({ ok: true, save: kept }),
      store: async (data: Json) => {
        kept = { data, revision: (kept?.revision ?? 0) + 1 }
        return { ok: true, revision: kept.revision }
      },
    },
    report() {},
    rooms: { scopes: [], join: async () => null },
    end() {},
    loop: () => () => {},
    audio: () => null,
  } as unknown as Arcade
}

export type CareerResult = {
  readonly news: { session: number; what: string }[]
  readonly runs: number
  readonly stars: number
  readonly dragons: number
  readonly bytes: number
}

const DT = 1 / 60

/** Play a career. `minutes` a session; `child` seeds everything. */
export async function career(style: Style, child: number, sessions: number, minutes = 10): Promise<CareerResult> {
  const seam = new Seam(quietHost(), { wait: () => Promise.resolve() })
  await seam.load()
  const news: { session: number; what: string }[] = []
  let runs = 0
  for (let session = 1; session <= sessions; session++) {
    const say = (what: string) => news.push({ session, what })
    const today = dailyFor(new Date(2027, 0, session))
    let left = minutes * 60
    let playedToday = false
    // The goals out now, for each open jar: a new set is something new to try.
    const showGoals = () => {
      for (const jar of JARS) if (jarOpen(seam.save, jar.id)) for (const g of goalsOf(jar.id, goalSet(seam.save, jar.id))) say(`goal, ${jar.name}: ${goalText(g)}`)
    }
    if (session === 1) for (const jar of JARS) if (jarOpen(seam.save, jar.id)) say(`place: ${jar.name}`)
    showGoals()
    while (left > 20) {
      const daily: Daily | null = playedToday ? null : today
      playedToday = true
      const jar = daily ? jarById(daily.jar) : nextJar(seam, runs)
      if (daily) say(`today's twist: ${daily.twist.name}`)
      const key: JarKey = daily ? "daily" : jar.id
      const kept = keptJar(seam.save, key, today.day)
      const mate = daily ? "" : kept ? kept.mate : (seam.mate ?? "")
      const nest = !kept && !daily && seam.nestReady()
      const game = new Game({ jar, seed: daily ? daily.seed : child * 100_003 + runs * 17, twist: daily?.twist.twist ?? null, nest, trick: mate ? TRICK_OF[jarById(mate).id] : null, ease: daily ? 0 : easeOf(seam.save) })
      if (kept) game.resume(kept.game)
      const before = kept ?? { stars: starsOf(seam.save, jar.id), best: seam.save.best[jar.id] ?? 0, set: goalSet(seam.save, jar.id) }
      const pilot = new Pilot(style, child * 991 + runs)
      seam.beginRound()
      const start = game.seconds
      while (!game.over && game.seconds - start < left) {
        pilot.play(game, DT)
        game.update(DT)
        for (const e of game.events) {
          const tier = e.type === "drop" && "tier" in e.piece ? e.piece.tier : e.type === "merge" ? e.tier : -1
          if (tier >= 0 && seam.meet(tier)) say(`page: ${nameOf(tier)}`)
          if (e.type === "dragon") {
            if (seam.firstDragon(jar.id)) {
              say(`dragon: ${jar.dragon}`)
              say(`trick: ${TRICK_OF[jar.id]}`)
            }
            seam.hatched(jar.id, !daily && game.nestHatched)
            // The newest friend comes along until it is grown.
            seam.choose(youngest(seam))
          }
        }
        game.events.length = 0
        if (!daily) seam.win(jar.id, metBits(goalsOf(jar.id, before.set), game.stats) << (before.set * PER_SET))
        else if (met(daily.goal, game.stats) && !seam.save.daily.done) seam.winToday(daily.day, game.stats.score)
      }
      left -= game.seconds - start + 8
      const record = { stars: before.stars, best: before.best, set: before.set }
      if (!game.over) {
        seam.putAway(key, { day: daily?.day ?? "", ...record, mate, game: game.keep() })
        continue
      }
      runs += 1
      const result = seam.finishRun({ jar: jar.id, stats: game.stats, seconds: game.seconds, daily, before: record, mate, full: true })
      for (const n of result.news) {
        if ("item" in n) say(`${n.item.shelf}: ${n.item.name}`)
        else if ("jar" in n) say(`place: ${jarById(n.jar).name}`)
        else {
          say(`${jarById(n.mate).dragon}: ${AGE_NAMES[n.age]}`)
          seam.choose(youngest(seam))
        }
      }
      showGoals()
    }
  }
  await seam.settled()
  let stars = 0
  for (const jar of JARS) for (let v = starsOf(seam.save, jar.id); v > 0; v >>= 1) stars += v & 1
  return { news, runs, stars, dragons: Object.values(seam.save.dragons).reduce((a, b) => a + b, 0), bytes: JSON.stringify(seam.save).length }
}

/** The jar with stars still to win that comes next in turn; with none left, any in turn. */
function nextJar(seam: Seam, runs: number): Jar {
  const open = JARS.filter((j) => jarOpen(seam.save, j.id))
  const waiting = open.filter((j) => seam.save.kept[j.id])
  if (waiting.length > 0) return waiting[0] as Jar
  const want = open.filter((j) => starsIn(starsOf(seam.save, j.id), goalSet(seam.save, j.id)) !== 7)
  const from = want.length > 0 ? want : open
  return from[runs % from.length] as Jar
}

/** The dragon that has grown least. */
function youngest(seam: Seam): Jar["id"] | "" {
  const hatched = JARS.filter((j) => !seam.firstDragon(j.id)).sort((a, b) => (seam.save.grown[a.id] ?? 0) - (seam.save.grown[b.id] ?? 0))
  return hatched[0]?.id ?? ""
}

/** Everything there is to find, by the names above: what a career could still bring. */
export const LOOKS = ITEMS.filter((i) => i.earn !== null).length
export const HIGHEST = DRAGON
