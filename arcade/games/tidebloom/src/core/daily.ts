// Today's pool: one puzzle a day, the same for everyone on that date, made
// on the device from the date alone (no network). Its shape and what sleeps
// in it come from the date's seed; what it asks changes with the day of the
// week. Like a level it is never lost (the tide comes in when nothing fits);
// its shells go by moves against lines set from a par.
//
// The par is the careful player's moves (`carefulMove`, one placement ahead,
// the hint's choice): a careful child can match it. A draw the careful player
// cannot win is thrown back and the next seed tried, so every daily pool is
// won at least once before anyone sees it. Of the first three it wins, the
// quickest is today's, so a daily stays a calm few minutes. The work is split
// into steps so it can run between frames.

import { Board, BUD, SLEEPER } from "./board.ts"
import { DAILY_GLOW, GLOW } from "./creatures.ts"
import { Game, type Goal, type Setup, wildSpecies } from "./game.ts"
import { shellsByLines } from "./levels.ts"
import { carefulMove } from "./players.ts"
import { hashSeed, Rng } from "./rng.ts"
import { CRUST, POOLS } from "./shapes.ts"

const SHAPES: readonly (readonly string[])[] = [
  ["........", "........", "........", "........", "........", "........", "........", "........"],
  ["#......#", "........", "........", "........", "........", "........", "........", "#......#"],
  ["##....##", "#......#", "........", "........", "........", "........", "#......#", "##....##"],
  ["........", "........", "........", "...##...", "...##...", "........", "........", "........"],
  ["...#....", "........", "........", "........", "........", "........", "........", "....#..."],
  ["#......#", "........", "........", "...##...", "...##...", "........", "........", "#......#"],
]

/** What the day asks: friends always, and one more thing by the day of the week. */
const WEEK: readonly (readonly ("bloom" | "crust" | "kelp")[])[] = [["bloom"], [], ["bloom"], ["crust"], ["kelp"], ["crust", "bloom"], ["bloom", "crust", "kelp"]]

export type Daily = { readonly date: string; readonly seed: number; readonly setup: () => Setup; readonly par: number }

function dayOfWeek(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number]
  return new Date(y, m - 1, d).getDay()
}

/** The pool for a date and a seed (before it is proven). */
export function dailySetup(date: string, seed: number): Setup {
  const rng = new Rng(seed)
  const art = SHAPES[rng.int(SHAPES.length)] as readonly string[]
  const rock = new Uint16Array(8)
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (art[y]?.[x] === "#") rock[y] = (rock[y] as number) | (1 << x)
  const board = new Board(8, 8, rock)
  const open: { x: number; y: number }[] = []
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (!board.grid.isRock(x, y)) open.push({ x, y })
  const take = () => {
    const i = rng.int(open.length)
    const c = open[i] as { x: number; y: number }
    open.splice(i, 1)
    return c
  }
  const extras = WEEK[dayOfWeek(date)] ?? []
  const friends = 3
  // Now and then a day's friend shimmers. Drawn apart, so the pool itself is as it always was for its seed.
  const glows = new Rng(hashSeed(`tidebloom:shimmer:${seed}`))
  for (let k = 0; k < friends; k++) {
    const c = take()
    const who = wildSpecies(rng)
    board.setUnder(c.x, c.y, SLEEPER, glows.next() < DAILY_GLOW ? who + GLOW : who)
  }
  if (extras.includes("bloom")) for (let k = 0; k < 2; k++) {
    const c = take()
    board.setUnder(c.x, c.y, BUD)
  }
  if (extras.includes("crust")) for (let k = 0; k < 3; k++) {
    const c = take()
    board.setTile(c.x, c.y, CRUST, 0, rng.next() < 0.4)
  }
  if (extras.includes("kelp")) for (let k = 0; k < 2; k++) {
    const c = take()
    board.setKelp(c.x, c.y)
  }
  // A few tiles already washed in, so the first clears come soon.
  const tiles = 6 + rng.int(6)
  for (let k = 0; k < tiles && open.length > 0; k++) {
    const c = take()
    board.setTile(c.x, c.y, 1 + rng.int(6), board.nextPid++)
  }
  const goals: Goal[] = [{ kind: "free", need: board.count(SLEEPER) }]
  if (board.count(BUD) > 0) goals.push({ kind: "bloom", need: board.count(BUD) })
  if (board.crusts() > 0) goals.push({ kind: "crust", need: board.crusts() })
  if (board.kelpCells() > 0) goals.push({ kind: "kelp", need: board.kelpCells() })
  return { mode: "daily", board, goals, budget: null, pool: POOLS.full, seed: seed ^ 0x5bd1e995, puffer: 0.08 }
}

/** A day's pool from what was found for it: a pool kept for later opens whatever today is. */
export function dailyFrom(date: string, seed: number, par: number): Daily {
  return { date, seed, par, setup: () => ({ ...dailySetup(date, seed), budget: dailyLine(par) }) }
}

/** The steps of finding today's pool: call `step()` until it returns a Daily. */
export function dailyMaker(date: string): { step: () => Daily | null } {
  let attempt = 0
  let seed = hashSeed(`tidebloom:${date}`)
  let game: Game | null = null
  let best: { seed: number; par: number } | null = null
  let proven = 0
  const MAX_MOVES = 50
  const MIN_PAR = 9
  const next = () => {
    attempt += 1
    seed = hashSeed(`tidebloom:${date}:${attempt}`)
    game = null
  }
  return {
    step(): Daily | null {
      if (!game) game = new Game(dailySetup(date, seed))
      const m = carefulMove(game)
      if (m) game.playAhead(m[0], m[1], m[2])
      if (game.tides > 0) next()
      else if (game.over === "won") {
        // Too quick is no puzzle: a daily asks for a little planning.
        if (game.moves >= MIN_PAR) {
          if (!best || game.moves < best.par) best = { seed, par: game.moves }
          proven += 1
        }
        next()
      } else if (!m || game.over || game.moves >= MAX_MOVES) next()
      if (best && (proven >= 3 || attempt >= 16)) {
        const { seed: chosen, par } = best
        return dailyFrom(date, chosen, par)
      }
      return null
    },
  }
}

/** Today's pool, all at once (tests and tools). */
export function makeDaily(date: string): Daily {
  const maker = dailyMaker(date)
  for (let i = 0; i < 100000; i++) {
    const d = maker.step()
    if (d) return d
  }
  throw new Error(`tidebloom: no daily pool for ${date}`)
}

/** Today's three-shell line: the careful player's moves and a little room, as for a level's hints. */
export function dailyLine(par: number): number {
  return par + Math.max(2, Math.ceil(par * 0.15))
}

/** Shells for today's pool: by the lines, and each tide costs one. */
export function dailyShells(par: number, moves: number, tides = 0): 1 | 2 | 3 {
  return shellsByLines(dailyLine(par), moves, tides)
}
