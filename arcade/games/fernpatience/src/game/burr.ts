// Burr, the hedgehog: drawn in code and alive in small ways. Burr breathes,
// blinks, watches the card in your hand, and does something of its own now and
// then. Everything moves by `update(dt)`, so a pause holds Burr mid-blink.

import type { G } from "./suits.ts"

export type Act = "sniff" | "hop" | "roll" | "nap" | "dance" | "duck" | "shake" | "stretch" | "cheer" | "dig" | "look" | "curl"

const LENGTH: Readonly<Record<Act, number>> = { sniff: 1.1, hop: 0.5, roll: 1.1, nap: 6, dance: 1.8, duck: 1, shake: 0.6, stretch: 1.2, cheer: 1.6, dig: 1.5, look: 1.4, curl: 2.4 }
/** What Burr does when nothing happens. */
const IDLE: readonly Act[] = ["sniff", "look", "stretch", "duck", "sniff", "shake", "look", "roll", "nap", "dance"]

const wave = (t: number) => Math.sin(t * Math.PI)
const ease = (t: number) => t * t * (3 - 2 * t)

export class Burr {
  hat = "none"
  calm = false
  /** Someone sits on Burr's back: no rolling, no curling up. */
  carrying = false
  /** How far off the ground Burr is now, in Burr's own heights. */
  lift = 0
  private t = 0
  private act: Act | null = null
  private at = 0
  private blink = 2
  private idle = 6
  private recent: Act[] = []
  private readonly look = { x: 0, y: 0, tx: 0, ty: 0 }

  /** Whether Burr is doing something (else only breathing). */
  get busy(): boolean {
    return this.act !== null
  }

  do(wish: Act): void {
    const act = this.carrying && (wish === "roll" || wish === "curl" || wish === "duck" || wish === "nap") ? "look" : wish
    if (this.calm && act !== "sniff" && act !== "look" && act !== "curl" && act !== "nap") {
      this.act = "look"
    } else this.act = act
    this.at = 0
    this.idle = 7
  }

  /** Eyes toward a spot: -1..1 each way; null looks ahead again. */
  watch(x: number | null, y = 0): void {
    this.look.tx = x === null ? 0 : Math.max(-1, Math.min(1, x))
    this.look.ty = x === null ? 0 : Math.max(-1, Math.min(1, y))
    if (x !== null) {
      this.idle = Math.max(this.idle, 5)
      if (this.act === "nap") this.act = null
    }
  }

  update(dt: number): void {
    this.t += dt
    this.blink -= dt
    if (this.blink < -0.14) this.blink = 1.6 + ((this.t * 7919) % 37) / 10
    const k = 1 - Math.exp(-dt * 14)
    this.look.x += (this.look.tx - this.look.x) * k
    this.look.y += (this.look.ty - this.look.y) * k
    if (this.act) {
      this.at += dt / LENGTH[this.act]
      if (this.at >= 1) this.act = null
      return
    }
    this.idle -= dt
    if (this.idle <= 0) {
      const fresh = IDLE.filter((a) => !this.recent.includes(a) && !(this.calm && (a === "roll" || a === "dance" || a === "shake")))
      const next = fresh[Math.floor(this.t * 1000) % fresh.length] ?? "sniff"
      this.recent = [...this.recent, next].slice(-4)
      this.do(next)
      this.idle = 6 + ((this.t * 104729) % 50) / 10
    }
  }

