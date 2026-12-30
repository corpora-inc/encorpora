// A child who comes back a hundred times, played out for real: every game is
// played move by move against the rival as it is that day (eased or not), every
// result goes through the game's own save, with no points and no problems.

import type { Arcade } from "../../../kit/src/index.ts"
import { type Career as Visits, simulateVisits } from "../../../parts/career/index.ts"
import { type Bot, BOTS, botOf } from "../src/core/bots.ts"
import { KINDS, type Kind } from "../src/core/kinds.ts"
import { Match } from "../src/core/match.ts"
import { botPlayer, type Child, childPlayer, type Player } from "../src/core/players.ts"
import { movesFor, play, type Rules, type Side } from "../src/core/rules.ts"
import { hashSeed, Rng } from "../src/core/rng.ts"
import { bendAt } from "../src/core/upstream.ts"
import { Seam } from "../src/game/seam.ts"
import { flowersOf, kindOpen, type SaveData, today } from "../src/save.ts"
import { forgetful, nextUp } from "../src/tour.ts"
import { haveKeys, ITEMS, itemKey, openRivals } from "../src/wardrobe.ts"

const bare = (): Arcade => ({
  game: "hopcrown",
  settings: { sound: false, reducedMotion: false, scheme: "light", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true },
  avatar: null,
  clock: { remaining: 600, rate: 1, grace: false },
  paused: false,
  over: false,
  on: () => () => {},
  round: { begin: () => {}, end: () => {} },
  problems: { available: false, remaining: null, ask: async () => ({ outcome: "unavailable", secondsAdded: 0 }) },
  wallet: { balance: null, price: () => null, owned: [], ownedKnown: false, spend: async () => ({ ok: false, code: "unavailable" }), award: async () => ({ ok: false, code: "unavailable" }) },
  saves: { available: false, load: async () => ({ ok: true, save: null }), store: async () => ({ ok: false, code: "unavailable" }) },
  report: () => {},
  rooms: { scopes: [], join: async () => null },
  end: () => {},
  loop: () => () => {},
  audio: () => null,
})

/** The child's hand: its own way of choosing, and more and more often the next child's up. Where losing frogs wins, it looks for ways to give them. */
function hand(child: Child, session: number): Player {
  const own = childPlayer(child)
  const better = childPlayer(child === "careless" ? "eager" : "thinking")
  const learned = Math.min(0.6, session * 0.006)
  return (match, side, rng) => {
    const moves = match.moves()
    if (match.rules.goal === "lose" && child !== "careless") {
      const other: Side = side === 1 ? -1 : 1
      let best = moves[0] as (typeof moves)[number]
      let top = Number.NEGATIVE_INFINITY
      for (const m of moves) {
        const given = Math.max(0, ...movesFor(match.rules, play(match.rules, match.board, m), other).map((x) => x.caps.length))
        const s = given * 3 - m.caps.length + rng.next()
        if (s > top) {
          top = s
          best = m
        }
      }
      return best
    }
    return (rng.next() < learned ? better : own)(match, side, rng)
  }
}

export type Career = { news: { session: number; what: string }[]; save: SaveData; games: number }

const names = (save: SaveData): string[] => [
  ...openRivals(save).map((id) => `${botOf(id)?.name}, a rival`),
  ...KINDS.filter((k) => kindOpen(save, k.id)).map((k) => `${k.name}, a pond with its own rule`),
  ...[...haveKeys(save, new Set())].map((key) => {
    const item = ITEMS.find((i) => itemKey(i) === key)
    return `${item?.name}, a look`
  }),
]

