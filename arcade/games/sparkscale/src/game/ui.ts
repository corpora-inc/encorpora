// Small pieces for the screens: an element builder (the screens are plain DOM
// with real buttons), and little pictures painted once into canvases: station
// icons, dragon portraits for the book, a mountain for the move card, and the
// art for a problem's moment.

import type { Species } from "../model/dragons.ts"
import { drawDragon, type DragonLook, type Mood } from "./dragon.ts"
import { drawOtter } from "./otter.ts"
import { glow, mix, pearl, withAlpha } from "./sprites.ts"
import { PALETTES, type Palette } from "./theme.ts"

type Child = Node | string | null | undefined | false

export type Props = { class?: string; text?: string; label?: string; on?: () => void; disabled?: boolean; attrs?: Record<string, string> }

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.class) el.className = props.class
  if (props.text !== undefined) el.textContent = props.text
  if (props.label) el.setAttribute("aria-label", props.label)
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) el.setAttribute(k, v)
  if (el instanceof HTMLButtonElement) {
    el.type = "button"
    if (props.disabled) el.disabled = true
  }
  if (props.on) {
    const on = props.on
    el.addEventListener("click", (event) => {
      event.stopPropagation()
      on()
    })
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    el.append(child)
  }
  return el
}

/** Set text only when it changed (a frame's DOM work stays small). */
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text
}

export function toggle(el: Element, cls: string, on: boolean): void {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on)
}

/** The pearl, our play money: an element that shows the pearl sprite. */
export function pearlIcon(cls = "pearl"): HTMLElement {
  return h("span", { class: cls, attrs: { "aria-hidden": "true" } })
}

