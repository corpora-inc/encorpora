// Everything that is drawn: the ponds by night, what is planted in them, and
// the creatures. One hand: round shapes, no outlines, light from a low moon at
// the top left, and nothing brighter than the fireflies.

import type { Picture } from "../core/pictures.ts"
import type { PondId } from "../core/ponds.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

// ─── The ponds ───────────────────────────────────────────────────────────────

export type Palette = {
  /** The water, far and near. */
  readonly far: string
  readonly near: string
  /** A square of it to plant in. */
  readonly bed: string
  /** The numbers, and what says "look here". */
  readonly ink: string
  readonly light: string
  readonly reeds: string
  readonly moon: string
}
export const PALETTE: Readonly<Record<PondId, Palette>> = {
  reed: { far: "#15253f", near: "#0d3b46", bed: "#1f5561", ink: "#eaf6e4", light: "#ffe08a", reeds: "#081a26", moon: "#dfeaf2" },
  plum: { far: "#2a1a42", near: "#472a58", bed: "#614074", ink: "#fbeefc", light: "#ffd58c", reeds: "#170d28", moon: "#f6d9ea" },
  ice: { far: "#1c2f55", near: "#2c5578", bed: "#417397", ink: "#f1fbff", light: "#ffe9a6", reeds: "#13213c", moon: "#ffffff" },
  lantern: { far: "#2c1626", near: "#5b2b2e", bed: "#7a443c", ink: "#fff1df", light: "#ffc466", reeds: "#180a14", moon: "#ffbf7d" },
  deep: { far: "#05101f", near: "#07303a", bed: "#114b56", ink: "#defaf4", light: "#7ff0d0", reeds: "#020910", moon: "#8fd8d2" },
  dawn: { far: "#3a3163", near: "#7d4668", bed: "#975f80", ink: "#fff4ee", light: "#ffdf9a", reeds: "#1f1838", moon: "#ffd9c4" },
}

/** What stands still in a pond; made once for each size. */
export type Scene = { readonly stars: readonly (readonly [number, number, number])[]; readonly reeds: readonly { readonly x: number; readonly tall: number; readonly lean: number; readonly head: boolean }[] }
/** A cheap even scatter: the same for the same number. */
const scatter = (i: number, by: number) => (i * by) % 1
export const SCENE: Scene = {
  stars: Array.from({ length: 26 }, (_, i) => [scatter(i + 1, 0.618), scatter(i + 1, 0.377), 0.6 + scatter(i + 1, 0.83)] as const),
  reeds: Array.from({ length: 15 }, (_, i) => ({ x: i < 8 ? scatter(i + 1, 0.618) * 0.2 : 1 - scatter(i + 1, 0.618) * 0.17, tall: 0.1 + scatter(i + 1, 0.29) * 0.2, lean: scatter(i + 1, 0.71) - 0.5, head: i % 3 !== 1 })),
}

/** What is read over the water: nothing on a shore stands or falls above `top`, or left of `left`. */
export type Clear = { readonly top: number; readonly left: number; /** The board and its numbers: what drifts goes dark as it comes near. */ readonly board?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }
/** How much of something small shows at a place: none on the board or beside its numbers, all of it a little way off. */
export function shoreShare({ board }: Clear, x: number, y: number): number {
  if (!board) return 1
  const off = Math.max(board.x - x, x - board.x - board.w, board.y - y, y - board.y - board.h)
  return Math.max(0, Math.min(1, (off - 6) / 18))
}
export function drawPond(g: G, w: number, h: number, id: PondId, t: number, clear: Clear = { top: 0, left: 0 }): void {
  const p = PALETTE[id]
  const water = g.createLinearGradient(0, 0, 0, h)
  water.addColorStop(0, p.far)
  water.addColorStop(1, p.near)
  g.fillStyle = water
  g.fillRect(0, 0, w, h)
  // The moon lies on the water in slices that slide.
  const r = Math.min(w, h) * 0.13
  g.fillStyle = p.moon
  for (let i = 0; i < 7; i++) {
    const y = (i - 3) / 3.6
    const wide = Math.sqrt(1 - y * y) * r * (1 + i * 0.07)
    g.globalAlpha = 0.17 - i * 0.012
    g.beginPath()
    g.ellipse(w * 0.17 + Math.sin(t * 0.7 + i * 1.3) * r * 0.09 * (i + 1) * 0.4, h * 0.12 + y * r * 1.25, wide, r * 0.13, 0, 0, TAU)
    g.fill()
  }
  for (const [x, y, k] of SCENE.stars) {
    g.globalAlpha = 0.16 + 0.16 * Math.sin(t * k + x * 20)
    g.beginPath()
    g.ellipse(x * w, y * h, 2.2 * k, 0.9 * k, 0, 0, TAU)
    g.fill()
  }
  // Rings, as if something had just gone under.
  g.strokeStyle = p.moon
  g.lineWidth = 1.5
  for (let i = 0; i < 3; i++) {
    const age = (t * 0.16 + i / 3) % 1
    const turn = Math.floor(t * 0.16 + i / 3) + i * 7
    g.globalAlpha = 0.16 * (1 - age)
    g.beginPath()
    g.ellipse(scatter(turn + 1, 0.618) * w, (0.2 + scatter(turn + 1, 0.377) * 0.7) * h, age * 70, age * 26, 0, 0, TAU)
    g.stroke()
  }
  g.globalAlpha = 1
  g.lineCap = "round"
  BANKS[id](g, w, h, p, t, clear)
  g.globalAlpha = 1
}
/** The shore alone, for its test. */
export const drawShore = (g: G, w: number, h: number, id: PondId, t: number, clear: Clear): void => BANKS[id](g, w, h, PALETTE[id], t, clear)

