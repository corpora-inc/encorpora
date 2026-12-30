// Progress a child can read at a glance on a button too small for a number:
// a row of beads, each filling in turn. "Three of five, and a bit."

export const PIPS_SHOWN = 5

/** How full each bead is, 0 to 1. The last is full only when the whole is: nearly there never looks like there. */
export function pipFills(progress: number, n = PIPS_SHOWN): number[] {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : progress > 0 ? 1 : 0
  return Array.from({ length: n }, (_, i) => {
    const k = Math.max(0, Math.min(1, p * n - i))
    // Begun shows as begun.
    if (k <= 0) return 0
    if (k >= 1) return 1
    return Math.max(0.2, Math.min(0.8, k))
  })
}
