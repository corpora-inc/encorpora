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
// Each only ever taps Play: no choice in Pick, no points, no problems. Eight
// rounds a day, so the daily takes its turn.
//
//     node tools/players.ts [rounds=30] [careers=8] [clumsy|middle|skilled]
//     node tools/players.ts table [careers=5]     and the hands with no thought in them
//
// Prints, for each, win rate and place by stretch of rounds, the round of the
// first win, how long the child keeps a tower before the first bonk taken,
// and whether any round was lost in its first 20 seconds through no fault of
// the child (a bot bonking the child, or a splash a bot caused).

import { type News, recordRound } from "../src/career.ts"
import { RoundLog } from "../src/goals.ts"
import { botsFor, buildLineup, dayKey, type Lineup } from "../src/lineup.ts"
import { pennants } from "../src/cup.ts"
import { emptySave, FRIEND_ORDER, type SaveData } from "../src/save.ts"
import type { ArenaId } from "../src/sim/arenas.ts"
import { Bot, type Skill } from "../src/sim/bots.ts"
import type { Personality } from "../src/sim/cast.ts"
import { Match, type InputSource } from "../src/sim/match.ts"
import { rand, type Stream } from "../src/sim/rng.ts"
import { createRound, IDLE, type Input, score, type State, TICK_HZ } from "../src/sim/sim.ts"
import { suggest } from "../src/tour.ts"
import { childTable, type Table } from "../../../parts/children/index.ts"

export type Profile = { readonly name: string; readonly mind: Personality; readonly skill: Skill; readonly pace: number }

/**
 * Hands with no thought of the bonk in them, or no thought at all: what a child
 * who is learning must do better than. The walker sees every jelly at once and
 * goes straight to the nearest, which no real child does; it never bonks.
 */
export type Mindless = { readonly name: string; readonly hand: (seed: number) => InputSource }
const hand = (next: (state: Readonly<State>, id: number) => Input): InputSource => ({ next, save: () => null })
/** Toward the nearest jelly on the floor. */
const toNearest = (state: Readonly<State>, id: number): { x: number; y: number } => {
  const me = state.cs[id]
  let best = Number.POSITIVE_INFINITY
  let to = { x: 0, y: 0 }
  if (!me) return to
  for (const p of state.ps) {
    if (p.wash > 0 || p.z > 0.6 || (p.lock > 0 && p.from === id)) continue
    const d = Math.hypot(p.x - me.x, p.y - me.y)
    if (d < best && d > 1e-6) {
      best = d
      to = { x: (p.x - me.x) / d, y: (p.y - me.y) / d }
    }
  }
  return to
}
/** Pressing and letting go, a little under twice a second, whatever is going on. */
const mashing = (tick: number) => tick % 36 < 18

export const MINDLESS: readonly Mindless[] = [
  { name: "idle", hand: () => hand(() => IDLE) },
  { name: "holds the bonk", hand: () => hand(() => ({ x: 1, y: 0, charge: true })) },
  { name: "circles and mashes", hand: () => hand((s) => ({ x: Math.cos(s.tick / 40), y: Math.sin(s.tick / 40), charge: mashing(s.tick) })) },
  {
    name: "random stick, mashes",
    hand: (seed) => {
      const rng: Stream = { s: seed }
      let a = 0
      return hand((s) => {
        if (s.tick % 20 === 1) a = rand(rng) * Math.PI * 2
        return { x: Math.cos(a), y: Math.sin(a), charge: mashing(s.tick) }
      })
    },
  },
  { name: "nearest jelly, never bonks", hand: () => hand((s, id) => ({ ...toNearest(s, id), charge: false })) },
  { name: "nearest jelly, mashes", hand: () => hand((s, id) => ({ ...toNearest(s, id), charge: mashing(s.tick) })) },
]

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

/**
 * Young hands: they look again once or twice a second, see jellies roughly,
 * steer a good way off and walk at four fifths of full speed. `press`: how
 * often they go for a rival; `far`: from how far off they let fly; `wide`: how
 * far off their line is (radians); `quick`: the most they wind up (ticks).
 * After the second reader's (audit 6): what is easy to forget is a child who
 * only gathers, and one who tries most and misses most.
 */
