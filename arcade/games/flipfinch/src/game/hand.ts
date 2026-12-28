// Where the showing hand comes from: never along a line it is there to show.

const TAU = Math.PI * 2
/** Lower right, as a right hand lies. */
const USUAL = 0.82
/** Far enough from a line that nothing of it is under the hand. */
const CLEAR = 1.3
const apart = (a: number, b: number) => {
  const d = Math.abs(a - b) % TAU
  return Math.min(d, TAU - d)
}

/**
 * The way from the fingertip to the wrist, in radians, down the screen being
 * positive. `lines`: the ways the lines run from the tip. `reach`: how long
 * the hand is; it stays in the frame if any way clear of the lines does.
 */
export function handFrom(lines: readonly number[], tip: { readonly x: number; readonly y: number }, reach: number, frame: { readonly w: number; readonly h: number }): number {
  let best = USUAL
  let most = Number.NEGATIVE_INFINITY
  for (let i = 0; i < 24; i++) {
    const way = USUAL + (i * TAU) / 24
    const [x, y] = [tip.x + Math.cos(way) * reach, tip.y + Math.sin(way) * reach]
    const out = Math.max(0, -x, x - frame.w, -y, y - frame.h) / reach
    const clear = Math.min(CLEAR, ...lines.map((l) => apart(l, way)))
    const worth = clear * 10 - out * 6 - apart(way, USUAL) * 0.1
    if (worth <= most) continue
    most = worth
    best = way
  }
  return best
}
