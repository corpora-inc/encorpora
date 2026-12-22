// A hundred sessions, simulated: there is something new at every stage, the
// first sessions are generous, and the far end is still not emptied. Wins come
// from the measured ladder (src/core/measured.json); what each game was like
// comes from real games played out here.

import assert from "node:assert/strict"
import { test } from "node:test"

import type { Arcade } from "../../../kit/src/index.ts"
import { ANIMALS } from "./core/animals.ts"
import { Position } from "./core/board.ts"
import { type Facts, factsOf, JARS } from "./core/jars.ts"
import measured from "./core/measured.json" with { type: "json" }
import { CHILDREN, type ChildId, playOut } from "./core/players.ts"
import { PACK } from "./core/puzzles.ts"
import { Rng } from "./core/rng.ts"
import { rulesFor, TWISTS, type TwistId } from "./core/twists.ts"
import { ALL_BLOSSOMS, ALL_RIBBONS, blossoms, dayBefore, goldLids, jarsFilled, nextAnimal, nextPuzzle, puzzlesSolved, ribbons, runOpen, twistOpen, WON, WON_ALONE, WON_SECOND } from "./save.ts"
import { ITEMS } from "./wardrobe.ts"
import { Seam } from "./game/seam.ts"

/** An Arcade with nothing: no points, no problems, no saves. All of it must come from play. */
const bare = (): Arcade => ({
  game: "plumrow",
  settings: { sound: false, reducedMotion: false, scheme: "light", locale: "en-US", safeArea: { top: 0, right: 0, bottom: 0, left: 0 }, stress: false, hostClock: true },
  avatar: null,
  clock: { remaining: 600, rate: 1, grace: false },
  paused: false,
  over: false,
  on: () => () => {},
  round: { begin: () => {}, end: () => {} },
  problems: { available: false, remaining: null, ask: async () => ({ outcome: "unavailable", secondsAdded: 0 }) },
  wallet: { balance: null, price: () => null, owned: [], ownedKnown: false, spend: async () => ({ ok: false, code: "unavailable" }), award: async () => ({ ok: false, code: "unavailable" }) },
  saves: { available: false, load: async () => ({ ok: true, save: null }), store: async () => ({ ok: false, code: "unavailable" }) },
  report: () => {},
  rooms: { scopes: [], join: async () => null },
  end: () => {},
  loop: () => () => {},
  audio: () => null,
})

/** Real games won, by twist: what they were like. */
function wins(twist: TwistId, count: number): Facts[] {
  const out: Facts[] = []
  for (let g = 0; out.length < count; g++) {
    const p = new Position(rulesFor(twist, g))
    const side = (g % 2) as 0 | 1
    const foe = ANIMALS[1 + (g % 3)] as (typeof ANIMALS)[number]
    const me = CHILDREN.middle
    const r = side === 0 ? playOut(p, me, foe, g) : playOut(p, foe, me, g)
    if (r === side) out.push(factsOf(p, side, { who: foe.id, twist, helped: g % 3 !== 0, winsOver: 1 }))
  }
  return out
}
const POOL = Object.fromEntries(TWISTS.map((t) => [t.id, wins(t.id, 40)])) as Record<TwistId, Facts[]>

type Stage = { looks: number; jars: number; blossoms: number; puzzles: number; run: number; ribbons: number; lids: number; beaten: number }

/** Sessions of five or six things: a game or two with the next animal, a twist, puzzles, the day's, a run. */
function career(child: ChildId, sessions: number, seed: number): { at: Map<number, Stage>; news: number[] } {
  const rng = new Rng(seed)
  const seam = new Seam(bare(), { wait: () => Promise.resolve() })
  const { save } = seam
  const rate = measured.children[child] as number[]
  const at = new Map<number, Stage>()
  const news: number[] = []
  let day = "2030-06-01"
  const days: string[] = []
  for (let i = 0; i < sessions; i++) {
    days.unshift(day)
    day = dayBefore(day)
  }
  // Nobody stays exactly as they were: a win a little likelier with each session.
  const chance = (i: number, s: number) => Math.min(0.97, (rate[i] as number) / 100 + (Math.min(3, save.animals[(ANIMALS[i] as { id: "nodkin" }).id].r) * (i < 4 ? 0.08 : 0)) + s * 0.004)
  for (let s = 1; s <= sessions; s++) {
    let fresh = 0
    const count = (n: { blossoms: number; jars: readonly number[]; looks: readonly unknown[]; twist: unknown; runOpened: boolean; met: unknown; best: boolean; ribbon: unknown; gold: readonly number[] }) => {
      if (n.ribbon || n.gold.length || n.blossoms || n.jars.length || n.looks.length || n.twist || n.runOpened || n.met || n.best) fresh += 1
    }
    const game = (i: number, twist: TwistId, mode: "game" | "run"): boolean => {
      const animal = ANIMALS[i] as (typeof ANIMALS)[number]
      const won = rng.next() < chance(i, s)
      const like = rng.pick(POOL[twist])
      const facts: Facts = won ? { ...like, who: animal.id, winsOver: save.animals[animal.id].w + 1 } : { ...like, who: animal.id, won: false, shared: rng.next() < 0.04 }
      count(seam.finishGame(facts, mode))
      return won
    }
    const next = ANIMALS.findIndex((a) => a.id === nextAnimal(save))
    game(next, "classic", "game")
    if (rng.next() < 0.6) game(next, "classic", "game")
    // An old friend, for the blossoms it still has.
    const old = ANIMALS.findIndex((a, i) => i < next && (save.animals[a.id].b & (WON_SECOND | WON_ALONE)) !== (WON_SECOND | WON_ALONE))
    if (old >= 0) game(old, "classic", "game")
    const open = TWISTS.filter((t) => t.id !== "classic" && twistOpen(save, t.id))
    if (open.length > 0) {
      // One of the animals met, in a twist, where a ribbon is still to be had if there is one.
      const pairs = open.flatMap((t) => ANIMALS.slice(0, next + 1).flatMap((_, i) => (save.twists[t.id] & (1 << i) ? [] : [[i, t.id] as const])))
      const [i, twist] = pairs.length > 0 && rng.next() < 0.7 ? rng.pick(pairs) : [rng.int(next + 1), rng.pick(open).id]
      game(i, twist, "game")
    }
    const index = nextPuzzle(save)
    if (rng.next() < 0.75) count(seam.finishPuzzle(index, "win", 1))
    if (s > 1 && rng.next() < 0.7) count(seam.finishDaily(days[s - 1] as string, 1))
    if (runOpen(save) && s % 3 === 0) {
      seam.startRun(s)
      while (game(Math.min(8, save.run.at), "classic", "run") && save.run.at < 60) {
        // On to the next.
      }
      seam.endRun()
    }
    news.push(fresh)
    at.set(s, {
      looks: ITEMS.filter((i) => seam.has(i)).length,
      jars: jarsFilled(save),
      blossoms: blossoms(save),
      puzzles: puzzlesSolved(save),
      run: save.run.best,
      ribbons: ribbons(save),
      lids: goldLids(save),
      beaten: ANIMALS.filter((a) => save.animals[a.id].b & WON).length,
    })
  }
  return { at, news }
}

