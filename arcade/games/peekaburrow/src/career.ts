// A child's career, simulated: ten minutes a visit, a hundred visits, through
// the real rules, rounds and save, with no points and no problems.
// `career.test.ts` holds it to the bar; `tools/career.ts` prints it.

import { type Career, simulateVisits } from "../../../parts/career/index.ts"
import { eased, FRIENDS, friendById, matchSetup } from "./core/friends.ts"
import { landmarksBetween, THINGS, thingsFor } from "./core/garden.ts"
import { askedFor } from "./core/errands.ts"
import { Game } from "./core/game.ts"
import { dailyHill, daisiesFor, GENTLE, type Hill, hillAt, LANTERNS, PER_WORLD, seedWith, setupFor, walkSetup, WORLDS } from "./core/hills.ts"
import { FOLK, SETS, sizeOf } from "./core/pictures.ts"
import { CHILDREN, playAlone, playMatch } from "./core/players.ts"
import { waysFor } from "./core/ways.ts"
import { TIER_NAMES, tierOf } from "./core/village.ts"
import { Seam } from "./game/seam.ts"
import { bookCount, findsItLong, friendOpen, goldAt, helpNext, type Next, newestGame, nextHill, nextPlay, opened, type SaveData, today } from "./save.ts"
import { haveKeys } from "./wardrobe.ts"

/** Seconds a turn takes a child: two doors, and a look at what is behind them. */
export const TURN_S = 3.2
/** Between one round and the next: the card. */
const CARD_S = 8
const VISIT_S = 600

export type Habit =
  /** Only ever presses Play. */
  | "play"
  /** Goes round the title: a hill, a friend, a hill, today's hill or a walk. */
  | "round"

/** What a child can name that they did not have before. Hills done, daisies and pairs are counted, and are not news. */
function had(s: SaveData) {
  return {
    way: [...(["friends", "daily", "walk"] as const).filter((x) => opened(s, x)), ...(s.moon.some(Boolean) ? ["moonlight"] : [])],
    world: WORLDS.flatMap((w, i) => [...((s.day[i * PER_WORLD] ?? 0) > 0 ? [w.name] : []), ...((s.moon[i * PER_WORLD] ?? 0) > 0 ? [`${w.name} by moonlight`] : [])]),
    friend: FRIENDS.flatMap((f, i) => (i > 0 && friendOpen(s, i) ? [f.name] : [])),
    beaten: FRIENDS.flatMap((f) => ["small", "middle", "large"].filter((_, bit) => ((s.friends[f.id]?.y ?? 0) & (1 << bit)) !== 0).map((yard) => `${f.name}, ${yard}`)),
    look: [...haveKeys(s, new Set())],
    place: landmarksBetween(0, s.walk.best).map((l) => l.name),
    home: waysFor(s.pairs).map((w) => w.name),
    thing: THINGS.slice(0, thingsFor(s.flowers)) as readonly string[],
    book: SETS.filter((x) => bookCount(s, x.id) === sizeOf(x)).map((x) => x.name),
    // From the garden on: what grows there, and all after it, is each family's own. A child is told as it comes.
    house: FOLK.flatMap((f, i) => TIER_NAMES.slice(2, tierOf(s.village[i] ?? 0)).map((t) => `${f}: ${t}`)),
    golden: WORLDS.flatMap((w, i) => [false, true].filter((moon) => s.gold.slice(goldAt(i * PER_WORLD, moon), goldAt(i * PER_WORLD, moon) + PER_WORLD).every(Boolean)).map((moon) => `${w.name}${moon ? " by moonlight" : ""}`)),
    hills: s.day.filter(Boolean).length + s.moon.filter(Boolean).length,
  }
}

