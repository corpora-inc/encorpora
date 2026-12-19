// Three simulated players, run through the real model with a fake clock: many
// sessions of a few minutes, with hours away between. They prove the
// economy has no wall: something is always worth buying soon, every session
// ends having bought something, and a careful player still has goals far on.
//
//   careless: a young child. Taps a lot, buys the cheapest thing the moment it
//             can, greets visitors only now and then, moves mountain as soon
//             as the button glows, takes the first charm.
//   middle:   taps in bursts, buys what the game points at when it can afford
//             it, greets visitors, moves when the button glows.
//   careful:  buys by payback (waits for the best), greets every visitor, puts
//             the best friends in the nests, moves when the move would at
//             least double its golden scales, picks the strongest charm.

import { advise, best } from "./advisor.ts"
import { SPECIES } from "./dragons.ts"
import { awayEarnings, buy, collectAway, greet, metSpecies, move, moveChoices, moveReady, newState, priceOf, purchases, rates, roomCount, type State, setNest, startSession, tick } from "./state.ts"

export type Kind = "careless" | "middle" | "careful"

export type SessionReport = {
  session: number
  /** Longest stretch in the session with nothing affordable, seconds. */
  longestDry: number
  bought: number
  mountain: number
  scales: number
  income: number
  pearls: number
  stations: string
  geysers: string
  book: number
  goalsDone: number
  awaySeconds: number
}

export type PlayerReport = {
  kind: Kind
  sessions: SessionReport[]
  /** Session (1-based) and minute of play when each thing first happened. */
  firsts: Record<string, { session: number; minute: number }>
  state: State
}

/** Hours away between sessions: a short break, school, a night. */
export const AWAY_PATTERN = [2, 5, 3, 14, 1.5, 6, 20, 4] as const

export type SimOptions = { sessions?: number; minutes?: number; step?: number; seed?: number }

