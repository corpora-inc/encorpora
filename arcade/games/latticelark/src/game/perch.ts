// The bird on the frame: what it is doing now, how it looks about, and when
// it does something of its own accord. Any gesture can cut another short.

import { Deck } from "../core/deck.ts"
import type { Rng } from "../core/rng.ts"
import type { Pose } from "./bird.ts"
import { GESTURES, type Gesture, IDLES } from "./lines.ts"

const LENGTH: Readonly<Record<Gesture, number>> = { hop: 0.55, flap: 0.8, tilt: 1.3, nod: 0.7, spin: 0.75, bow: 1, preen: 1.8, stretch: 1.4, peek: 1.6, wiggle: 0.8 }

export class Perch {
  calm = false
  /** Seconds left to sing. */
  singing = 0
  happy = 0
  lookX = 0
  lookY = 0
  private t = 0
  private doing: Gesture | null = null
  private at = 0
  private blink = 2
  private idle = 4
  private wantX = 0
  private wantY = 0
  private readonly glad: Deck<Gesture>
  private readonly idles: Deck<Gesture>
  private readonly rng: Rng

  constructor(rng: Rng) {
    this.rng = rng
    this.glad = new Deck(GESTURES)
    this.idles = new Deck(IDLES, 4)
  }

  do(gesture: Gesture): void {
    this.doing = gesture
    this.at = 0
    this.idle = 5 + this.rng.next() * 6
  }
  rejoice(): void {
    this.do(this.glad.draw(this.rng))
    this.happy = Math.max(this.happy, 1.2)
  }
  sing(seconds: number): void {
    this.singing = seconds
  }
  look(x: number, y: number): void {
    this.wantX = Math.max(-1, Math.min(1, x))
    this.wantY = Math.max(-1, Math.min(1, y))
  }

  update(dt: number): void {
    this.t += dt
    this.singing = Math.max(0, this.singing - dt)
    this.happy = Math.max(0, this.happy - dt)
    this.blink -= dt
    if (this.blink < -0.14) this.blink = this.rng.int(5) === 0 ? 0.12 : 1.6 + this.rng.next() * 3.4
    const k = Math.min(1, dt * 9)
    this.lookX += (this.wantX - this.lookX) * k
    this.lookY += (this.wantY - this.lookY) * k
    if (this.doing) {
      this.at += dt / LENGTH[this.doing]
      if (this.at >= 1) this.doing = null
    } else if (this.singing <= 0) {
      this.idle -= dt
      if (this.idle <= 0) this.do(this.idles.draw(this.rng))
    }
  }

  /** Whether the beak is open now, to let a note go. */
  get open(): number {
    return this.singing > 0 ? 0.25 + 0.75 * Math.abs(Math.sin(this.t * 11)) : 0
  }

  pose(): Pose {
    const p = this.at
    const arc = Math.sin(Math.min(1, p) * Math.PI)
    const beat = Math.sin(p * Math.PI * 6)
    const big = this.calm ? 0.35 : 1
    let wing = this.singing > 0 ? 0.08 + 0.05 * Math.sin(this.t * 9) : 0
    let tilt = this.lookX * 0.08 + (this.singing > 0 ? -0.14 + 0.05 * Math.sin(this.t * 6) : 0)
    let up = 0
    let squash = 0
    let flip = false
    let eye = this.blink < 0 ? 0 : 1
    let lookX = this.lookX
    let lookY = this.lookY
    switch (this.doing) {
      case "hop":
        up = Math.abs(Math.sin(p * Math.PI * 2)) * 0.16 * big
        squash = -0.08 * Math.abs(Math.cos(p * Math.PI * 2)) * big
        break
      case "flap":
        wing = Math.max(wing, arc * (0.62 + 0.38 * beat) * big)
        up = arc * 0.12 * big
        break
      case "tilt":
        tilt += arc * 0.42
        break
      case "nod":
        tilt += Math.sin(p * Math.PI * 4) * 0.2
        break
      case "spin":
        flip = !this.calm && p > 0.25 && p < 0.75
        up = arc * 0.18 * big
        wing = Math.max(wing, arc * 0.7 * big)
        break
      case "bow":
        tilt += arc * 0.55
        squash = -arc * 0.12
        wing = Math.max(wing, arc * 0.4)
        break
      case "preen":
        tilt -= arc * 0.75
        wing = Math.max(wing, arc * 0.22 + 0.04 * beat * arc)
        eye = arc > 0.5 ? 0 : eye
        break
      case "stretch":
        squash = arc * 0.13
        wing = Math.max(wing, arc * 0.8)
        eye = arc > 0.6 ? 0 : eye
        break
      case "peek":
        lookX = Math.sin(p * Math.PI * 2)
        lookY = 0.4
        tilt += Math.sin(p * Math.PI * 2) * 0.25
        break
      case "wiggle":
        tilt += beat * 0.13 * big
        squash = beat * 0.05 * big
        wing = Math.max(wing, 0.12)
        break
    }
    return { t: this.calm ? 0 : this.t, wing, sing: this.open, tilt, eye, happy: this.happy > 0 && this.singing <= 0, lookX, lookY, up, squash, flip }
  }
}
