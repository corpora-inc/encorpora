// What a pond rewards, asked of the children every game is asked with
// (arcade/parts/children), at every size and with two kinds.

import assert from "node:assert/strict"
import { test } from "node:test"

import { childTable, firstIsKind, hintDoesNotPlay, type Mind, mindOf, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { Rng } from "../../../../parts/rng/index.ts"
import { cellsOf, clueOf, SECOND, stepsFrom, totalOf, WATER } from "./logic.ts"
import { type Picture, PICTURES } from "./pictures.ts"
import { EMPTY, pictureFor, Round } from "./round.ts"
import { wildId } from "./wild.ts"

/** One stroke of one kind of pad. */
type Move = { readonly cells: readonly number[]; readonly as: 1 | 2; readonly swipe?: "row" | "col"; /** The number beside it, all told. */ readonly total?: number; /** From the far end. */ readonly back?: true }

function pondOf(picture: Picture): { readonly play: Play<Move>; readonly round: Round } {
  const r = new Round(picture)
  const open = () => r.cells.flatMap((c, i) => (c === EMPTY ? [i] : []))
  const swipes = (axis: "row" | "col"): Move[] =>
    Array.from({ length: r.n }, (_, at): Move => ({ cells: cellsOf(r.n, { axis, at }).filter((i) => r.cells[i] === EMPTY), as: 1, swipe: axis, total: totalOf(clueOf(r.clues, { axis, at })) })).filter((m) => m.cells.length > 0)
  /** What the numbers prove, a run at a time; found with no look at the answer. */
  let last: { readonly at: string; readonly moves: Move[] } | null = null
  const proved = (): Move[] => {
    // Asked for twice of the same board: for what can be done, and by whoever thinks.
    const at = r.cells.join("")
    if (last?.at !== at) last = { at, moves: look() }
    return last.moves
  }
  const look = (): Move[] => {
    const known = [...r.known]
    for (;;) {
      const steps = stepsFrom(r.clues, known)
      if (steps.length === 0) return []
      for (const { found } of steps) {
        const pads = found.filter((f) => f.is !== WATER && r.cells[f.cell] === EMPTY)
        const kind = pads[0]?.is
        if (kind !== undefined) return [{ cells: pads.filter((f) => f.is === kind).map((f) => f.cell), as: kind === SECOND ? 2 : 1 }]
      }
      for (const { found } of steps) for (const f of found) known[f.cell] = f.is
    }
  }
  const play: Play<Move> = {
    moves: () => (r.done ? [] : [...open().flatMap((i): Move[] => (r.two ? [{ cells: [i], as: 1 }, { cells: [i], as: 2 }] : [{ cells: [i], as: 1 }])), ...swipes("row"), ...swipes("col"), ...swipes("row").map(({ cells, as, total }): Move => ({ cells: [...cells].reverse(), as, ...(total === undefined ? {} : { total }), back: true })), ...proved()]),
    play: ({ cells, as }) => {
      for (const i of cells) if (r.plant(i, as).kind === "slip") return
      r.strokeWell()
    },
    outcome: () => ({ wins: r.done && r.glow === 3 ? 1 : 0, progress: r.share, rewards: r.done ? r.glow : 0 }),
    think: () => proved()[0] as Move,
    // The button pressed until the square is shown, and that square planted.
    hint: () => {
      let h = r.hint()
      // Water that was shown goes still when it is asked about again.
      for (; h?.kind === "still"; h = r.hint()) r.take(h)
      if (!h) return null
      r.looked()
      r.shown(h)
      return { cells: [h.cell], as: r.answer[h.cell] === 2 ? 2 : 1 }
    },
  }
  return { play, round: r }
}
const swiper = (axis: "row" | "col") => (): Mind<Move> => (p) => p.moves().find((m) => m.swipe === axis) as Move
/** A glance at the numbers: the line with the largest first, then the next, and never a closer look. */
const biggest = (axes: readonly ("row" | "col")[], back = false) => (): Mind<Move> => (p) => {
  const lines = p.moves().filter((m) => m.swipe && axes.includes(m.swipe))
  const best = lines.reduce((a, b) => ((b.total ?? 0) > (a.total ?? 0) ? b : a))
  return back ? (p.moves().find((m) => m.back && m.swipe === undefined && m.total === best.total && m.cells[0] === best.cells.at(-1)) ?? best) : best
}
const table = (name: string, ponds: readonly Picture[], games = 60) => {
  return playChildren({ name, games, most: 600, start: (seed) => pondOf(ponds[seed % ponds.length] as Picture).play, tricks: { "swipes rows": swiper("row"), "swipes columns": swiper("col"), "largest rows first": biggest(["row"]), "largest columns first": biggest(["col"]), "largest of all first": biggest(["row", "col"]), "largest rows first, from the right": biggest(["row"], true) } })
}

test("the first ponds are kind to a careless child", () => {
  firstIsKind(table("three by three", PICTURES.filter((p) => p.rows.length === 3)), { least: 2.5, measure: "rewards" })
})

test("thinking pays at every size, and whoever takes every hint does worse than one who thinks", () => {
  for (const sort of ["drawn", "drawn, two kinds", "strangers", "strangers, numbers asleep and in rings"])
    for (const n of [5, 8, 10] as const) {
      const two = sort.endsWith("two kinds")
      const strange = sort.startsWith("strangers")
      // Few are drawn with two kinds: strangers of two kinds stand beside them.
      const more = two ? Array.from({ length: 27 }, (_, i) => pictureFor(wildId(i + 1, n, "two")) as Picture) : []
      const ponds = strange ? Array.from({ length: 30 }, (_, i) => pictureFor(wildId(i + 1, n, sort === "strangers" ? "plain" : "both")) as Picture) : [...PICTURES.filter((p) => p.rows.length === n && (p.two === true) === two), ...more]
      const t = table(`${n} by ${n}, ${sort}`, ponds, 210)
      thinkingPays(t, { by: 1, measure: "rewards" })
      hintDoesNotPlay(t, { below: 1, measure: "rewards" })
      // Trying, slipping and reading on beats asking for everything; and asking beats every thumb there is.
      const of = (child: string) => t.rows.find((r) => r.child === child) as (typeof t.rows)[number]
      const [tries, asks] = [of("careless"), of("hint-taker")]
      assert.ok(tries.rewards > asks.rewards, `${t.name}: asking for everything does as well as trying\n${childTable(t)}`)
      for (const r of t.rows) if (r.mindless) {
        assert.ok(r.rewards < asks.rewards, `${t.name}: ${r.child} does better than a child who asks\n${childTable(t)}`)
        assert.ok(r.wins <= tries.wins, `${t.name}: ${r.child} keeps all three more often than a child who tries\n${childTable(t)}`)
      }
      if (process.env["TABLE"]) console.log(childTable(t))
      assert.ok(t.rows.every((r) => r.stuck === 0), t.name)
    }
})

test("a firefly that dozed off wakes again for a child who tries, in half the ponds where one slept and more", () => {
  const all = { slept: 0, woke: 0 }
  for (const n of [5, 8, 10] as const) {
    const ponds = [...PICTURES.filter((p) => p.rows.length === n), ...(["plain", "two", "both"] as const).flatMap((kind) => Array.from({ length: 14 }, (_, i) => pictureFor(wildId(i + 1, n, kind)) as Picture))]
    const count = (child: "careless" | "tapper") => {
      let [slept, woke, all3] = [0, 0, 0]
      for (let k = 0; k < ponds.length * (n === 5 ? 6 : 3); k++) {
        const { play, round } = pondOf(ponds[k % ponds.length] as Picture)
        const choose = mindOf<Move>(child, new Rng(k + 1))
        while (play.moves().length > 0) play.play(choose(play))
        if (round.asleep + round.woken === 0) continue
        slept += 1
        if (round.woken > 0) woke += 1
        if (round.glow === 3) all3 += 1
      }
      return { slept, woke, share: woke / slept, back: all3 / slept }
    }
    const [tries, taps] = [count("careless"), count("tapper")]
    assert.ok(tries.share >= 0.4, `${n}: ${tries.share.toFixed(2)} of ${tries.slept}`)
    // Tapping may wake one and put it to sleep again: it seldom ends with all three.
    assert.ok(tries.back > taps.back * 2, `${n}: all three at the end ${tries.back.toFixed(2)}, and for tapping ${taps.back.toFixed(2)}`)
    if (process.env["TABLE"]) console.log(`woke ${n}: ${tries.share.toFixed(2)}, all three ${tries.back.toFixed(2)}, tapping ${taps.back.toFixed(2)}`)
    all.slept += tries.slept
    all.woke += tries.woke
  }
  assert.ok(all.woke / all.slept >= 0.5, `${all.woke} of ${all.slept}`)
})