type Bank = (g: G, w: number, h: number, p: Palette, t: number, clear: Clear) => void
const reeds: Bank = (g, w, h, p, t) => {
  g.strokeStyle = g.fillStyle = p.reeds
  for (const s of SCENE.reeds) {
    const sway = Math.sin(t * 0.8 + s.x * 9) * 5
    const x = s.x * w
    const top = h - s.tall * h
    const tip = x + s.lean * 34 + sway
    g.lineWidth = 3.4
    g.beginPath()
    g.moveTo(x, h + 4)
    g.quadraticCurveTo(x, (h + top) / 2, tip, top)
    g.stroke()
    if (!s.head) continue
    g.beginPath()
    g.ellipse(tip, top + 8, 5, 15, s.lean * 0.4, 0, TAU)
    g.fill()
  }
}
/** What stands round each pond, at its edges: no two are the same place. */
const BANKS: Readonly<Record<PondId, Bank>> = {
  reed: reeds,
  // A branch reaches in from the near bank, where nothing is read, and petals come down.
  plum: (g, w, h, p, t, clear) => {
    const u = Math.min(w, h) / 320
    const sway = Math.sin(t * 0.5) * 3
    g.save()
    g.translate(w, h)
    g.scale(u, -u)
    g.strokeStyle = p.reeds
    for (const [x, y, x2, y2, thick] of [[10, 30, -120, 26 + sway, 9], [-50, 26, -96, 62 + sway, 5], [-12, 32, -34, 88 + sway, 6]] as const) {
      g.lineWidth = thick
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo((x + x2) / 2, y - 6, x2, y2)
      g.stroke()
    }
    for (const [x, y, r] of [[-118, 24, 9], [-92, 60, 8], [-70, 20, 7], [-34, 86, 9], [-40, 24, 8], [-26, 58, 6], [-84, 42, 5]] as const) {
      g.fillStyle = "#e9a3c4"
      g.save()
      g.translate(x, y + sway)
      petals(g, 5, x, r * 0.6, r * 0.42, r * 0.5)
      g.fillStyle = "#ffe3a3"
      spot(g, 0, 0, r * 0.24)
      g.restore()
    }
    g.restore()
    g.fillStyle = "#e9a3c4"
    for (let i = 0; i < 9; i++) {
      const fall = (t * 0.035 + scatter(i + 1, 0.618)) % 1
      const [x, y] = [clear.left + (0.03 + 0.94 * scatter(i + 3, 0.377) + Math.sin(t * 0.6 + i) * 0.03) * (w - clear.left), clear.top + 6 + fall * (h - clear.top)]
      const seen = shoreShare(clear, x, y)
      if (seen === 0) continue
      g.globalAlpha = 0.6 * Math.min(1, (1 - fall) * 4) * seen
      g.beginPath()
      g.ellipse(x, y, 5, 2.6, t * 0.5 + i, 0, TAU)
      g.fill()
    }
  },
  // Plates of ice along the shore, and a little snow.
  ice: (g, w, h, p, t, clear) => {
    for (const [x, y, size, turn] of [[0.03, 0.97, 78, 0.1], [0.25, 1.01, 52, -0.3], [0.97, 0.95, 84, 0.4], [0.76, 1.01, 56, 0], [1.01, 0.84, 44, 0.8]] as const) {
      g.save()
      g.translate(x * w, y * h + Math.sin(t * 0.7 + x * 9) * 3)
      g.rotate(turn)
      for (const [color, drop] of [["#6f9fbd", 6], ["#d5ecf6", 0]] as const) {
        g.fillStyle = color
        g.beginPath()
        for (let k = 0; k < 7; k++) g.lineTo(Math.cos((k * TAU) / 7) * size * (0.8 + scatter(k + 1, 0.618) * 0.3), Math.sin((k * TAU) / 7) * size * 0.42 * (0.8 + scatter(k + 1, 0.618) * 0.3) + drop)
        g.closePath()
        g.fill()
      }
      g.restore()
    }
    g.fillStyle = p.moon
    for (let i = 0; i < 24; i++) {
      const fall = (t * (0.03 + scatter(i + 1, 0.29) * 0.03) + scatter(i + 1, 0.618)) % 1
      const [x, y] = [clear.left + (0.02 + 0.96 * scatter(i + 1, 0.377) + Math.sin(t * 0.5 + i) * 0.02) * (w - clear.left), clear.top + 4 + fall * (h - clear.top)]
      const seen = shoreShare(clear, x, y)
      if (seen === 0) continue
      g.globalAlpha = 0.5 * seen
      spot(g, x, y, 1.2 + scatter(i + 1, 0.71) * 1.6)
    }
  },
  // Paper lanterns let go upstream, each with its light under it.
  lantern: (g, w, h, p, t, clear) => {
    reeds(g, w, h, p, t, clear)
    for (let i = 0; i < 6; i++) {
      const along = (t * 0.012 + i / 6) % 1
      // Under the board, or on its side in the open water left of it: never behind a number.
      const x = (along * 1.2 - 0.1) * w * (w > h ? 0.24 : 1)
      const y = (0.82 + (i % 3) * 0.06) * h + Math.sin(t * 0.8 + i * 2) * 3
      const s = 11 + (i % 3) * 3
      const glow = g.createRadialGradient(x, y, 0, x, y, s * 3)
      glow.addColorStop(0, "rgba(255, 186, 96, 0.5)")
      glow.addColorStop(1, "rgba(255, 186, 96, 0)")
      g.fillStyle = glow
      spot(g, x, y, s * 3)
      g.fillStyle = "#ffcf83"
      g.beginPath()
      g.roundRect(x - s * 0.7, y - s, s * 1.4, s * 1.7, s * 0.3)
      g.fill()
      g.fillStyle = "#c8553a"
      g.fillRect(x - s * 0.8, y - s * 1.1, s * 1.6, s * 0.26)
      g.fillRect(x - s * 0.8, y + s * 0.56, s * 1.6, s * 0.26)
    }
  },
  // No shore: weed from below that glows at its tips, and bubbles.
  deep: (g, w, h, p, t, clear) => {
    for (let i = 0; i < 12; i++) {
      const side = i % 2
      const x = (side ? 1 - scatter(i + 1, 0.618) * 0.16 : scatter(i + 1, 0.618) * 0.16) * w
      const tall = (0.16 + scatter(i + 1, 0.29) * 0.3) * h
      const bend = Math.sin(t * 0.6 + i) * 16
      g.strokeStyle = p.reeds
      g.lineWidth = 7
      g.beginPath()
      g.moveTo(x, h + 6)
      g.bezierCurveTo(x + bend, h - tall * 0.4, x - bend, h - tall * 0.7, x + bend * 0.6, h - tall)
      g.stroke()
      g.fillStyle = p.light
      g.globalAlpha = 0.45 + 0.3 * Math.sin(t * 1.4 + i * 2)
      spot(g, x + bend * 0.6, h - tall, 3.4)
      g.globalAlpha = 1
    }
    g.strokeStyle = p.moon
    g.lineWidth = 1.4
    for (let i = 0; i < 12; i++) {
      const rise = (t * 0.05 + scatter(i + 1, 0.618)) % 1
      const [x, y] = [clear.left + (0.02 + 0.96 * scatter(i + 1, 0.377) + Math.sin(t + i) * 0.01) * (w - clear.left), clear.top + 8 + (1 - rise) * (h - clear.top)]
      const seen = shoreShare(clear, x, y)
      if (seen === 0) continue
      g.globalAlpha = 0.4 * (1 - rise) * seen
      g.beginPath()
      g.arc(x, y, 2 + scatter(i + 1, 0.71) * 4, 0, TAU)
      g.stroke()
    }
  },
  // The first light behind the far bank, and mist over the water.
  dawn: (g, w, h, p, t, clear) => {
    const sun = g.createRadialGradient(w * 0.82, 0, 0, w * 0.82, 0, h * 0.4)
    sun.addColorStop(0, "rgba(255, 206, 150, 0.32)")
    sun.addColorStop(1, "rgba(255, 206, 150, 0)")
    g.fillStyle = sun
    g.fillRect(0, 0, w, h * 0.4)
    reeds(g, w, h, p, t, clear)
    g.fillStyle = p.moon
    for (let i = 0; i < 5; i++) {
      g.globalAlpha = 0.09
      g.beginPath()
      g.ellipse((0.5 + 0.4 * Math.sin(t * 0.08 + i * 1.7)) * w, (0.72 + i * 0.07) * h, w * 0.42, h * 0.035, 0, 0, TAU)
      g.fill()
    }
  },
}

