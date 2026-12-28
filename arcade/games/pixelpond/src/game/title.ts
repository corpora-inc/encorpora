// The title's own picture, and the lanes friends swim in: over it and under it,
// never behind it. Pure: where things are.

import type { Rect } from "../../../../parts/shell/index.ts"

export type Lane = { readonly y: number; /** A friend's width. */ readonly size: number; readonly way: 1 | -1 }
export type TitlePlan = {
  /** The one who watches, and the unit its five pads are laid out in. */
  readonly x: number
  readonly y: number
  readonly s: number
  readonly lanes: readonly Lane[]
}
/** How far the picture reaches from its middle, in `s`: up, and down. */
export const PICTURE = { up: 1.42, down: 1.5, side: 2.05 } as const
const BOB = 5

export function titlePlan(area: Rect, friends: boolean): TitlePlan {
  const size = Math.max(30, Math.min(58, area.h * 0.17))
  const deep = size + BOB * 2
  const count = !friends ? 0 : area.h > 290 ? 2 : 1
  const room = area.h - count * deep
  const s = Math.min(area.w / (PICTURE.side * 2), room / (PICTURE.up + PICTURE.down + 0.1), 104)
  const slack = Math.max(0, room - s * (PICTURE.up + PICTURE.down))
  const top = area.y + (count > 0 ? deep : 0) + slack / 2
  const lanes: Lane[] = count === 0 ? [] : [{ y: area.y + deep / 2, size, way: 1 }]
  if (count === 2) lanes.push({ y: area.y + area.h - deep / 2, size, way: -1 })
  return { x: area.x + area.w / 2, y: top + s * PICTURE.up, s, lanes }
}
/** Where the `i`th of `count` in a lane is, and how much of it shows: they come out of the dark at one end and go into it at the other. */
export function inLane(area: Rect, lane: Lane, i: number, count: number, t: number): { readonly x: number; readonly alpha: number } {
  const along = (((i / count + (t * 14) / area.w) % 1) + 1) % 1
  const k = lane.way > 0 ? along : 1 - along
  const x = area.x + lane.size / 2 + k * (area.w - lane.size)
  return { x, alpha: Math.max(0, Math.min(1, Math.min(along, 1 - along) * 7)) }
}
/** How many a lane holds with water between them. */
export const laneHolds = (area: Rect, lane: Lane): number => Math.max(1, Math.floor((area.w - lane.size) / (lane.size * 1.35)))