  /** Burr standing with its feet at (x, y), `size` tall, facing left. */
  draw(g: G, x: number, y: number, size: number, dark: boolean): void {
    const act = this.act
    const p = this.at
    let hop = 0
    let sx = 1
    let sy = 1 + Math.sin(this.t * 2.1) * 0.014
    let tilt = 0
    let curl = 0
    let spin = 0
    let nose = 0
    let shut = this.blink < 0 ? 1 : 0
    let happy = false
    let sway = 0
    let lx = this.look.x
    let ly = this.look.y
    if (act === "sniff") nose = Math.sin(p * Math.PI * 8) * wave(p)
    else if (act === "hop") {
      hop = wave(p) * 0.26
      sy *= 1 + (p < 0.15 || p > 0.88 ? -0.12 : 0.05)
      sx = 2 - sy
      happy = true
    } else if (act === "cheer") {
      hop = Math.abs(Math.sin(p * Math.PI * 3)) * 0.3
      tilt = Math.sin(p * Math.PI * 6) * 0.08
      happy = true
    } else if (act === "roll") {
      curl = Math.min(1, Math.min(p, 1 - p) * 7)
      const q = ease(Math.max(0, Math.min(1, (p - 0.14) / 0.72)))
      spin = -q * Math.PI * 4
      sway = Math.sin(q * Math.PI * 2) * 0.42
    } else if (act === "curl") curl = Math.min(1, Math.min(p, 1 - p) * 6)
    else if (act === "nap") {
      shut = 1
      sy *= 1 - 0.06 * Math.min(1, p * 10) + Math.sin(this.t * 1.6) * 0.012
      ly = 1
    } else if (act === "dance") {
      tilt = Math.sin(p * Math.PI * 6) * 0.13
      sway = Math.sin(p * Math.PI * 3) * 0.08
      happy = true
    } else if (act === "duck") {
      sy *= 1 - wave(p) * 0.28
      sx = 1 + wave(p) * 0.1
      shut = p > 0.3 && p < 0.7 ? 1 : 0
    } else if (act === "shake") tilt = Math.sin(p * Math.PI * 12) * 0.07 * (1 - p)
    else if (act === "stretch") {
      sx = 1 + wave(p) * 0.13
      sy *= 1 - wave(p) * 0.09
      shut = p > 0.25 && p < 0.75 ? 1 : 0
    } else if (act === "dig") {
      tilt = -0.2 * wave(p) + Math.sin(p * Math.PI * 14) * 0.05
      sy *= 1 - 0.1 * wave(p)
      ly = 1
    } else if (act === "look") {
      lx = Math.sin(p * Math.PI * 2)
      ly = -0.3 * wave(p)
    }

    this.lift = hop
    g.save()
    g.translate(x + sway * size, y)
    // Its shadow stays on the ground.
    g.fillStyle = dark ? "rgba(0,0,0,0.35)" : "rgba(50,45,20,0.24)"
    g.beginPath()
    g.ellipse(0, 0, size * 0.52 * (1 - hop * 0.8), size * 0.07, 0, 0, Math.PI * 2)
    g.fill()
    g.scale(size / 100, size / 100)
    g.translate(0, -hop * 100)
    if (curl > 0.5) this.ball(g, spin, act === "curl")
    else {
      g.rotate(tilt)
      g.scale(sx, sy)
      this.body(g, lx, ly, nose, shut === 1, happy)
    }
    g.restore()
    if (act === "nap" && p > 0.12) {
      g.fillStyle = dark ? "rgba(255,255,255,0.8)" : "rgba(60,60,40,0.75)"
      for (let i = 0; i < 2; i++) {
        const q = (this.t * 0.5 + i * 0.5) % 1
        g.globalAlpha = wave(q)
        g.font = `800 ${size * (0.13 + q * 0.09)}px ui-rounded, system-ui, sans-serif`
        g.fillText("z", x - size * (0.44 + q * 0.14), y - size * (0.7 + q * 0.4))
      }
      g.globalAlpha = 1
    }
  }

  /** Burr rolled up, `r` round, its middle at (x, y). */
  drawBall(g: G, x: number, y: number, r: number, spin: number): void {
    g.save()
    g.translate(x, y)
    g.scale(r / 45, r / 45)
    g.translate(0, 39)
    this.ball(g, spin, false)
    g.restore()
  }