/** A firefly at 0, 0. `lit`: 1 glows; 0 is asleep, with its wings shut. */
/** `halo`: how far its light goes, in `r`. On an icon less than 1, or the canvas cuts it square. */
export function drawFirefly(g: G, r: number, lit: number, beat: number, halo = 1.5): void {
  if (lit > 0) {
    const light = g.createRadialGradient(0, r * 0.2, 0, 0, r * 0.2, r * halo)
    light.addColorStop(0, `rgba(255, 226, 130, ${0.6 * lit})`)
    light.addColorStop(1, "rgba(255, 226, 130, 0)")
    g.fillStyle = light
    g.beginPath()
    g.arc(0, r * 0.2, r * halo, 0, TAU)
    g.fill()
    g.fillStyle = "rgba(255, 255, 255, 0.62)"
    for (const side of [-1, 1]) {
      g.beginPath()
      g.ellipse(side * r * 0.5, -r * 0.3, r * 0.5, r * (0.2 + 0.06 * beat), side * 0.6, 0, TAU)
      g.fill()
    }
  }
  g.fillStyle = lit > 0 ? "#6b4a2c" : "#8b93a5"
  g.beginPath()
  g.ellipse(0, -r * 0.2, r * 0.24, r * 0.34, 0, 0, TAU)
  g.fill()
  g.fillStyle = lit > 0 ? "#ffe27c" : "#5c6478"
  g.beginPath()
  g.ellipse(0, r * 0.28, r * 0.27, r * 0.38, 0, 0, TAU)
  g.fill()
}

