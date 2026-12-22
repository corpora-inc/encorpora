// How many of a row of chips show at once: as many as fit at a finger's width,
// and when there are more, a few with an arrow each side, the chosen one among them.

export const CHIP_LEAST = 44
export const CHIP_GAP = 4

/** How many things of a chip's least width fit across. */
export const chipFit = (width: number): number => Math.max(3, Math.floor((width + CHIP_GAP) / (CHIP_LEAST + CHIP_GAP)))

/** Which chips show: from `from`, `count` of them, with arrows or without. */
export function chipWindow(total: number, chosen: number, width: number): { from: number; count: number; arrows: boolean } {
  const fit = chipFit(width)
  if (total <= fit) return { from: 0, count: total, arrows: false }
  const count = fit - 2
  return { from: Math.max(0, Math.min(total - count, chosen - Math.floor(count / 2))), count, arrows: true }
}