export type Young = { readonly name: string; readonly hand: (seed: number) => InputSource }
const young = (press: number, far = 3.6, wide = 0.9, quick = 30) => (seed: number): InputSource => {
  let z = seed >>> 0
  let look = 0
  let tx = 0
  let ty = 0
  let err = 0
  let hunt = -1
  let hold = 0
  let rest = 60
  const r = () => {
    z = (Math.imul(z, 1664525) + 1013904223) >>> 0
    return z / 2 ** 32
  }
  return hand((s, id) => {
    const me = s.cs[id]
    if (!me) return IDLE
    look -= 1
    if (look <= 0) {
      look = 30 + Math.floor(r() * 30)
      hunt = -1
      err = (r() - 0.5) * wide
      let near = 7
      tx = -me.x + (r() - 0.5) * 6
      ty = -me.y + (r() - 0.5) * 6
      for (const p of s.ps) {
        if (p.wash > 0 || p.z > 0.6) continue
        const d = Math.hypot(p.x - me.x, p.y - me.y) * (0.7 + r() * 0.6)
        if (d >= near) continue
        near = d
        tx = p.x - me.x
        ty = p.y - me.y
      }
      if (r() < press) {
        let close = 5
        for (const c of s.cs) {
          if (c.id === id || c.team === me.team || c.out || c.gone || c.stack.length === 0) continue
          const d = Math.hypot(c.x - me.x, c.y - me.y)
          if (d >= close) continue
          close = d
          hunt = c.id
        }
      }
    }
    let charge = false
    const c = s.cs[hunt]
    if (c) {
      tx = c.x - me.x
      ty = c.y - me.y
      if (hold > 0) {
        hold -= 1
        charge = hold > 0
        if (hold === 0) rest = 25 + Math.floor(r() * 40)
      } else {
        rest -= 1
        if (rest <= 0 && Math.hypot(tx, ty) < far) {
          hold = 6 + Math.floor(r() * quick)
          charge = true
        }
      }
    } else if (hold > 0) {
      hold -= 1
      charge = hold > 0
    }
    const l = Math.hypot(tx, ty) || 1
    const a = Math.atan2(ty / l, tx / l) + err
    return { x: Math.cos(a) * 0.8, y: Math.sin(a) * 0.8, charge }
  })
}
export const YOUNG: readonly Young[] = [
  { name: "young, only gathers", hand: young(0) },
  { name: "young, misses most", hand: young(0.6, 9, 3.4, 14) },
  { name: "young, misses often", hand: young(0.45, 5.5, 1.8, 14) },
  { name: "young, tries now and then", hand: young(0.12) },
  { name: "young, goes for rivals", hand: young(0.45) },
]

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
  /** What this round had that no round before it did: things to meet, and things won. */
  readonly news: readonly string[]
}

/** Everything in a round there is to meet, by name: what makes it unlike the ones before. */
function meets(l: Lineup): string[] {
  const out = [`way ${l.choice.mode}`, `arena ${l.cfg.arena}`]
  for (const s of l.seats) {
    if (s.cast === "you") continue
    out.push(`rival ${s.cast}`)
    if (s.trick) out.push(`trick ${s.cast}`)
    if (s.golden) out.push(`golden ${s.cast}`)
  }
  const falls = (l.cfg.happenings ?? []).filter((h) => h.kind === "star").length
  if (falls >= 3) out.push("gold shower")
  for (const h of l.cfg.happenings ?? []) out.push(`happening ${h.kind}`)
  if (l.cfg.night) out.push("night")
  if (l.cfg.layout) out.push(`layouts ${l.cfg.layout + 1}`)
  if (l.cfg.wob2) out.push("Big Wob cross")
  if (l.cfg.critters.some((c) => c.gold)) out.push("Big Wob gold")
  if (l.cfg.critters.length >= 8) out.push("full house")
  if (l.choice.mode === "duel") out.push(`duel ${l.choice.rival}`)
  else if (l.choice.mode !== "boss" && l.cfg.critters.every((c) => (c.start ?? 0) >= 4)) out.push("head start")
  for (const m of l.cfg.modifiers) out.push(`twist ${m}`)
  if (l.cfg.modifiers.length >= 2) out.push("two twists")
  return out
}

/** A round's end without its play: the child ends ahead, or just behind the best of the others. */
function atTheBell(state: State, won: boolean): void {
  for (const c of state.cs) {
    const n = c.boss ? 20 : 4 + c.id
    c.stack = Array.from({ length: c.id === 0 ? (won ? 40 : 3) : n }, () => 0)
    c.st.best = c.stack.length
  }
  state.phase = "done"
}

/**
 * One simulated career. The first `real` rounds are played out, tick by tick;
 * any after them end by a draw at the rate this child won the real ones (so a
 * hundred sessions take a minute, not ten). Which round comes, what is in it
 * and what it opens are the game's own all the way.
 */
