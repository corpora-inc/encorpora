// Simulated children, for the README's table and players.test.ts. Each looks
// for the easiest step there is, as a person does; sees it or does not; now
// and then puts a wrong number that looks right; and, after looking for a
// while in vain, asks the bird. The game never loads this.

import type { Play as ChildPlay } from "../../../../parts/children/index.ts"
import { paid } from "../save.ts"
import { entries, type Kind } from "./bank.ts"
import { Play } from "./play.ts"
import { Hinting } from "./hinting.ts"
import { toPlant } from "./planting.ts"
import { Rng } from "./rng.ts"
import { bitCount, digitsOf } from "./shape.ts"
import { deal } from "./scramble.ts"
import { nextStep, TIER } from "./teach.ts"

export type Solver = {
  readonly name: string
  /** How likely one look finds a step of each strength, Seed to Briar. */
  readonly sees: readonly [number, number, number, number, number]
  /** Seconds a look takes, by the board's size. */
  readonly look: Readonly<Record<number, number>>
  /** How often a number goes in wrong. */
  readonly slip: number
  /** Looks in vain before the bird is asked. */
  readonly patience: number
}

/** Three levels of care: just beginning, getting the hang of it, and an old hand. */
export const SOLVERS: readonly Solver[] = [
  { name: "five, just beginning", sees: [0.6, 0.12, 0, 0, 0], look: { 4: 7, 6: 11, 9: 18 }, slip: 0.12, patience: 5 },
  { name: "eight, getting the hang of it", sees: [0.8, 0.45, 0.12, 0, 0], look: { 4: 4, 6: 6, 9: 10 }, slip: 0.05, patience: 8 },
  { name: "twelve, an old hand", sees: [0.95, 0.75, 0.45, 0.16, 0.05], look: { 4: 2, 6: 3, 9: 5 }, slip: 0.02, patience: 12 },
]

/** Two who need a great deal of help: they see half, and a third, of what the youngest sees, and ask the bird at once. */
export const LEANING: readonly Solver[] = [
  { name: "sees half as much, asks after three looks", sees: [0.3, 0.06, 0, 0, 0], look: { 4: 7, 6: 11, 9: 18 }, slip: 0.12, patience: 3 },
  { name: "sees a third as much, asks after two", sees: [0.2, 0.04, 0, 0, 0], look: { 4: 7, 6: 11, 9: 18 }, slip: 0.12, patience: 2 },
]

export type Played = { readonly won: boolean; readonly hints: number; readonly seconds: number; readonly slips: number; readonly play: Play }

/** One puzzle, played to its end (or for an hour of looking, which no test allows to happen). */
export function playOut(child: Solver, kind: Kind, turn: number, seed: number, planted = 0, notes = false): Played {
  const d = deal(kind, turn, seed)
  const p = new Play(d.shape, d.givens, d.solution)
  p.plant(toPlant(d, planted))
  if (notes) p.fillNotes()
  return playOn(child, kind, p, new Rng(seed), 3600 * 3, notes)
}

/** A board as it stands, played on for so many seconds or until it is won. */
export function playOn(child: Solver, kind: Kind, p: Play, rng: Rng, most: number, notes = false): Played {
  const look = child.look[kind.size] as number
  const before = p.seconds
  let seconds = 0
  let vain = 0
  let slips = 0
  /** Steps the bird gave. Being shown a slip is counted by the game as help too, but teaches no step. */
  let hints = 0
  while (!p.won && seconds < most) {
    seconds += look
    p.seconds = before + seconds
    // Twins are plain to see: they are marked.
    const twins = p.clashes().flatMap((yes, c) => (yes && !p.isGiven(c) && p.val[c] !== 0 ? [c] : []))
    if (twins.length > 0 && rng.next() < 0.6) {
      const wrong = twins.find((c) => p.val[c] !== p.solution[c]) ?? (twins[0] as number)
      p.erase(rng.next() < 0.7 ? wrong : rng.pick(twins), notes)
      // What was worked out beside a wrong number is worked out again.
      p.removed.fill(0)
      continue
    }
    const step = nextStep(p.shape, p.val, p.removed)
    if (step && rng.next() < (child.sees[TIER[step.tech] - 1] as number)) {
      vain = 0
      if (step.put) {
        const { cell } = step.put
        let digit = step.put.digit
        if (rng.next() < child.slip) {
          const other = Array.from({ length: kind.size }, (_, i) => i + 1).filter((n) => n !== digit && !(p.shape.peers[cell] as readonly number[]).some((q) => p.val[q] === n))
          if (other.length > 0) {
            digit = rng.pick(other)
            slips++
          }
        }
        p.put(cell, digit, notes)
      }
      for (const o of step.out) p.removed[o.cell] = (p.removed[o.cell] as number) | o.bits
      continue
    }
    if (++vain < child.patience && step) continue
    vain = 0
    const hint = p.hint()
    if (!hint) break
    seconds += 12
    p.seconds = before + seconds
    if (hint.clear < 0) hints++
    if (hint.step?.put) {
      // Shown, and then put in by the child.
      p.reveal(hint)
      p.put(hint.step.put.cell, hint.step.put.digit, notes)
    } else p.follow(hint)
    if (hint.clear >= 0) p.removed.fill(0)
  }
  return { won: p.won, hints, seconds, slips, play: p }
}

