// A hundred visits, played: real deals by a simulated child, through the
// game's own seam, save and wardrobe. No points, no problems, nothing given.

import { type Career as Visits, simulateVisits } from "../../../parts/career/index.ts"
import { dailyDeal } from "../src/core/deals.ts"
import { FINDS } from "../src/core/finds.ts"
import { Game, type Mood } from "../src/core/game.ts"
import { GUESTS } from "../src/core/guests.ts"
import { looks } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { DRAW, faceDown, homeCount, isWon, legalMoves, type State, WASTE } from "../src/core/rules.ts"
import { finish, tapMove } from "../src/core/tap.ts"
import { VARIANTS, type VariantId } from "../src/core/variants.ts"
import { Seam } from "../src/game/seam.ts"
import type { SaveData } from "../src/save.ts"
import { ITEMS, itemKey } from "../src/wardrobe.ts"

type SeamArcade = ConstructorParameters<typeof Seam>[0]

/** A host with no points and no problems, that keeps the save. */
function quietHost(): SeamArcade {
  let revision = 0
  const host = {
    over: false,
    clock: { remaining: 600, rate: 1, grace: false },
    round: { begin: () => {}, end: () => {} },
    problems: { available: false, remaining: null },
    wallet: { balance: null, price: () => null, owned: [], ownedKnown: true },
    saves: { available: true, load: async () => ({ ok: true, save: null }), store: async () => ({ ok: true, revision: ++revision }) },
    report: () => {},
  }
  return host as unknown as SeamArcade
}

/** How a child plays: how far from the best-looking move, and how often a deal is begun again before it is left. */
export type Child = { readonly name: string; readonly stray: number; readonly goes: number }
/** The youngest: a hand that often goes to what it likes, and not to what looks best. */
export const YOUNG: Child = { name: "young", stray: 8, goes: 1 }
export const CHILDREN: readonly Child[] = [
  { name: "careless", stray: 5, goes: 1 },
  { name: "simple", stray: 2.4, goes: 1 },
  { name: "patient", stray: 2.4, goes: 4 },
]

function playOut(game: Game, seam: Seam, rng: Rng, child: Child): void {
  for (let go = 0; go < child.goes && !game.won; go++) {
    if (go > 0) game.back(0)
    let idle = 0
    const patience = game.state.v.draw === 3 ? 20 : 52
    const near = (s: State) => homeCount(s) * 100 - faceDown(s) * 10 - s.stock.length - s.waste.length
    for (let k = 0; k < 400 && !isWon(game.state) && idle <= patience; k++) {
      let best = -1
      let at: number | null = null
      for (const m of legalMoves(game.state)) {
        const look = looks(game.state, m)
        if (look < 0 || (m === DRAW && !game.can(m))) continue
        const score = look + rng.next() * child.stray
        if (score > best) {
          best = score
          at = m
        }
      }
      if (at === null) break
      const before = near(game.state)
      const home = game.home
      game.play(at)
      idle = near(game.state) > before ? 0 : idle + 1
      if (game.home > home && !game.won) seam.keep(game, game.deal.day !== undefined)
    }
  }
}

export type Career = { readonly news: { session: number; what: string }[]; readonly wins: number; readonly deals: number; readonly won: readonly boolean[]; readonly save: SaveData }

