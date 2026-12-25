// Simulated players, for the ladder and the career test: the rivals as they
// play in the game, and three children.

import { type Bot, Thought } from "./bots.ts"
import { Match } from "./match.ts"
import { crowns, type Move, movesFor, play, type Rules, type Side } from "./rules.ts"
import { hashSeed, Rng } from "./rng.ts"
import { Search } from "./search.ts"

export type Player = (match: Match, side: Side, rng: Rng) => Move

export const CHILDREN = ["careless", "eager", "thinking"] as const
export type Child = (typeof CHILDREN)[number]

export const botPlayer =
  (bot: Bot, ease = 0, forgetful = 0): Player =>
  (match, side, rng) => {
    const t = new Thought(bot, match.rules, match.board, side, match.keys, ease, forgetful > 0 && rng.next() < forgetful)
    t.search.finish()
    return t.choose(rng).move
  }

export function childPlayer(child: Child): Player {
  if (child === "careless") return (match, _side, rng) => rng.pick(match.moves())
  if (child === "eager") {
    return (match, side, rng) => {
      const moves = match.moves()
      if (rng.next() < 0.15) return rng.pick(moves)
      // It sees its own best hop, a crown, and half the time a frog left where it will be hopped.
      const other: Side = side === 1 ? -1 : 1
      let best = moves[0] as Move
      let top = Number.NEGATIVE_INFINITY
      for (const m of moves) {
        let s = m.caps.length * 10 + (crowns(match.rules, match.board, m) ? 8 : 0) + rng.next()
        if (rng.next() < 0.5) s -= Math.max(0, ...movesFor(match.rules, play(match.rules, match.board, m), other).map((r) => r.caps.length)) * 7
        if (s > top) {
          top = s
          best = m
        }
      }
      return best
    }
  }
  return (match, side, rng) => {
    const s = new Search(match.rules, match.board, side, { depth: 3, nodes: 2000, margin: 60_000 }, undefined, match.keys).finish()
    let best = s.choice?.move as Move
    let top = Number.NEGATIVE_INFINITY
    for (const r of s.roots) {
      const v = r.score + rng.normal() * 25
      if (v > top) {
        top = v
        best = r.move
      }
    }
    return best
  }
}

export function playOut(rules: Rules, me: Player, rival: Player, first: Side, seed: number): Match {
  const rng = new Rng(seed)
  const match = new Match(rules, first)
  while (!match.over) match.play((match.turn === 1 ? me : rival)(match, match.turn, rng))
  return match
}

/** Many games, half begun by each. */
export function series(rules: Rules, me: Player, rival: Player, games: number, seed: number): { won: number; lost: number; drawn: number; moves: number } {
  const out = { won: 0, lost: 0, drawn: 0, moves: 0 }
  for (let g = 0; g < games; g++) {
    const match = playOut(rules, me, rival, g % 2 === 0 ? 1 : -1, hashSeed(`${seed} ${g}`))
    if (match.over?.winner === 1) out.won += 1
    else if (match.over?.winner === -1) out.lost += 1
    else out.drawn += 1
    out.moves += match.log.length / games
  }
  return out
}