export function simulate(kind: Kind, options: SimOptions = {}): PlayerReport {
  const sessions = options.sessions ?? 30
  const minutes = options.minutes ?? 8
  const step = options.step ?? 0.25
  const s = newState(options.seed ?? 12345)
  const firsts: Record<string, { session: number; minute: number }> = {}
  const reports: SessionReport[] = []
  let clock = 1_000_000_000_000
  let playMinute = 0
  let rngTap = 0
  const mark = (key: string, session: number) => {
    if (!firsts[key]) firsts[key] = { session, minute: Math.round(playMinute * 10) / 10 }
  }

  for (let n = 1; n <= sessions; n++) {
    let awaySeconds = 0
    if (n > 1) {
      const hours = AWAY_PATTERN[(n - 2) % AWAY_PATTERN.length] as number
      const then = clock
      clock += hours * 3600 * 1000
      const away = awayEarnings(s, then, clock)
      awaySeconds = away.counted
      collectAway(s, away)
    }
    startSession(s)
    let dry = 0
    let longestDry = 0
    let bought = 0
    let goalsDone = 0
    let since = 0
    const steps = Math.round((minutes * 60) / step)
    for (let i = 0; i < steps; i++) {
      const t = i * step
      // Taps.
      let taps = 0
      const tapRate = kind === "careless" ? 3 : kind === "middle" ? (t < 60 || t % 60 < 10 ? 2 : 0.3) : t < 30 ? 1.5 : 0.5
      rngTap += tapRate * step
      while (rngTap >= 1) {
        taps++
        rngTap -= 1
      }
      const geyserTaps = s.run.gl.map((lv) => (lv > 0 && kind !== "careful" ? taps * 0.3 : 0))
      const events = tick(s, step, { taps, geyserTaps, crates: false })
      for (const e of events) if (e.kind === "goal") goalsDone++
      // Visitors.
      if (s.visitor) {
        const greetNow = kind === "careless" ? (i % 40 === 0) : kind === "middle" ? i % 12 === 0 : true
        if (greetNow) greet(s)
      }
      // Buying.
      since += step
      const affordable = purchases(s).filter((p) => p.price <= s.run.pearls)
      if (affordable.length === 0) {
        dry += step
        longestDry = Math.max(longestDry, dry)
      } else dry = 0
      if (kind === "careless") {
        if (affordable.length > 0) {
          const cheapest = affordable.reduce((a, b) => (b.price < a.price ? b : a))
          if (buy(s, cheapest.id)) bought++
        }
      } else if (kind === "middle") {
        if (since >= 2) {
          since = 0
          for (let k = 0; k < 20; k++) {
            const top = best(s)
            if (top && top.price <= s.run.pearls && buy(s, top.id)) bought++
            else break
          }
        }
      } else if (since >= 1) {
        since = 0
        // The best by payback when it can be afforded; meanwhile anything
        // affordable that pays itself back within ten minutes, best first.
        for (let k = 0; k < 50; k++) {
          const top = best(s)
          if (top && (priceOf(s, top.id) ?? Number.POSITIVE_INFINITY) <= s.run.pearls && buy(s, top.id)) {
            bought++
            continue
          }
          const quick = advise(s).filter((a) => a.price <= s.run.pearls && a.gain > 0 && a.price / a.gain < 1800 && (!top || a.price <= 0.25 * s.run.pearls + 0.0 || a.price + top.price <= s.run.pearls))
          const pick = quick[0]
          if (pick && buy(s, pick.id)) bought++
          else break
        }
      }
      // Nests: the careful one keeps the best friends there; the others fill empty nests.
      if (roomCount(s) > 0 && i % 40 === 0) fillNests(s, kind)
      // Moving.
      const wantsMove = moveReady(s)
      if (wantsMove) {
        const choices = moveChoices(s)
        const pick = kind === "careless" ? choices[0] : (choices.find((c) => c.id === "soap") ?? choices.find((c) => c.id === "paws") ?? choices[0])
        if (move(s, pick?.id ?? "")) {
          mark(`move ${s.mountain}`, n)
        }
      }
      if (s.run.gl[0] as number) mark("geysers", n)
      if ((s.run.lv[4] as number) > 0) mark("shine bench", n)
      if ((s.run.lv[2] as number) > 0) mark("rinse falls", n)
      playMinute += step / 60
    }
    if (roomCount(s) > 0) mark("nests", n)
    clock += minutes * 60 * 1000
    const rt = rates(s)
    reports.push({
      session: n,
      longestDry,
      bought,
      mountain: s.mountain,
      scales: s.scales,
      income: rt.average,
      pearls: s.run.pearls,
      stations: s.run.lv.map((lv, i) => (lv > 0 ? `${lv}/${s.run.ot[i]}` : "-")).join(" "),
      geysers: s.run.gl.map((lv) => (lv > 0 ? String(lv) : "-")).join(" "),
      book: metSpecies(s).length,
      goalsDone,
      awaySeconds,
    })
  }
  return { kind, sessions: reports, firsts, state: s }
}

function fillNests(s: State, kind: Kind): void {
  const met = metSpecies(s).map((sp) => sp.id)
  const rooms = roomCount(s)
  if (kind === "careful") {
    // The strongest friends: "all" first, then otters, then the rest.
    const rank = (id: string) => {
      const sp = SPECIES.find((x) => x.id === id)
      if (!sp) return 0
      const k = sp.perk.kind
      return k === "all" ? 5 : k === "otters" ? 4 : k === "value" ? 3 : k === "rush" ? 2 : 1
    }
    const chosen = [...met].sort((a, b) => rank(b) - rank(a)).slice(0, rooms)
    for (let r = 0; r < rooms; r++) if (s.nests[r] !== chosen[r]) setNest(s, r, chosen[r] ?? "")
    return
  }
  for (let r = 0; r < rooms; r++) {
    if ((s.nests[r] ?? "") !== "") continue
    const free = met.find((id) => !s.nests.includes(id))
    if (free) setNest(s, r, free)
  }
}