/** `mood`: what the child picks; "grows" takes Burr up on a trickier deal and stays there. */
export function career(child: Child, options: { sessions?: number; deals?: number; mood?: Mood | "grows"; seed?: number } = {}): Career {
  const { sessions = 100, deals = 2, mood = "grows", seed = 1 } = options
  const rng = new Rng(seed)
  const seam = new Seam(quietHost(), { wait: () => Promise.resolve(), chance: () => rng.next() })
  const news: { session: number; what: string }[] = []
  const had = new Set<string>()
  const won: boolean[] = []
  let pick: Mood = mood === "grows" ? "gentle" : mood
  const look = (session: number) => {
    const save = seam.save
    const all = [
      ...ITEMS.filter((i) => i.earn !== null && seam.has(i)).map(itemKey),
      ...FINDS.filter((f) => (save.book[f.id] ?? 0) > 0).map((f) => `find:${f.name}`),
      ...FINDS.filter((f) => save.book[f.id] === 2).map((f) => `gold:${f.name}`),
      ...save.guests.flatMap((n, i) => (n ? [`guest:${i}`] : [])),
      ...VARIANTS.filter((v) => save.wins[v.id] > 0).map((v) => `won:${v.name}`),
      ...(pick === "kind" ? ["mood:tricky"] : []),
    ]
    for (const what of all) if (!had.has(what)) {
      had.add(what)
      news.push({ session, what })
    }
  }
  for (let session = 1; session <= sessions; session++) {
    for (let d = 0; d < deals; d++) {
      const open = VARIANTS.filter((v) => seam.hasGame(v.id))
      const v = open[(session * deals + d) % open.length] as (typeof VARIANTS)[number]
      const daily = d === 0 && session % 3 === 0
      const day = new Date(Date.UTC(2027, 0, session)).toISOString().slice(0, 10)
      const game = new Game(daily ? dailyDeal(day) : seam.nextDeal(v.id, pick))
      playOut(game, seam, rng, child)
      // One guest a deal at most, as in play.
      if (game.home > 0) seam.guest()
      seam.finish(game)
      won.push(game.won)
      if (game.won && mood === "grows" && seam.offerTrickier()) pick = "kind"
    }
    look(session)
  }
  return { news, wins: won.filter(Boolean).length, deals: won.length, won, save: seam.save }
}

/**
 * The child the bar names: one deal a visit, always by Play, and nothing else
 * touched. Every visit is a new one, on the save the last one stored.
 */
export function onlyPlay(child: Child | "tapper", options: { sessions?: number; seed?: number; deals?: number } = {}): Promise<Visits> {
  const { sessions = 100, seed = 1, deals = 1 } = options
  const rng = new Rng(seed)
  return simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade, { wait: () => Promise.resolve(), chance: () => rng.next() }),
    play: (seam) => {
      for (let d = 0; d < deals; d++) {
        const game = seam.goesOn() ?? new Game(seam.playDeal())
        if (child === "tapper") tapOut(game, seam, rng)
        else playOut(game, seam, rng, child)
        if (game.home > 0) seam.guest()
        seam.finish(game)
      }
    },
    had: (seam) => ({
      look: ITEMS.filter((i) => i.earn !== null && i.shelf !== "games" && seam.has(i)).map(itemKey),
      // A patience is new to this child when it is dealt, not when a list somewhere has it.
      patience: VARIANTS.filter((v) => seam.save.played[v.id] > 0).map((v) => v.id),
      guest: GUESTS.filter((g) => seam.save.guests[g.id]).map((g) => g.shape),
      find: FINDS.filter((f) => (seam.save.book[f.id] ?? 0) > 0).map((f) => f.name),
      gold: seam.save.book.filter((n) => n === 2).length,
    }),
    notNews: ["gold"],
  })
}

/** Taps on the stock or any open pile, whatever that does. */
function tapOut(game: Game, seam: Seam, rng: Rng): void {
  const n = game.state.cols.length
  for (let k = 0; k < 600 && !game.won; k++) {
    const home = finish(game.state)
    if (home) {
      for (const m of home) game.play(m)
      break
    }
    const at = rng.int(n + 2)
    const m = at === n + 1 ? DRAW : tapMove(game.state, at === n ? WASTE : at)
    if (m !== null && game.can(m)) game.play(m)
  }
  if (!game.won) seam.keep(game, false)
}

export type Dealt = { readonly variant: VariantId; readonly mood: Mood; readonly won: boolean }
/** `deals` deals, always by Play, by a child who chose this mood for Fern Path. `tour` false: as if Play never went anywhere else. */
export function playCareer(child: Child, mood: Mood, deals: number, seed: number, tour = true): Dealt[] {
  const rng = new Rng(seed)
  const seam = new Seam(quietHost(), { wait: () => Promise.resolve(), chance: () => rng.next() })
  seam.choose("mood", mood)
  return Array.from({ length: deals }, () => {
    const game = new Game(tour ? seam.playDeal() : seam.dealOf("classic", mood))
    playOut(game, seam, rng, child)
    seam.finish(game)
    return { variant: game.deal.variant, mood: game.deal.mood, won: game.won }
  })
}
