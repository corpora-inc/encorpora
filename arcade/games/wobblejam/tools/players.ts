#!/usr/bin/env node
// Three simulated children play a career of rounds through the real model,
// the real career and the real rivals, with the quiet difficulty doing its
// work:
//
//   clumsy   a young child: slow on the stick, wanders, sees a charge late,
//            aims badly, runs off the ice now and then.
//   middle   a child who has the idea.
//   skilled  quick, aims well, lines towers up against walls.
//
//     node tools/players.ts [rounds=30] [careers=8] [clumsy|middle|skilled]
//
// Prints, for each, win rate and place by stretch of rounds, the round of the
// first win, how long the child keeps a tower before the first bonk taken,
// and whether any round was lost in its first 20 seconds through no fault of
// the child (a bot bonking the child, or a splash a bot caused).

import { type News, recordRound } from "../src/career.ts"
import { RoundLog } from "../src/goals.ts"
import { botsFor, buildLineup, type Choice, suggest } from "../src/lineup.ts"
import { emptySave, type ModeId, type SaveData } from "../src/save.ts"
import { ARENA_ORDER, type ArenaId } from "../src/sim/arenas.ts"
import { Bot, type Skill } from "../src/sim/bots.ts"
import type { Personality } from "../src/sim/cast.ts"
import { Match, type InputSource } from "../src/sim/match.ts"
import { rand, type Stream } from "../src/sim/rng.ts"
import { createRound, PERKS, score, TICK_HZ } from "../src/sim/sim.ts"
import { arenaOpen, modeOpen, perkOpen } from "../src/career.ts"

export type Profile = { readonly name: string; readonly mind: Personality; readonly skill: Skill; readonly pace: number }

const base: Personality = { greed: 1, aggression: 0.5, fear: 0.5, scavenge: 0.6, grudge: 0.4, memory: 6, cunning: 0, windup: 0.5, counter: 0, shadow: 0 }

export const PROFILES: Record<"clumsy" | "middle" | "skilled", Profile> = {
  clumsy: {
    name: "clumsy",
    mind: { ...base, aggression: 0.3, fear: 0.3, scavenge: 0.4, windup: 0.7 },
    skill: { think: 34, react: 40, aim: 0.6, jitter: 0.9, edgeCare: 0.35, walls: false, tell: 0 },
    pace: 0.78,
  },
  middle: {
    name: "middle",
    mind: { ...base, aggression: 0.35, fear: 0.55 },
    skill: { think: 20, react: 22, aim: 0.3, jitter: 0.4, edgeCare: 0.75, walls: false, tell: 0 },
    pace: 0.92,
  },
  skilled: {
    name: "skilled",
    mind: { ...base, aggression: 0.35, fear: 0.85, scavenge: 0.8 },
    skill: { think: 9, react: 9, aim: 0.1, jitter: 0.12, edgeCare: 0.97, walls: true, tell: 0 },
    pace: 1,
  },
}

export type RoundResult = {
  readonly round: number
  readonly mode: string
  readonly arena: ArenaId
  readonly place: number
  readonly of: number
  readonly won: boolean
  readonly score: number
  /** Seconds of play before the child first lost jellies to a bot (the round's length if never). */
  readonly keep: number
  /** Bot bonks on the child, and bot-caused splashes of the child, in the first 20 seconds of play. */
  readonly early: number
  readonly assist: number
}

/** What a child picks: mostly Play, now and then another mode or arena. */
function chooseFor(save: SaveData, rng: Stream): Choice {
  const s = suggest(save)
  if (save.rounds < 3 || rand(rng) < 0.6) return s
  const modes = (["scramble", "buddies", "boss", "splash"] as ModeId[]).filter((m) => modeOpen(save, m))
  const arenas = ARENA_ORDER.filter((a) => arenaOpen(save, a))
  const perks = PERKS.filter((p) => perkOpen(save, p))
  const mode = modes[Math.floor(rand(rng) * modes.length)] ?? "scramble"
  const arena = arenas[Math.floor(rand(rng) * arenas.length)] ?? "green"
  const perk = perks[Math.floor(rand(rng) * perks.length)] ?? null
  return { mode, arena, perk }
}

