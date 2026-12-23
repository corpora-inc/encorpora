// From a finger to a throw, and from a frame to the yard. No canvas here.

import { CHILD_X, FASTEST, type Scuffle, SPOTS, type V } from "../core/sim.ts"
import { standAim } from "../core/kids.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import type { View } from "./scene.ts"

/** What of the yard is always in the frame: from here to there, and this high. */
export const SEEN = { left: -1, right: 104, up: 62, down: 8 } as const

export function viewOf(area: Rect, w: number, h: number): View {
  const k = Math.min(area.w / (SEEN.right - SEEN.left), area.h / (SEEN.up + SEEN.down))
  const x = area.x + (area.w - (SEEN.right - SEEN.left) * k) / 2 - SEEN.left * k
  // In a tall frame the ground is a little under the middle, and the sky is for lobs.
  const spare = area.h - (SEEN.up + SEEN.down) * k
  return { k, x, y: area.y + area.h - SEEN.down * k - spare * 0.24, w, h }
}
export const toYard = (v: View, px: number, py: number): V => ({ x: (px - v.x) / v.k, y: (v.y - py) / v.k })
/** The child's own corner: a press there ducks. */
export const OWN = { right: 26, up: 24 } as const
export const isOwn = (p: V): boolean => p.x < OWN.right && p.y < OWN.up && p.y > -16

/** How far a finger pulls for the hardest throw: as far on every screen as a small hand goes. */
export const pullFor = (w: number, h: number): number => Math.max(104, Math.min(190, Math.min(w, h) * 0.3))
/** Pull back like a sling; or push the way it should go. Either is right: the dots say. */
export function fromPull(dx: number, dy: number, most: number, push: boolean): V {
  const k = FASTEST / most
  return push ? { x: dx * k, y: -dy * k } : { x: -dx * k, y: dy * k }
}
/** Which it is, asked once, as the finger leaves the place it came down. Mostly up or down says nothing: that is a pull. */
export const isPush = (dx: number, dy: number): boolean => dx > 0 && dx > Math.abs(dy) * 0.8
/** How near an aim may pass and still go to somebody: more where the whole yard is a hand wide, and in the gentler yards. */
export const giveFor = (k: number, level: number): number => Math.max(3, (k < 4 ? 9 : 5) - 3 * Math.max(0, level))
/** How much of the way the dots show: all of it at first, never less than half. */
export const dotsFor = (level: number): number => (level < 0.22 ? 1 : Math.max(0.5, 1.08 - level * 0.6))

/** On a small screen everybody is drawn bigger, about their feet. What is hit is a finger wide by itself. */
export const drawnAt = (k: number): number => Math.max(1, Math.min(1.3, 4.1 / k))
/** Where a lantern lights the dots: round the child's, and round each wall over there. */
export const LIT = 13
export const isLit = (s: Scuffle, p: V): boolean => s.setup.dark !== true || Math.hypot(p.x - 21, p.y - 11) < LIT * 1.5 || s.rivals.some((r) => Math.hypot(p.x - SPOTS[r.spot].x + 7, p.y - SPOTS[r.spot].y - 11) < LIT)

/** The stand the keys begin at: that of whoever is up. */
export function keyStand(s: Scuffle): number {
  return (s.rivals.find((r) => r.up > 0.5) ?? s.rivals[0])?.spot ?? 0
}
/** Where the keys would throw: at a stand, and so much higher or lower. */
export const keyThrow = (s: Scuffle, k: { readonly at: number; readonly up: number }): V => {
  const v = standAim(k.at, s.wind)
  return { x: v.x, y: Math.max(-20, Math.min(84, v.y + k.up)) }
}
export { CHILD_X }
