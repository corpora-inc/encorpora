// The title: a crowned frog on the biggest pad, the name hopping over it.

import { drawCaptain, STILL } from "./captains.ts"
import { drawCrown, drawFrog, type Skin } from "./frogs.ts"
import type { Rect } from "./layout.ts"
import { paintPad, reeds } from "./scenery.ts"
import type { BotId } from "../core/bots.ts"
import type { Theme } from "./themes.ts"

type G = CanvasRenderingContext2D

const NAME = "Hopcrown"
const FONT = `ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif`

export class Title {
  private pads: HTMLCanvasElement[] = []
  private key = ""
  private hop = 0
  private t = 0
  calm = false

  /** The frog hops and sings when touched. */
  poke(): void {
    this.hop = 1
  }

  update(dt: number): void {
    this.t += dt
    this.hop = Math.max(0, this.hop - dt * 1.7)
    if (!this.calm && this.hop === 0 && this.t % 6 < dt) this.hop = 1
  }

  draw(g: G, name: Rect, stage: Rect, theme: Theme, skin: Skin, crown: string, friend: BotId, scale: number): void {
    const r = Math.min(stage.w * 0.4, stage.h * 0.43)
    const cx = stage.x + stage.w / 2
    const cy = stage.y + stage.h * 0.66
    const key = `${Math.round(r)}${theme.pad[1]}${theme.bloom[1]}${scale}`
    if (key !== this.key) {
      this.key = key
      this.pads = [paintPad(r, theme, 5.2, true, scale), paintPad(r * 0.45, theme, 2.4, false, scale), paintPad(r * 0.36, theme, 0.4, true, scale), paintPad(r * 0.3, theme, 3.4, false, scale)]
    }
    const t = this.calm ? 1 : this.t
    const bob = Math.sin(t * 1.1) * r * 0.012
    const pad = (i: number, x: number, y: number, k: number, squash = 0.62) => {
      const c = this.pads[i] as HTMLCanvasElement
      const s = r * k * 2.3
      g.drawImage(c, x - s / 2, y - (s * squash) / 2 + Math.sin(t * 1.1 + i * 2) * r * 0.012, s, s * squash)
    }
    reeds(g, cx - r * 1.12, cy + r * 0.12, r * 1.25, theme, Math.sin(t * 0.7) * 0.02, 5, -1)
    reeds(g, cx + r * 1.12, cy + r * 0.05, r * 1.1, theme, Math.sin(t * 0.8 + 1) * 0.02, 4, 1)
    pad(3, cx - r * 0.86, cy - r * 0.5, 0.3)
    pad(1, cx + r * 1.02, cy - r * 0.16, 0.45)
    // The rival waiting next, on its own pad.
    drawCaptain(g, friend, cx + r * 1.02, cy - r * 0.46 + Math.sin(t * 1.1 + 2) * r * 0.012, r * 0.36, { ...STILL, t: this.t, lookX: -0.8, lookY: 0.1, blink: Math.sin(this.t * 0.9) > 0.97 ? 1 : 0, mood: this.hop > 0.2 ? "wow" : "calm" })
    pad(2, cx - r * 1.05, cy + r * 0.34, 0.36)
    pad(0, cx, cy, 1, 0.56)
    const k = 1 - this.hop
    const up = this.hop > 0 && !this.calm ? Math.sin(Math.min(1, k * 1.5) * Math.PI) : 0
    g.fillStyle = `rgba(6, 40, 36, ${0.34 - up * 0.16})`
    g.beginPath()
    g.ellipse(cx, cy + r * 0.05, r * (0.5 - up * 0.1), r * (0.13 - up * 0.03), 0, 0, Math.PI * 2)
    g.fill()
    const blink = this.t % 4.2 < 0.14 ? 1 : 0
    const singing = this.hop > 0 && k > 0.62
    drawFrog(g, skin, cx, cy - r * 0.32 + bob - up * r * 0.42, r * 0.66, { lookX: Math.sin(t * 0.5) * 0.7, lookY: up > 0.2 ? -0.6 : 0.15, blink, mood: singing ? "croak" : up > 0.1 ? "glad" : "calm" }, {
      crown,
      scale,
      stretch: 1 + (this.calm ? 0 : up * 0.1 + Math.sin(t * 2) * 0.012 - (singing ? 0.06 : 0)),
      puff: singing && !this.calm ? Math.abs(Math.sin(this.t * 14)) : 0,
    })
    this.name(g, name)
  }

  private name(g: G, box: Rect): void {
    let size = Math.min(box.h * 0.74, 150)
    g.textBaseline = "alphabetic"
    g.textAlign = "left"
    g.font = `900 ${size}px ${FONT}`
    const wide = g.measureText(NAME).width
    size *= Math.min(1, (box.w * 0.94) / wide)
    g.font = `900 ${size}px ${FONT}`
    const widths = [...NAME].map((c) => g.measureText(c).width)
    const total = widths.reduce((a, b) => a + b, 0)
    let x = box.x + (box.w - total) / 2
    const y = box.y + box.h * 0.5 + size * 0.42
    const at: { c: string; x: number; y: number; w: number }[] = []
    for (const [i, c] of [...NAME].entries()) {
      const w = widths[i] as number
      const wave = this.calm ? 0 : Math.max(0, Math.sin(this.t * 1.5 - i * 0.42)) ** 6 * size * 0.09
      at.push({ c, x, y: y - wave - (i % 2 ? size * 0.03 : 0), w })
      x += w
    }
    g.lineJoin = "round"
    g.strokeStyle = "#0f3d49"
    g.lineWidth = size * 0.24
    for (const l of at) g.strokeText(l.c, l.x, l.y + size * 0.05)
    g.strokeStyle = "#17606b"
    g.lineWidth = size * 0.13
    for (const l of at) g.strokeText(l.c, l.x, l.y)
    const fill = g.createLinearGradient(0, y - size * 0.8, 0, y + size * 0.1)
    fill.addColorStop(0, "#fffef0")
    fill.addColorStop(0.5, "#fff0a0")
    fill.addColorStop(1, "#ffb937")
    g.fillStyle = fill
    for (const l of at) g.fillText(l.c, l.x, l.y)
    // The crown sits on the o of "crown".
    const o = at[5]
    if (o) drawCrown(g, "gold", o.x + o.w / 2, o.y - size * 0.6, size * 0.2)
  }
}
