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

export function drawPond(g: G, w: number, h: number, p: Palette, t: number): void {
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

/** A firefly at 0, 0. `lit`: 1 glows; 0 is asleep, with its wings shut. */
export function drawFirefly(g: G, r: number, lit: number, beat: number): void {
  if (lit > 0) {
    const halo = g.createRadialGradient(0, r * 0.2, 0, 0, r * 0.2, r * 1.5)
    halo.addColorStop(0, `rgba(255, 226, 130, ${0.6 * lit})`)
    halo.addColorStop(1, "rgba(255, 226, 130, 0)")
    g.fillStyle = halo
    g.beginPath()
    g.arc(0, r * 0.2, r * 1.5, 0, TAU)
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
 * A creature round 0, 0 in a box `size` wide. Its squares are drawn as one soft
 * body that bends as it swims: a corner is round where nothing is beside it.
 * `shut`: its eyes. `shade`: a shape in the dark, for one not met.
 */
export function drawCreature(g: G, p: Picture, size: number, t: number, how: { readonly bend: number; readonly shut?: boolean; readonly shade?: string }): void {
  const n = p.rows.length
  const s = size / n
  const at = (x: number, y: number) => p.rows[y]?.[x] ?? "."
  const dy = (x: number) => Math.sin(t * 5 - x * (5 / n)) * how.bend * s * 0.24
  const [main, second] = p.colors
  const over = s * 0.04
  // Each color is one shape, so it can be seen through as it comes up, with no seams.
  for (const [marks, color] of how.shade ? ([["#eo", how.shade]] as const) : ([["#e", main], ["o", second]] as const)) {
    g.fillStyle = color
    g.beginPath()
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (!marks.includes(at(x, y))) continue
        const round = (ax: number, ay: number) => (at(x + ax, y) === "." && at(x, y + ay) === "." ? s * 0.46 : 0)
        g.roundRect((x - n / 2) * s - over, (y - n / 2) * s - over + dy(x), s + over * 2, s + over * 2, [round(-1, -1), round(1, -1), round(1, 1), round(-1, 1)])
      }
    g.fill()
  }
  if (how.shade) return
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (at(x, y) !== "e") continue
      const ex = (x + 0.5 - n / 2) * s
      const ey = (y + 0.5 - n / 2) * s + dy(x)
      if (how.shut) {
        // Asleep, or a blink: a lid.
        g.strokeStyle = "#17202e"
        g.lineCap = "round"
        g.lineWidth = Math.max(1.4, s * 0.11)
        g.beginPath()
        g.moveTo(ex - s * 0.27, ey)
        g.quadraticCurveTo(ex, ey + s * 0.26, ex + s * 0.27, ey)
        g.stroke()
        continue
      }
      g.fillStyle = "#ffffff"
      spot(g, ex, ey, s * 0.38)
      g.fillStyle = "#17202e"
      spot(g, ex + s * 0.05, ey, s * 0.21)
      g.fillStyle = "#ffffff"
      spot(g, ex - s * 0.03, ey - s * 0.08, s * 0.07)
    }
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

export type Mark = "play" | "book" | "stranger" | "pad" | "close" | "menu" | "home" | "again" | "basket" | "check" | "clock" | "pebble" | "hint" | "koi" | "creature"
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
      drawFirefly(g, 11, 1, 0.5)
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
