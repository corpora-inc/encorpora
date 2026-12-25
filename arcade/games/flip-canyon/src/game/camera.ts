// The camera leads the buggy, so what is coming is on screen; it pulls back
// as speed builds ("breathes"), and shakes on hard landings. With reduced
// motion: no shake, and gentler, slower framing changes.

export type Frame = { width: number; height: number; safeTop: number; safeBottom: number; /** The device's own left edge (a notch), 0 if left out. */ safeLeft?: number }

/** An upright screen: the buggy's middle keeps this far (m) from the left edge. */
const EDGE_UPRIGHT = 3
/** The menu button, from the safe corner: its right and lower edges, shadow and all (style.css, `.hud-menu`). */
export const MENU_PX = { right: 58, bottom: 60 }
/** On a short frame, the lower edge of the game's name on the title (style.css, `.logo`; tools/layout.ts holds it there). */
export const LOGO_PX = 66
/** Half a buggy, exhaust to bumper, and the most a landing shakes the picture (m). */
const HALF_BUGGY = 1.6
const SHAKEN = 0.35
/** Bumper to bumper, in metres, and the fewest pixels that may be: on an upright screen, and on its side. */
export const BUGGY_LONG = 2.72
export const BUGGY_PX = 56
const BUGGY_PX_WIDE = 40

export class Camera {
  x = 0
  y = 0
  /** Pixels (CSS) per metre. */
  ppm = 30
  private lead = 0
  private rise = 0
  private zoom = 1
  /** How far a landing has hold of the camera, 0 to 1. */
  private down = 0
  private trauma = 0
  private shakeT = 0
  shakeX = 0
  shakeY = 0
  calm = false
  /** Where the buggy sits vertically, as a fraction of the screen below centre (menus put it low). */
  lower = 0
  /** Pixels at the top of the frame that the buggy keeps out of; 0 for none. */
  ceiling = 0

  static upright(frame: Frame): boolean {
    return frame.height > frame.width * 1.2
  }

  /** The base scale for a screen: about 13 m across a phone held upright, more on a laptop. A short frame shows less sky rather than a tiny buggy. */
  static basePpm(frame: Frame): number {
    const usable = frame.height - frame.safeTop - frame.safeBottom
    return Math.min(frame.width / 13.5, Math.max(usable / 16, Math.min(usable / 11, 20)))
  }

  /**
   * How near the left edge (m) the buggy's middle may come at this scale. Held
   * sideways a high jump goes up beside the menu button, so the buggy always
   * keeps to the right of it; upright, it never flies that high on the screen.
   */
  static edge(frame: Frame, ppm: number): number {
    return Camera.upright(frame) ? EDGE_UPRIGHT : ((frame.safeLeft ?? 0) + MENU_PX.right) / ppm + HALF_BUGGY + SHAKEN
  }

  /** How far the camera may pull back: never so far that the buggy is a speck. */
  static leastZoom(frame: Frame): number {
    return Math.min(1, (Camera.upright(frame) ? BUGGY_PX : BUGGY_PX_WIDE) / BUGGY_LONG / Camera.basePpm(frame))
  }

  snap(x: number, y: number, frame: Frame): void {
    this.x = x + this.leadFor(0, frame)
    this.y = y + this.biasFor(frame)
    this.lead = 0
    this.rise = 0
    this.down = 0
    this.zoom = 1
    this.ppm = Camera.basePpm(frame)
    this.trauma = 0
  }

  private leadFor(vx: number, frame: Frame): number {
    const visible = frame.width / (Camera.basePpm(frame) * this.zoom)
    // At rest the buggy sits a little left of centre; at speed, further left.
    const base = visible * 0.16
    return Math.max(-visible * 0.1, Math.min(visible * 0.3, base + vx * 0.28))
  }

  private biasFor(frame: Frame): number {
    // Upright phones: show more of what lies below and ahead.
    const usable = frame.height - frame.safeTop - frame.safeBottom
    const visibleH = usable / (Camera.basePpm(frame) * this.zoom)
    // Controls sit at the bottom; keep the buggy above them, and no more bare earth than that needs.
    return (Camera.upright(frame) ? visibleH * 0.24 : visibleH * 0.06) + visibleH * this.lower
  }

