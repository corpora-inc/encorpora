// A deal as each simulated child meets it (`parts/children`): who taps, who
// takes every hint there is and thinks of nothing, and who thinks. Through the
// game's own rules, taps, hints and cards.
//
//     node tools/children-sim.ts          the tables, for the README
//     node tools/children-sim.ts three    of one patience

import { pathToFileURL } from "node:url"

import { childTable, type Play, playChildren, type Table } from "../../../parts/children/index.ts"
import { gentleSeeds, kindSeeds } from "../src/core/deals.ts"
import { Game } from "../src/core/game.ts"
import { Help, leavesOf, Rounds, teaches } from "../src/core/help.ts"
import { Mind } from "../src/core/mind.ts"
import { looks } from "../src/core/players.ts"
import { Rng } from "../src/core/rng.ts"
import { apply, canMove, clone, DRAW, faceDown, homeCount, legalMoves, reach, type State } from "../src/core/rules.ts"
import { finish, tapMove } from "../src/core/tap.ts"
import { VARIANTS, type VariantId } from "../src/core/variants.ts"

/** The deal from its first card again; and the stuck card's way back to an open path. */
const AGAIN = -10
const BACK = -11
/** The undo button, held to where something last came of it and a little further: further each time that does not help. */
const TAKE = -12
const LITTLE = 30
/** Things done before a child leaves a deal; and times it is begun again: a gentle one never, a tricky one three times. */
const MOST = 1200
const GOES = { gentle: 0, kind: 3 } as const

const near = (s: State) => homeCount(s) * 100 - faceDown(s) * 10 - s.stock.length - s.waste.length
const picture = (s: State) => JSON.stringify([s.cols, s.cells, s.home, s.waste.length])

