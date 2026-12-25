// The logic of runs. A line is a row or a column of the board, and its clue the
// lengths of its runs in order. Everything here is proof: `prove` says only
// what every arrangement of the runs agrees on, so a puzzle that `solve`
// finishes has one answer, and a child can reach it without a guess.

/** What is known of a square: nothing, a pad, open water, or a pad of the second color. */
export type Known = 0 | 1 | 2 | 3
export const UNKNOWN = 0
export const PAD = 1
export const WATER = 2
export const SECOND = 3
/** What a square of a picture is: nothing, a pad, a pad of the second color. */
export type Kind = 0 | 1 | 2

/**
 * The runs of a line, in order. One below zero is of the second color: [3, -2]
 * is three and then two of the other. Two of one color have water between
 * them; two of different colors may touch.
 */
export type Clue = readonly number[]
/**
 * A line that does not say all its runs. "asleep": it says nothing until it is
 * finished. "ring": one number in a ring, how many pads there are in all, with
 * nothing of how they lie. Only in ponds of one kind of pad.
 */
export type Veil = "asleep" | "ring"
export type Clues = { readonly n: number; readonly rows: readonly Clue[]; readonly cols: readonly Clue[]; readonly veils?: ReadonlyMap<string, Veil> }
export type Line = { readonly axis: "row" | "col"; readonly at: number }
export const veilKey = (l: Line): string => `${l.axis}${l.at}`
export const veilOf = (c: Clues, l: Line): Veil | null => c.veils?.get(veilKey(l)) ?? null
export const totalOf = (clue: Clue): number => clue.reduce((sum, x) => sum + Math.abs(x), 0)

/** The runs of a line. An empty line has none. */
export function runs(line: readonly Kind[]): number[] {
  const out: number[] = []
  let before: Kind = 0
  for (const kind of line) {
    const sign = kind === 2 ? -1 : 1
    if (kind !== 0 && kind === before) out[out.length - 1] = (out[out.length - 1] as number) + sign
    else if (kind !== 0) out.push(sign)
    before = kind
  }
  return out
}

/** The square `k` along a line. */
export const cellOf = (n: number, line: Line, k: number): number => (line.axis === "row" ? line.at * n + k : k * n + line.at)
export const cellsOf = (n: number, line: Line): number[] => Array.from({ length: n }, (_, k) => cellOf(n, line, k))
export const linesOf = (n: number): Line[] => (["row", "col"] as const).flatMap((axis) => Array.from({ length: n }, (_, at) => ({ axis, at })))
export const clueOf = (c: Clues, line: Line): Clue => (line.axis === "row" ? c.rows : c.cols)[line.at] as Clue

export function cluesOf(n: number, kinds: readonly Kind[]): Clues {
  const read = (axis: Line["axis"]) => Array.from({ length: n }, (_, at) => runs(cellsOf(n, { axis, at }).map((i) => kinds[i] as Kind)))
  return { n, rows: read("row"), cols: read("col") }
}

const placed = new Map<string, readonly number[]>()
/** The second color's squares stand this many bits higher. */
const UP = 12
/** Water that must lie between a run and the next. */
const gap = (clue: Clue, i: number): number => (i + 1 < clue.length && Math.sign(clue[i] as number) === Math.sign(clue[i + 1] as number) ? 1 : 0)
/** Every way the runs of a clue can lie in `n` squares, as bits. */
export function arrangements(clue: Clue, n: number): readonly number[] {
  const key = `${n}:${clue.join()}`
  const had = placed.get(key)
  if (had) return had
  const out: number[] = []
  const lay = (i: number, from: number, bits: number) => {
    if (i === clue.length) {
      out.push(bits)
      return
    }
    const run = Math.abs(clue[i] as number)
    let rest = 0
    for (let k = i + 1; k < clue.length; k++) rest += Math.abs(clue[k] as number) + gap(clue, k - 1)
    for (let at = from; at + run + rest <= n; at++) lay(i + 1, at + run + gap(clue, i), bits | (((1 << run) - 1) << (at + ((clue[i] as number) < 0 ? UP : 0))))
  }
  lay(0, 0, 0)
  placed.set(key, out)
  return out
}

/** Every way so many pads can lie in `n` squares, in any runs. */
function anyhow(total: number, n: number): readonly number[] {
  const key = `${n}:in all ${total}`
  const had = placed.get(key)
  if (had) return had
  const count = (bits: number) => Array.from({ length: n }, (_, i) => (bits >> i) & 1).reduce((a, b) => a + b, 0)
  const out = Array.from({ length: 1 << n }, (_, bits) => bits).filter((bits) => count(bits) === total)
  placed.set(key, out)
  return out
}

/** What a line's clue and what is known of it prove. `ways`: how many arrangements are left; 0 is a contradiction. */
export function prove(clue: Clue, line: readonly Known[], veil: Veil | null = null): { readonly known: Known[]; readonly ways: number } {
  const n = line.length
  if (veil === "asleep") return { known: [...line], ways: 1 }
  const whole = (1 << n) - 1
  // Squares that must be a pad, and squares that must not, of each color.
  let pads = 0
  let not = 0
  line.forEach((k, i) => {
    const [first, second] = [1 << i, 1 << (i + UP)]
    if (k === PAD) {
      pads |= first
      not |= second
    } else if (k === SECOND) {
      pads |= second
      not |= first
    } else if (k === WATER) not |= first | second
  })
  let every = whole | (whole << UP)
  let any = 0
  let ways = 0
  for (const bits of veil === "ring" ? anyhow(totalOf(clue), n) : arrangements(clue, n)) {
    if ((bits & pads) !== pads || (bits & not) !== 0) continue
    every &= bits
    any |= bits
    ways += 1
  }
  if (ways === 0) return { known: [...line], ways }
  return { known: line.map((_, i): Known => ((every >> i) & 1 ? PAD : (every >> (i + UP)) & 1 ? SECOND : ((any | (any >> UP)) >> i) & 1 ? UNKNOWN : WATER)), ways }
}

