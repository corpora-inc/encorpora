// Small pieces for the screens: an element builder (the screens are plain DOM
// with real buttons), and little pictures painted once into canvases: station
// icons, dragon portraits for the book, a mountain for the move card, and the
// art for a problem's moment.

import type { Card, Prop } from "../model/cards.ts"
import { type Perk, SPECIES, type Species } from "../model/dragons.ts"
import type { GoalKind } from "../model/goals.ts"
import type { TwistIcon } from "../model/places.ts"
import { drawDragon, type DragonLook, type Mood } from "./dragon.ts"
import { drawOtter } from "./otter.ts"
import { crateGlow, paintBalloon, paintCrateBox, paintZs } from "./crate.ts"
import { PLAIN, reachOf, shapeOf } from "./shapes.ts"
import { glow, mix, pearl, withAlpha } from "./sprites.ts"
import { paintLandmark, paletteOf } from "./looks.ts"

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
export function picture(size: number, cls: string, paint: (g: CanvasRenderingContext2D, s: number) => void, height = size): HTMLCanvasElement {
  const c = h("canvas", { class: cls, attrs: { "aria-hidden": "true" } })
  c.width = size * 2
  c.height = height * 2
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
  const fit = species ? fitDragon(species, s, 0.6) : null
  if (species && fit) drawDragon(g, fit.x, s * 0.74, fit.size * 0.86, species, { f: 1, t: 0, mood: "sleep", soot: 0, flap: 0, shine: 0, squash: 1 })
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

/** How big, and with its feet where, a dragon is drawn so all of it is in a picture `s` square, at most `most` of it tall. */
export function fitDragon(look: DragonLook, s: number, most: number): { size: number; x: number } {
  const r = reachOf(look.shape ?? (look.id ? shapeOf(look.id) : PLAIN))
  const size = s * Math.min(most, 0.84 / r.up, 0.97 / (r.back + r.front))
  return { size, x: s / 2 + ((r.back - r.front) / 2) * size }
}

export function paintDragon(g: CanvasRenderingContext2D, s: number, look: DragonLook, mood: Mood = "happy", known = true): void {
  const fit = fitDragon(look, s, 0.72)
  if (known) {
    g.globalAlpha = 0.6
    g.drawImage(glow(look.belly), 0, 0, s, s)
    g.globalAlpha = 1
    drawDragon(g, fit.x, s * 0.88, fit.size, look, { f: 1, t: 0.4, mood, soot: 0, flap: 0, shine: 0, squash: 1 })
    return
  }
  // Not met yet: a shadow.
  const shadow: DragonLook = { body: "#4a3f62", belly: "#5a4f72", wing: "#3a3052", horn: "#5a4f72", feature: look.feature, shape: look.shape ?? (look.id ? shapeOf(look.id) : PLAIN) }
  drawDragon(g, fit.x, s * 0.88, fit.size, shadow, { f: 1, t: 0.4, mood: "sleep", soot: 0, flap: 0, shine: 0, squash: 1 })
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
  const pal = paletteOf(look)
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
  paintLandmark(g, look.split(":")[0] as string, w * 0.24, hgt * 0.64, hgt * 0.4, pal)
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

/** The crate opened (pearls spill), waiting under its balloon, or shut and fast asleep. */
export function paintCrate(g: CanvasRenderingContext2D, s: number, how: "open" | "waiting" | "asleep"): void {
  crateGlow(g, s, how === "open")
  if (how === "waiting") {
    g.save()
    g.translate(s * 0.5, s * 0.97)
    paintBalloon(g, s * 0.42, s * 0.74)
    paintCrateBox(g, s * 0.42, "waiting")
    g.restore()
    return
  }
  if (how === "asleep") {
    g.save()
    g.translate(s * 0.42, s * 0.95)
    g.rotate(-0.05)
    paintCrateBox(g, s * 0.62, "asleep")
    g.restore()
    paintZs(g, s * 0.7, s * 0.3, s * 0.5)
    return
  }
  const w = s * 0.56
  const x = s * 0.5
  const y = s * 0.93
  // The lid tipped back, pearls heaped and spilling.
  g.save()
  g.translate(x - w / 2, y - w * 0.88)
  g.rotate(-0.9)
  g.fillStyle = "#e0a566"
  g.strokeStyle = "#7d4c22"
  g.lineWidth = w * 0.06
  g.beginPath()
  g.roundRect(0, -w * 0.18, w, w * 0.18, w * 0.04)
  g.fill()
  g.stroke()
  g.restore()
  const p = pearl()
  const d = s * 0.15
  const heap = (spots: readonly (readonly [number, number])[]) => {
    for (const [dx, dy] of spots) g.drawImage(p, x + dx * w - d / 2, y + dy * w - d / 2, d, d)
  }
  heap([[0, -1.18], [-0.16, -1.08], [0.17, -1.08], [-0.3, -0.96], [-0.08, -0.98], [0.12, -0.96], [0.32, -0.94]])
  g.save()
  g.translate(x, y)
  paintCrateBox(g, w, "open")
  g.restore()
  heap([[0.62, -0.1], [-0.64, -0.08], [0.78, -0.02]])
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

// ─── Charms, what is different about a mountain, and postcards ───────────────

/** Water drops, for splashes. */
function paintDrops(g: CanvasRenderingContext2D, s: number): void {
  for (const [x, y, r] of [
    [0.5, 0.5, 0.2],
    [0.24, 0.36, 0.11],
    [0.77, 0.3, 0.13],
  ] as const) {
    g.fillStyle = "#4fc6e8"
    g.beginPath()
    g.moveTo(x * s, (y - r * 1.5) * s)
    g.quadraticCurveTo((x + r * 1.4) * s, (y + r * 0.3) * s, x * s, (y + r) * s)
    g.quadraticCurveTo((x - r * 1.4) * s, (y + r * 0.3) * s, x * s, (y - r * 1.5) * s)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.7)"
    g.beginPath()
    g.ellipse((x - r * 0.3) * s, (y + r * 0.1) * s, r * 0.18 * s, r * 0.3 * s, 0.4, 0, Math.PI * 2)
    g.fill()
  }
}

const EMBER: DragonLook = { id: "ember", body: "#f26a3d", belly: "#ffd08a", wing: "#c8402a", horn: "#fff1c9", feature: "flame" }
const FROST: DragonLook = { id: "frost", body: "#7fd3f5", belly: "#e9fbff", wing: "#4aa4d6", horn: "#ffffff", feature: "crystal" }

export function paintTwist(g: CanvasRenderingContext2D, s: number, icon: TwistIcon): void {
  if (typeof icon === "number") {
    paintStation(g, s, icon)
    return
  }
  switch (icon) {
    case "otter":
      paintOtter(g, s)
      return
    case "geyser":
      paintGeyser(g, s, 0)
      return
    case "visitor":
      paintDragon(g, s, { id: "golden", body: "#ffcc33", belly: "#fff2b0", wing: "#e6a400", horn: "#ffffff", feature: "gem" }, "wow")
      return
    case "rush":
      drawDragon(g, s * 0.34, s * 0.9, s * 0.56, FROST, { f: 1, t: 0.4, mood: "happy", soot: 0, flap: 0, shine: 0, squash: 1 })
      drawDragon(g, s * 0.68, s * 0.9, s * 0.56, EMBER, { f: 1, t: 0.4, mood: "happy", soot: 0, flap: 0, shine: 0, squash: 1 })
      return
    case "splash":
      paintDrops(g, s)
      return
    case "away":
      paintNest(g, s, null)
      return
    case "garden":
      paintWing(g, s, 0)
      return
    default: {
      const p = pearl()
      g.drawImage(p, s * 0.08, s * 0.4, s * 0.46, s * 0.46)
      g.drawImage(p, s * 0.46, s * 0.4, s * 0.46, s * 0.46)
      g.drawImage(p, s * 0.27, s * 0.1, s * 0.46, s * 0.46)
    }
  }
}

/** What a friend in a nest does, as a picture, so one can be chosen without reading. */
export function paintPerk(g: CanvasRenderingContext2D, s: number, perk: Perk): void {
  switch (perk.kind) {
    case "value": {
      // The stations it helps, side by side.
      const n = perk.stations.length
      const each = n === 1 ? s : s * (n === 2 ? 0.62 : 0.54)
      perk.stations.forEach((station, k) => {
        g.save()
        g.translate(n === 1 ? 0 : (k / (n - 1)) * (s - each), n === 1 ? 0 : k % 2 === 0 ? 0 : s - each)
        paintStation(g, each, station)
        g.restore()
      })
      return
    }
    case "otters":
      paintOtter(g, s)
      return
    case "geyserSpeed": {
      paintGeyser(g, s, 0)
      // Two quick arrows up.
      g.fillStyle = "#ff7a5a"
      for (const y of [0.1, 0.32]) {
        g.beginPath()
        g.moveTo(s * 0.8, s * y)
        g.lineTo(s * 0.98, s * (y + 0.2))
        g.lineTo(s * 0.62, s * (y + 0.2))
        g.closePath()
        g.fill()
      }
      return
    }
    case "geyserLump":
      paintGeyser(g, s, 1)
      g.fillStyle = "#4fc6e8"
      for (const [x, y] of [
        [0.18, 0.22],
        [0.82, 0.22],
        [0.12, 0.44],
        [0.88, 0.44],
      ] as const) {
        g.beginPath()
        g.arc(s * x, s * y, s * 0.08, 0, Math.PI * 2)
        g.fill()
      }
      return
    case "rush":
      paintTwist(g, s, "rush")
      return
    case "splash":
      paintDrops(g, s)
      return
    case "away":
      // The moon over a pearl: what comes while the child sleeps.
      g.fillStyle = "#7f8fd8"
      g.beginPath()
      g.arc(s * 0.4, s * 0.4, s * 0.32, 0.25 * Math.PI, 1.45 * Math.PI)
      g.quadraticCurveTo(s * 0.26, s * 0.44, s * 0.63, s * 0.63)
      g.fill()
      g.drawImage(pearl(), s * 0.48, s * 0.48, s * 0.48, s * 0.48)
      return
    case "visitors":
      paintTwist(g, s, "visitor")
      return
    case "all":
      paintTwist(g, s, "pearl")
      return
  }
}

/** What a garden place does, beside its words: tips, guests, a faster line, fireworks. */
export function paintWingHelp(g: CanvasRenderingContext2D, s: number, kind: string): void {
  if (kind === "pool") paintTwist(g, s, "rush")
  else if (kind === "kitchen") paintOtter(g, s)
  else if (kind === "festival") paintWing(g, s, 5)
  else if (kind === "well") starShape(g, s / 2, s / 2, s * 0.44, "#f2c03a")
  else paintTwist(g, s, "pearl")
}

/** An arrow up: one better. */
export function paintUp(g: CanvasRenderingContext2D, s: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  for (const [x, y] of [
    [0.5, 0.08],
    [0.9, 0.5],
    [0.66, 0.5],
    [0.66, 0.92],
    [0.34, 0.92],
    [0.34, 0.5],
    [0.1, 0.5],
  ] as const)
    g.lineTo(x * s, y * s)
  g.closePath()
  g.fill()
}

/** A charm's picture, so it can be chosen without reading. */
export function paintCharm(g: CanvasRenderingContext2D, s: number, id: string): void {
  switch (id) {
    case "soap":
      g.drawImage(glow("#ffe36a"), 0, 0, s, s)
      g.fillStyle = "#f2c03a"
      g.beginPath()
      g.roundRect(s * 0.16, s * 0.42, s * 0.68, s * 0.36, s * 0.12)
      g.fill()
      g.fillStyle = "#fff0a0"
      g.beginPath()
      g.roundRect(s * 0.24, s * 0.48, s * 0.52, s * 0.14, s * 0.07)
      g.fill()
      g.fillStyle = "rgba(255,255,255,0.9)"
      for (const [x, y, r] of [
        [0.3, 0.28, 0.1],
        [0.52, 0.2, 0.07],
        [0.68, 0.32, 0.08],
      ] as const) {
        g.beginPath()
        g.arc(x * s, y * s, r * s, 0, Math.PI * 2)
        g.fill()
      }
      return
    case "otters":
      drawOtter(g, s * 0.24, s * 0.94, s * 0.6, { f: 1, t: 0.3, working: false, towel: "#e86a5a", cheer: 0 })
      drawOtter(g, s * 0.76, s * 0.94, s * 0.6, { f: -1, t: 0.3, working: false, towel: "#4fc6b0", cheer: 0 })
      drawOtter(g, s * 0.5, s * 0.98, s * 0.66, { f: 1, t: 0.3, working: false, towel: "#f2c03a", cheer: 0 })
      return
    case "rocks":
      paintGeyser(g, s, 1)
      return
    case "lantern":
      g.drawImage(glow("#ffb04a"), 0, 0, s, s)
      g.fillStyle = "#ff7a4a"
      g.beginPath()
      g.ellipse(s * 0.5, s * 0.52, s * 0.24, s * 0.3, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#6a3018"
      g.fillRect(s * 0.36, s * 0.18, s * 0.28, s * 0.07)
      g.fillRect(s * 0.36, s * 0.78, s * 0.28, s * 0.07)
      return
    case "rush":
      paintTwist(g, s, "rush")
      return
    case "paws":
      g.strokeStyle = "#4fc6b0"
      g.lineWidth = s * 0.05
      for (const y of [0.35, 0.55, 0.75]) {
        g.beginPath()
        g.moveTo(s * 0.04, y * s)
        g.lineTo(s * 0.26, y * s)
        g.stroke()
      }
      drawOtter(g, s * 0.62, s * 0.94, s * 0.8, { f: 1, t: 0.3, working: true, towel: "#4fc6b0", cheer: 0.5 })
      return
    case "warm":
      paintNest(g, s, { ...EMBER, id: "ember" } as unknown as Species)
      return
    case "nest":
      paintNest(g, s, null)
      return
    default:
      paintDrops(g, s)
      return
  }
}

/** A postcard: a mountain, the visitor, and what it found there. None yet: its back, with a stamp's outline and the visitor's shadow. */
export function paintCard(g: CanvasRenderingContext2D, w: number, hgt: number, card: Card | null, from?: Species): void {
  const e = Math.min(w, hgt) * 0.05
  g.fillStyle = "#fffaf0"
  g.fillRect(0, 0, w, hgt)
  if (!card) {
    g.strokeStyle = "#d8c0a0"
    g.lineWidth = Math.max(1, e * 0.4)
    g.setLineDash([e, e * 0.7])
    g.strokeRect(w - hgt * 0.42, hgt * 0.1, hgt * 0.32, hgt * 0.38)
    g.setLineDash([])
    for (const y of [0.62, 0.76]) {
      g.beginPath()
      g.moveTo(w * 0.52, hgt * y)
      g.lineTo(w * 0.92, hgt * y)
      g.stroke()
    }
    if (from) {
      g.save()
      g.translate(w * 0.02, hgt * 0.12)
      g.globalAlpha = 0.35
      paintDragon(g, hgt * 0.8, from, "sleep", false)
      g.restore()
    }
    return
  }
  const sp = SPECIES.find((x) => x.id === card.from)
  g.save()
  g.beginPath()
  g.rect(e, e, w - e * 2, hgt - e * 2)
  g.clip()
  paintMountain(g, w, hgt, card.look)
  const pal = paletteOf(card.look)
  g.fillStyle = mix(pal.stone, "#ffffff", 0.15)
  g.beginPath()
  g.ellipse(w * 0.5, hgt * 1.02, w * 0.7, hgt * 0.26, 0, 0, Math.PI * 2)
  g.fill()
  const s = hgt * 0.62
  if (sp) drawDragon(g, w * 0.4, hgt * 0.92, s, sp, { f: 1, t: 0.4 + card.n, mood: card.n === 3 ? "wow" : "happy", soot: 0, flap: 0, shine: 0, squash: 1 })
  paintFind(g, card.prop, w * 0.74, hgt * 0.9, s * 0.72)
  g.restore()
}

/** What a visitor found, its foot at (x, y). */
function paintFind(g: CanvasRenderingContext2D, prop: Prop, x: number, y: number, s: number): void {
  g.save()
  g.translate(x, y)
  const rect = (c: string, a: number, b: number, w: number, h2: number, r = 0.04) => {
    g.fillStyle = c
    g.beginPath()
    g.roundRect(a * s, b * s, w * s, h2 * s, r * s)
    g.fill()
  }
  const dot = (c: string, a: number, b: number, rx: number, ry = rx) => {
    g.fillStyle = c
    g.beginPath()
    g.ellipse(a * s, b * s, rx * s, ry * s, 0, 0, Math.PI * 2)
    g.fill()
  }
  const tri = (c: string, ...p: number[]) => {
    g.fillStyle = c
    g.beginPath()
    for (let i = 0; i < p.length; i += 2) g.lineTo((p[i] as number) * s, (p[i + 1] as number) * s)
    g.closePath()
    g.fill()
  }
  switch (prop) {
    case "bag":
      rect("#a8603a", -0.26, -0.36, 0.52, 0.36, 0.06)
      rect("#7a4028", -0.1, -0.46, 0.2, 0.06)
      rect("#ffd890", -0.04, -0.24, 0.08, 0.08)
      break
    case "boat":
      tri("#c8503a", -0.36, -0.18, 0.36, -0.18, 0.22, 0, -0.22, 0)
      rect("#7a4028", -0.02, -0.7, 0.04, 0.54, 0)
      tri("#fff6ea", 0.04, -0.68, 0.34, -0.26, 0.04, -0.26)
      break
    case "cake":
      rect("#ffd0dc", -0.3, -0.3, 0.6, 0.3)
      rect("#fff6ea", -0.2, -0.52, 0.4, 0.22)
      for (const a of [-0.1, 0, 0.1]) {
        rect("#6bc8ff", a - 0.015, -0.66, 0.03, 0.14, 0)
        dot("#ffb04a", a, -0.69, 0.03, 0.045)
      }
      break
    case "kite":
      tri("#ff7a5a", 0, -1, 0.2, -0.76, 0, -0.44, -0.2, -0.76)
      tri("#ffd23a", 0, -1, 0.2, -0.76, 0, -0.76)
      g.strokeStyle = "#ffffff"
      g.lineWidth = s * 0.015
      g.beginPath()
      g.moveTo(0, -0.44 * s)
      g.quadraticCurveTo(s * 0.12, -0.2 * s, -0.3 * s, 0)
      g.stroke()
      break
    case "snowman":
      dot("#f4faff", 0, -0.18, 0.22, 0.2)
      dot("#ffffff", 0, -0.48, 0.16)
      dot("#2a1d3a", -0.05, -0.52, 0.02)
      dot("#2a1d3a", 0.06, -0.52, 0.02)
      tri("#ff8a3a", 0, -0.48, 0.14, -0.46, 0, -0.44)
      break
    case "tea":
      rect("#fff6ea", -0.18, -0.26, 0.36, 0.26, 0.1)
      dot("#8fbf5a", 0, -0.25, 0.17, 0.04)
      g.strokeStyle = "#fff6ea"
      g.lineWidth = s * 0.05
      g.beginPath()
      g.arc(s * 0.2, -s * 0.13, s * 0.08, -1.4, 1.4)
      g.stroke()
      break
    case "book":
      rect("#4a6ac8", -0.3, -0.26, 0.6, 0.26, 0.03)
      rect("#fff6ea", -0.26, -0.3, 0.25, 0.26, 0.02)
      rect("#fff6ea", 0.01, -0.3, 0.25, 0.26, 0.02)
      break
    case "star":
      g.drawImage(glow("#fff3a0"), -s * 0.5, -s, s, s)
      starShape(g, 0, -s * 0.5, s * 0.26, "#ffe36a")
      break
    case "tent":
      tri("#ff9a5a", -0.4, 0, 0, -0.6, 0.4, 0)
      tri("#6a3a2a", -0.12, 0, 0, -0.34, 0.12, 0)
      break
    case "drum":
      rect("#d8402a", -0.26, -0.4, 0.52, 0.36, 0.03)
      dot("#fff0dc", 0, -0.4, 0.26, 0.08)
      dot("#ffd23a", 0, -0.2, 0.05)
      break
    case "flower":
      rect("#4a8a3a", -0.015, -0.5, 0.03, 0.5, 0)
      for (let k = 0; k < 8; k++) dot("#ffd23a", Math.cos(k * 0.785) * 0.13, -0.56 + Math.sin(k * 0.785) * 0.13, 0.075)
      dot("#7a4a2a", 0, -0.56, 0.09)
      break
    case "umbrella":
      rect("#7a4028", -0.015, -0.64, 0.03, 0.64, 0)
      g.fillStyle = "#e85a7a"
      g.beginPath()
      g.ellipse(0, -s * 0.6, s * 0.36, s * 0.3, 0, Math.PI, 0)
      g.fill()
      g.fillStyle = "#ffb0c0"
      g.beginPath()
      g.ellipse(0, -s * 0.6, s * 0.12, s * 0.3, 0, Math.PI, 0)
      g.fill()
      break
    case "crown":
      tri("#ffd23a", -0.26, -0.06, -0.3, -0.42, -0.14, -0.24, 0, -0.48, 0.14, -0.24, 0.3, -0.42, 0.26, -0.06)
      dot("#e85a7a", 0, -0.16, 0.05)
      break
    case "shell":
      g.fillStyle = "#ffc0a8"
      g.beginPath()
      g.arc(0, 0, s * 0.3, Math.PI, 0)
      g.fill()
      g.strokeStyle = "#e88a7a"
      g.lineWidth = s * 0.02
      for (const a of [-0.2, -0.1, 0, 0.1, 0.2]) {
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(a * 1.2 * s, -s * 0.27)
        g.stroke()
      }
      break
    case "lantern":
      g.drawImage(glow("#ffb04a"), -s * 0.45, -s * 0.8, s * 0.9, s * 0.9)
      dot("#ff8a4a", 0, -0.34, 0.17, 0.21)
      rect("#6a3018", -0.09, -0.58, 0.18, 0.05, 0)
      rect("#6a3018", -0.09, -0.15, 0.18, 0.05, 0)
      break
    case "gift":
      rect("#5ac8b0", -0.24, -0.4, 0.48, 0.4)
      rect("#ffd23a", -0.04, -0.4, 0.08, 0.4, 0)
      tri("#ffd23a", 0, -0.4, -0.18, -0.54, -0.04, -0.4)
      tri("#ffd23a", 0, -0.4, 0.18, -0.54, 0.04, -0.4)
      break
  }
  g.restore()
}

/** What a goal is about, as a picture, so it can be followed without reading. */
export function paintGoal(g: CanvasRenderingContext2D, s: number, goal: { readonly kind: GoalKind; readonly at: number }, pip: DragonLook): void {
  const at = Math.max(0, goal.at)
  switch (goal.kind) {
    case "splash":
    case "scrub":
      paintDrops(g, s)
      return
    case "otters":
    case "crew":
      paintOtter(g, s)
      return
    case "open":
    case "milestone":
    case "look":
      paintStation(g, s, at)
      return
    case "geyser":
      paintGeyser(g, s, at)
      return
    case "bursts":
      paintGeyser(g, s, 0)
      return
    case "greet":
      paintTwist(g, s, "visitor")
      return
    case "wash":
      paintTwist(g, s, "rush")
      return
    case "nest":
      paintNest(g, s, null)
      return
    case "fireworks":
      paintWing(g, s, 5)
      return
    case "wish":
      paintWing(g, s, 8)
      return
    case "garden":
    case "grow":
      paintWing(g, s, at)
      return
    case "pip":
      paintDragon(g, s, pip)
      return
    case "levels":
      paintUp(g, s, "#ff7a5a")
      return
    case "earn":
      paintTwist(g, s, "pearl")
      return
  }
}
