// A child's hundred sessions, simulated: what they play, what it brings, and
// at which session. `npm run career` prints the nine-year-old's;
// career.test.ts holds all three to the bar. The game never loads it.

import { type Career, simulateVisits } from "../../../../parts/career/index.ts"
import { findItem, ITEMS, type Item, itemKey, has } from "../catalog.ts"
import { Seam, type WinResult } from "../game/seam.ts"
import { called, emptySave, kindFor, leadOn, plantedFor, readSave, recordWin, type SaveData, stepUp } from "../save.ts"
import { type Kind, KINDS, kindKey } from "./bank.ts"
import { dailyKinds } from "./daily.ts"
import { PLANTS, stageOf } from "./plants.ts"
import { Play } from "./play.ts"
import { toPlant } from "./planting.ts"
import { CARD_SECONDS, playOn, type Solver } from "./players.ts"
import { Rng } from "./rng.ts"
import { deal } from "./scramble.ts"
import type { Size } from "./shape.ts"

export type Child = { readonly name: string; readonly sizes: readonly Size[]; /** Puzzles in a session. */ readonly rate: Readonly<Record<Size, number>>; readonly top: number; readonly daily: number; readonly solo: number }

/** Three children: six years old and in no hurry, nine and curious, thirteen and hard to please. */
export const CHILDREN: readonly Child[] = [
  { name: "six", sizes: [4, 4, 4, 6], rate: { 4: 3, 6: 1, 9: 1 }, top: 2, daily: 0.4, solo: 0.6 },
  { name: "nine", sizes: [4, 6, 6, 9], rate: { 4: 3, 6: 2, 9: 1 }, top: 3, daily: 0.5, solo: 0.75 },
  { name: "thirteen", sizes: [6, 9, 9, 9], rate: { 4: 4, 6: 2, 9: 1 }, top: 5, daily: 0.6, solo: 0.9 },
]

export type Session = { readonly n: number; readonly seeds: number; /** Everything new, by name: a thing, a visitor, a bed's next stage. */ readonly news: readonly string[]; readonly items: readonly string[]; readonly sprouts: number; readonly blooms: number; readonly grand: number; readonly golden: number }

export function career(child: Child, sessions: number, seed = 1): { readonly log: Session[]; readonly save: SaveData } {
  const rng = new Rng(seed)
  const save = emptySave(seed)
  const none = new Set<string>()
  const have = () => new Set(ITEMS.filter((i) => has(save, i, none)).map(itemKey))
  const count = (s: number) => PLANTS.filter((p) => stageOf(save.wins[p.key] ?? 0) >= s).length
  const log: Session[] = []
  const stages = () => PLANTS.map((p) => stageOf(save.wins[p.key] ?? 0))
  const STAGE = ["", "sprouts", "blooms", "is grand", "turns golden"]
  for (let n = 1; n <= sessions; n++) {
    const before = have()
    const grew = stages()
    called(save, `day ${n}`)
    const was = [count(1), count(2), count(3), count(4)]
    const size = n < 3 ? (child.sizes[0] as Size) : rng.pick(child.sizes)
    for (let i = 0; i < child.rate[size]; i++) {
      // Often the same again; sometimes a pattern or a bed not tried yet.
      let kind = kindFor(save, size, (p) => has(save, ITEMS.find((x) => x.shelf === "pattern" && x.id === p) as (typeof ITEMS)[number], none))
      if (rng.next() < 0.45) {
        const open = KINDS.filter((k) => k.size === size && k.tier <= child.top && has(save, ITEMS.find((x) => x.shelf === "pattern" && x.id === k.pattern) as (typeof ITEMS)[number], none))
        kind = rng.pick(open)
      }
      const up = stepUp(save, kind)
      if (up && up.size === size && up.tier <= child.top) kind = up
      save.prefs.tier[size] = kind.tier
      save.prefs.pattern[size] = kind.pattern
      recordWin(save, kind, rng.next() < child.solo, "")
    }
    if (rng.next() < child.daily) {
      const date = new Date(Date.UTC(2027, 0, 1) + n * 86_400_000).toISOString().slice(0, 10)
      const today = dailyKinds(date).filter((k) => k.size === size || k.size === 4)
      recordWin(save, rng.pick(today), rng.next() < child.solo, date)
    }
    const now = have()
    const news = [...[...now].filter((k) => !before.has(k)).map((k) => k.replace(":", " ")), ...stages().flatMap((s, i) => (s > (grew[i] as number) ? [`${PLANTS[i]?.name} ${STAGE[s]}`] : []))]
    log.push({ n, seeds: save.seeds, news, items: [...now].filter((k) => !before.has(k)), sprouts: count(1) - (was[0] as number), blooms: count(2) - (was[1] as number), grand: count(3) - (was[2] as number), golden: count(4) - (was[3] as number) })
  }
  return { log, save }
}