export function career(profile: Profile | Mindless, rounds: number, seed: number, save: SaveData = emptySave(), real = rounds): RoundResult[] {
  const seen = new Set<string>()
  const draw: Stream = { s: seed * 31 + 9 }
  const out: RoundResult[] = []
  for (let r = 0; r < rounds; r++) {
    const day = dayKey(new Date(2027, 0, 1 + Math.floor(r / 8)))
    const choice = suggest(save, day)
    const lineup = buildLineup(save, choice, seed * 1000 + r * 17 + 1)
    const pilot: InputSource = "hand" in profile ? profile.hand(seed * 7 + r) : new Bot({ mind: profile.mind, skill: profile.skill, seed: seed * 7 + r, child: -1, assist: 0, pace: profile.pace })
    const sources: InputSource[] = botsFor(lineup).map((b) => b ?? pilot)
    const match = new Match(createRound(lineup.cfg, lineup.seed), sources)
    const log = new RoundLog(match.state, lineup.child)
    let keep = -1
    let early = 0
    if (r >= real) {
      const late = out.slice(20, real)
      atTheBell(match.state, rand(draw) < late.filter((x) => x.won).length / Math.max(1, late.length))
    }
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
    const news: News = recordRound(save, { mode: choice.mode, arena: lineup.cfg.arena, state: match.state, log, goals: lineup.goals, child: lineup.child, ...(choice.day ? { day: choice.day } : {}) })
    // As the game keeps them (seam.ts).
    if (choice.mode !== "first") save.mode = choice.mode
    save.arena = lineup.cfg.arena
    const fresh = [
      ...meets(lineup),
      ...news.opened.filter((o) => o.kind === "perk" || o.kind === "item").map((o) => `${o.kind} ${o.id}`),
      ...news.trophies.map((t) => `trophy ${t}`),
      ...(news.friend ? [`friend ${news.friend}`] : []),
      ...(news.pennant ? [`pennant ${news.pennant}`] : []),
    ].filter((x) => !seen.has(x))
    for (const x of fresh) seen.add(x)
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
      news: fresh,
    })
  }
  return out
}

/** The most rounds in a row that brought nothing new. */
export function longestGap(rounds: readonly RoundResult[]): number {
  let gap = 0
  let most = 0
  for (const r of rounds) {
    gap = r.news.length > 0 ? 0 : gap + 1
    most = Math.max(most, gap)
  }
  return most
}

function report(profile: Profile, rounds: number, careers: number): void {
  const all: RoundResult[][] = []
  const saves: SaveData[] = []
  for (let c = 0; c < careers; c++) {
    const save = emptySave()
    saves.push(save)
    all.push(career(profile, rounds, 101 + c * 13, save))
  }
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
    [31, 50],
    [51, 100],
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
  const gaps = all.map((cr) => longestGap(cr))
  console.log(`  longest run of rounds with nothing new: ${gaps.join(", ")}`)
  console.log(`  friends: ${saves.map((s) => FRIEND_ORDER.filter((_, i) => s.friends & (1 << i)).length).join(", ")}; pennants: ${saves.map((s) => pennants(s)).join(", ")}`)
  console.log(`  bot bonks or bot splashes on the child in a round's first 20 s: ${early}`)
}

/**
 * Careers by every hand, thoughtless and thinking, as a table the shared
 * checks read (`parts/children`): the clumsy child is its careless one and the
 * skilled child its careful one. Rounds before `from` do not count.
 */
export function curve(spec: { readonly careers: number; readonly rounds: number; readonly from: number; readonly only?: readonly string[] }): Table {
  const { careers, rounds, from, only } = spec
  const hands: readonly { child: string; mindless: boolean; who: Profile | Mindless }[] = [
    ...MINDLESS.map((who) => ({ child: who.name, mindless: true, who })),
    { child: "careless", mindless: false, who: PROFILES.clumsy },
    { child: "middle", mindless: false, who: PROFILES.middle },
    { child: "careful", mindless: false, who: PROFILES.skilled },
  ]
  const games = careers * (rounds - from + 1)
  return {
    name: `Wobblejam, rounds ${from} to ${rounds} of ${careers} careers`,
    games,
    rows: hands
      .filter((h) => !only || only.includes(h.child))
      .map(({ child, mindless, who }) => {
        const rs = Array.from({ length: careers }, (_, c) => career(who, rounds, 201 + c * 13)).flatMap((x) => x.filter((r) => r.round >= from))
        const mean = (f: (r: RoundResult) => number) => rs.reduce((n, r) => n + f(r), 0) / rs.length
        return { child, mindless, wins: mean((r) => (r.won ? 1 : 0)), progress: mean((r) => (r.of > 1 ? (r.of - r.place) / (r.of - 1) : 1)), rewards: mean((r) => r.score), stuck: 0, moves: 0 }
      }),
  }
}

if (import.meta.main && process.argv[2] === "table") console.log(childTable(curve({ careers: Number(process.argv[3] ?? 5), rounds: 60, from: 5 })))
else if (import.meta.main) {
  const rounds = Number(process.argv[2] ?? 30)
  const careers = Number(process.argv[3] ?? 8)
  const only = process.argv[4]
  for (const p of Object.values(PROFILES)) if (!only || p.name === only) report(p, rounds, careers)
}