  /**
   * `ahead`: the far side of a crossing coming up (a gap, a ferry, a lift).
   * The camera pulls back and leads until it is on screen, so a child sees
   * where the platform goes and where to land before committing.
   * `landing`: in the air, where the buggy comes down. The camera looks down
   * to it and pulls back until both are on screen, so there is time to judge a flip.
   * `rest`: the arch at the end, once it is reached: the camera stays there.
   */
  update(dt: number, x: number, y: number, vx: number, vy: number, frame: Frame, airborne = false, ahead: { x: number; y: number } | null = null, rest: { x: number; y: number } | null = null, landing: { x: number; y: number } | null = null): void {
    const speed = Math.sqrt(vx * vx + vy * vy)
    const range = this.calm ? 0.12 : 0.28
    const t = Math.min(1, Math.max(0, (speed - 7) / 18))
    // In the air, pull back further so the landing is in view (most on an upright phone).
    const portrait = Camera.upright(frame)
    const least = Camera.leastZoom(frame)
    const air = airborne ? (portrait ? 0.14 : 0.08) : 0
    let wantZoom = 1 - range * t * t * (3 - 2 * t) - (this.calm ? air * 0.5 : air)
    const visibleAtBase = frame.width / Camera.basePpm(frame)
    let wantLead = this.leadFor(vx, frame)
    let wantRise = Math.max(-3, Math.min(2.5, vy * 0.16))
    if (ahead) {
      // The buggy a tenth of the way in, the far side 2 m inside the right edge.
      const span = Math.max(0, ahead.x + 2 - x) / 0.85
      const zoomFor = Math.min(1, visibleAtBase / span)
      if (zoomFor < wantZoom) wantZoom = zoomFor
      wantLead = Math.max(wantLead, (visibleAtBase / wantZoom) * 0.4)
      wantRise = Math.max(-4, Math.min(4, (ahead.y - y) * 0.5))
    }
    const usable = frame.height - frame.safeTop - frame.safeBottom
    if (landing && !rest) {
      // From above the driver's head to the road, clear of the pads, and as far along as the landing.
      const tall = usable / Math.max(1, y - landing.y + 4)
      const long = frame.width / (Math.max(0, landing.x + 2 - x) / 0.85 + 0.01)
      wantZoom = Math.min(wantZoom, Math.min(tall, long) / Camera.basePpm(frame))
      wantLead = Math.max(wantLead, Math.min(landing.x - x, (visibleAtBase / Math.max(least, wantZoom)) * 0.4))
    }
    if (rest) {
      // Room for the arch and the whole slide to a stop.
      wantZoom = Math.min(1, visibleAtBase / 17)
      wantLead = rest.x - x
      wantRise = 0
    }
    wantZoom = Math.max(least, wantZoom)
    this.zoom += (wantZoom - this.zoom) * Math.min(1, dt * (this.calm ? 0.8 : ahead ? 2.4 : landing ? 2.4 : airborne ? 1.2 : 1.6))
    this.ppm = Camera.basePpm(frame) * this.zoom

    this.lead += (wantLead - this.lead) * Math.min(1, dt * (rest ? 9 : this.calm ? 1.2 : 2.2))
    this.rise += (wantRise - this.rise) * Math.min(1, dt * 2)
    // The buggy stays wholly in the frame, however fast the far side pulls the camera on.
    const half = frame.width / this.ppm / 2
    this.lead = Math.min(this.lead, half - Camera.edge(frame, this.ppm))
    if (rest) this.lead = Math.max(this.lead, -half + 2)
    this.x = x + this.lead

    // It takes hold little by little, so a take-off never jerks the picture.
    this.down += ((landing && !rest ? 1 : 0) - this.down) * Math.min(1, dt * 3)
    let targetY = y + this.rise + this.biasFor(frame)
    // Low enough that the road where it lands is just above the pads.
    if (landing && !rest) targetY += Math.min(0, landing.y + usable / 2 / this.ppm - targetY) * this.down
    this.y += (targetY - this.y) * Math.min(1, dt * (this.calm ? 3 : 5 + 7 * this.down))
    // Never let the buggy leave the middle of the screen vertically.
    const halfH = usable / this.ppm / 2
    const margin = halfH * 0.55
    // Looking down to a landing, it may ride higher: its driver still whole under the upper edge.
    const over = margin + Math.max(0, halfH - 2.6 - margin) * this.down
    if (y > this.y + over) this.y = y - over
    if (y < this.y - margin) this.y = y + margin

    if (this.ceiling > 0) this.y = Math.max(this.y, y + 1.7 - (halfH - (this.ceiling - frame.safeTop) / this.ppm))

    // Shake: trauma squared, coherent wobble, decays linearly.
    this.trauma = Math.max(0, this.trauma - dt * 1.6)
    this.shakeT += dt
    const amp = this.calm ? 0 : this.trauma * this.trauma * 0.35
    this.shakeX = amp * (Math.sin(this.shakeT * 47) * 0.6 + Math.sin(this.shakeT * 31 + 1.3) * 0.4)
    this.shakeY = amp * (Math.sin(this.shakeT * 53 + 0.7) * 0.6 + Math.sin(this.shakeT * 29 + 2.1) * 0.4)
  }

  shake(amount: number): void {
    if (this.calm) return
    this.trauma = Math.min(1, this.trauma + amount)
  }
}
