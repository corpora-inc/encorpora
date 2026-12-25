// Every hint against a referee who looks more than twice as far as it was found with: does it lose by force where
// another move does not, and is it worse than the best by a frog? Hints asked
// for all through real games, at any moment, on every pond.

import { BOTS, type Bot } from "../src/core/bots.ts"
import { hintFor, hintReady, spendHint } from "../src/core/hints.ts"
import type { Kind } from "../src/core/kinds.ts"
import { Match } from "../src/core/match.ts"
import { botPlayer, childPlayer, type Player } from "../src/core/players.ts"
import { hashSeed, Rng } from "../src/core/rng.ts"
import { Search, WIN } from "../src/core/search.ts"

export type Checked = { hints: number; /** The only move there was: free. */ free: number; /** Only the frog lit. */ frog: number; pad: number; /** Lost by force where another move does not. */ loses: number; /** A frog worse than the best, or more. */ drops: number; /** Away from a win by force. */ away: number; /** There was one to be had. */ wins: number; best: number; told: string[] }

const FORCED = WIN - 1000

export function checkHints(kind: Kind, games: number, seed: number, often = 0.12): Checked {
  const out: Checked = { hints: 0, free: 0, frog: 0, pad: 0, loses: 0, drops: 0, away: 0, wins: 0, best: 0, told: [] }
  for (let g = 0; g < games; g++) {
    const rng = new Rng(hashSeed(`hints ${kind.id} ${seed} ${g}`))
    const match = new Match(kind.rules, g % 2 === 0 ? 1 : -1)
    const me = childPlayer(g % 3 === 0 ? "thinking" : "eager")
    const rival = botPlayer(BOTS[g % 5] as Bot)
    while (!match.over) {
      if (match.turn === 1 && rng.next() < often) {
        const shown = hintFor(match, rng).finish().shown
        if (!shown) throw new Error("no hint where there are moves")
        out.hints += 1
        if (shown.free !== (match.moves().length === 1)) throw new Error("free is for the only move, and for no other")
        if (shown.free) out.free += 1
        else if (!shown.pad) out.frog += 1
        else {
          out.pad += 1
          const { roots } = new Search(match.rules, match.board, 1, { depth: 17, nodes: 300_000, margin: 60_000 }, undefined, match.keys).finish()
          const top = Math.max(...roots.map((r) => r.score))
          const score = roots.find((r) => r.move.from === shown.move.from && r.move.path.join() === shown.move.path.join())?.score as number
          if (score === top) out.best += 1
          const loses = score <= -FORCED && top > -FORCED
          const drops = !loses && top < FORCED && top - score >= 100
          if (loses) out.loses += 1
          if (drops) out.drops += 1
          const away = top >= FORCED && score < FORCED
          if (top >= FORCED) out.wins += 1
          if (away) out.away += 1
          if (loses || drops || away) out.told.push(`game ${g}, move ${match.log.length}: ${score} where ${top} was to be had`)
        }
      }
      match.play((match.turn === 1 ? me : rival)(match, match.turn, rng))
    }
  }
  return out
}

/** A child who presses the lamp whenever it is lit and does what it shows; where only a frog is lit, that frog, moved as this child would. */
export function withLamp(child: "eager" | "thinking", losing: boolean): Player {
  const alone = childPlayer(child)
  return (match, side, rng) => {
    if (!hintReady(match, losing)) return alone(match, side, rng)
    const shown = hintFor(match, rng).finish().shown
    if (!shown) return alone(match, side, rng)
    if (!shown.free) spendHint(match, losing)
    if (shown.pad) return shown.move
    const its = match.moves().filter((m) => m.from === shown.move.from)
    if (child === "thinking") {
      const { roots } = new Search(match.rules, match.board, side, { depth: 3, nodes: 2000, margin: 60_000 }, undefined, match.keys).finish()
      return roots.filter((r) => r.move.from === shown.move.from).map((r) => ({ move: r.move, v: r.score + rng.normal() * 25 })).reduce((a, b) => (b.v > a.v ? b : a)).move
    }
    for (let i = 0; i < 12; i++) {
      const m = alone(match, side, rng)
      if (m.from === shown.move.from) return m
    }
    return rng.pick(its)
  }
}

/** Points in a hundred games, a draw half a point: alone, and with the lamp whenever it is lit. The same games begun the same way. */
export function lampHelps(kind: Kind, bot: Bot, ease: number, child: "eager" | "thinking", games: number, seed = 1): { alone: number; lamp: number; aloneWins: number; lampWins: number } {
  const rival = botPlayer(bot, ease)
  const run = (me: Player) => {
    let points = 0
    let wins = 0
    for (let g = 0; g < games; g++) {
      const rng = new Rng(hashSeed(`lamp ${kind.id} ${bot.id} ${ease} ${seed} ${g}`))
      const match = new Match(kind.rules, g % 2 === 0 ? 1 : -1)
      while (!match.over) match.play((match.turn === 1 ? me : rival)(match, match.turn, rng))
      if (match.over.winner === 1) wins += 1
      points += match.over.winner === 1 ? 1 : match.over.winner === 0 ? 0.5 : 0
    }
    return { points: (100 * points) / games, wins: (100 * wins) / games }
  }
  const a = run(childPlayer(child))
  const b = run(withLamp(child, ease > 0))
  return { alone: a.points, lamp: b.points, aloneWins: a.wins, lampWins: b.wins }
}
