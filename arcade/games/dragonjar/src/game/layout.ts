// Where everything goes for a frame size. Upright: the HUD in a band across
// the top, the jar under it, the chain of creatures along the bottom. On a
// wide screen: the jar in the middle at full height, the score and goals in a
// column on its left, what comes next, the power and the chain on its right.

import type { Jar } from "../sim/jars.ts"

export type Rect = { x: number; y: number; w: number; h: number }

export type Layout = {
  readonly mode: "tall" | "wide"
  readonly width: number
  readonly height: number
  /** Pixels per jar unit, and where the jar's (0, 0) (the left of its mouth) sits. */
  readonly scale: number
  readonly ox: number
  readonly oy: number
  readonly menu: Rect
  readonly score: Rect
  readonly goals: Rect
  readonly next: Rect
  readonly power: Rect
  /** The chain of kinds: a row (tall) or a grid of two columns (wide). */
  readonly ladder: Rect
  readonly ladderCols: number
  /** Calls ("Chain ×4!") show here. */
  readonly call: Rect
}

export type Insets = { top: number; right: number; bottom: number; left: number }

/** Above the jar's mouth: room for the dropper and what it holds. */
export const ABOVE = 3.1
/** Below the floor: the jar's base and what it stands on. */
export const BELOW = 0.9
/** The glass on either side. */
export const SIDE = 0.6

const BUTTON = 48
const POWER = 60
const PAD = 10

export function layoutFor(width: number, height: number, safe: Insets, jar: Jar): Layout {
  const unitsW = jar.width + SIDE * 2
  const unitsH = ABOVE + jar.depth + BELOW
  const left = safe.left + PAD
  const right = width - safe.right - PAD
  const top = safe.top + PAD
  const bottom = height - safe.bottom - PAD
  const innerW = right - left
  const innerH = bottom - top
  // Wide when a jar at full height leaves room for two columns beside it.
  const fullScale = innerH / unitsH
  const wideCols = (innerW - unitsW * fullScale) / 2
  if (width > height * 1.08 && wideCols >= 132) {
    const col = Math.min(250, wideCols - PAD)
    const scale = Math.min(fullScale, (innerW - 2 * (col + PAD)) / unitsW)
    const jarW = unitsW * scale
    const ox = left + (innerW - jarW) / 2 + SIDE * scale
    const oy = top + (innerH - unitsH * scale) / 2 + ABOVE * scale
    const lx = left
    const rx = right - col
    const ladderCols = 2
    const cell = Math.min(46, Math.max(30, (innerH - POWER - PAD * 3) / 6))
    const ladderH = cell * 6
    return {
      mode: "wide",
      width,
      height,
      scale,
      ox,
      oy,
      menu: { x: lx, y: top, w: BUTTON, h: BUTTON },
      score: { x: lx, y: top + BUTTON + PAD, w: col, h: 64 },
      goals: { x: lx, y: top + BUTTON + PAD * 2 + 64, w: col, h: Math.max(0, bottom - (top + BUTTON + PAD * 2 + 64)) },
      next: { x: rx, y: top, w: POWER, h: POWER },
      power: { x: rx + POWER + PAD, y: top, w: POWER, h: POWER },
      ladder: { x: rx, y: Math.min(bottom - ladderH, top + POWER + PAD * 2), w: Math.min(col, cell * ladderCols), h: ladderH },
      ladderCols,
      call: { x: ox - SIDE * scale, y: oy + scale * 1.6, w: jarW, h: 60 },
    }
  }
  const band = BUTTON + PAD + 14
  const ladderH = Math.min(40, Math.max(28, innerW / 11))
  const availH = innerH - band - ladderH - PAD
  const scale = Math.min(innerW / unitsW, availH / unitsH)
  const jarW = unitsW * scale
  const ox = left + (innerW - jarW) / 2 + SIDE * scale
  const oy = top + band + (availH - unitsH * scale) / 2 + ABOVE * scale
  const ladderW = Math.min(innerW, ladderH * 11)
  return {
    mode: "tall",
    width,
    height,
    scale,
    ox,
    oy,
    menu: { x: left, y: top, w: BUTTON, h: BUTTON },
    score: { x: left + BUTTON + PAD, y: top - 2, w: Math.max(60, innerW - BUTTON - POWER * 2 - PAD * 4), h: 38 },
    goals: { x: left + BUTTON + PAD, y: top + 38, w: Math.max(60, innerW - BUTTON - POWER * 2 - PAD * 4), h: 20 },
    next: { x: right - POWER * 2 - PAD, y: top, w: POWER, h: POWER },
    power: { x: right - POWER, y: top, w: POWER, h: POWER },
    ladder: { x: left + (innerW - ladderW) / 2, y: bottom - ladderH, w: ladderW, h: ladderH },
    ladderCols: 11,
    call: { x: left, y: oy + scale * 1.6, w: innerW, h: 60 },
  }
}