// ─── What is planted ─────────────────────────────────────────────────────────

export type PadId = "lily" | "heart" | "clover" | "lotus" | "frost" | "star" | "shell" | "moon" | "ember"

const petals = (g: G, n: number, from: number, r: number, wide: number, long: number) => {
  for (let i = 0; i < n; i++) {
    const a = from + (i * TAU) / n
    g.beginPath()
    g.ellipse(Math.cos(a) * r, Math.sin(a) * r, long, wide, a, 0, TAU)
    g.fill()
  }
}
const spot = (g: G, x: number, y: number, r: number) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
/** The palest part of each pad's edge: what must stand out from the bed. */
export const PAD_EDGE: Readonly<Record<PadId, string>> = { lily: "#a6ea86", heart: "#c9f7dc", clover: "#b9ec8e", lotus: "#ffd9e8", frost: "#e2f8ff", star: "#d6f07a", shell: "#ffdcc8", moon: "#fff2b5", ember: "#ffd9a0" }
/** A pad round 0, 0, about `r` from the middle to its edge. `turn` is how it happens to lie. */
export function drawPad(g: G, id: PadId, r: number, turn: number): void {
  g.save()
  g.rotate(turn)
  g.lineCap = g.lineJoin = "round"
  /** A pale rim round what has just been drawn. */
  const rim = () => {
    g.strokeStyle = PAD_EDGE[id]
    g.lineWidth = r * 0.09
    g.stroke()
  }
  switch (id) {
    case "lily": {
      g.fillStyle = "#8ad66e"
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, r, 0.28, TAU - 0.28)
      g.closePath()
      g.fill()
      rim()
      g.strokeStyle = "#c6f29a"
      g.lineWidth = r * 0.08
      for (let i = 1; i < 7; i++) {
        const a = 0.28 + (i * (TAU - 0.56)) / 7
        g.beginPath()
        g.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2)
        g.lineTo(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76)
        g.stroke()
      }
      break
    }
    case "heart":
      g.fillStyle = "#6fd3a0"
      g.beginPath()
      g.moveTo(0, -r * 0.5)
      g.bezierCurveTo(r * 0.5, -r * 1.3, r * 1.5, -r * 0.3, 0, r)
      g.bezierCurveTo(-r * 1.5, -r * 0.3, -r * 0.5, -r * 1.3, 0, -r * 0.5)
      g.fill()
      rim()
      g.beginPath()
      g.moveTo(0, -r * 0.35)
      g.lineTo(0, r * 0.62)
      g.stroke()
      break
    case "clover":
      g.fillStyle = PAD_EDGE[id]
      petals(g, 4, Math.PI / 4, r * 0.52, r * 0.55, r * 0.55)
      g.fillStyle = "#79c95c"
      petals(g, 4, Math.PI / 4, r * 0.52, r * 0.47, r * 0.47)
      g.fillStyle = "#b9ec8e"
      petals(g, 4, Math.PI / 4, r * 0.5, r * 0.15, r * 0.28)
      break
    case "lotus":
      g.fillStyle = PAD_EDGE[id]
      petals(g, 8, 0, r * 0.6, r * 0.32, r * 0.47)
      g.fillStyle = "#ee9fc2"
      petals(g, 8, 0, r * 0.6, r * 0.24, r * 0.4)
      g.fillStyle = "#ffd9e8"
      petals(g, 6, 0.4, r * 0.34, r * 0.17, r * 0.27)
      g.fillStyle = "#ffe07d"
      spot(g, 0, 0, r * 0.2)
      break
    case "frost":
      g.fillStyle = "#bfe9f7"
      spot(g, 0, 0, r * 0.92)
      rim()
      g.strokeStyle = "#5d9fc4"
      g.lineWidth = r * 0.1
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68)
        g.moveTo(Math.cos(a - 0.4) * r * 0.62, Math.sin(a - 0.4) * r * 0.62)
        g.lineTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4)
        g.lineTo(Math.cos(a + 0.4) * r * 0.62, Math.sin(a + 0.4) * r * 0.62)
        g.stroke()
      }
      break
    case "star":
      g.fillStyle = "#b7e35d"
      g.beginPath()
      for (let i = 0; i < 10; i++) g.lineTo(Math.cos((i * TAU) / 10) * r * (i % 2 ? 0.56 : 1), Math.sin((i * TAU) / 10) * r * (i % 2 ? 0.56 : 1))
      g.closePath()
      g.fill()
      rim()
      g.fillStyle = "#f3ffb8"
      petals(g, 5, 0, r * 0.45, r * 0.08, r * 0.2)
      break
    case "shell":
      g.fillStyle = "#f7b79a"
      g.beginPath()
      g.moveTo(0, r * 0.85)
      for (let i = 0; i <= 5; i++) {
        const a = Math.PI + (i * Math.PI) / 5
        g.quadraticCurveTo(Math.cos(a - 0.3) * r * 1.12, Math.sin(a - 0.3) * r * 1.12, Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94)
      }
      g.closePath()
      g.fill()
      rim()
      g.strokeStyle = "#fff0e2"
      g.lineWidth = r * 0.09
      for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
        g.beginPath()
        g.moveTo(0, r * 0.6)
        g.lineTo(Math.sin(a) * r * 0.7, -Math.cos(a) * r * 0.62)
        g.stroke()
      }
      break
    case "moon":
      g.fillStyle = "#8f9be8"
      spot(g, 0, 0, r * 0.93)
      rim()
      g.fillStyle = "#fff2b5"
      g.beginPath()
      g.arc(0, 0, r * 0.66, 0.7, TAU - 0.7)
      g.quadraticCurveTo(-r * 0.25, 0, Math.cos(0.7) * r * 0.66, Math.sin(0.7) * r * 0.66)
      g.fill()
      break
    case "ember":
      g.fillStyle = PAD_EDGE[id]
      petals(g, 7, 0, r * 0.55, r * 0.34, r * 0.5)
      g.fillStyle = "#d9502f"
      petals(g, 7, 0, r * 0.55, r * 0.26, r * 0.44)
      g.fillStyle = "#ffae42"
      petals(g, 7, 0.45, r * 0.36, r * 0.15, r * 0.28)
      g.fillStyle = "#fff0b0"
      spot(g, 0, 0, r * 0.19)
      break
  }
  g.restore()
}

