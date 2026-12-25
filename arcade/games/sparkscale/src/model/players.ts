// Three simulated players, run through the real model and the real save with a
// fake clock: many visits of a few minutes, hours away between, the save
// written and read back between each as the game does. They prove the economy
// has no wall and no glut: something is worth buying soon, not everything can
// be bought at once, and something new keeps coming to the hundredth visit.
//
// All three buy as a hand can: one thing at a time, seconds apart.
//
//   careless: a young child. Taps a lot, looks for what the springs need one
//             time in three and else buys the cheapest thing (any one, when
//             they cost the same), greets visitors only now and then, takes
//             the first charm.
//   middle:   taps in bursts, two times in three buys what the springs need,
//             and else whatever takes its fancy.
//   careful:  buys by payback and saves for the best, greets every visitor,
//             puts the best friends in the nests, picks the strongest charm.

import { advise, best } from "./advisor.ts"
import { cardsOf } from "./cards.ts"
import { SPECIES, sparkling } from "./dragons.ts"
import { stationTier } from "./economy.ts"
import {
  awayEarnings,
  buy,
  type BuyId,
  catchFirework,
  collectAway,
  greet,
  loosePart,
  makeWish,
  metSpecies,
  move,
  moveChoices,
  moveReady,
  newState,
  purchases,
  rates,
  roomCount,
  type State,
  scrubSleeper,
  setNest,
  startSession,
  tick,
} from "./state.ts"
import { MOON, PLACES, placeAt, SLEEPER_PARTS, starsUp } from "./places.ts"
import { emptySave, readSave, writeSave } from "./save.ts"
import { earned, ITEMS } from "./wardrobe.ts"
import { foundWings, WING_TIERS, WINGS } from "./wings.ts"

export type Kind = "careless" | "middle" | "careful"

export type SessionReport = {
  session: number
  /** Longest stretch in the session with nothing affordable, seconds. */
  longestDry: number
  /** Share of the session's seconds in which everything on sale could be afforded. */
  allShare: number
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
  /** Things seen for the first time ever this session, by name. A mountain seen before in another light is not among them. */
  news: string[]
}

export type PlayerReport = {
  kind: Kind
  sessions: SessionReport[]
  /** Session (1-based) and minute of play when each thing first happened. */
  firsts: Record<string, { session: number; minute: number }>
  /** Minutes of play each mountain took, in the order they were left. */
  minutesOn: { mountain: number; minutes: number }[]
  state: State
}

/** Hours away between sessions: a short break, school, a night. */
export const AWAY_PATTERN = [2, 5, 3, 14, 1.5, 6, 20, 4] as const

/** Seconds between one purchase and the next: a hand that finds the button, and an eye that reads it. */
export const HAND: Readonly<Record<Kind, number>> = { careless: 1.5, middle: 2, careful: 1.5 }

/** How often each looks for what the springs need before it buys. */
export const CARE: Readonly<Record<Kind, number>> = { careless: 0.35, middle: 0.65, careful: 1 }

export type SimOptions = {
  /** A place already under way, as its save was read; else a new child's. Its first visit begins at once. */
  from?: State
  /** How the nests are filled, when not in the child's own way. */
  nests?: (s: State) => void
  /** Stop once this many moves are made (from here). */
  moves?: number
   sessions?: number; minutes?: number; step?: number; seed?: number; hand?: number }

/** The save written and read back: what a child finds after closing the game. */
function reopen(s: State, now: number): State {
  return readSave(JSON.parse(JSON.stringify(writeSave({ ...emptySave(1), state: s }, now)))).state
}