test("the first sessions bring new things, for every kind of child", () => {
  for (const child of ["careless", "middle", "careful"] as const) {
    for (let seed = 1; seed <= 5; seed++) {
      const { news } = career(child, 5, seed)
      assert.ok((news[0] as number) >= 1, `${child} ${seed}: the first session`)
      // Puzzles solved are not counted here. A careless child is still with the first animals.
      assert.ok(news.reduce((a, b) => a + b, 0) >= (child === "careless" ? 4 : 7), `${child} ${seed}: ${news}`)
    }
  }
})

test("a middle child still finds new things past session fifty, and the hundredth is not the end", () => {
  const stages = [1, 5, 10, 20, 50, 100]
  const runs = [1, 2, 3, 4, 5].map((seed) => career("middle", 100, seed))
  const mean = (s: number, key: keyof Stage) => runs.reduce((n, r) => n + (r.at.get(s) as Stage)[key], 0) / runs.length
  for (const s of stages) console.log(`session ${String(s).padStart(3)}: ${(["beaten", "blossoms", "jars", "looks", "ribbons", "lids", "puzzles", "run"] as const).map((k) => `${k} ${mean(s, k).toFixed(1)}`).join(", ")}`)
  for (const key of ["blossoms", "jars", "looks", "puzzles"] as const) for (let i = 1; i < stages.length; i++) assert.ok(mean(stages[i] as number, key) >= mean(stages[i - 1] as number, key))
  assert.ok(mean(100, "looks") > mean(20, "looks"), "looks are still being earned late")
  assert.ok(mean(100, "ribbons") > mean(50, "ribbons"), "and ribbons")
  for (const r of runs) {
    const end = r.at.get(100) as Stage
    assert.ok(end.blossoms < ALL_BLOSSOMS || end.ribbons < ALL_RIBBONS || end.jars < JARS.length || end.puzzles < PACK.length || end.looks < ITEMS.length, "something is still to be had")
    assert.ok(r.news.slice(50).filter((n) => n > 0).length >= 12, `new things in ${r.news.slice(50).filter((n) => n > 0).length} of the last fifty sessions`)
  }
})

test("the ladder: each animal beats the one below, the first loses often to a careless child, the last hardly ever loses", () => {
  assert.ok(measured.games >= 200)
  assert.deepEqual(measured.steps.map((s) => s.up), ANIMALS.slice(1).map((a) => a.id), "measured since the last change to who there is")
  for (const s of measured.steps) assert.ok(s.win >= s.loss * 1.5 && s.win > 50, `${s.up} over ${s.down}: ${s.win} to ${s.loss}`)
  const { careless, middle, careful } = measured.children
  assert.ok((careless[0] as number) >= 65)
  assert.ok((careful[8] as number) <= 10)
  for (const list of [careless, middle, careful]) for (let i = 1; i < list.length; i++) assert.ok((list[i] as number) <= (list[i - 1] as number) + 6, `${list}`)
})

test("and it still plays so: a short ladder now", () => {
  for (const [up, down] of [[2, 0], [4, 2], [5, 3], [6, 4]] as const) {
    let won = 0
    for (let g = 0; g < 40; g++) {
      const p = new Position(rulesFor("classic", g))
      const a = ANIMALS[up] as (typeof ANIMALS)[number]
      const b = ANIMALS[down] as (typeof ANIMALS)[number]
      const first = g % 2 === 0
      const r = first ? playOut(p, a, b, g) : playOut(p, b, a, g)
      if (r !== 2 && (r === 0) === first) won += 1
    }
    assert.ok(won >= 22, `${ANIMALS[up]?.name} beat ${ANIMALS[down]?.name} ${won} of 40`)
  }
})