/** "Not here": a pebble the child put down. */
export function drawPebble(g: G, r: number): void {
  g.fillStyle = "rgba(0, 0, 0, 0.28)"
  g.beginPath()
  g.ellipse(0, r * 0.3, r * 0.52, r * 0.3, 0, 0, TAU)
  g.fill()
  g.fillStyle = "#b9c0cc"
  g.beginPath()
  g.ellipse(0, r * 0.08, r * 0.48, r * 0.36, -0.2, 0, TAU)
  g.fill()
  g.fillStyle = "#eef1f6"
  g.beginPath()
  g.ellipse(-r * 0.14, -r * 0.06, r * 0.17, r * 0.09, -0.4, 0, TAU)
  g.fill()
}
/** Water that is known to be open: a small ripple. */
export function drawStill(g: G, r: number, color: string): void {
  g.strokeStyle = color
  g.lineCap = "round"
  g.lineWidth = Math.max(1.4, r * 0.1)
  g.beginPath()
  g.moveTo(-r * 0.36, 0)
  g.quadraticCurveTo(-r * 0.18, -r * 0.22, 0, 0)
  g.quadraticCurveTo(r * 0.18, r * 0.22, r * 0.36, 0)
  g.stroke()
}

// ─── The creatures ───────────────────────────────────────────────────────────