/** Everything a child has met so far, by name: what a session's news is worked out from. */
export function haves(s: State): string[] {
  const out: string[] = []
  for (let m = 0; m <= s.mountain; m++) {
    const p = placeAt(m, s.moon)
    if (m < PLACES.length || p === MOON) out.push(`mountain ${p.name}`)
  }
  for (const sp of SPECIES) {
    const v = s.book[sp.id] ?? 0
    if (v >= 1) out.push(`dragon ${sp.name}`)
    if (sparkling(sp, v)) out.push(`sparkling ${sp.name}`)
  }
  for (const c of cardsOf(s.book)) out.push(`postcard ${c.id}`)
  for (const i of ITEMS) if (i.earn && earned(s, i.earn)) out.push(`decor ${i.shelf} ${i.id}`)
  for (const w of foundWings(s.mountain)) out.push(`garden ${w.name}`)
  for (const p of SLEEPER_PARTS.slice(0, s.great)) out.push(`the Sleeper's ${p}`)
  if (s.great >= SLEEPER_PARTS.length) out.push("the Sleeper wakes")
  for (const c of starsUp(s.mountain, s.moon)) out.push(`stars: ${c.name}`)
  return out
}

export function simulate(kind: Kind, options: SimOptions = {}): PlayerReport {
  const sessions = options.sessions ?? 30
  const minutes = options.minutes ?? 8
  const step = options.step ?? 0.5
  const hand = options.hand ?? HAND[kind]
  let s = options.from ? structuredClone(options.from) : newState(options.seed ?? 12345)
  /** Minutes of play on each mountain left, and on the one begun. */
  const minutesOn: { mountain: number; minutes: number }[] = []
  let sinceMove = s.run.played / 60
  const firsts: Record<string, { session: number; minute: number }> = {}
  const reports: SessionReport[] = []
  let clock = 1_000_000_000_000
  let playMinute = 0
  let rngTap = 0
  // The hand's own dice, apart from the springs'.
  let dice = ((options.seed ?? 12345) * 7919 + 1) >>> 0
  const roll = () => {
    dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0
    return dice / 4294967296
  }
  const mark = (key: string, session: number) => {
    if (!firsts[key]) firsts[key] = { session, minute: Math.round(playMinute * 10) / 10 }
  }
  const ever = new Set<string>()
  let news: string[] = []
  const saw = (key: string) => {
    if (ever.has(key)) return
    ever.add(key)
    news.push(key)
  }
  // Looks are of the run, so they are watched as it goes.
  const look = () => {
    s.run.lv.forEach((lv, i) => {
      if (lv > 0) saw(`station ${i + 1}`)
      const tier = stationTier(lv)
      for (let k = 1; k <= tier; k++) saw(`station ${i + 1} look ${k}`)
    })
    s.run.wl.forEach((lv, i) => {
      const w = WINGS[i]
      if (!w || lv <= 0) return
      for (const m of WING_TIERS) if (lv >= m) saw(`${w.name} look ${m}`)
    })
    s.run.gl.forEach((lv, i) => {
      if (lv > 0) saw(`geyser ${i + 1}`)
    })
  }

  for (let n = 1; n <= sessions; n++) {
    let awaySeconds = 0
    news = []
    if (n > 1) {
      const hours = AWAY_PATTERN[(n - 2) % AWAY_PATTERN.length] as number
      const then = clock
      s = reopen(s, then)
      clock += hours * 3600 * 1000
      const away = awayEarnings(s, then, clock)
      awaySeconds = away.counted
      collectAway(s, away)
    }
    startSession(s)
    let dry = 0
    let longestDry = 0
    let allOk = 0
    let bought = 0
    let goalsDone = 0
    let since = hand
    let thinks = roll() < CARE[kind]
    const steps = Math.round((minutes * 60) / step)
    for (let i = 0; i < steps; i++) {
      const t = i * step
      let taps = 0
      const tapRate = kind === "careless" ? 2 : kind === "middle" ? (t < 60 || t % 60 < 10 ? 2 : 0.3) : t < 30 ? 1.5 : 0.5
      rngTap += tapRate * step
      while (rngTap >= 1) {
        taps++
        rngTap -= 1
      }
      const geyserTaps = s.run.gl.map((lv) => (lv > 0 && kind !== "careful" ? taps * 0.3 : 0))
      for (const e of tick(s, step, { taps, geyserTaps, crates: false })) if (e.kind === "goal") goalsDone++
      // Fireworks, wishes, the Sleeper and visitors: the careless child is slower to all of them.
      if (s.fireworks > 0 && s.festival > 0 && (kind !== "careless" || i % 3 === 0)) catchFirework(s)
      if (s.wish && (kind !== "careless" || i % 20 === 0)) makeWish(s)
      if (loosePart(s) >= 0 && i % (kind === "careless" ? 12 : 4) === 0) scrubSleeper(s)
      if (s.visitor && i % (kind === "careless" ? 80 : kind === "middle" ? 24 : 6) === 0) greet(s)
      if (i === 30) s.counts.pips += 1
      // Buying.
      since += step
      const sale = purchases(s)
      const affordable = sale.filter((p) => p.price <= s.run.pearls)
      if (affordable.length === 0) {
        dry += step
        longestDry = Math.max(longestDry, dry)
      } else dry = 0
      if (affordable.length === sale.length) allOk++
      const top = since >= hand && affordable.length > 0 && thinks ? best(s) : null
      const canTop = top !== null && top.price <= s.run.pearls
      if (since >= hand && affordable.length > 0) {
        let pick: BuyId | null = null
        if (!thinks) {
          const least = Math.min(...affordable.map((p) => p.price))
          const fancy = kind === "careless" ? affordable.filter((p) => p.price <= least) : affordable
          pick = (fancy[Math.floor(roll() * fancy.length)] as { id: BuyId }).id
        } else if (canTop) pick = top.id
        else {
          // Saving for it; something cheap that pays itself back soon does no harm.
          const other = advise(s).find((a) => a.price <= s.run.pearls && a.gain > 0 && a.price <= 0.2 * s.run.pearls)
          if (other) pick = other.id
        }
        if (pick && buy(s, pick)) {
          bought++
          since = 0
          thinks = roll() < CARE[kind]
        }
      }
      if (roomCount(s) > 0 && i % 40 === 0) (options.nests ?? ((x) => fillNests(x, kind)))(s)
      if (moveReady(s)) {
        const choices = moveChoices(s)
        const pick = kind === "careless" ? choices[0] : (choices.find((c) => c.id === "soap") ?? choices.find((c) => c.id === "paws") ?? choices[0])
        look()
        if (move(s, pick?.id ?? "")) {
          mark(`move ${s.mountain}`, n)
          minutesOn.push({ mountain: s.mountain - 1, minutes: sinceMove })
          sinceMove = 0
          if (minutesOn.length === options.moves) return { kind, sessions: reports, firsts, minutesOn, state: s }
        }
      }
      if (s.run.gl[0] as number) mark("geysers", n)
      if ((s.run.lv[4] as number) > 0) mark("shine bench", n)
      if ((s.run.lv[2] as number) > 0) mark("rinse falls", n)
      if (i % 8 === 0) look()
      playMinute += step / 60
      sinceMove += step / 60
    }
    for (const x of haves(s)) saw(x)
    clock += minutes * 60 * 1000
    reports.push({
      session: n,
      longestDry,
      allShare: allOk / steps,
      bought,
      mountain: s.mountain,
      scales: s.scales,
      income: rates(s).average,
      pearls: s.run.pearls,
      stations: s.run.lv.map((lv, i) => (lv > 0 ? `${lv}/${s.run.ot[i]}` : "-")).join(" "),
      geysers: s.run.gl.map((lv) => (lv > 0 ? String(lv) : "-")).join(" "),
      book: metSpecies(s).length,
      goalsDone,
      awaySeconds,
      news,
    })
  }
  return { kind, sessions: reports, firsts, minutesOn, state: s }
}

/** Friends into the nests: the careful child the ones that help most, the others whoever comes first. */
export function fillNests(s: State, kind: Kind): void {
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