/** A canvas `size` CSS px square, painted once at 2× by `paint`. */
export function picture(size: number, cls: string, paint: (g: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
  const c = h("canvas", { class: cls, attrs: { "aria-hidden": "true" } })
  c.width = size * 2
  c.height = size * 2
  const g = c.getContext("2d")
  if (g) {
    g.scale(2, 2)
    paint(g, size)
  }
  return c
}

/** The pearl sprite as a data URL, for CSS. */
export function pearlUrl(): string {
  return pearl().toDataURL()
}

// ─── Station icons ───────────────────────────────────────────────────────────

export function paintStation(g: CanvasRenderingContext2D, s: number, i: number): void {
  const c = s / 2
  switch (i) {
    case 0:
      g.fillStyle = "#6a6478"
      g.beginPath()
      g.ellipse(c, s * 0.62, s * 0.4, s * 0.2, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#3fc6c0"
      g.beginPath()
      g.ellipse(c, s * 0.6, s * 0.32, s * 0.14, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = "rgba(255,255,255,0.8)"
      g.lineWidth = s * 0.06
      g.lineCap = "round"
      for (const dx of [-0.15, 0, 0.15]) {
        g.beginPath()
        g.moveTo(c + dx * s, s * 0.45)
        g.bezierCurveTo(c + dx * s - s * 0.06, s * 0.35, c + dx * s + s * 0.06, s * 0.28, c + dx * s, s * 0.18)
        g.stroke()
      }
      break
    case 1:
      for (const [x, col] of [
        [0.3, "#ff8a6a"],
        [0.7, "#6ac8ff"],
      ] as const) {
        g.fillStyle = col
        g.beginPath()
        g.arc(x * s, s * 0.5, s * 0.2, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = "rgba(255,255,255,0.85)"
        g.lineWidth = s * 0.04
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 4
          g.beginPath()
          g.moveTo(x * s + Math.cos(a) * s * 0.18, s * 0.5 + Math.sin(a) * s * 0.18)
          g.lineTo(x * s - Math.cos(a) * s * 0.18, s * 0.5 - Math.sin(a) * s * 0.18)
          g.stroke()
        }
      }
      g.fillStyle = "rgba(255,255,255,0.9)"
      for (const [x, y, r] of [
        [0.5, 0.22, 0.07],
        [0.62, 0.14, 0.045],
        [0.4, 0.12, 0.04],
      ] as const) {
        g.beginPath()
        g.arc(x * s, y * s, r * s, 0, Math.PI * 2)
        g.fill()
      }
      break
    case 2:
      g.fillStyle = "#7fb04a"
      g.fillRect(s * 0.66, s * 0.12, s * 0.12, s * 0.76)
      g.save()
      g.translate(s * 0.7, s * 0.16)
      g.rotate(0.15)
      g.fillRect(-s * 0.45, -s * 0.05, s * 0.48, s * 0.1)
      g.restore()
      g.fillStyle = "rgba(191,246,255,0.95)"
      g.fillRect(s * 0.28, s * 0.22, s * 0.1, s * 0.6)
      g.fillStyle = "#3fc6c0"
      g.beginPath()
      g.ellipse(s * 0.33, s * 0.84, s * 0.22, s * 0.07, 0, 0, Math.PI * 2)
      g.fill()
      break
    case 3:
      g.strokeStyle = "#fff4e0"
      g.lineWidth = s * 0.06
      g.beginPath()
      g.arc(c, s * 0.45, s * 0.3, 0, Math.PI * 2)
      g.stroke()
      for (let k = 0; k < 4; k++) {
        const a = 0.4 + (k * Math.PI) / 2
        g.fillStyle = k % 2 ? "#fff4e0" : "#7fd3f5"
        g.beginPath()
        g.ellipse(c + Math.cos(a) * s * 0.13, s * 0.45 + Math.sin(a) * s * 0.13, s * 0.14, s * 0.06, a, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = "#a8783e"
      g.fillRect(c - s * 0.04, s * 0.74, s * 0.08, s * 0.2)
      break
    case 4:
      g.drawImage(glow("#fff3a0"), 0, 0, s, s)
      g.fillStyle = "#c8405a"
      g.beginPath()
      g.ellipse(c, s * 0.72, s * 0.36, s * 0.13, 0, 0, Math.PI * 2)
      g.fill()
      starShape(g, c, s * 0.4, s * 0.24, "#ffe36a")
      break
  }
}

export function paintGeyser(g: CanvasRenderingContext2D, s: number, i: number): void {
  const colors = ["#5ae0d0", "#ffb05a", "#c9a0ff"]
  const c = s / 2
  g.fillStyle = "#6a6478"
  g.beginPath()
  g.moveTo(s * 0.1, s * 0.9)
  g.quadraticCurveTo(s * 0.25, s * 0.55, c - s * 0.1, s * 0.55)
  g.lineTo(c + s * 0.1, s * 0.55)
  g.quadraticCurveTo(s * 0.75, s * 0.55, s * 0.9, s * 0.9)
  g.closePath()
  g.fill()
  g.fillStyle = colors[i] ?? "#5ae0d0"
  g.beginPath()
  g.moveTo(c - s * 0.08, s * 0.56)
  g.quadraticCurveTo(c - s * 0.14, s * 0.3, c - s * 0.06, s * 0.08)
  g.lineTo(c + s * 0.06, s * 0.08)
  g.quadraticCurveTo(c + s * 0.14, s * 0.3, c + s * 0.08, s * 0.56)
  g.closePath()
  g.fill()
  g.fillStyle = "rgba(255,255,255,0.7)"
  g.fillRect(c - s * 0.02, s * 0.12, s * 0.03, s * 0.4)
}

export function paintNest(g: CanvasRenderingContext2D, s: number, species: Species | null): void {
  g.fillStyle = "#a8783e"
  g.beginPath()
  g.ellipse(s / 2, s * 0.72, s * 0.42, s * 0.16, 0, 0, Math.PI * 2)
  g.fill()
  if (species) drawDragon(g, s / 2, s * 0.74, s * 0.6, species, { f: 1, t: 0, mood: "sleep", soot: 0, flap: 0, shine: 0, squash: 1 })
  g.strokeStyle = "#7a5228"
  g.lineWidth = s * 0.05
  g.beginPath()
  g.ellipse(s / 2, s * 0.74, s * 0.42, s * 0.16, 0, 0, Math.PI)
  g.stroke()
}

export function starShape(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const rr = k % 2 ? r * 0.45 : r
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
}

// ─── Dragons, otters and places ──────────────────────────────────────────────

export function paintDragon(g: CanvasRenderingContext2D, s: number, look: DragonLook, mood: Mood = "happy", known = true): void {
  if (known) {
    g.globalAlpha = 0.6
    g.drawImage(glow(look.belly), 0, 0, s, s)
    g.globalAlpha = 1
    drawDragon(g, s / 2, s * 0.86, s * 0.68, look, { f: 1, t: 0.4, mood, soot: 0, flap: 0, shine: 0, squash: 1 })
    return
  }
  // Not met yet: a shadow.
  const shadow: DragonLook = { body: "#4a3f62", belly: "#5a4f72", wing: "#3a3052", horn: "#5a4f72", feature: look.feature }
  drawDragon(g, s / 2, s * 0.86, s * 0.68, shadow, { f: 1, t: 0.4, mood: "sleep", soot: 0, flap: 0, shine: 0, squash: 1 })
}

export function paintOtter(g: CanvasRenderingContext2D, s: number): void {
  drawOtter(g, s / 2, s * 0.92, s * 0.8, { f: 1, t: 0.3, working: false, towel: "#e86a5a", cheer: 0 })
}

/** A golden scale: the move's keepsake. */
export function paintScale(g: CanvasRenderingContext2D, s: number): void {
  const grad = g.createLinearGradient(0, 0, s, s)
  grad.addColorStop(0, "#fff2a8")
  grad.addColorStop(0.5, "#ffc93a")
  grad.addColorStop(1, "#d88a10")
  g.fillStyle = grad
  g.beginPath()
  g.moveTo(s / 2, s * 0.08)
  g.bezierCurveTo(s * 0.95, s * 0.2, s * 0.9, s * 0.7, s / 2, s * 0.94)
  g.bezierCurveTo(s * 0.1, s * 0.7, s * 0.05, s * 0.2, s / 2, s * 0.08)
  g.fill()
  g.strokeStyle = "rgba(160,90,10,0.6)"
  g.lineWidth = s * 0.05
  g.beginPath()
  g.moveTo(s * 0.3, s * 0.4)
  g.quadraticCurveTo(s / 2, s * 0.55, s * 0.7, s * 0.4)
  g.moveTo(s * 0.33, s * 0.6)
  g.quadraticCurveTo(s / 2, s * 0.74, s * 0.67, s * 0.6)
  g.stroke()
  g.fillStyle = "rgba(255,255,255,0.7)"
  g.beginPath()
  g.ellipse(s * 0.38, s * 0.26, s * 0.08, s * 0.05, -0.5, 0, Math.PI * 2)
  g.fill()
}

/** A mountain with its springs, in a mountain's colours. */
export function paintMountain(g: CanvasRenderingContext2D, w: number, hgt: number, look: string): void {
  const pal = PALETTES[look] ?? (PALETTES["ember"] as Palette)
  const sky = g.createLinearGradient(0, 0, 0, hgt)
  sky.addColorStop(0, pal.skyTop)
  sky.addColorStop(0.6, pal.skyMid)
  sky.addColorStop(1, pal.skyLow)
  g.fillStyle = sky
  g.fillRect(0, 0, w, hgt)
  g.drawImage(glow(pal.moon), w * 0.62, hgt * 0.02, hgt * 0.4, hgt * 0.4)
  g.fillStyle = pal.moon
  g.beginPath()
  g.arc(w * 0.62 + hgt * 0.2, hgt * 0.22, hgt * 0.06, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = pal.far
  g.beginPath()
  g.moveTo(0, hgt)
  g.lineTo(w * 0.18, hgt * 0.45)
  g.lineTo(w * 0.32, hgt * 0.6)
  g.lineTo(w * 0.5, hgt * 0.18)
  g.lineTo(w * 0.72, hgt * 0.55)
  g.lineTo(w * 0.86, hgt * 0.4)
  g.lineTo(w, hgt * 0.7)
  g.lineTo(w, hgt)
  g.closePath()
  g.fill()
  if (pal.snow) {
    g.fillStyle = pal.snow
    g.beginPath()
    g.moveTo(w * 0.5, hgt * 0.18)
    g.lineTo(w * 0.56, hgt * 0.3)
    g.lineTo(w * 0.5, hgt * 0.27)
    g.lineTo(w * 0.44, hgt * 0.3)
    g.closePath()
    g.fill()
  }
  g.fillStyle = pal.mid
  g.beginPath()
  g.moveTo(0, hgt)
  g.lineTo(0, hgt * 0.75)
  g.quadraticCurveTo(w * 0.5, hgt * 0.55, w, hgt * 0.78)
  g.lineTo(w, hgt)
  g.closePath()
  g.fill()
  // A little bathhouse with a warm window and steam.
  g.fillStyle = mix(pal.deck, "#ffffff", 0.3)
  g.fillRect(w * 0.42, hgt * 0.66, w * 0.16, hgt * 0.12)
  g.fillStyle = "#8a4a3a"
  g.beginPath()
  g.moveTo(w * 0.39, hgt * 0.67)
  g.lineTo(w * 0.5, hgt * 0.58)
  g.lineTo(w * 0.61, hgt * 0.67)
  g.closePath()
  g.fill()
  g.fillStyle = pal.glow
  g.fillRect(w * 0.48, hgt * 0.7, w * 0.04, hgt * 0.05)
  g.fillStyle = withAlpha("#ffffff", 0.5)
  for (const dx of [-0.04, 0.03]) {
    g.beginPath()
    g.arc(w * (0.5 + dx), hgt * 0.52, hgt * 0.035, 0, Math.PI * 2)
    g.arc(w * (0.51 + dx), hgt * 0.46, hgt * 0.025, 0, Math.PI * 2)
    g.fill()
  }
}

// ─── A problem's moment ──────────────────────────────────────────────────────

/** The crate opened (pearls spill), or shut and resting. */
export function paintCrate(g: CanvasRenderingContext2D, s: number, open: boolean): void {
  g.drawImage(glow(open ? "#ffe9a0" : "#c9d6ff"), 0, 0, s, s)
  const x = s * 0.5
  const y = s * 0.66
  const w = s * 0.42
  g.fillStyle = "#c98a4a"
  g.fillRect(x - w / 2, y - w * 0.55, w, w * 0.55)
  g.strokeStyle = "#8a5a2a"
  g.lineWidth = s * 0.025
  g.strokeRect(x - w / 2, y - w * 0.55, w, w * 0.55)
  if (open) {
    // The lid tipped back, pearls heaped and spilling.
    g.save()
    g.translate(x - w / 2, y - w * 0.55)
    g.rotate(-0.7)
    g.fillStyle = "#d89a5a"
    g.fillRect(-w * 0.05, -w * 0.18, w, w * 0.18)
    g.restore()
    const p = pearl()
    const spots = [
      [-0.12, -0.6],
      [0.05, -0.66],
      [0.16, -0.58],
      [-0.02, -0.75],
      [-0.2, -0.52],
      [0.24, -0.1],
      [-0.28, -0.05],
    ]
    for (const [dx, dy] of spots) g.drawImage(p, x + (dx as number) * w * 1.4 - s * 0.055, y + (dy as number) * w - s * 0.055, s * 0.11, s * 0.11)
  } else {
    g.fillStyle = "#b67a3e"
    g.fillRect(x - w / 2 - s * 0.01, y - w * 0.6, w + s * 0.02, w * 0.12)
    g.fillStyle = "#fff4e0"
    g.font = `900 ${Math.round(s * 0.16)}px ui-rounded, system-ui, sans-serif`
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText("z", x + w * 0.2, y - w * 0.95)
    g.font = `900 ${Math.round(s * 0.11)}px ui-rounded, system-ui, sans-serif`
    g.fillText("z", x + w * 0.38, y - w * 1.2)
  }
}

/** Pip with a heap of pearls: the away pearls doubled, or taken. */
export function paintAway(g: CanvasRenderingContext2D, s: number, doubled: boolean, pip: DragonLook): void {
  g.drawImage(glow(doubled ? "#ffe9a0" : "#c9f0ff"), 0, 0, s, s)
  const p = pearl()
  const heap = doubled ? 9 : 5
  for (let i = 0; i < heap; i++) {
    const row = i < 4 ? 0 : i < 7 ? 1 : 2
    const col = row === 0 ? i : row === 1 ? i - 4 : i - 7
    const n = row === 0 ? 4 : row === 1 ? 3 : 2
    const x = s * 0.62 + (col - (n - 1) / 2) * s * 0.1
    const y = s * 0.82 - row * s * 0.08
    g.drawImage(p, x - s * 0.06, y - s * 0.06, s * 0.12, s * 0.12)
  }
  drawDragon(g, s * 0.3, s * 0.88, s * 0.5, pip, { f: 1, t: 0.2, mood: doubled ? "wow" : "happy", soot: 0, flap: 0, shine: doubled ? 0.6 : 0, squash: 1 })
}

/** A garden place's icon (WINGS order): tea house, mud, roof, kitchen, snow, festival, shop, star pool, well. */
export function paintWing(g: CanvasRenderingContext2D, s: number, i: number): void {
  const c = s / 2
  const pool = (water: string, rim: string, dots: string) => {
    g.fillStyle = rim
    g.beginPath()
    g.ellipse(c, s * 0.66, s * 0.42, s * 0.2, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = water
    g.beginPath()
    g.ellipse(c, s * 0.64, s * 0.33, s * 0.13, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = dots
    for (const [x, y, r] of [
      [0.4, 0.6, 0.05],
      [0.58, 0.66, 0.04],
      [0.5, 0.4, 0.06],
      [0.62, 0.3, 0.04],
    ] as const) {
      g.beginPath()
      g.arc(s * x, s * y, s * r, 0, Math.PI * 2)
      g.fill()
    }
  }
  const hut = (wall: string, roof: string) => {
    g.fillStyle = wall
    g.fillRect(s * 0.2, s * 0.45, s * 0.6, s * 0.4)
    g.fillStyle = roof
    g.beginPath()
    g.moveTo(s * 0.08, s * 0.5)
    g.lineTo(c, s * 0.16)
    g.lineTo(s * 0.92, s * 0.5)
    g.closePath()
    g.fill()
    g.fillStyle = "rgba(60,30,20,0.55)"
    g.fillRect(s * 0.42, s * 0.6, s * 0.16, s * 0.25)
  }
  switch (i) {
    case 0: {
      hut("#f2dcb0", "#4a8a5a")
      g.fillStyle = "#e8604a"
      g.beginPath()
      g.ellipse(s * 0.75, s * 0.78, s * 0.12, s * 0.09, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = "rgba(255,255,255,0.8)"
      g.lineWidth = s * 0.04
      g.beginPath()
      g.moveTo(s * 0.75, s * 0.62)
      g.quadraticCurveTo(s * 0.8, s * 0.55, s * 0.74, s * 0.48)
      g.stroke()
      break
    }
    case 1:
      pool("#8a6a44", "#5e4528", "#c9a878")
      break
    case 2: {
      g.fillStyle = "#c95a4a"
      g.beginPath()
      g.moveTo(s * 0.06, s * 0.7)
      g.lineTo(c, s * 0.42)
      g.lineTo(s * 0.94, s * 0.7)
      g.closePath()
      g.fill()
      g.fillStyle = "#7fd36a"
      for (const x of [0.3, 0.5, 0.7]) {
        g.beginPath()
        g.arc(s * x, s * 0.42 + Math.abs(x - 0.5) * s * 0.5 - s * 0.08, s * 0.08, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = "#ffb0c8"
      g.beginPath()
      g.arc(c, s * 0.26, s * 0.1, 0, Math.PI * 2)
      g.fill()
      break
    }
    case 3: {
      hut("#fff0d8", "#b85a3a")
      g.fillStyle = "#8a8a8a"
      g.fillRect(s * 0.64, s * 0.16, s * 0.1, s * 0.2)
      g.fillStyle = "rgba(255,255,255,0.7)"
      g.beginPath()
      g.arc(s * 0.7, s * 0.1, s * 0.07, 0, Math.PI * 2)
      g.fill()
      break
    }
    case 4:
      pool("#bfe8ff", "#e8f4ff", "#ffffff")
      break
    case 5: {
      for (const [x, y, col] of [
        [0.3, 0.3, "#ff7a8a"],
        [0.66, 0.24, "#ffe36a"],
        [0.5, 0.52, "#8ad8ff"],
      ] as const) {
        g.strokeStyle = col
        g.lineWidth = s * 0.04
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4
          g.beginPath()
          g.moveTo(s * x + Math.cos(a) * s * 0.04, s * y + Math.sin(a) * s * 0.04)
          g.lineTo(s * x + Math.cos(a) * s * 0.13, s * y + Math.sin(a) * s * 0.13)
          g.stroke()
        }
      }
      g.fillStyle = "#c8405a"
      g.fillRect(s * 0.15, s * 0.78, s * 0.7, s * 0.1)
      break
    }
    case 6: {
      hut("#ffe8f0", "#e86a9a")
      g.fillStyle = "#7fd3f5"
      g.beginPath()
      g.arc(s * 0.32, s * 0.72, s * 0.08, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#ffcc33"
      g.beginPath()
      g.arc(s * 0.68, s * 0.72, s * 0.08, 0, Math.PI * 2)
      g.fill()
      break
    }
    case 7:
      pool("#3a2a80", "#6a5ad0", "#ffe36a")
      break
    default: {
      g.fillStyle = "#8a8aa0"
      g.beginPath()
      g.ellipse(c, s * 0.72, s * 0.3, s * 0.12, 0, 0, Math.PI * 2)
      g.fill()
      g.fillRect(s * 0.2, s * 0.5, s * 0.6, s * 0.22)
      g.fillStyle = "#5ad0ff"
      g.beginPath()
      g.ellipse(c, s * 0.5, s * 0.3, s * 0.08, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#b85a3a"
      g.fillRect(s * 0.2, s * 0.14, s * 0.04, s * 0.36)
      g.fillRect(s * 0.76, s * 0.14, s * 0.04, s * 0.36)
      g.fillRect(s * 0.14, s * 0.12, s * 0.72, s * 0.06)
      starShape(g, c, s * 0.32, s * 0.08, "#ffe36a")
    }
  }
}