  /** The coat of prickles: a dome of points, three rows deep. */
  private coat(g: G, cx: number, cy: number, r: number, from: number, to: number): void {
    const rows = [
      [1.2, "#4a3426", 19],
      [1.03, "#6b4a33", 17],
      [0.84, "#8c6544", 13],
    ] as const
    for (const [k, color, n] of rows) {
      g.fillStyle = color
      g.beginPath()
      for (let i = 0; i <= n; i++) {
        const a = from + ((to - from) * i) / n
        const b = from + ((to - from) * (i + 0.5)) / n
        g.lineTo(cx + Math.cos(a) * r * k * 0.86, cy + Math.sin(a) * r * k * 0.86)
        if (i < n) g.lineTo(cx + Math.cos(b) * r * k, cy + Math.sin(b) * r * k)
      }
      g.closePath()
      g.fill()
    }
    g.strokeStyle = "#d3ab7c"
    g.lineWidth = 2.4
    g.lineCap = "round"
    g.beginPath()
    for (let i = 0; i < 11; i++) {
      const a = from + ((to - from) * (i + 0.7)) / 11.4
      const q = r * (0.42 + (i % 3) * 0.13)
      g.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q)
      g.lineTo(cx + Math.cos(a) * (q + 9), cy + Math.sin(a) * (q + 9))
    }
    g.stroke()
  }

  private ball(g: G, spin: number, peeping: boolean): void {
    g.save()
    g.translate(0, -39)
    g.rotate(spin)
    this.coat(g, 0, 0, 38, 0, Math.PI * 2)
    // A nose and closed eyes in the middle of it.
    g.fillStyle = "#f2d9b4"
    g.beginPath()
    g.ellipse(-10, 8, 14, 11, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#2a1c17"
    g.beginPath()
    g.ellipse(-19, 9, 4.6, 4, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = "#2a1c17"
    g.lineWidth = 2.6
    g.beginPath()
    if (peeping) g.arc(-6, 5, 1.6, 0, Math.PI * 2)
    else g.arc(-6, 4, 3.4, 0.2, Math.PI - 0.2)
    g.stroke()
    g.restore()
  }

  private body(g: G, lx: number, ly: number, nose: number, shut: boolean, happy: boolean): void {
    // Feet.
    g.fillStyle = "#c98f63"
    for (const fx of [-24, -8, 16, 30]) {
      g.beginPath()
      g.ellipse(fx, -4, 8, 5, 0, 0, Math.PI * 2)
      g.fill()
    }
    this.coat(g, 8, -36, 42, -Math.PI * 1.06, Math.PI * 0.16)
    // Belly.
    g.fillStyle = "#f2d9b4"
    g.beginPath()
    g.moveTo(-34, -20)
    g.quadraticCurveTo(0, -30, 40, -17)
    g.quadraticCurveTo(36, -3, 8, -3)
    g.quadraticCurveTo(-26, -2, -34, -20)
    g.fill()
    // Face, turning a little with the eyes.
    g.save()
    g.translate(lx * 2.5, ly * 2.5)
    g.fillStyle = "#d9a878"
    g.beginPath()
    g.ellipse(-7, -58, 9, 10, 0.3, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#f2b9a0"
    g.beginPath()
    g.ellipse(-8, -57, 5, 6, 0.3, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#f8e4c4"
    g.beginPath()
    g.moveTo(-6, -56)
    g.quadraticCurveTo(-30, -60, -40, -40)
    g.quadraticCurveTo(-46, -31, -61, -29 - nose * 3)
    g.quadraticCurveTo(-64, -20 - nose * 2, -52, -17)
    g.quadraticCurveTo(-30, -8, -10, -14)
    g.quadraticCurveTo(12, -34, -6, -56)
    g.fill()
    g.fillStyle = "#2a1c17"
    g.beginPath()
    g.ellipse(-60, -28 - nose * 3.4, 6.6, 5.8, -0.2, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.75)"
    g.beginPath()
    g.ellipse(-62, -30 - nose * 3.4, 2, 1.5, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(236, 122, 98, 0.42)"
    g.beginPath()
    g.ellipse(-26, -24, 8, 5.4, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = "#2a1c17"
    g.lineWidth = 2.6
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(-52, -20)
    g.quadraticCurveTo(-46, happy ? -12 : -15.5, -38, happy ? -18 : -17.5)
    g.stroke()
    if (shut || happy) {
      g.lineWidth = 3.4
      g.beginPath()
      if (happy) g.arc(-31, -36, 5.4, Math.PI * 1.1, Math.PI * 1.9)
      else g.arc(-31, -40, 5.4, Math.PI * 0.12, Math.PI * 0.88)
      g.stroke()
    } else {
      g.fillStyle = "#2a1c17"
      g.beginPath()
      g.ellipse(-31 + lx * 1.4, -38 + ly * 1.4, 6.2, 7, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#fff"
      g.beginPath()
      g.arc(-32.6 + lx * 2.8, -40.6 + ly * 2.4, 2.5, 0, Math.PI * 2)
      g.fill()
    }
    drawHat(g, this.hat)
    g.restore()
    if (this.hat === "scarf") {
      g.fillStyle = "#c23b32"
      g.beginPath()
      g.moveTo(-36, -14)
      g.quadraticCurveTo(-14, -4, 2, -20)
      g.lineTo(6, -11)
      g.quadraticCurveTo(-12, 6, -38, -6)
      g.closePath()
      g.fill()
      g.beginPath()
      g.moveTo(-4, -10)
      g.lineTo(14, 1)
      g.lineTo(4, 5)
      g.lineTo(-14, -3)
      g.closePath()
      g.fill()
      g.strokeStyle = "#ffd9a0"
      g.lineWidth = 2.6
      g.beginPath()
      g.moveTo(-32, -8)
      g.quadraticCurveTo(-12, 0, 3, -15)
      g.stroke()
    }
  }
}

/** A hat on the head, in Burr's own box (the head is near -16, -62). */
export function drawHat(g: G, hat: string): void {
  if (hat === "none" || hat === "scarf") return
  g.save()
  g.translate(-14, -62)
  g.rotate(-0.22)
  if (hat === "acorn") {
    g.fillStyle = "#8c6236"
    g.beginPath()
    g.ellipse(0, 1, 23, 16, 0, Math.PI, 0)
    g.fill()
    g.fillStyle = "#6d4822"
    g.fillRect(-24, -2, 48, 6)
    g.strokeStyle = "#b98a54"
    g.lineWidth = 1.8
    for (let i = -2; i <= 2; i++) {
      g.beginPath()
      g.moveTo(i * 8 - 3, -2)
      g.lineTo(i * 6 + 4, -12)
      g.stroke()
    }
    g.strokeStyle = "#6d4822"
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(0, -14)
    g.quadraticCurveTo(1, -21, 7, -23)
    g.stroke()
  } else if (hat === "mushroom") {
    g.fillStyle = "#d8392f"
    g.beginPath()
    g.moveTo(-29, 4)
    g.bezierCurveTo(-26, -30, 26, -30, 29, 4)
    g.quadraticCurveTo(0, 11, -29, 4)
    g.fill()
    g.fillStyle = "#fff6ea"
    for (const [x, y, r] of [[-14, -6, 5], [3, -14, 5.6], [17, -4, 4.4]] as const) {
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  } else if (hat === "flowers") {
    for (const [x, y, c] of [[-20, 3, "#fff"], [-7, -4, "#ffd0e2"], [7, -4, "#fff"], [20, 3, "#ffe59a"]] as const) {
      g.fillStyle = c
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        g.beginPath()
        g.arc(x + Math.cos(a) * 5.6, y + Math.sin(a) * 5.6, 4, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = "#e9a21f"
      g.beginPath()
      g.arc(x, y, 3.8, 0, Math.PI * 2)
      g.fill()
    }
  } else if (hat === "lantern") {
    g.strokeStyle = "#5b4630"
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(8, 2)
    g.quadraticCurveTo(4, -34, -26, -30)
    g.stroke()
    const glow = g.createRadialGradient(-28, -16, 2, -28, -16, 30)
    glow.addColorStop(0, "rgba(255, 224, 130, 0.85)")
    glow.addColorStop(1, "rgba(255, 224, 130, 0)")
    g.fillStyle = glow
    g.fillRect(-60, -48, 64, 64)
    g.fillStyle = "#ffdf7a"
    g.beginPath()
    g.roundRect(-36, -26, 16, 19, 6)
    g.fill()
    g.fillStyle = "#6d4822"
    g.fillRect(-37, -29, 18, 4)
    g.fillRect(-37, -9, 18, 4)
  } else if (hat === "crown") {
    g.strokeStyle = "#8a5f2f"
    g.lineWidth = 5
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(-21, 3)
    g.quadraticCurveTo(0, -5, 21, 3)
    for (const x of [-20, -7, 7, 20]) {
      g.moveTo(x, 0)
      g.lineTo(x * 1.15, -17 - (Math.abs(x) < 10 ? 5 : 0))
    }
    g.stroke()
    for (const [x, y, c] of [[-23, -18, "#d8392f"], [-8, -24, "#f1c232"], [8, -24, "#d8392f"], [23, -18, "#f1c232"]] as const) {
      g.fillStyle = c
      g.beginPath()
      g.arc(x, y, 4.6, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.restore()
}
