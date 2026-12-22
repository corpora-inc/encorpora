// The logic of runs. A line is a row or a column of the board, and its clue the
// lengths of its runs in order. Everything here is proof: `prove` says only
// what every arrangement of the runs agrees on, so a puzzle that `solve`
// finishes has one answer, and a child can reach it without a guess.

/** What is known of a square: nothing, a pad, or open water. */
export type Known = 0 | 1 | 2
export const UNKNOWN = 0
export const PAD = 1
export const WATER = 2

export type Clue = readonly number[]
export type Clues = { readonly n: number; readonly rows: readonly Clue[]; readonly cols: readonly Clue[] }
export type Line = { readonly axis: "row" | "col"; readonly at: number }

/** The runs of a line. An empty line has none. */
export function runs(line: readonly boolean[]): number[] {
  const out: number[] = []
  let run = 0
  for (const on of [...line, false]) {
    if (on) run += 1
    else if (run > 0) {
      out.push(run)
      run = 0
    }
  }
  return out
}

/** The square `k` along a line. */
export const cellOf = (n: number, line: Line, k: number): number => (line.axis === "row" ? line.at * n + k : k * n + line.at)
export const cellsOf = (n: number, line: Line): number[] => Array.from({ length: n }, (_, k) => cellOf(n, line, k))
export const linesOf = (n: number): Line[] => (["row", "col"] as const).flatMap((axis) => Array.from({ length: n }, (_, at) => ({ axis, at })))
export const clueOf = (c: Clues, line: Line): Clue => (line.axis === "row" ? c.rows : c.cols)[line.at] as Clue

export function cluesOf(n: number, filled: readonly boolean[]): Clues {
  const read = (axis: Line["axis"]) => Array.from({ length: n }, (_, at) => runs(cellsOf(n, { axis, at }).map((i) => filled[i] as boolean)))
  return { n, rows: read("row"), cols: read("col") }
}

const placed = new Map<string, readonly number[]>()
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
    const run = clue[i] as number
    const rest = clue.slice(i + 1).reduce((a, b) => a + b + 1, 0)
    for (let at = from; at + run + rest <= n; at++) lay(i + 1, at + run + 1, bits | (((1 << run) - 1) << at))
  }
  lay(0, 0, 0)
  placed.set(key, out)
  return out
}

/** What a line's clue and what is known of it prove. `ways`: how many arrangements are left; 0 is a contradiction. */
export function prove(clue: Clue, line: readonly Known[]): { readonly known: Known[]; readonly ways: number } {
  const n = line.length
  let pads = 0
  let water = 0
  line.forEach((k, i) => {
    if (k === PAD) pads |= 1 << i
    if (k === WATER) water |= 1 << i
  })
  let every = (1 << n) - 1
  let any = 0
  let ways = 0
  for (const bits of arrangements(clue, n)) {
    if ((bits & pads) !== pads || (bits & water) !== 0) continue
    every &= bits
    any |= bits
    ways += 1
  }
  if (ways === 0) return { known: [...line], ways }
  return { known: line.map((_, i): Known => ((every >> i) & 1 ? PAD : (any >> i) & 1 ? UNKNOWN : WATER)), ways }
}

/** One thing a child could work out next: a line, and what it alone proves. */
export type Step = { readonly line: Line; readonly ways: number; readonly found: readonly { readonly cell: number; readonly is: 1 | 2 }[] }

export function stepsFrom(c: Clues, known: readonly Known[]): Step[] {
  const out: Step[] = []
  for (const line of linesOf(c.n)) {
    const cells = cellsOf(c.n, line)
    const before = cells.map((i) => known[i] as Known)
    if (!before.includes(UNKNOWN)) continue
    const { known: after, ways } = prove(clueOf(c, line), before)
    const found = cells.flatMap((cell, k) => (before[k] === UNKNOWN && after[k] !== UNKNOWN ? [{ cell, is: after[k] as 1 | 2 }] : []))
    if (found.length > 0) out.push({ line, ways, found })
  }
  return out
}

/** The easiest of them: one that plants something, with the fewest arrangements to think through and the most to show for it. `null`: nothing is left to prove. */
export function nextStep(c: Clues, known: readonly Known[]): Step | null {
  const cost = (s: Step) => (s.found.some((f) => f.is === PAD) ? 0 : 10_000) + s.ways * 10 - s.found.length
  return stepsFrom(c, known).reduce<Step | null>((best, s) => (best === null || cost(s) < cost(best) ? s : best), null)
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
  const closed = (clue: Clue, r: Reading) => (r.run > 0 ? r.i === clue.length - 1 && r.run === clue[r.i] : r.i === clue.length)
  let count = 0
  const down = (row: number, cols: readonly Reading[]) => {
    if (row === n) {
      if (cols.every((r, x) => closed(c.cols[x] as Clue, r))) count += 1
      return
    }
    const clue = c.rows[row] as Clue
    const across = (x: number, i: number, run: number, next: readonly Reading[]) => {
      if (count >= most) return
      if (x === n) {
        if (closed(clue, { i, run })) down(row + 1, next)
        return
      }
      const col = cols[x] as Reading
      const want = (c.cols[x] as Clue)[col.i] ?? 0
      if (run < (clue[i] ?? 0) && col.run < want) across(x + 1, i, run + 1, [...next, { i: col.i, run: col.run + 1 }])
      if ((run === 0 || run === clue[i]) && (col.run === 0 || col.run === want)) across(x + 1, run > 0 ? i + 1 : i, 0, [...next, { i: col.run > 0 ? col.i + 1 : col.i, run: 0 }])
    }
    across(0, 0, 0, [])
  }
  down(0, Array.from({ length: n }, () => ({ i: 0, run: 0 })))
  return count
}