/** Three taps a second, and the finale and the card after each puzzle. */
export const TAPS_A_SECOND = 3
export const CARD_SECONDS = 6

export const TRICKS = [
  // Only the bulb.
  "taps the bulb",
  // Puts in whatever the bird has just shown.
  "takes every hint",
  // One tap for the place, and then every key, or every square, until nothing is marked.
  "looks, and tries the lit place",
  // Every key on each square, and keeps the only one that is not marked; the bulb's place when none is.
  "tries every key on every square",
  // The same with no bulb at all: when no square has just one, it keeps the first that is not marked, and rubs out when stuck.
  "tries keys and never asks",
  // The first key that is not marked, square after square; the bulb sorts it out at the end.
  "keeps the first key that is not marked",
  // The switch that fills notes in: puts in the lone ones.
  "takes the lone notes",
  // One number in every empty square, the bird sorts them, and on to the next number.
  "sweeps, and the bird sorts",
  "sweeps, and rubs out what it marks",
  // "Point out slips" is on: any key on a square, until too many were wrong, and hints for the rest.
  "guesses a few, and takes hints for the rest",
] as const
export type Trick = (typeof TRICKS)[number]

/** Players who do not think, and how many taps it takes them. */
export function mindless(how: Trick, kind: Kind, turn: number, seed: number): { readonly play: Play; readonly taps: number } {
  const d = deal(kind, turn, seed)
  const p = new Play(d.shape, d.givens, d.solution)
  const rng = new Rng(seed)
  const bulb = new Hinting()
  const auto = how === "takes the lone notes"
  let taps = 0
  const enter = (c: number, n: number, notes = false) => {
    p.seconds = taps / TAPS_A_SECOND
    p.put(c, n, notes)
  }
  const holes = () => p.val.flatMap((v, c) => (v ? [] : [c]))
  const marked = (c: number) => p.val[c] !== 0 && (p.shape.peers[c] as readonly number[]).some((q) => p.val[q] === p.val[c])
  if (auto) {
    p.fillNotes()
    taps += 2
  }
  if (how.startsWith("sweeps")) {
    for (let n = 1; n <= kind.size && !p.won; n++) {
      taps++
      for (const c of holes()) {
        enter(c, n)
        taps++
      }
      const hint = p.won ? null : p.hint()
      if (!hint) continue
      p.reveal(hint)
      taps += 2
      if (how === "sweeps, and the bird sorts") {
        p.follow(hint)
        taps++
      } else
        for (const c of hint.why.targets) {
          p.erase(c)
          taps += 2
        }
    }
  }
  /** Every key on a square: those that were not marked. */
  const probe = (c: number): number[] => {
    const free: number[] = []
    taps++
    for (let n = 1; n <= kind.size; n++) {
      enter(c, n)
      taps++
      if (!marked(c)) free.push(n)
    }
    p.erase(c)
    taps++
    return free
  }
  const lit = () => {
    // One tap: where. Then keys on the one square, or the one number on each square, and whatever is not marked stays.
    const told = bulb.tap(p)
    taps++
    if (!told) return
    const put = told.hint.step?.put
    if (told.stage === "look" && put) {
      const wide = told.hint.tech === "box" || told.hint.tech === "line"
      if (wide) {
        taps++
        for (const c of told.hint.look.cells) {
          if (p.val[c]) continue
          enter(c, put.digit)
          taps++
          if (!marked(c) && c === put.cell) break
          p.erase(c)
          taps++
        }
      } else {
        taps++
        for (let n = 1; n <= kind.size; n++) {
          enter(put.cell, n)
          taps++
          if (!marked(put.cell) && (n === put.digit || told.hint.tech !== "last")) break
        }
      }
      bulb.drop()
      return
    }
    while (bulb.now) {
      const t = bulb.tap(p)
      taps++
      if (t?.stage === "why" && t.hint.step?.put) {
        enter(t.hint.step.put.cell, t.hint.step.put.digit)
        taps++
        bulb.drop()
      }
    }
  }
  if (how === "guesses a few, and takes hints for the rest") {
    let wrong = 0
    for (const c of holes()) {
      if (wrong > p.open * 0.3) break
      const n = 1 + rng.int(kind.size)
      taps += 2
      enter(c, n)
      if (n === p.solution[c]) continue
      p.told(c)
      p.erase(c)
      taps += 2
      wrong++
    }
  }
  for (let i = 0; i < 2000 && !p.won; i++) {
    if (how === "taps the bulb" || how === "takes every hint" || how.startsWith("sweeps") || how.startsWith("guesses")) {
      const told = bulb.tap(p)
      taps++
      if (how === "taps the bulb" || told?.stage !== "why" || !told.hint.step?.put) continue
      enter(told.hint.step.put.cell, told.hint.step.put.digit)
      bulb.drop()
      taps++
      continue
    }
    if (how === "looks, and tries the lit place") {
      lit()
      continue
    }
    if (auto) {
      const lone = holes().find((c) => bitCount(p.note[c] as number) === 1)
      if (lone === undefined) lit()
      else {
        enter(lone, digitsOf(p.note[lone] as number)[0] as number, true)
        taps += 2
      }
      continue
    }
    if (how === "keeps the first key that is not marked") {
      for (const c of holes()) {
        taps++
        for (let n = 1; n <= kind.size; n++) {
          enter(c, n)
          taps++
          if (!marked(c)) break
        }
        if (marked(c)) p.erase(c)
      }
      if (!p.won) lit()
      if (i > 40) break
      continue
    }
    let moved = false
    for (const c of holes()) {
      const free = probe(c)
      if (free.length !== 1) continue
      enter(c, free[0] as number)
      taps++
      moved = true
    }
    if (moved || p.won) continue
    if (how === "tries every key on every square") {
      lit()
      continue
    }
    const open = holes()
    if (open.length === 0 || i % 7 === 6) {
      // Stuck: rubs a third of it out and begins again there.
      for (const [c, v] of p.val.entries()) if (v && !p.isGiven(c) && rng.int(3) === 0) {
        p.erase(c)
        taps += 2
      }
      if (i > 60) break
      continue
    }
    const c = rng.pick(open)
    const free = probe(c)
    if (free.length > 0) {
      enter(c, rng.pick(free))
      taps++
    }
  }
  p.seconds = taps / TAPS_A_SECOND
  return { play: p, taps }
}

