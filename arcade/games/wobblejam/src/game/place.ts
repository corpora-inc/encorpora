// Where a big call goes, and how hard the screen kicks: two small sums, apart
// from the screen so that a test can hold them.

/** A thing on screen a call must not cover, in CSS pixels. */
export type Box = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/** Where a call goes: its middle, its top, and how large, 1 as drawn. */
export type Spot = { readonly x: number; readonly top: number; readonly size: number }

/** A call shrinks by these steps, and no smaller. */
const SIZES = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.44] as const

/**
 * Where a call of this width and height covers none of `taken` (the numbers,
 * the goals, a toast, the bonk button) and stays in the room. Full size
 * comes first: in the middle, as high as it can be; then beside what is in the
 * way. Only with no such place is it made smaller. One that stands clear stays
 * where it is (`now`). Null: there is no place at all.
 */
export function placeCall(call: { readonly width: number; readonly height: number }, room: Box, taken: readonly Box[], now: Spot | null = null, sizes: readonly number[] = SIZES): Spot | null {
  const middle = (room.left + room.right) / 2
  const clear = ({ x, top, size }: Spot) => {
    const [left, right, bottom] = [x - (call.width * size) / 2, x + (call.width * size) / 2, top + call.height * size]
    if (left < room.left || right > room.right || top < room.top || bottom > room.bottom) return false
    return taken.every((b) => b.right <= left || b.left >= right || b.bottom <= top || b.top >= bottom)
  }
  if (now && clear(now)) return now
  for (const size of sizes) {
    const half = (call.width * size) / 2
    // Just under something, or just over it.
    const tops = [room.top, ...taken.flatMap((b) => [Math.ceil(b.bottom) + 1, Math.floor(b.top - call.height * size) - 1])].sort((a, b) => a - b)
    const beside = taken.flatMap((b) => [Math.ceil(b.right + half) + 1, Math.floor(b.left - half) - 1]).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))
    for (const xs of [[middle], beside]) {
      for (const top of tops) {
        for (const x of xs) {
          const spot = { x, top, size }
          if (clear(spot)) return spot
        }
      }
    }
  }
  return null
}

/** The kick after a hit of `amount`: hits close together keep the strongest, and one on its own is only itself. */
export const kickAfter = (since: number, was: number, amount: number): number => Math.max(since < 0.2 ? was : 0, amount)