/**
 * How a creature bends: how far the place `x` squares from its left edge is
 * lifted, in squares, at a time. Smooth everywhere, so nothing in it is ever
 * torn. One that looks straight at the child bends the same on both sides, and
 * its eyes stay level; one seen from the side bends from its head to its tail.
 */
export function bendOf(p: Pick<Picture, "rows">, t: number): (x: number) => number {
  const n = p.rows.length
  const eyes = p.rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === "e" ? [{ x: x + 0.5, y }] : [])))
  const head = eyes.reduce((a, e) => a + e.x, 0) / Math.max(1, eyes.length)
  const level = eyes.every((e) => e.y === eyes[0]?.y)
  if (level && Math.abs(head - n / 2) < 0.6)
    return (x) => {
      const d = ((x - n / 2) / (n / 2)) ** 2
      return Math.sin(t * 5 - d * 1.5) * 0.17 * (0.4 + 0.6 * d)
    }
  // Two eyes that are not level lie as they were drawn: the head hardly moves.
  return (x) => {
    const d = Math.sqrt(((x - head) / n) ** 2 + 0.02) - 0.1414
    return Math.sin(t * 5 - d * 4.4) * 0.26 * (0.22 + 0.78 * Math.min(1, d * 1.25))
  }
}

/**
 * A creature round 0, 0 in a box `size` wide: one soft body that bends as it
 * swims, a corner round where nothing is beside it. Its squares are drawn a
 * run at a time, every point of a run lifted by the same smooth curve.
 * `shut`: its eyes. `shade`: a shape in the dark, for one not met.
 */
