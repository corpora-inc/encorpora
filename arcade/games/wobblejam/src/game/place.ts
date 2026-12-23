// Where a big call goes, and how hard the screen kicks: two small sums, apart
// from the screen so that a test can hold them.

/** A thing on screen a call must not cover, in CSS pixels. */
export type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/**
 * The top of a call: the highest place from `from` down where it covers none
 * of `taken` (the child's own number, the goals, a toast). A call that already
 * stands clear stays where it is (`now`). With no clear place it goes to the top.
 */
export function callTop(call: { readonly left: number; readonly right: number; readonly height: number }, from: number, to: number, taken: readonly Box[], now: number | null = null): number {
  const clear = (top: number) => taken.every((b) => b.right <= call.left || b.left >= call.right || b.bottom <= top || b.top >= top + call.height)
  if (now !== null && now >= from && now + call.height <= to && clear(now)) return now
  for (const top of [from, ...taken.map((b) => Math.ceil(b.bottom) + 2)].sort((a, b) => a - b)) if (top >= from && top + call.height <= to && clear(top)) return top
  return from
}

/** The kick after a hit of `amount`: hits close together keep the strongest, and one on its own is only itself. */
export const kickAfter = (since: number, was: number, amount: number): number => Math.max(since < 0.2 ? was : 0, amount)
