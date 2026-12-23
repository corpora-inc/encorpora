// Where things stand and how small they may be drawn, as plain sums: the
// scene and the bathhouse draw by these, and the tests try them at every frame.

export type Rect = { x: number; y: number; w: number; h: number }

/** The smallest a number in the scene is drawn, px: a level, a crew, how many more wait. */
export const LEAST_LABEL = 11
/** The smallest a thing to tap may be, px. */
export const LEAST_TOUCH = 44

/** A frame wide enough for the zigzag of stations; else they go down the deck in an S. */
export const isWide = (r: Rect): boolean => r.w / r.h >= 1.3

/** The size of a station: everything else in the baths is measured from it. */
export const stationSize = (r: Rect): number => (isWide(r) ? Math.min(r.w * 0.15, r.h * 0.28) : Math.min(r.w * 0.34, r.h * 0.17))
/** How tall a dragon stands. */
export const dragonSize = (r: Rect): number => stationSize(r) * 0.46

/** A number on a station: its px. */
export const labelPx = (S: number): number => Math.max(LEAST_LABEL, Math.round(S * 0.1))

/** Where the bathhouse begins, and where the deck does. */
export const houseTop = (r: Rect): number => r.y + r.h * 0.02
export const deckTop = (r: Rect): number => r.y + r.h * (isWide(r) ? 0.47 : 0.3)

/** The hall's ridge and eave, from the top of the house (0) to the deck (1), as it grows. Pip always has room above the ridge. */
export const hallRidge = (grand: number): number => (grand <= 0 ? 0.34 : grand === 1 ? 0.3 : 0.4)
export const hallEave = (grand: number): number => (grand <= 0 ? 0.58 : grand === 1 ? 0.55 : 0.62)
/** The hall's two ends, as shares of the baths' width, and how far in from them the ridge begins. */
export const hallEnds = (grand: number): readonly [number, number] => (grand <= 0 ? [0.22, 0.78] : [0.07, 0.93])
export const RIDGE_IN = 0.19

/** Pip's height. */
export const pipSize = (r: Rect): number => dragonSize(r) * 0.75
/** How much taller than its height Pip is, with its tuft. */
export const PIP_TALL = 1.5

/**
 * Where Pip stands: on the hall's ridge, in the middle, and beside the upper
 * floor once there is one. Never on the very top, where the goals and the
 * edge of the frame would cover its face.
 */
export function pipSpot(r: Rect, grand: number): { x: number; y: number } {
  const top = houseTop(r)
  const [a, b] = hallEnds(grand)
  const y = top + (deckTop(r) - top) * hallRidge(grand)
  const x = grand < 2 ? 0.5 : a + (b - a) * RIDGE_IN + 0.02
  return { x: r.x + r.w * x, y }
}

/** Half of Pip's touch area, each way. */
export const pipReach = (r: Rect): number => Math.max(LEAST_TOUCH / 2, dragonSize(r) * 0.7)

/** Where a toast stands: on the hall's wall, under Pip and above the deck. */
export const toastSpot = (r: Rect, grand: number): number => {
  const top = houseTop(r)
  return top + (deckTop(r) - top) * hallEave(grand)
}
