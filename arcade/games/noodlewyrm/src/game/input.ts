// What a finger means: a pad pressed, a swipe, or a tap beside the wyrm. One
// stroke one way is one turn, however slow, long or crooked; a finger that
// stays down and goes another way has turned again.

import type { Act } from "../../../../parts/input/index.ts"
import type { Rect } from "../../../../parts/shell/index.ts"
import type { Dir } from "../core/run.ts"

/** A swipe is this long before it is one. */
export const STROKE_PX = 22
/** A finger lifted sooner has flicked, if it ended this far from where it began. */
const FLICK_PX = 8
const wayOf = (dx: number, dy: number): Dir => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0)

type Finger = { x: number; y: number; ax: number; ay: number; told: Dir | null; pad: boolean }
export class Steering {
  private readonly fingers = new Map<number, Finger>()
  private readonly pads: () => readonly Rect[]
  private readonly tell: (dir: Dir, pad: boolean) => void
  private readonly tapped: (x: number, y: number) => void
  /** `pads`: up, right, down, left. */
  constructor(pads: () => readonly Rect[], tell: (dir: Dir, pad: boolean) => void, tapped: (x: number, y: number) => void) {
    this.pads = pads
    this.tell = tell
    this.tapped = tapped
  }
  hand(act: Act): void {
    if (act.kind === "hover" || act.kind === "hold") return
    if (act.kind === "press") {
      const pad = this.pads().findIndex((r) => act.x >= r.x && act.x < r.x + r.w && act.y >= r.y && act.y < r.y + r.h)
      this.fingers.set(act.id, { x: act.x, y: act.y, ax: act.x, ay: act.y, told: null, pad: pad >= 0 })
      if (pad >= 0) this.tell(pad as Dir, true)
      return
    }
    const f = this.fingers.get(act.id)
    if (!f) return
    if (act.kind === "cancel") {
      this.fingers.delete(act.id)
      return
    }
    if (!f.pad) this.move(f, act.x, act.y)
    if (act.kind === "release") {
      this.fingers.delete(act.id)
      if (f.pad || f.told !== null) return
      if (act.as === "tap") this.tapped(act.x, act.y)
      // More than a tap and less than a stroke: a short flick, and it turns.
      else if (Math.max(Math.abs(act.dx), Math.abs(act.dy)) >= FLICK_PX) this.tell(wayOf(act.dx, act.dy), false)
    }
  }
  private move(f: Finger, x: number, y: number): void {
    const [mx, my] = [x - f.x, y - f.y]
    f.x = x
    f.y = y
    if (f.told !== null) {
      // The way it is going already carries the start along, and a slant is forgiven: only going more across than along adds up.
      const along = f.told % 2 === 1
      const by = Math.abs(along ? mx : my)
      if (along) {
        if ((f.told === 1) === mx > 0) f.ax = x
        f.ay += Math.max(-by, Math.min(by, y - f.ay))
      } else {
        if ((f.told === 2) === my > 0) f.ay = y
        f.ax += Math.max(-by, Math.min(by, x - f.ax))
      }
    }
    const [dx, dy] = [x - f.ax, y - f.ay]
    if (Math.max(Math.abs(dx), Math.abs(dy)) < STROKE_PX) return
    const dir = wayOf(dx, dy)
    f.ax = x
    f.ay = y
    if (dir === f.told) return
    f.told = dir
    this.tell(dir, false)
  }
}