/** One thing a child could work out next: a line, and what it alone proves. */
export type Step = { readonly line: Line; readonly ways: number; readonly found: readonly { readonly cell: number; readonly is: 1 | 2 | 3 }[] }

export function stepsFrom(c: Clues, known: readonly Known[]): Step[] {
  const out: Step[] = []
  for (const line of linesOf(c.n)) {
    const cells = cellsOf(c.n, line)
    const before = cells.map((i) => known[i] as Known)
    if (!before.includes(UNKNOWN)) continue
    const { known: after, ways } = prove(clueOf(c, line), before, veilOf(c, line))
    const found = cells.flatMap((cell, k) => (before[k] === UNKNOWN && after[k] !== UNKNOWN ? [{ cell, is: after[k] as 1 | 2 | 3 }] : []))
    if (found.length > 0) out.push({ line, ways, found })
  }
  return out
}

/** The easiest of them: one that plants something, with the fewest arrangements to think through and the most to show for it. `null`: nothing is left to prove. */
export function easiest(steps: readonly Step[]): Step | null {
  const cost = (s: Step) => (s.found.some((f) => f.is !== WATER) ? 0 : 10_000) + s.ways * 10 - s.found.length
  return steps.reduce<Step | null>((best, s) => (best === null || cost(s) < cost(best) ? s : best), null)
}

/** Everything logic can say, a line at a time and never a guess. `rounds`: how many times over the board it took, which is how hard it is. */
export function solve(c: Clues, from: readonly Known[] = new Array<Known>(c.n * c.n).fill(UNKNOWN)): { readonly known: Known[]; readonly solved: boolean; readonly rounds: number } {
  const known = [...from]
  let rounds = 0
  for (;;) {
    const steps = stepsFrom(c, known)
    if (steps.length === 0) break
    rounds += 1
    for (const s of steps) for (const f of s.found) known[f.cell] = f.is
  }
  return { known, solved: !known.includes(UNKNOWN), rounds }
}

/**
 * How many answers a puzzle has, up to `most`, found another way: square by
 * square from the top, each column read as it grows. It shares nothing with
 * `solve`, so each can be held to the other.
 */
export function countAnswers(c: Clues, most = 2): number {
  const { n } = c
  type Reading = { readonly i: number; readonly run: number }
  const long = (clue: Clue, i: number) => Math.abs(clue[i] ?? 0)
  const [rowVeils, colVeils] = (["row", "col"] as const).map((axis) => Array.from({ length: n }, (_, at) => veilOf(c, { axis, at }))) as [(Veil | null)[], (Veil | null)[]]
  const closed = (clue: Clue, r: Reading, veil: Veil | null) => (veil === "asleep" ? true : veil === "ring" ? r.run === totalOf(clue) : r.run > 0 ? r.i === clue.length - 1 && r.run === long(clue, r.i) : r.i === clue.length)
  /** The reading after one more square of this kind, or `null` where the clue forbids it. */
  const read = (clue: Clue, { i, run }: Reading, kind: Kind, veil: Veil | null): Reading | null => {
    if (veil === "asleep") return { i, run }
    if (veil === "ring") return { i, run: run + (kind === 0 ? 0 : 1) }
    if (kind === 0) return run === 0 ? { i, run } : run === long(clue, i) ? { i: i + 1, run: 0 } : null
    const sign = kind === 2 ? -1 : 1
    // The run goes on, or begins.
    if (i < clue.length && Math.sign(clue[i] as number) === sign) return run < long(clue, i) ? { i, run: run + 1 } : null
    // One of the other color begins where the last has just ended.
    return run > 0 && run === long(clue, i) && i + 1 < clue.length && Math.sign(clue[i + 1] as number) === sign ? { i: i + 1, run: 1 } : null
  }
  const kinds: readonly Kind[] = [...c.rows, ...c.cols].some((clue) => clue.some((x) => x < 0)) ? [1, 2, 0] : [1, 0]
  let count = 0
  const down = (row: number, cols: readonly Reading[]) => {
    if (row === n) {
      if (cols.every((r, x) => closed(c.cols[x] as Clue, r, colVeils[x] ?? null))) count += 1
      return
    }
    const clue = c.rows[row] as Clue
    const across = (x: number, at: Reading, next: readonly Reading[]) => {
      if (count >= most) return
      if (x === n) {
        if (closed(clue, at, rowVeils[row] ?? null)) down(row + 1, next)
        return
      }
      for (const kind of kinds) {
        const along = read(clue, at, kind, rowVeils[row] ?? null)
        const deep = along && read(c.cols[x] as Clue, cols[x] as Reading, kind, colVeils[x] ?? null)
        if (along && deep) across(x + 1, along, [...next, deep])
      }
    }
    across(0, { i: 0, run: 0 }, [])
  }
  down(0, Array.from({ length: n }, () => ({ i: 0, run: 0 })))
  return count
}