/** `each`: the save at the end of every session, for a tool that looks closer. */
export function career(child: Child, seed: number, sessions: number, each: (session: number, save: SaveData) => void = () => {}): Career {
  const rng = new Rng(hashSeed(`${child} ${seed}`))
  const seam = new Seam(bare(), { wait: () => Promise.resolve() })
  const { save } = seam
  // What is there at the very start is not news.
  const known = new Set(names(save))
  const news: Career["news"] = []
  let day = new Date(2027, 0, 4)
  const solves = child === "careless" ? 0.5 : child === "eager" ? 0.7 : 0.9
  let games = 0
  const playOne = (rules: Rules, bot: Bot, first: Side, ease: number, me: Player, start?: Match["start"], forgets = 0): Match => {
    const match = new Match(rules, first, start)
    const rival = botPlayer(bot, ease, forgets)
    while (!match.over) match.play((match.turn === 1 ? me : rival)(match, match.turn, rng))
    games += 1
    return match
  }
  for (let session = 1; session <= sessions; session++) {
    const me = hand(child, session)
    const game = (kind: Kind, bot: Bot) => {
      save.last = { kind: kind.id, bot: bot.id }
      seam.finishMatch(playOne(kind.rules, bot, save.games < 3 || save.games % 2 === 1 ? 1 : -1, seam.easeOf(bot), me, undefined, forgetful(save, kind, bot)), kind, bot)
    }
    const next = nextUp(save)
    game(next.kind, next.bot)
    // Any open pond, with a rival whose flowers are not all won.
    const wants = KINDS.filter((k) => kindOpen(save, k.id)).flatMap((kind) => openRivals(save).filter((id) => flowersOf(save, kind.id, id) !== 7).map((id) => ({ kind, bot: botOf(id) as Bot })))
    const pick = rng.pick(wants.length > 0 ? wants : [{ kind: KINDS[1] as Kind, bot: BOTS[0] as Bot }])
    game(pick.kind, pick.bot)
    // One game up the river, at the first bend not yet passed.
    const bend = bendAt(seed * 1000 + session, save.up.best + 1)
    seam.finishBend(playOne(bend.rules, bend.bot, 1, 0, me, bend.start), bend.n, bend.bot)
    for (let p = 0; p < 2; p++) {
      const at = Array.from({ length: 64 }, (_, i) => i).find((i) => !save.puz.includes(i))
      if (at !== undefined && rng.next() < solves * 0.7) seam.finishPuzzle({ book: at }, 0)
    }
    if (rng.next() < solves * 0.8) seam.finishPuzzle({ day: today(day) }, 0)
    day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
    each(session, save)
    for (const what of names(save)) {
      if (known.has(what)) continue
      known.add(what)
      news.push({ session, what })
    }
  }
  return { news, save, games }
}

/** A game played by a child who only taps Play: who, where, how it ended, and the session. */
export type Tapped = { session: number; kind: string; bot: string; won: boolean; ease: number }

/**
 * A child who touches nothing but the big button, two games a session: Play on
 * the title, and the big one on each card. No river, no puzzle, no hint, and
 * the child gets no better. The save is stored and loaded between sessions.
 * `asTaught`: a child who never sees that a turned pond is one, and takes
 * hops and crowns there as everywhere.
 */
export async function onlyPlay(child: Child, seed: number, sessions: number, games = 2, each: (session: number, save: SaveData) => void = () => {}, asTaught = false): Promise<{ visits: Visits; tapped: Tapped[]; opened: Map<string, number>; save: SaveData }> {
  const rng = new Rng(hashSeed(`play ${child} ${seed}`))
  const me = asTaught ? childPlayer(child) : hand(child, 0)
  const tapped: Tapped[] = []
  const opened = new Map<string, number>()
  let save!: SaveData
  const visits = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade, { wait: () => Promise.resolve() }),
    play: (seam, session) => {
      for (let g = 0; g < games; g++) {
        const { kind, bot } = nextUp(seam.save)
        seam.choose({ last: { kind: kind.id, bot: bot.id } })
        const ease = seam.easeOf(bot)
        const match = new Match(kind.rules, seam.save.games < 3 || seam.save.games % 2 === 1 ? 1 : -1)
        const rival = botPlayer(bot, ease, forgetful(seam.save, kind, bot))
        while (!match.over) match.play((match.turn === 1 ? me : rival)(match, match.turn, rng))
        seam.beginRound()
        seam.finishMatch(match, kind, bot)
        tapped.push({ session, kind: kind.id, bot: bot.id, won: match.over.winner === 1, ease })
      }
      save = seam.save
      each(session, save)
      for (const k of KINDS) if (kindOpen(save, k.id) && !opened.has(k.id)) opened.set(k.id, session)
    },
    // A flower more is not something new; nor is a feat, though a card tells it.
    had: ({ save: s }) => ({ rival: openRivals(s), pond: KINDS.filter((k) => kindOpen(s, k.id)).map((k) => k.id), look: [...haveKeys(s, new Set())], games: s.games, wins: s.wins }),
    notNews: ["games", "wins"],
  })
  return { visits, tapped, opened, save }
}