export async function career(options: { visits?: number; child?: keyof typeof CHILDREN; habit?: Habit; seed?: number } = {}): Promise<{ career: Career; save: SaveData }> {
  const { visits = 100, child = "middle", habit = "play", seed: first = 11 } = options
  const who = CHILDREN[child]
  let seam = null as unknown as Seam
  const s = () => seam.save
  let seed = first
  let turn = 0
  const settle = (g: Game, host: number) => {
    for (let c = 0; c < g.done.length; c += g.setup.group) if (g.done[c] === 1) seam.matched(g.pics[c] as Game["pics"][number], host, g.bestStreak)
  }
  const walking = () => {
    const ref = newestGame(s())?.ref
    return ref?.mode === "walk" ? ref : null
  }
  /** One round, and the seconds it took. */
  const play = (n: Next, date: string): number => {
    seed += 1
    if (n.mode === "friend") {
      const f = friendById(n.who) as (typeof FRIENDS)[number]
      const setup = matchSetup(f, n.yard, seed)
      const { scores } = playMatch(setup, who, eased(f, s().friends[f.id]?.run ?? 0), seed)
      // The child's own pairs count for the village, as in play.
      const g = playAlone(setup, who, seed)
      for (let i = 0; i < scores[0]; i++) seam.matched(g.pics[i * 2] as Game["pics"][number], FRIENDS.indexOf(f), 1)
      seam.finishMatch(f.id, n.yard, scores[0], scores[1])
      return setup.cells * 1.4 * TURN_S
    }
    if (n.mode === "daily") {
      const d = dailyHill(date)
      const g = playAlone(d.setup, who, seed)
      settle(g, askedFor(s().errands) ?? d.host)
      seam.finishDaily(date, daisiesFor(d.setup, g.slips), g.slips)
      return g.turns * TURN_S
    }
    if (n.mode === "walk") {
      // A hill of it at a time: a long walk goes on over several visits, out of the save.
      const w = walking() ?? { mode: "walk", seed, stage: 0, pairs: 0, lanterns: LANTERNS, was: s().walk.best }
      const g = playAlone(walkSetup(w.seed, w.stage, w.lanterns), who, w.seed + w.stage)
      settle(g, helpNext(s(), w.seed + w.stage))
      const pairs = w.pairs + g.found
      if (g.over === "dark") {
        seam.forget(w)
        seam.finishWalk(pairs, w.was)
      } else {
        const on = { ...w, stage: w.stage + 1, pairs, lanterns: Math.min(LANTERNS, (g.lanterns as number) + (g.slips === 0 ? 1 : 0)) }
        seam.walkOn(pairs, g.slips > 0)
        seam.keep({ ref: on, game: new Game(walkSetup(on.seed, on.stage, on.lanterns)).toData(), mind: null })
      }
      return g.turns * TURN_S - CARD_S
    }
    const hill = hillAt(n.index, n.moon) as Hill
    // Dealt, and hosted, as the game does it (app.ts, `startHill` and `plan`).
    const gentle = findsItLong(s(), n.index, n.moon) ? GENTLE : undefined
    const at = seedWith(askedFor(s().errands), seed, (x) => setupFor(hill, x, gentle))
    const g = playAlone(setupFor(hill, at, gentle), who, seed)
    settle(g, helpNext(s(), at))
    seam.finishHill(hill, daisiesFor(g.setup, g.slips), g.slips, g)
    return g.turns * TURN_S
  }
  const pick = (date: string): Next => {
    if (walking()) return { mode: "walk" }
    if (habit === "play") return nextPlay(s(), date)
    turn += 1
    if (turn % 4 === 2 && opened(s(), "friends")) {
      const f = FRIENDS[FRIENDS.findLastIndex((_, i) => friendOpen(s(), i))] as (typeof FRIENDS)[number]
      return { mode: "friend", who: f.id, yard: (["small", "middle", "large"] as const)[turn % 3] as "small" }
    }
    if (turn % 4 === 0 && opened(s(), "daily") && s().daily.date !== date) return { mode: "daily" }
    if (turn % 8 === 0 && opened(s(), "walk")) return { mode: "walk" }
    return { mode: "hill", ...nextHill(s()) }
  }
  // A round goes on into the next visit, as a kept one does.
  let owed = 0
  const lived = await simulateVisits({
    sessions: visits,
    open: (arcade) => new Seam(arcade),
    had: (now) => had(now.save),
    notNews: ["hills"],
    play: (now, n) => {
      seam = now
      const date = today(new Date(2027, 0, n))
      for (owed += VISIT_S; owed > 0; ) owed -= play(pick(date), date) + CARD_S
    },
  })
  return { career: lived, save: s() }
}
