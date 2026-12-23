// A save with every field away from what a new child has: a long way in, with
// games under way. For the tests, and for the acceptance check's `reload`.

import { type BotId, BOTS } from "./core/bots.ts"
import { FEATS } from "./core/feats.ts"
import { type KindId, KINDS, kindOf, rulesOf } from "./core/kinds.ts"
import { Match, type MatchData } from "./core/match.ts"
import { bendAt } from "./core/upstream.ts"
import { emptySave, type SaveData } from "./save.ts"

/** A game a few moves in, the first move each time, with a hint and a take-back in it. */
function begun(match: Match, moves: number, id: number): MatchData {
  for (let i = 0; i < moves; i++) match.play(match.moves()[i % match.moves().length] as ReturnType<Match["moves"]>[number])
  match.id = id
  match.hints = 1
  match.sinceHint = 1
  match.takebacks = 1
  return match.toData()
}

export function fullSave(): SaveData {
  const s = emptySave()
  const game = (kind: KindId, bot: BotId, id: number) => ({ mode: "match" as const, kind, bot, game: begun(new Match(rulesOf(kindOf(kind) as (typeof KINDS)[number], true)), 6, id) })
  const bend = bendAt(77, 9)
  for (const [i, k] of KINDS.slice(0, 7).entries()) for (const [j, b] of BOTS.slice(0, 6).entries()) s.fl[`${k.id}:${b.id}`] = [1, 3, 5, 7][(i + j) % 4] as number
  return {
    ...s,
    wins: 61,
    games: 131,
    clean: 40,
    puz: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12],
    daily: { date: "2026-12-19", streak: 4, days: 13 },
    up: { best: 8, runs: 12, lost: 2 },
    feats: FEATS.slice(0, 14).map((f) => f.id),
    own: ["frog-glass", "pond-aurora"],
    gifts: ["crowns:sun"],
    buds: 5,
    since: 4,
    seen: 1,
    frogs: "glass",
    ponds: "aurora",
    crowns: "sun",
    must: false,
    look: false,
    last: { kind: "boulder", bot: "tumble" },
    been: KINDS.slice(0, 7).map((k) => k.id),
    trail: ["boulder:tumble:l", "classic:duskwing:lf", "whirl:zizz:w", "leaps:mossback:d"],
    unshown: ["pond:puddle", "feat:long"],
    ease: { tumble: 3, duskwing: 2, moonfin: 1 },
    resume: game("boulder", "tumble", 905),
    parked: [{ mode: "up", seed: 77, bend: 9, game: begun(new Match(bend.rules, 1, bend.start), 4, 904) }, game("classic", "dozer", 903)],
    ended: [902, 901, 900],
  }
}
