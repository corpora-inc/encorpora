// The lark's song. Each puzzle has a tune of its own, made from its seed: one
// note for every group on the board. Each group finished adds the next note,
// and the lark sings back the end of the tune so far, so the song grows with
// the garden. The whole of it is sung when the last square is in.

import { Rng } from "./rng.ts"

/** Steps up the scale from the root, and how long, in beats. */
export type Note = { readonly step: number; readonly beats: number }

export type Mode = "major" | "minor" | "dorian" | "whole" | "sixth"
/** Five-note scales over two octaves and a bit: any two notes sound well together. */
export const SCALES: Readonly<Record<Mode, readonly number[]>> = {
  major: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28],
  minor: [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29],
  dorian: [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24, 26, 29],
  whole: [0, 2, 4, 7, 11, 12, 14, 16, 19, 23, 24, 26, 28],
  sixth: [0, 4, 5, 7, 11, 12, 16, 17, 19, 23, 24, 28, 29],
}

const RHYTHMS: readonly (readonly number[])[] = [
  [1, 1, 2],
  [1, 0.5, 0.5, 2],
  [1.5, 0.5, 2],
  [0.5, 0.5, 1, 2],
  [1, 1, 0.5, 0.5, 1],
  [0.5, 1, 0.5, 2],
]

/** A phrase answers the one before it: a shape, then the same shape moved or turned over, then home. */
export function makeSong(seed: number, length: number): Note[] {
  const rng = new Rng(seed)
  const shape = () => {
    const beats = rng.pick(RHYTHMS)
    let at = 0
    return beats.map((b) => {
      const note = { move: at, beats: b }
      at += rng.pick([-2, -1, -1, 1, 1, 1, 2, 3])
      at = Math.max(-3, Math.min(4, at))
      return note
    })
  }
  const a = shape()
  const b = shape()
  const plan: { part: typeof a; up: number; flip: boolean }[] = [
    { part: a, up: 0, flip: false },
    { part: a, up: rng.pick([1, 2]), flip: false },
    { part: b, up: rng.pick([2, 3]), flip: false },
    { part: a, up: rng.pick([0, 1]), flip: rng.int(2) === 1 },
  ]
  const root = 4
  const out: Note[] = []
  for (let i = 0; out.length < length; i++) {
    const p = plan[i % plan.length] as (typeof plan)[number]
    for (const n of p.part) {
      if (out.length === length) break
      out.push({ step: Math.max(0, Math.min(12, root + p.up + (p.flip ? -n.move : n.move))), beats: n.beats })
    }
  }
  // The last two come home.
  if (length >= 2) {
    out[length - 2] = { step: rng.pick([4, 6, 7]), beats: 1 }
    out[length - 1] = { step: 5, beats: 3 }
  }
  return out
}

/** How much of the tune the lark sings back when the `count`th group is finished. */
export const SING_BACK = 6
export const singBack = (song: readonly Note[], count: number): readonly Note[] => song.slice(Math.max(0, count - SING_BACK), count)