export function start(v: VariantId, mood: "gentle" | "kind", seeds: readonly number[], limit: number): (seed: number) => Play<number> {
  return (seed) => {
    const game = new Game({ variant: v, mood, seed: seeds[(seed - 1) % seeds.length] as number })
    const mind = new Mind()
    const help = new Help()
    help.start(game)
    const rounds = new Rounds()
    rounds.start(game.state)
    const luck = new Rng(seed * 7919)
    const been = new Map<string, number>()
    const patience = 52
    let asks = false
    let idle = 0
    let take = 4
    let top = reach(game.state)
    let goes: number = GOES[mood]
    let best = 0
    let done = 0
    /** Whether the paw would show a move by itself now: after long with nothing changed. (In the first deals of all, and the first of a patience, it also shows the first few; those are lessons, and not measured here.) */
    const teaching = () => game.taught < teaches(mood) && rounds.still && !spoken
    /** Once in each such spell, as in play. */
    let spoken = false
    /** Burr's thoughts matter only while there is a move to show. */
    const spent = () => game.shown >= leavesOf(game.deal) && game.led === 0 && !teaching()
    const think = () => {
      if (!asks) mind.start(game)
      asks = true
      if (spent()) return
      while (mind.thinking) mind.step(200)
    }
    const follow = (m: number | null) => {
      if (asks) mind.follow(game, m)
    }
    const can = () => legalMoves(game.state).filter((m) => game.can(m))
    /** Nothing has come of it for long, or nothing can be done: a child may begin the deal again. Nobody is made to. */
    const still = (moves: readonly number[]) => idle > patience || moves.length === 0
    const opens = () => {
      if (!asks || game.shown >= leavesOf(game.deal)) return false
      think()
      return help.canFind(game, mind)
    }
    return {
      moves: () => {
        best = Math.max(best, game.home)
        if (game.won || done >= limit) return []
        const moves = can()
        const back = opens() ? [BACK] : []
        return [...moves, ...(idle >= LITTLE && game.canUndo ? [TAKE] : []), ...(still(moves) && goes > 0 ? [AGAIN] : []), ...back]
      },
      play: (m) => {
        done++
        if (m === TAKE) {
          game.back(Math.max(game.floor, game.moves.length - idle - take))
          take = Math.min(200, take * 2)
          idle = 0
          rounds.start(game.state)
          follow(null)
          return
        }
        if (m === AGAIN || m === BACK) {
          if (m === AGAIN) {
            goes--
            been.clear()
          }
          else game.shown++
          game.back(m === AGAIN ? 0 : (mind.clear as number))
          idle = 0
          rounds.start(game.state)
          follow(null)
          return
        }
        const k = picture(game.state)
        been.set(k, (been.get(k) ?? 0) + 1)
        const before = near(game.state)
        const step = game.play(m)
        follow(m)
        // The finish button brings the rest home.
        for (const x of finish(game.state) ?? []) game.play(x)
        help.moved(game)
        rounds.note(game.state, step?.recycled ?? false)
        if (rounds.turns === 0) spoken = false
        idle = near(game.state) > before ? 0 : idle + 1
        if (reach(game.state) > top) {
          top = reach(game.state)
          take = 4
        }
      },
      outcome: () => {
        best = Math.max(best, game.home)
        return { wins: game.won ? 1 : 0, progress: best / 52, rewards: best }
      },
      // Sees the open cards, and one move on where nothing is turned over; does not go round in circles:
      // the longer nothing comes of it, the more she tries what looked second best,
      // and a deal begun again is not played the same way.
      think: (rng) => {
        const moves = can()
        // Nothing has come of it: takes some back, and tries another way.
        if (idle >= LITTLE && game.canUndo) return TAKE
        if (moves.length === 0 && goes > 0) return AGAIN
        const good = moves.filter((m) => looks(game.state, m) >= 0)
        let most = Number.NEGATIVE_INFINITY
        let at = moves[0] as number
        for (const m of good.length > 0 ? good : moves) {
          const next = clone(game.state)
          const step = apply(next, m)
          const ahead = m === DRAW || step.flipped > 0 ? 0 : Math.max(0, ...legalMoves(next).filter((x) => x !== DRAW).map((x) => looks(next, x)).filter((x) => x >= 4))
          const score = looks(game.state, m) + ahead / 8 + rng.next() * (0.6 + Math.log2(take / 4) * 0.7) - 3 * (been.get(picture(next)) ?? 0)
          if (score > most) {
            most = score
            at = m
          }
        }
        return at
      },
      // Waits for the paw when nothing has changed for long; then presses the lamp, and presses it again; then taps any card that is lit.
      hint: () => {
        think()
        const moves = can()
        const over = still(moves) && goes > 0
        const due = teaching()
        if (due) spoken = true
        if (due && mind.line?.[0] !== undefined) {
          game.taught++
          return mind.line[0]
        }
        const led = help.leads(game, mind)
        if (led !== null) return led
        let a = help.ask(game, mind, true)
        if (a.kind === "lit") a = help.ask(game, mind, true)
        if (a.kind === "stuck" || a.kind === "lost") {
          if (help.canFind(game, mind)) return BACK
          return over ? AGAIN : null
        }
        if (over) return AGAIN
        if (a.kind === "wait") return null
        if (a.kind === "show") return a.move
        for (let i = 0; i < 9; i++) {
          const { from, n } = luck.pick(a.cards)
          // Anywhere in what is lit: a finger may come down on any card of a run.
          const m = from === DRAW ? DRAW : tapMove(game.state, from, 1 + luck.int(n))
          if (m !== null && canMove(game.state, m)) return m
        }
        return null
      },
    }
  }
}

/** `games` deals from all along the list. `limit`: things done in each before it is left. */
export function childrenAt(v: VariantId, mood: "gentle" | "kind", games: number, limit = MOST): Table {
  const all = mood === "gentle" ? gentleSeeds(v) : kindSeeds(v)
  const seeds = Array.from({ length: games }, (_, i) => all[Math.floor((i * all.length) / games)] as number)
  const name = VARIANTS.find((x) => x.id === v)?.name ?? v
  return playChildren({ name: `${name}, ${mood === "gentle" ? "gentle" : "tricky"}`, games, most: limit + 1, start: start(v, mood, seeds, limit) })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const v of VARIANTS) for (const mood of ["gentle", "kind"] as const) if (!process.argv[2] || process.argv[2] === v.id) console.log(`${childTable(childrenAt(v.id, mood, 40))}\n`)
