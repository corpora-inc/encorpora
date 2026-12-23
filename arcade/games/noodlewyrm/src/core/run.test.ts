import assert from "node:assert/strict"
import { test } from "node:test"

import { childTable, firstIsKind, hintDoesNotPlay, type Mind, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { Child, CHILDREN, drawing, playRun } from "./child.ts"
import { CELLS, type Garden, GARDENS, SIZE } from "./gardens.ts"
import { Guide } from "./guide.ts"
import { cellsOf, isKnot, KNOTS } from "./knots.ts"
import { type Dir, DIZZY, LEAST, opposite, QUEUE, Run, type RunSpec } from "./run.ts"

const home = GARDENS[0] as Garden
const ALL = KNOTS.map((_, i) => i)
const garden = (id: string) => GARDENS.find((g) => g.id === id) as Garden
/** Presses anything at all, often. */
const random = (seed: number) => {
  const rng = new Rng(seed)
  return () => (rng.next() < 0.6 ? (rng.int(4) as Dir) : null)
}

test("no dumpling ever lands on the wyrm, on a stone, in a whirl or on another", () => {
  for (const of of GARDENS) for (let seed = 1; seed <= 25; seed++) {
    const run = new Run({ garden: of, seed, pace: seed % 9, wishes: ALL })
    const child = new Child(seed % 2 ? CHILDREN.careful : CHILDREN.careless, seed)
    while (!run.over) {
      const d = child.press(run)
      if (d !== null) run.turn(d)
      run.step()
      const cells = run.bites.map((b) => b.cell)
      assert.equal(new Set(cells).size, cells.length)
      for (const c of cells) {
        assert.ok(!run.body.includes(c), `${of.id} ${seed}: on the wyrm at step ${run.steps}`)
        assert.ok(!run.isStone(c) && !of.whirls?.includes(c), `${of.id} ${seed}`)
        assert.ok(c >= 0 && c < CELLS)
      }
      assert.ok(run.over || cells.length > 0 || run.length > CELLS - 20, "there is always one to go for")
    }
  }
})

test("every turn that is kept is made, in order, one a step; none is ever into the neck", () => {
  for (const of of GARDENS) for (let seed = 1; seed <= 20; seed++) {
    const run = new Run({ garden: of, seed, pace: 3 })
    const press = random(seed)
    const waiting: Dir[] = []
    while (!run.over) {
      for (let k = 0; k < 3; k++) {
        const d = press()
        if (d === null) continue
        const before = run.heading
        const neck = opposite(waiting.at(-1) ?? (run.moves[0] as Dir))
        const said = run.turn(d)
        assert.equal(said, d === before ? "same" : d === neck ? "neck" : waiting.length >= QUEUE ? "full" : "kept")
        if (said === "kept") waiting.push(d)
        assert.deepEqual(run.queue, waiting)
      }
      const dizzy = run.dizzy > 0
      const { bumps } = run
      const was = run.moves[0]
      const want = waiting[0]
      run.step()
      if (run.bumps > bumps) waiting.length = 0
      else if (!dizzy) {
        if (want !== undefined) assert.equal(run.moves[0], want)
        else assert.equal(run.moves[0], run.dir)
        waiting.shift()
        assert.notEqual(run.moves[0], opposite(was as Dir), "never back into its own neck")
      }
    }
  }
})

test("two quick presses, up and then left, are both made", () => {
  const run = new Run({ garden: home, seed: 4, pace: 0 })
  assert.equal(run.turn(0), "kept")
  assert.equal(run.turn(3), "kept")
  run.step()
  run.step()
  assert.deepEqual(run.moves.slice(0, 2), [3, 0])
})

test("the same seed and the same presses make the same run", () => {
  for (const of of GARDENS) {
    const spec: RunSpec = { garden: of, seed: 99, pace: 2, wishes: ALL }
    const [a, b] = [playRun(spec, new Child(CHILDREN.middling, 7)), playRun(spec, new Child(CHILDREN.middling, 7))]
    assert.deepEqual([a.body, a.bites, a.eaten, a.met, a.steps], [b.body, b.bites, b.eaten, b.met, b.steps])
  }
})

test("in a soup that wraps, the edge ends nothing; at the wall, it is a bump", () => {
  const open = new Run({ garden: home, seed: 2, pace: 0 })
  for (let i = 0; i < SIZE * 2; i++) open.step()
  assert.equal(open.bumps, 0)
  const shut = new Run({ garden: garden("wall"), seed: 2, pace: 0 })
  for (let i = 0; i < SIZE; i++) shut.step()
  assert.equal(shut.bumps, 1)
})

test("a bump costs three of the tail and a moment, never the run, and never what was grown", () => {
  let seen = 0
  for (let seed = 1; seed < 40; seed++) {
    const run = new Run({ garden: garden("stones"), seed, pace: 0 })
    const press = random(seed)
    while (!run.over) {
      const [n, longest, bumps] = [run.length, run.longest, run.bumps]
      const d = press()
      if (d !== null) run.turn(d)
      run.step()
      assert.ok(run.longest >= longest)
      if (run.bumps === bumps) continue
      seen += 1
      assert.equal(run.length, Math.max(LEAST, n - 3))
      assert.notEqual(run.over, "bump")
      assert.ok(!run.blocked(run.dir), "it faces a way on by itself")
    }
    assert.equal(run.over, "tide")
  }
  assert.ok(seen > 40)
})

test("with peppers one bump is the end", () => {
  const run = playRun({ garden: garden("stones"), seed: 3, pace: 4, hot: true }, new Child(CHILDREN.careless, 3))
  assert.equal(run.over, "bump")
  assert.equal(run.bumps, 1)
})

test("a run is a minute and a half of steps at any pace, and eight lanterns", () => {
  for (const pace of [0, 4, 8]) {
    const run = new Run({ garden: home, seed: 5, pace })
    let seconds = 0
    let lanterns = 0
    while (!run.over) {
      seconds += run.stepSeconds
      lanterns += run.step().filter((e) => e.kind === "lantern").length
    }
    assert.ok(seconds > 94 && seconds < 98, `${seconds}`)
    assert.equal(lanterns, 8)
  }
})

test("every shape can be drawn, both ways round, from any heading, and is no other shape's picture", () => {
  for (const [k, knot] of KNOTS.entries()) for (const mirrored of [false, true]) for (const from of [0, 1, 2, 3] as const) {
    const moves: Dir[] = [from]
    const presses = drawing(knot.draw, from, mirrored)
    presses.forEach((d, i) => {
      assert.ok(i === 0 || !isKnot(k, moves), `${knot.id} before it is done`)
      moves.unshift(d)
    })
    assert.ok(isKnot(k, moves), knot.id)
    assert.equal(moves.length + 1, cellsOf(knot))
    // It never crosses itself on the way.
    let [x, y] = [0, 0]
    const been = new Set(["0,0"])
    for (const d of [...moves].reverse()) {
      x += [0, 1, 0, -1][d] as number
      y += [-1, 0, 1, 0][d] as number
      assert.ok(!been.has(`${x},${y}`), `${knot.id} crosses itself`)
      been.add(`${x},${y}`)
    }
  }
})

test("a wish drawn on purpose comes true in the soup itself", () => {
  for (const [k, knot] of KNOTS.entries()) {
    const run = new Run({ garden: home, seed: 8, pace: 0, wishes: [k] })
    const child = new Child({ ...CHILDREN.careful, draws: 0.3 }, 8)
    while (!run.over && run.met.length === 0) {
      const d = child.press(run)
      if (d !== null) run.turn(d)
      run.step()
    }
    assert.deepEqual(run.met, [k], knot.id)
  }
})

test("a careless child still grows; care grows longer; and no thought at all is worst", () => {
  const mean = (of: Garden, press: (seed: number) => Child | null) => {
    let sum = 0
    for (let seed = 1; seed <= 24; seed++) sum += playRun({ garden: of, seed, pace: 0, wishes: ALL }, press(seed)).longest
    return sum / 24
  }
  for (const of of GARDENS) {
    const still = mean(of, () => null)
    const noise = mean(of, (s) => new Child({ looks: 0, slow: 1, sees: 0, fidgets: 0.6, plans: false, draws: 0, errs: 0 }, s))
    const [careless, middling, careful] = (["careless", "middling", "careful"] as const).map((who) => mean(of, (s) => new Child(CHILDREN[who], s))) as [number, number, number]
    assert.ok(careless >= LEAST + 6, `${of.id}: careless ${careless}`)
    assert.ok(careless > still && careless > noise, `${of.id}: ${still} ${noise} ${careless}`)
    assert.ok(middling > careless * 1.25 && careful > middling * 1.25, `${of.id}: ${careless} ${middling} ${careful}`)
  }
})

test("from every bump, with any body, there is a way on", () => {
  for (const of of GARDENS) for (let seed = 1; seed < 30; seed++) {
    const run = new Run({ garden: of, seed, pace: 0, wishes: ALL })
    const child = new Child(CHILDREN.careful, seed)
    const press = random(seed)
    while (!run.over) {
      // Grown with care, then steered with none; and after each bump the child lets go.
      const d = run.steps < 160 ? child.press(run) : press()
      if (d !== null) run.turn(d)
      const { bumps } = run
      run.step()
      if (run.bumps === bumps) continue
      const { head } = run
      for (let i = 0; i <= DIZZY && !run.over; i++) run.step()
      assert.ok(run.over || run.head !== head, `${of.id} ${seed}: stuck`)
    }
  }
})

/** Goes along the path from the moment the wish is asked: a child who tries at once. */
function eager(run: Run, knots: ReadonlySet<number>, seen: (e: { knot: number; steps: number; length: number }) => void): void {
  const guide = new Guide()
  const child = new Child({ ...CHILDREN.careful, draws: 0 }, run.spec.seed)
  let asked: number | null = null
  let since = 0
  while (!run.over) {
    guide.follow(run, run.wish !== null && knots.has(run.wish) ? run.wish : null)
    const d = guide.path ? (guide.path.dirs[guide.at] as Dir) : child.press(run)
    if (d !== null) run.turn(d)
    const { wish, bumps } = run
    if (wish !== asked) since = 0
    asked = wish
    since += 1
    const laid = guide.path !== null
    const met = run.step().find((e) => e.kind === "wish")
    if (laid) assert.equal(run.bumps, bumps, `${run.garden.id} ${run.spec.seed}: the path led to a bump`)
    if (met?.kind === "wish") seen({ knot: met.knot, steps: since, length: run.length })
  }
}

test("a wish is asked only when the wyrm can draw all of it, and never stands when it cannot", () => {
  for (const of of GARDENS) for (let seed = 1; seed <= 25; seed++) {
    const run = new Run({ garden: of, seed, pace: 0, wishes: ALL })
    const child = new Child([CHILDREN.careless, CHILDREN.middling, CHILDREN.careful][seed % 3] as typeof CHILDREN.careful, seed)
    while (!run.over) {
      const d = child.press(run)
      if (d !== null) run.turn(d)
      run.step()
      if (run.wish !== null) assert.ok(run.length >= cellsOf(KNOTS[run.wish] as (typeof KNOTS)[number]), `${of.id} ${seed}: ${KNOTS[run.wish]?.id} at ${run.length}`)
    }
  }
})

test("a child who draws the wish the moment it is asked, by the path, is given it, in every garden; and is never led into a bump", () => {
  for (const [k, knot] of KNOTS.entries()) for (const of of GARDENS) {
    let quick = 0
    let runs = 0
    for (let seed = 1; seed <= 6; seed++) {
      const got: number[] = []
      eager(new Run({ garden: of, seed, pace: 0, wishes: [k], hot: seed % 2 === 0 }), new Set([k]), (e) => got.push(e.steps))
      runs += 1
      if ((got[0] ?? 99) <= knot.draw.length + 24) quick += 1
    }
    assert.ok(quick >= runs - 2, `${knot.id} in ${of.id}: ${quick} of ${runs}`)
  }
})

test("the first guest's shape is not had by going straight, nor for nothing", () => {
  for (const of of GARDENS) for (let seed = 1; seed <= 20; seed++) assert.deepEqual(playRun({ garden: of, seed, pace: 0, wishes: [0] }, null).met, [], of.id)
})

test("thinking pays in every garden: no press, one key held, all of them in turn, stairs or rows for ever do worse than a careless child", () => {
  const stairs = (every: number) => (): Mind<number> => {
    let n = 0
    return () => (n++ % every === 0 ? ((n / every) % 2 < 1 ? 2 : 1) : 4)
  }
  // Along a row, one down, along the next: every cell in the end, with no thought at all.
  const rows = (every: number) => (): Mind<number> => {
    let n = 0
    return () => [2, 1][n++ % every] ?? 4
  }
  for (const of of GARDENS) {
    const table = playChildren<number>({
      name: of.name,
      games: 16,
      most: 2000,
      hold: 1,
      tricks: { "stairs of eleven": stairs(11), "stairs of three": stairs(3), "rows of ten": rows(10), "rows of eleven": rows(11), "rows of twelve": rows(12) },
      start: (seed): Play<number> => {
        const run = new Run({ garden: of, seed, pace: 0, wishes: ALL })
        const mind = new Child(CHILDREN.careful, seed)
        const guide = new Guide()
        return {
          moves: () => (run.over ? [] : [4, 0, 1, 2, 3]),
          play: (m) => {
            if (m < 4) run.turn(m as Dir)
            run.step()
            guide.follow(run, run.wish !== null && !run.met.includes(run.wish) ? run.wish : null)
          },
          // The path on the soup, for a child who has met no guest: all the help the game gives.
          hint: () => guide.path?.dirs[guide.at] ?? null,
          think: () => mind.press(run) ?? 4,
          outcome: () => ({ wins: 0, progress: run.longest / CELLS, rewards: run.longest }),
        }
      },
    })
    if (process.env["TABLE"]) console.log(childTable(table))
    thinkingPays(table, { by: 12, measure: "rewards" })
    hintDoesNotPlay(table, { below: 12, measure: "rewards" })
    if (of === home) firstIsKind(table, { least: LEAST + 6, measure: "rewards" })
  }
})
