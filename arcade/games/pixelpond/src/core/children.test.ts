// What a pond rewards, asked of the children every game is asked with
// (arcade/parts/children), at every size and with two kinds.

import assert from "node:assert/strict"
import { test } from "node:test"

import { firstIsKind, hintDoesNotPlay, type Mind, type Play, playChildren, thinkingPays } from "../../../../parts/children/index.ts"
import { cellsOf, SECOND, stepsFrom, WATER } from "./logic.ts"
import { type Picture, PICTURES } from "./pictures.ts"
import { EMPTY, Round } from "./round.ts"

/** One stroke of one kind of pad. */
type Move = { readonly cells: readonly number[]; readonly as: 1 | 2; readonly swipe?: "row" | "col" }

function pondOf(picture: Picture): Play<Move> {
  const r = new Round(picture)
  const open = () => r.cells.flatMap((c, i) => (c === EMPTY ? [i] : []))
  const swipes = (axis: "row" | "col"): Move[] =>
    Array.from({ length: r.n }, (_, at): Move => ({ cells: cellsOf(r.n, { axis, at }).filter((i) => r.cells[i] === EMPTY), as: 1, swipe: axis })).filter((m) => m.cells.length > 0)
  /** What the numbers prove, a run at a time; found with no look at the answer. */
  const proved = (): Move[] => {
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
  return {
    moves: () => (r.done ? [] : [...open().flatMap((i): Move[] => (r.two ? [{ cells: [i], as: 1 }, { cells: [i], as: 2 }] : [{ cells: [i], as: 1 }])), ...swipes("row"), ...swipes("col"), ...proved()]),
    play: ({ cells, as }) => {
      for (const i of cells) if (r.plant(i, as).kind === "slip") return
      r.strokeWell()
    },
    outcome: () => ({ wins: r.done && r.glow === 3 ? 1 : 0, progress: r.share, rewards: r.done ? r.glow : 0 }),
    think: () => proved()[0] as Move,
    // The button pressed until the square is shown, and that square planted.
    hint: () => {
      const h = r.hint()
      if (!h) return null
      r.looked()
      r.shown()
      return { cells: [h.cell], as: r.answer[h.cell] === 2 ? 2 : 1 }
    },
  }
}
const swiper = (axis: "row" | "col") => (): Mind<Move> => (p) => p.moves().find((m) => m.swipe === axis) as Move
const table = (name: string, of: (p: Picture) => boolean) => {
  const ponds = PICTURES.filter(of)
  return playChildren({ name, games: 60, most: 600, start: (seed) => pondOf(ponds[seed % ponds.length] as Picture), tricks: { "swipes rows": swiper("row"), "swipes columns": swiper("col") } })
}

test("the first ponds are kind to a careless child", () => {
  firstIsKind(table("three by three", (p) => p.rows.length === 3), { least: 2.5, measure: "rewards" })
})

test("thinking pays at every size, and whoever takes every hint does worse than one who thinks", () => {
  for (const two of [false, true])
    for (const n of [5, 8, 10]) {
      const t = table(`${n} by ${n}${two ? ", two kinds" : ""}`, (p) => p.rows.length === n && (p.two === true) === two)
      thinkingPays(t, { by: 1, measure: "rewards" })
      hintDoesNotPlay(t, { below: 1, measure: "rewards" })
      assert.ok(t.rows.every((r) => r.stuck === 0), t.name)
    }
})