export function drawCreature(g: G, p: Picture, size: number, t: number, how: { readonly bend: number; readonly shut?: boolean; readonly shade?: string }): void {
  const n = p.rows.length
  const s = size / n
  const at = (x: number, y: number) => p.rows[y]?.[x] ?? "."
  const curve = bendOf(p, t)
  const lift = (x: number) => curve(x) * how.bend
  const [main, second] = p.colors
  const over = 0.04
  const r = 0.46 + over
  let first = true
  const point = (x: number, y: number) => {
    const [px, py] = [(x - n / 2) * s, (y - n / 2 + lift(x)) * s]
    if (first) g.moveTo(px, py)
    else g.lineTo(px, py)
    first = false
  }
  /** A quarter of a circle, from one angle on, in steps too small to see at its size. */
  const bends = Math.max(4, Math.min(16, Math.round(s / 5)))
  const corner = (cx: number, cy: number, from: number) => {
    for (let k = 0; k <= bends; k++) point(cx + Math.cos(from + (k * Math.PI) / 2 / bends) * r, cy + Math.sin(from + (k * Math.PI) / 2 / bends) * r)
  }
  const along = (x0: number, x1: number, y: number) => {
    const steps = Math.max(1, Math.ceil(Math.abs(x1 - x0) * 3))
    for (let k = 0; k <= steps; k++) point(x0 + ((x1 - x0) * k) / steps, y)
  }
  // Each color is one shape, so it can be seen through as it comes up, with no seams.
  for (const [marks, color] of how.shade ? ([["#eo", how.shade]] as const) : ([["#e", main], ["o", second]] as const)) {
    g.fillStyle = color
    g.beginPath()
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (!marks.includes(at(x, y)) || (x > 0 && marks.includes(at(x - 1, y)))) continue
        let end = x
        while (end + 1 < n && marks.includes(at(end + 1, y))) end += 1
        const bare = (cx: number, ax: number, ay: number) => at(cx + ax, y) === "." && at(cx, y + ay) === "."
        const [l, u, right, b] = [x - over, y - over, end + 1 + over, y + 1 + over]
        const [lu, ru, rb, lb] = [bare(x, -1, -1), bare(end, 1, -1), bare(end, 1, 1), bare(x, -1, 1)]
        first = true
        if (lu) corner(l + r, u + r, Math.PI)
        along(l + (lu ? r : 0), right - (ru ? r : 0), u)
        if (ru) corner(right - r, u + r, -Math.PI / 2)
        if (rb) corner(right - r, b - r, 0)
        along(right - (rb ? r : 0), l + (lb ? r : 0), b)
        if (lb) corner(l + r, b - r, Math.PI / 2)
        g.closePath()
      }
    g.fill()
  }
  if (how.shade) return
  const eyes = p.rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === "e" ? [[x + 0.5, y + 0.5] as const] : [])))
  // A small round one with a single square for its face has two eyes in it, and a smile.
  const face = n === 3 && eyes.length === 1
  const k = face ? 0.62 : 1
  for (const [x, y] of face ? eyes.flatMap(([x, y]) => [[x - 0.27, y - 0.08] as const, [x + 0.27, y - 0.08] as const]) : eyes) drawEye(g, (x - n / 2) * s, (y - n / 2 + lift(x)) * s, s * k, how.shut === true)
  if (!face) return
  g.strokeStyle = "#17202e"
  g.lineCap = "round"
  g.lineWidth = Math.max(1.2, s * 0.06)
  g.beginPath()
  g.arc(0, (lift(n / 2) + 0.12) * s, s * 0.17, 0.35, Math.PI - 0.35)
  g.stroke()
}
function drawEye(g: G, x: number, y: number, s: number, shut: boolean): void {
  if (shut) {
    // Asleep, or a blink: a lid.
    g.strokeStyle = "#17202e"
    g.lineCap = "round"
    g.lineWidth = Math.max(1.4, s * 0.11)
    g.beginPath()
    g.moveTo(x - s * 0.27, y)
    g.quadraticCurveTo(x, y + s * 0.26, x + s * 0.27, y)
    g.stroke()
    return
  }
  g.fillStyle = "#ffffff"
  spot(g, x, y, s * 0.38)
  g.fillStyle = "#17202e"
  spot(g, x + s * 0.05, y, s * 0.21)
  g.fillStyle = "#ffffff"
  spot(g, x - s * 0.03, y - s * 0.08, s * 0.07)
}
/** A number that is asleep: a shut eye with its lashes, `r` across from its middle. */
export function drawAsleep(g: G, r: number, color: string): void {
  g.strokeStyle = color
  g.lineCap = "round"
  g.lineWidth = Math.max(1.6, r * 0.2)
  g.beginPath()
  g.moveTo(-r * 0.7, -r * 0.1)
  g.quadraticCurveTo(0, r * 0.75, r * 0.7, -r * 0.1)
  for (const [x, y, x2, y2] of [[-0.42, 0.2, -0.6, 0.55], [0, 0.33, 0, 0.72], [0.42, 0.2, 0.6, 0.55]] as const) {
    g.moveTo(x * r, y * r)
    g.lineTo(x2 * r, y2 * r)
  }
  g.stroke()
}

/** A child's hand, its fingertip at 0, 0. */
export function drawHand(g: G, s: number, down: number): void {
  g.save()
  g.translate(0, (1 - down) * -s * 0.16)
  g.rotate(-0.3)
  g.fillStyle = "#fff6e6"
  g.strokeStyle = "#2b2036"
  g.lineWidth = s * 0.05
  g.lineJoin = "round"
  g.beginPath()
  g.roundRect(-s * 0.1, 0, s * 0.2, s * 0.62, s * 0.1)
  g.roundRect(-s * 0.13, s * 0.36, s * 0.56, s * 0.46, s * 0.17)
  g.stroke()
  g.fill()
  g.restore()
}

