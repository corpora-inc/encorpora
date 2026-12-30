// The camera: Bobbin a little left of centre with room ahead, the mist at
// the bottom, and the view pulled back a touch as speed builds.

import { MIST_Y, RANGE } from "../sim/sim.ts"

export type Frame = { readonly width: number; readonly height: number; readonly safeTop: number; readonly safeBottom: number }

/** The least of the world a screen shows, in metres, before zoom. */
const MIN_WIDE = 28
const MIN_TALL = 16
/** On an upright phone: enough ahead to see the next bloom. */
const MIN_WIDE_UPRIGHT = RANGE * 1.7

/** How stiffly the camera follows its target. */
const FOLLOW_K = 9

export class Camera {
  x = 0
  y = 8
  /** Pixels (CSS) per metre. */
  ppm = 30
  zoom = 1
  shake = 0
  /** Where on the screen Bobbin should be while an arrival is watched (shares from the left and the top), or `null`. */
  stage: readonly [number, number] | null = null
  /** Across the world: the moon drop to fly for, kept in sight while Bobbin swings for it. */
  see: number | null = null
  private vx = 0
  private vy = 0

  base(frame: Frame): number {
    const upright = frame.height > frame.width
    const wide = upright ? MIN_WIDE_UPRIGHT : MIN_WIDE
    return Math.max(4, Math.min(frame.width / wide, frame.height / MIN_TALL))
  }

  /**
   * The lowest the camera looks. The mist's edge just above the bottom; a tall
   * screen shows more of it, so Bobbin's world sits in the middle rather than
   * at the foot of a sky.
   */
  private lowest(halfH: number): number {
    return MIST_Y - Math.max(0.3, Math.min(3, (halfH * 2 - 22) * 0.15)) + halfH
  }

  /** How far something at `y` must rise to stand at the stage's height with the ground still at the foot of the screen. */
  liftTo(frame: Frame, y: number): number {
    if (!this.stage) return 0
    const halfH = frame.height / this.base(frame) / 2
    return Math.max(0, this.lowest(halfH) + (0.5 - this.stage[1]) * 2 * halfH - y)
  }

  private targetOf(frame: Frame, hx: number, hy: number, vx: number): readonly [number, number] {
    const ppm = this.base(frame) / this.zoom
    const halfW = frame.width / ppm / 2
    const halfH = frame.height / ppm / 2
    if (this.stage) return [hx + (0.5 - this.stage[0]) * 2 * halfW, Math.max(this.lowest(halfH), hy - (0.5 - this.stage[1]) * 2 * halfH)]
    // Room ahead, more with speed. The spring that follows this target lags it
    // by about 2/k seconds of travel, so the lead carries that much again: at
    // any speed, the next bloom is on screen before Bobbin lets go.
    const lead = Math.max(-2, Math.min(halfW * 0.55, halfW * (frame.height > frame.width ? 0.36 : 0.22) + Math.max(0, vx) * (0.22 + 2 / FOLLOW_K)))
    const ty = Math.max(this.lowest(halfH), hy - halfH * 0.35)
    // The drop in sight, and Bobbin too: never nearer the left edge than a tenth of the screen.
    const x = this.see === null ? hx + lead : Math.min(Math.max(hx + lead, this.see + 2 - halfW), Math.max(hx + lead, hx + halfW * 0.76))
    return [x, ty]
  }

  snap(frame: Frame, hx: number, hy: number): void {
    this.zoom = 1
    const [tx, ty] = this.targetOf(frame, hx, hy, 0)
    this.x = tx
    this.y = ty
    this.vx = 0
    this.vy = 0
    this.ppm = this.base(frame)
  }

  follow(frame: Frame, dt: number, hx: number, hy: number, vx: number, vy: number, calm: boolean): void {
    const speed = Math.hypot(vx, vy)
    const zoomTo = calm ? 1 : 1 + Math.min(0.14, Math.max(0, speed - 10) * 0.012)
    this.zoom += (zoomTo - this.zoom) * Math.min(1, dt * 1.5)
    const [tx, ty] = this.targetOf(frame, hx, hy, vx)
    // A critically damped spring each way: smooth, never overshooting much.
    const k = calm ? FOLLOW_K * 0.67 : FOLLOW_K
    const ax = (tx - this.x) * k * k - this.vx * 2 * k
    const ay = (ty - this.y) * k * k * 0.6 - this.vy * 2 * k * 0.8
    this.vx += ax * dt
    this.vy += ay * dt
    this.x += this.vx * dt
    this.y += this.vy * dt
    if (this.stage) {
      this.ppm = this.base(frame) / this.zoom
      this.shake = Math.max(0, this.shake - dt * 2.5)
      return
    }
    // Never let Bobbin leave the screen, however fast.
    const ppm = this.base(frame) / this.zoom
    const halfW = frame.width / ppm / 2
    const halfH = frame.height / ppm / 2
    if (hx > this.x + halfW * 0.7) this.x = hx - halfW * 0.7
    // Going forward, always the vine's reach ahead on screen: the next bloom is never a surprise.
    const ahead = Math.min(RANGE + 2 + Math.max(0, Math.min(1.6, (vx - 10) * 0.2)), halfW * 1.68)
    if (vx > 0 && this.x < hx + ahead - halfW) {
      this.x = hx + ahead - halfW
      this.vx = Math.max(this.vx, vx)
    }
    if (hx < this.x - halfW * 0.8) this.x = hx + halfW * 0.8
    if (hy > this.y + halfH * 0.75) this.y = hy - halfH * 0.75
    this.ppm = ppm
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.5)
  }
}
