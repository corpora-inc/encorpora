// How tall a tower stands. The tallest tower wins, so a child must be able to
// see who is winning without a number: height is a sum of the score alone, the
// same for every critter on the screen, and it always rises with it. A gold
// jelly is worth three and stands three high.
//
// It rises fast at first, where rounds are close and a jelly is a jelly, and
// slower as towers grow, so that a big one still fits a phone held sideways.

import { worth } from "../sim/sim.ts"

/** A tower as it is drawn, from the bottom: every ten jellies set into one block, and the rest stand on top. */
export type Layer = { readonly k: number; readonly tier: 0 | 1; readonly from: number; /** What its jellies are worth: its share of the height. */ readonly worth: number }

/** The score that fills the room there is for a tower; a taller one goes on up, behind the strip. */
const FULL = 75
/** A first jelly's height, in metres. */
const FIRST = 0.3
/** The share of the play area a full tower takes, and the most, in metres. */
const SHARE = 0.46
const MOST = 4

/** Pixels high for a score. */
export type Tall = (score: number) => number

/** For `unit` pixels a metre and a play area `room` pixels high: a curve that starts at a jelly a jelly, and is full at `FULL`. */
export function tallFor(unit: number, room: number): Tall {
  const first = FIRST * unit
  const full = Math.max(first * 5, Math.min(MOST * unit, SHARE * room))
  // full = first × ln(1 + FULL × k) / k: it falls as k grows.
  let [lo, hi] = [1e-4, 20]
  for (let i = 0; i < 40; i++) {
    const k = (lo + hi) / 2
    if ((first * Math.log(1 + FULL * k)) / k > full) lo = k
    else hi = k
  }
  const k = (lo + hi) / 2
  return (score) => (first * Math.log(1 + score * k)) / k
}

/** The tower of a stack, gold where a ten has gold in it. */
export function towerLayers(stack: readonly number[], gold: number): Layer[] {
  const out: Layer[] = []
  const tens = Math.floor(stack.length / 10) * 10
  for (let from = 0; from < tens; from += 10) {
    const ten = stack.slice(from, from + 10)
    const all = ten.reduce((n, k) => n + worth(k), 0)
    out.push({ k: all > 10 ? gold : (ten[0] as number), tier: 1, from, worth: all })
  }
  for (let from = tens; from < stack.length; from++) out.push({ k: stack[from] as number, tier: 0, from, worth: worth(stack[from] as number) })
  return out
}

/** Each layer's height, from the bottom: together exactly the tower's, shared by what each is worth. */
export function layerHeights(layers: readonly Layer[], tall: Tall): number[] {
  const score = layers.reduce((n, l) => n + l.worth, 0)
  const each = score > 0 ? tall(score) / score : 0
  return layers.map((l) => l.worth * each)
}

/** How much of a layer's top shows over the edge of the next, for the width of the tower: the same on a block and on a jelly, or a tower would sink as its top layer changed. */
const LID = 0.13
/** The line round a jelly `width` wide. */
export const outline = (width: number): number => Math.max(1, width * 0.05)

/** The body to draw for a layer `high` pixels high: with its lid and its line, its painted top is the same way over `high` whatever the layer. */
export const bodyHeight = (high: number, base: number, width: number): number => Math.max(1, high + base * LID + (outline(base) - outline(width)) / 2)