// ─── Small marks ─────────────────────────────────────────────────────────────

export type Mark = "play" | "book" | "stranger" | "pad" | "close" | "menu" | "home" | "again" | "basket" | "check" | "clock" | "pebble" | "hint" | "koi" | "creature" | "together" | "left" | "right"
/** A mark in an s by s box. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.7
  g.lineCap = g.lineJoin = "round"
  const line = (...pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    pts.forEach(([x, y], i) => {
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    })
    g.stroke()
  }
  switch (name) {
    case "play":
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(8, 6)
      g.lineTo(18, 12)
      g.lineTo(8, 18)
      g.closePath()
      g.stroke()
      g.fill()
      break
    case "book":
      g.beginPath()
      g.moveTo(12, 7)
      g.quadraticCurveTo(7, 3.5, 3, 6)
      g.lineTo(3, 18.5)
      g.quadraticCurveTo(7, 16, 12, 19.5)
      g.quadraticCurveTo(17, 16, 21, 18.5)
      g.lineTo(21, 6)
      g.quadraticCurveTo(17, 3.5, 12, 7)
      g.lineTo(12, 19)
      g.stroke()
      break
    case "stranger":
      // Two eyes over the water.
      for (const x of [7.5, 16.5]) {
        g.beginPath()
        g.arc(x, 10, 4.6, 0, TAU)
        g.fill()
      }
      g.beginPath()
      g.moveTo(2, 18)
      g.quadraticCurveTo(7, 14.5, 12, 18)
      g.quadraticCurveTo(17, 21.5, 22, 18)
      g.stroke()
      g.fillStyle = "#1b2438"
      spot(g, 8.6, 10, 1.9)
      spot(g, 15.4, 10, 1.9)
      break
    case "pad":
      g.translate(12, 12)
      drawPad(g, "lily", 10, 0.6)
      break
    case "pebble":
      g.translate(12, 12)
      drawPebble(g, 16)
      break
    case "hint":
      g.translate(12, 12)
      drawFirefly(g, 10, 1, 0.5, 0.98)
      break
    case "close":
      line([6, 6], [18, 18])
      line([18, 6], [6, 18])
      break
    case "menu":
      for (const y of [6.5, 12, 17.5]) line([5, y], [19, y])
      break
    case "home":
      line([4, 12], [12, 4.5], [20, 12])
      line([7, 12], [7, 19.5], [17, 19.5], [17, 12])
      break
    case "again":
      g.beginPath()
      g.arc(12, 12.5, 7, -0.4, 4.5)
      g.stroke()
      line([14.6, 5.2], [19, 9.4], [20.4, 3.6])
      break
    case "basket":
      line([3.5, 10], [20.5, 10], [18, 20], [6, 20], [3.5, 10])
      g.beginPath()
      g.arc(12, 10, 6, Math.PI, 0)
      g.stroke()
      line([10, 13.5], [10, 17])
      line([14, 13.5], [14, 17])
      break
    case "check":
      g.lineWidth = 3.4
      line([5, 13], [10, 18], [19, 6.5])
      break
    case "clock":
      g.beginPath()
      g.arc(12, 12, 8.5, 0, TAU)
      g.stroke()
      line([12, 7.5], [12, 12], [15.2, 14])
      break
    case "left":
      line([15, 5], [8, 12], [15, 19])
      break
    case "right":
      line([9, 5], [16, 12], [9, 19])
      break
    case "together":
      for (const [x, y, c] of [[7, 8, "#f58a55"], [17, 8, "#8ad66e"], [12, 17, "#ffd24d"]] as const) {
        g.fillStyle = c
        g.beginPath()
        g.roundRect(x - 4.6, y - 4.2, 9.2, 8.4, 3.2)
        g.fill()
        g.fillStyle = "#1b2438"
        spot(g, x - 1.9, y - 0.6, 1.1)
        spot(g, x + 1.9, y - 0.6, 1.1)
      }
      break
    case "koi":
    case "creature":
      g.fillStyle = name === "koi" ? "#f58a55" : color
      g.beginPath()
      g.ellipse(10, 12, 7.5, 4.6, 0, 0, TAU)
      g.fill()
      g.beginPath()
      g.moveTo(15, 12)
      g.lineTo(22, 7)
      g.lineTo(22, 17)
      g.closePath()
      g.fill()
      g.fillStyle = "#1b2438"
      spot(g, 6.4, 11, 1.3)
      break
  }
}