/** One simulated career. */
export function career(profile: Profile, rounds: number, seed: number): RoundResult[] {
  const save = emptySave()
  const rng: Stream = { s: seed }
  const out: RoundResult[] = []
  for (let r = 0; r < rounds; r++) {
    const choice = chooseFor(save, rng)
    if (choice.mode !== "first") {
      save.mode = choice.mode
      save.arena = choice.arena
    }
    const lineup = buildLineup(save, choice, seed * 1000 + r * 17 + 1)
    const pilot = new Bot({ mind: profile.mind, skill: profile.skill, seed: seed * 7 + r, child: -1, assist: 0, pace: profile.pace })
    const sources: InputSource[] = botsFor(lineup).map((b) => b ?? pilot)
    const match = new Match(createRound(lineup.cfg, lineup.seed), sources)
    const log = new RoundLog(match.state, lineup.child)
    let keep = -1
    let early = 0
    while (match.state.phase !== "done") {
      const events = match.tick()
      log.add(match.state, events)
      const played = lineup.cfg.seconds * TICK_HZ - match.state.left
      for (const e of events) {
        const hit = (e.t === "bonk" && e.v === lineup.child && e.k > 0) || (e.t === "stomp" && e.c !== lineup.child)
        if (hit && keep < 0) keep = played / TICK_HZ
        if (played <= 20 * TICK_HZ && match.state.phase === "play") {
          if (e.t === "bonk" && e.v === lineup.child && e.a !== lineup.child) early += 1
          if (e.t === "splash" && e.c === lineup.child && e.by >= 0 && e.by !== lineup.child) early += 1
        }
      }
    }
    const news: News = recordRound(save, { mode: choice.mode, arena: lineup.cfg.arena, state: match.state, log, goals: lineup.goals, child: lineup.child })
    out.push({
      round: r + 1,
      mode: choice.mode,
      arena: lineup.cfg.arena,
      place: news.place,
      of: news.of,
      won: news.won,
      score: score(match.state.cs[0] as never),
      keep: keep < 0 ? lineup.cfg.seconds : keep,
      early,
      assist: lineup.assist,
    })
  }
  return out
}

function report(profile: Profile, rounds: number, careers: number): void {
  const all: RoundResult[][] = []
  for (let c = 0; c < careers; c++) all.push(career(profile, rounds, 101 + c * 13))
  const stretch = (from: number, to: number) => {
    const rs = all.flatMap((cr) => cr.filter((r) => r.round >= from && r.round <= to))
    const wins = rs.filter((r) => r.won).length
    const place = rs.reduce((a, r) => a + r.place, 0) / Math.max(1, rs.length)
    const of = rs.reduce((a, r) => a + r.of, 0) / Math.max(1, rs.length)
    const keep = rs.reduce((a, r) => a + r.keep, 0) / Math.max(1, rs.length)
    const assist = rs.reduce((a, r) => a + r.assist, 0) / Math.max(1, rs.length)
    return `${String(from).padStart(2)}-${String(to).padEnd(2)}  win ${String(Math.round((100 * wins) / Math.max(1, rs.length))).padStart(3)}%  place ${place.toFixed(1)} of ${of.toFixed(1)}  keeps a tower ${keep.toFixed(0).padStart(3)} s  help ${assist.toFixed(2)}`
  }
  const firsts = all.map((cr) => cr.find((r) => r.won)?.round ?? 0)
  // The first round is the lesson against Gobbo; the first real win comes after it.
  const realFirsts = all.map((cr) => cr.find((r) => r.won && r.round > 1)?.round ?? 0)
  const early = all.flatMap((cr) => cr).reduce((a, r) => a + r.early, 0)
  console.log(`\n${profile.name} (${careers} careers of ${rounds} rounds)`)
  for (const [a, b] of [
    [1, 1],
    [2, 4],
    [5, 10],
    [11, 20],
    [21, 30],
  ] as const) {
    if (a <= rounds) console.log(`  ${stretch(a, Math.min(b, rounds))}`)
  }
  const byMode = new Map<string, { n: number; w: number }>()
  for (const r of all.flatMap((cr) => cr)) {
    const m = byMode.get(r.mode) ?? { n: 0, w: 0 }
    m.n += 1
    if (r.won) m.w += 1
    byMode.set(r.mode, m)
  }
  console.log(`  by mode: ${[...byMode].map(([k, m]) => `${k} ${Math.round((100 * m.w) / m.n)}% of ${m.n}`).join(", ")}`)
  console.log(`  first win in round: ${firsts.join(", ")}`)
  console.log(`  first win after the lesson, in round: ${realFirsts.join(", ")}`)
  console.log(`  win rate after round 4: ${Math.round((100 * all.flatMap((cr) => cr.filter((r) => r.round > 4)).filter((r) => r.won).length) / Math.max(1, all.flatMap((cr) => cr.filter((r) => r.round > 4)).length))}%`)
  console.log(`  bot bonks or bot splashes on the child in a round's first 20 s: ${early}`)
}

if (import.meta.main) {
  const rounds = Number(process.argv[2] ?? 30)
  const careers = Number(process.argv[3] ?? 8)
  const only = process.argv[4]
  for (const p of Object.values(PROFILES)) if (!only || p.name === only) report(p, rounds, careers)
}
