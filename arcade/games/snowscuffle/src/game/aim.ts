// From a finger to a throw, and from a frame to the yard. No canvas here.

import { CHILD_X, FASTEST, type Rival, type Scuffle, SPOTS, type V, bodyOf, HAND, lob } from "../core/sim.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import type { View } from "./scene.ts"

/** What of the yard is always in the frame: from here to there, and this high. */
export const SEEN = { left: -4, right: 101, up: 62, down: 8 } as const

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
export function fromPull(dx: number, dy: number, most: number): V {
  const k = FASTEST / most
  // Mostly up or down says nothing of which way it was meant: read it as a pull.
  const push = dx > 0 && dx > Math.abs(dy) * 0.35
  return push ? { x: dx * k, y: -dy * k } : { x: -dx * k, y: dy * k }
}
/** How much of the way the dots show: all of it at first, never less than half. */
export const dotsFor = (level: number): number => (level < 0.22 ? 1 : Math.max(0.5, 1.08 - level * 0.6))

/** A first aim for the keys, at whoever is up. */
export function keyAim(s: Scuffle): V {
  const up: Rival | undefined = s.rivals.find((r) => r.up > 0.5) ?? s.rivals[0]
  if (!up) return { x: 40, y: 40 }
  const b = bodyOf(up)
  return lob(HAND, { x: b.x, y: SPOTS[up.spot].y + up.kind.tall }, 1.2, s.wind)
}
export { CHILD_X }