/** A child who only ever taps Play and Next, `rate` puzzles a sitting, for so many sittings, the save put away and read back between them. */
export function nextOnly(sessions: number, rate: number, seed: number, solo: number): { readonly news: string[][]; readonly kinds: ReadonlySet<string> } {
  const rng = new Rng(seed)
  const none = new Set<string>()
  let save = emptySave(seed)
  const news: string[][] = []
  const kinds = new Set<string>()
  const open = (p: Kind["pattern"]) => has(save, ITEMS.find((i) => i.shelf === "pattern" && i.id === p) as (typeof ITEMS)[number], none)
  const all = () => [...ITEMS.filter((i) => has(save, i, none)).map(itemKey), ...PLANTS.flatMap((p) => Array.from({ length: stageOf(save.wins[p.key] ?? 0) }, (_, s) => `${p.key} ${s + 1}`)), ...kinds]
  for (let n = 1; n <= sessions; n++) {
    save = readSave(JSON.parse(JSON.stringify(save)))
    const before = new Set(all())
    called(save, `2027-${String(1 + Math.floor((n - 1) / 28)).padStart(2, "0")}-${String(1 + ((n - 1) % 28)).padStart(2, "0")}`)
    for (let i = 0; i < rate; i++) {
      const kind = kindFor(save, save.prefs.size, open)
      kinds.add(kindKey(kind))
      recordWin(save, kind, rng.next() < solo, "")
      const next = leadOn(save, kind, open)
      if (next) {
        save.prefs.size = next.size
        save.prefs.tier[next.size] = next.tier
        save.prefs.pattern[next.size] = next.pattern
      }
    }
    news.push(all().filter((x) => !before.has(x)))
  }
  return { news, kinds }
}

/** Seconds of play in a visit. */
export const SITTING = 600

/**
 * A child who only ever taps Play and Next, and really plays: every square is
 * looked for, the clock runs, a puzzle not finished in a visit waits for the
 * next, and each visit opens the game again from the save the last one stored.
 * `met`: the kinds played, and at which puzzle and visit each came first.
 */
export async function playAlone(child: Solver, sessions: number, seed: number, finished: (session: number, r: WinResult, before: number) => void = () => {}): Promise<{ readonly career: Career; readonly met: ReadonlyMap<string, { readonly session: number; readonly puzzle: number; readonly minutes: number }> }> {
  const rng = new Rng(seed)
  const met = new Map<string, { session: number; puzzle: number; minutes: number }>()
  let puzzle = 0
  let all = 0
  let day = 1
  const date = () => new Date(Date.UTC(2027, 0, day)).toISOString().slice(0, 10)
  const names = (seam: Seam, shelf: Item["shelf"]) => ITEMS.filter((i) => i.shelf === shelf && i.earn !== null && seam.has(findItem(i.shelf, i.id) as Item)).map((i) => i.name)
  const career = await simulateVisits({
    sessions,
    open: (arcade) => new Seam(arcade, { salt: seed, wait: () => Promise.resolve(), today: date }),
    play: (seam, n) => {
      day = n
      let left = SITTING
      while (left > 0) {
        const { save } = seam
        const size = save.prefs.size
        const slot = String(size) as "4" | "6" | "9"
        const kept = save.open[slot]
        const kind = kept?.kind ?? kindFor(save, size, (p) => seam.patternOpen(p))
        const turn = kept?.turn ?? seam.turn(size)
        const d = deal(kind, turn, save.salt)
        const p = new Play(d.shape, d.givens, d.solution)
        if (!kept || !p.restore(kept.game)) {
          p.plant(toPlant(d, plantedFor(save, p.left)))
          puzzle++
        }
        if (!met.has(kindKey(kind))) met.set(kindKey(kind), { session: n, puzzle, minutes: all / 60 })
        const found = p.filled
        seam.beginRound()
        const r = playOn(child, kind, p, rng, left)
        left -= r.seconds + (r.won ? CARD_SECONDS : 0)
        all += r.seconds + (r.won ? CARD_SECONDS : 0)
        if (!r.won) {
          seam.keep(slot, { kind, turn, salt: save.salt, date: "" }, p)
          seam.endRound(Math.max(0, p.filled - found))
          break
        }
        const before = save.wins[kindKey(kind)] ?? 0
        finished(n, seam.win(slot, kind, "", p, Math.max(1, p.filled - found)), before)
        const next = leadOn(save, kind, (x) => seam.patternOpen(x))
        if (!next) continue
        save.prefs.size = next.size
        save.prefs.pattern[next.size] = next.pattern
        save.prefs.tier[next.size] = next.tier
      }
      void seam.store()
    },
    had: (seam) => ({
      bird: names(seam, "bird"),
      garden: names(seam, "garden"),
      pictures: names(seam, "pics"),
      pattern: names(seam, "pattern"),
      visitor: names(seam, "visitor"),
      bed: PLANTS.flatMap((p) => ["sprouts", "blooms", "is grand", "turns golden"].slice(0, stageOf(seam.save.wins[p.key] ?? 0)).map((s) => `${p.name} ${s}`)),
    }),
  })
  return { career, met }
}