export type Rate = { readonly won: number; readonly alone: number; readonly hints: number; readonly minutes: number; readonly sitting: number }

/** Many puzzles of a kind: how many are won, how many with no help, how much help, how long, and how many within ten minutes. */
export function rate(child: Solver, kind: Kind, games: number, planted: (open: number) => number = () => 0): Rate {
  let won = 0
  let alone = 0
  let hints = 0
  let seconds = 0
  let sitting = 0
  for (let i = 0; i < games; i++) {
    const d = deal(kind, i % entries(kind).length, 1000 + i)
    const r = playOut(child, kind, i % entries(kind).length, 1000 + i, planted(d.givens.filter((v) => !v).length))
    won += r.won ? 1 : 0
    alone += r.won && r.hints === 0 ? 1 : 0
    hints += r.hints
    seconds += r.seconds
    sitting += r.won && r.seconds <= 600 ? 1 : 0
  }
  return { won: won / games, alone: alone / games, hints: hints / games, minutes: seconds / games / 60, sitting: sitting / games }
}

/** What a hand can do on a board: a number in a square, or, once it is full and wrong, the bulb to sort it. */
export type Move = `${number}:${number}` | "sort"

/** A puzzle as the arcade's shared children play it. A win is one that counts; the reward is its seeds. */
export function asChild(kind: Kind, seed: number): ChildPlay<Move> {
  const d = deal(kind, seed, 900 + seed)
  const p = new Play(d.shape, d.givens, d.solution)
  const bulb = new Hinting()
  const sort = () => {
    const hint = p.hint()
    if (hint && hint.clear >= 0) p.follow(hint)
    p.removed.fill(0)
  }
  return {
    moves: () => (p.won ? [] : p.left === 0 ? ["sort"] : p.val.flatMap((v, c) => (v ? [] : Array.from({ length: kind.size }, (_, i): Move => `${c}:${i + 1}`)))),
    play: (m) => {
      bulb.drop()
      if (m === "sort") sort()
      else {
        const [cell, digit] = m.split(":").map(Number) as [number, number]
        p.put(cell, digit)
      }
    },
    outcome: () => ({ wins: p.won && p.worked ? 1 : 0, progress: p.own, rewards: p.won ? paid(kind, p, false) : 0 }),
    // The easiest step to be seen. Where a wrong number has left none, it looks for a place where some number still goes.
    think: (rng) => {
      if (p.left === 0) return "sort"
      for (let step = nextStep(p.shape, p.val, p.removed); step; step = nextStep(p.shape, p.val, p.removed)) {
        if (step.put) return `${step.put.cell}:${step.put.digit}`
        for (const o of step.out) p.removed[o.cell] = (p.removed[o.cell] as number) | o.bits
      }
      p.removed.fill(0)
      const cell = rng.pick(p.val.flatMap((v, c) => (v ? [] : [c])))
      return `${cell}:${1 + rng.int(kind.size)}`
    },
    hint: () => {
      if (p.left === 0) return "sort"
      for (let i = 0; i < 60; i++) {
        const told = bulb.tap(p)
        if (told?.stage !== "why" || !told.hint.step?.put) continue
        const { cell, digit } = told.hint.step.put
        return `${cell}:${digit}`
      }
      return null
    },
  }
}
