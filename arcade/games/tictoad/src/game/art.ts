// What is drawn: a pond at eye height, wet and round. Blossoms are all points,
// snails are all curves, so they are told apart with no color. Everything is
// drawn round 0, 0.

import type { GuestId } from "../core/guests.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

export type PondLook = { readonly deep: string; readonly water: string; readonly pad: string; readonly rim: string; readonly skin: string; readonly belly: string; readonly wart: string }
export const LOOKS: readonly PondLook[] = [
  { deep: "#0f5a5e", water: "#2b8f86", pad: "#8fce5a", rim: "#4d8f35", skin: "#b98a4a", belly: "#f1ddb0", wart: "#8a5f2c" },
  { deep: "#1c4f7c", water: "#4a93b5", pad: "#a5d46a", rim: "#5a953c", skin: "#7fa04c", belly: "#e9efb9", wart: "#55722c" },
  { deep: "#27345e", water: "#5069a0", pad: "#7cc7a0", rim: "#38806a", skin: "#6d7fae", belly: "#d9dff3", wart: "#48578a" },
  { deep: "#5b4a1f", water: "#a08a3c", pad: "#7fbf63", rim: "#3f7d3a", skin: "#a5634a", belly: "#f3cdb0", wart: "#77402c" },
  { deep: "#1d4a30", water: "#42805a", pad: "#b4cf55", rim: "#6f8a2c", skin: "#5d7a52", belly: "#dbe2bd", wart: "#3e5636" },
  { deep: "#6b3a35", water: "#b8735c", pad: "#9cc95f", rim: "#55873a", skin: "#9c8b5b", belly: "#f4e6bf", wart: "#6f6038" },
  { deep: "#3b2f63", water: "#7565a4", pad: "#8cc87d", rim: "#46824a", skin: "#a8749b", belly: "#f2d8ea", wart: "#7a4c70" },
  { deep: "#0c1836", water: "#2b3f73", pad: "#6fae9a", rim: "#2f6c66", skin: "#8d93a8", belly: "#e8ebf5", wart: "#616884" },
]
export const INK = "#22302a"

const dot = (g: G, x: number, y: number, r: number, fill: string) => {
  g.beginPath()
  g.arc(x, y, Math.max(0, r), 0, TAU)
  g.fillStyle = fill
  g.fill()
}
const oval = (g: G, x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU)
  g.fillStyle = fill
  g.fill()
}

/** The water, and rings that open on it. */
export function drawWater(g: G, w: number, h: number, look: PondLook, time: number, dark: boolean): void {
  const wash = g.createLinearGradient(0, 0, 0, h)
  wash.addColorStop(0, look.deep)
  wash.addColorStop(1, look.water)
  g.fillStyle = wash
  g.fillRect(0, 0, w, h)
  if (dark) {
    g.fillStyle = "rgba(6, 12, 30, 0.38)"
    g.fillRect(0, 0, w, h)
  }
  g.lineWidth = 2
  for (let i = 0; i < 6; i++) {
    const age = (time * 0.11 + i / 6) % 1
    const n = Math.floor(time * 0.11 + i / 6) + i * 7
    const x = ((n * 0.618) % 1) * w
    const y = ((n * 0.381 + 0.13) % 1) * h
    g.strokeStyle = `rgba(255, 255, 255, ${(0.2 * (1 - age)).toFixed(3)})`
    g.beginPath()
    g.ellipse(x, y, 10 + age * 90, (10 + age * 90) * 0.42, 0, 0, TAU)
    g.stroke()
  }
}

/** A lily pad. `lit`: it can be played now. `turn`: where its notch is. */
export function drawPad(g: G, r: number, look: PondLook, turn: number, lit: number): void {
  oval(g, 0, r * 0.1, r * 1.02, r * 1.0, "rgba(0, 20, 20, 0.28)")
  g.save()
  g.rotate(turn)
  g.beginPath()
  g.moveTo(0, 0)
  g.arc(0, 0, r, 0.24, TAU - 0.24)
  g.closePath()
  g.fillStyle = look.pad
  g.fill()
  g.strokeStyle = look.rim
  g.lineWidth = r * 0.08
  g.lineJoin = "round"
  g.stroke()
  g.globalAlpha *= 0.4
  g.lineWidth = r * 0.04
  g.beginPath()
  for (let i = 1; i < 7; i++) {
    const a = 0.24 + ((TAU - 0.48) * i) / 7
    g.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15)
    g.lineTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82)
  }
  g.stroke()
  g.restore()
  if (lit > 0.01) {
    g.beginPath()
    g.arc(0, 0, r * 1.0, 0, TAU)
    g.strokeStyle = `rgba(255, 255, 235, ${(0.75 * lit).toFixed(3)})`
    g.lineWidth = Math.max(2, r * 0.06)
    g.stroke()
  }
}

export type BloomId = "water" | "star" | "sun" | "iris" | "poppy" | "frost" | "ember" | "night"
type Bloom = { readonly petals: number; readonly rings: number; readonly wide: number; readonly out: string; readonly inn: string; readonly heart: string }
const BLOOMS: Readonly<Record<BloomId, Bloom>> = {
  water: { petals: 8, rings: 2, wide: 0.34, out: "#f7a6c4", inn: "#fff0f5", heart: "#f7c948" },
  star: { petals: 5, rings: 1, wide: 0.42, out: "#fff6d8", inn: "#ffd75e", heart: "#e08a1e" },
  sun: { petals: 14, rings: 1, wide: 0.2, out: "#ffc527", inn: "#ffe48a", heart: "#6b3f1a" },
  iris: { petals: 3, rings: 2, wide: 0.5, out: "#7b5fd0", inn: "#c9b6ff", heart: "#ffd75e" },
  poppy: { petals: 6, rings: 1, wide: 0.52, out: "#e8452f", inn: "#ff8a6a", heart: "#2a1a1a" },
  frost: { petals: 6, rings: 2, wide: 0.24, out: "#bfe6ff", inn: "#ffffff", heart: "#6fb4e8" },
  ember: { petals: 9, rings: 2, wide: 0.28, out: "#ff7a1f", inn: "#ffd23f", heart: "#a3200d" },
  night: { petals: 7, rings: 2, wide: 0.36, out: "#5a3a8c", inn: "#f2c4ff", heart: "#fff6c9" },
}
/** The child's: petals to a point. `open`: 0 a bud to 1. */
export function drawBloom(g: G, id: BloomId, r: number, open: number): void {
  const b = BLOOMS[id]
  for (let ring = 0; ring < b.rings; ring++) {
    const long = r * (1 - ring * 0.34) * (0.35 + 0.65 * open)
    const fill = ring === 0 ? b.out : b.inn
    for (let i = 0; i < b.petals; i++) {
      g.save()
      g.rotate((i / b.petals) * TAU + ring * (Math.PI / b.petals) - Math.PI / 2)
      g.beginPath()
      g.moveTo(0, 0)
      g.quadraticCurveTo(long * 0.5, -long * b.wide, long, 0)
      g.quadraticCurveTo(long * 0.5, long * b.wide, 0, 0)
      g.fillStyle = fill
      g.fill()
      g.strokeStyle = "rgba(60, 20, 40, 0.55)"
      g.lineWidth = Math.max(1, r * 0.035)
      g.stroke()
      g.restore()
    }
  }
  dot(g, 0, 0, r * 0.2, b.heart)
}

/** The toad's: a round shell with a swirl, and two eyes on stalks. */
export function drawSnail(g: G, r: number, time: number): void {
  g.lineCap = "round"
  oval(g, r * 0.1, r * 0.62, r * 0.88, r * 0.22, "#e8c9a0")
  for (const [x, wag] of [[0.62, 0], [0.86, 1]] as const) {
    const tip = r * (x + 0.05 * Math.sin(time * 2 + wag))
    g.beginPath()
    g.moveTo(r * 0.72, r * 0.55)
    g.lineTo(tip, r * 0.02)
    g.strokeStyle = "#e8c9a0"
    g.lineWidth = r * 0.1
    g.stroke()
    dot(g, tip, r * 0.02, r * 0.09, INK)
  }
  dot(g, -r * 0.12, -r * 0.02, r * 0.68, "#5b3a7a")
  g.beginPath()
  for (let i = 0; i <= 40; i++) {
    const a = i * 0.32
    const d = r * 0.6 * (1 - i / 44)
    g.lineTo(-r * 0.12 + Math.cos(a) * d, -r * 0.02 + Math.sin(a) * d)
  }
  g.strokeStyle = "#f6e3ff"
  g.lineWidth = r * 0.11
  g.stroke()
}

export function drawReeds(g: G, r: number, time: number): void {
  g.lineCap = "round"
  for (const [x, tall, d] of [[-0.35, 0.8, 0], [0.05, 1.05, 1], [0.4, 0.7, 2]] as const) {
    const sway = Math.sin(time * 0.9 + d) * r * 0.06
    g.beginPath()
    g.moveTo(x * r, r * 0.7)
    g.quadraticCurveTo(x * r, 0, x * r + sway, r * (0.6 - tall * 1.3))
    // A light edge: they stand on brown water and on black.
    g.strokeStyle = "#f3e7b8"
    g.lineWidth = r * 0.17
    g.stroke()
    g.strokeStyle = "#5f7d2f"
    g.lineWidth = r * 0.09
    g.stroke()
    oval(g, x * r + sway, r * (0.72 - tall * 1.3), r * 0.155, r * 0.295, "#f3e7b8")
    oval(g, x * r + sway, r * (0.72 - tall * 1.3), r * 0.1, r * 0.24, "#6b4423")
  }
  oval(g, 0, r * 0.72, r * 0.6, r * 0.12, "rgba(255,255,255,0.18)")
}

export function drawDragonfly(g: G, r: number, time: number, still: boolean): void {
  const beat = still ? 0.8 : 0.65 + 0.35 * Math.sin(time * 34)
  for (const side of [-1, 1]) for (const [a, l] of [[-0.5, 1], [0.25, 0.8]] as const) {
    g.save()
    g.scale(side, 1)
    g.rotate(a)
    oval(g, r * 0.5 * l, 0, r * 0.5 * l, r * 0.15 * beat + 1, "rgba(235, 252, 255, 0.88)")
    g.strokeStyle = "rgba(20, 70, 90, 0.7)"
    g.lineWidth = Math.max(1, r * 0.03)
    g.stroke()
    g.restore()
  }
  oval(g, 0, r * 0.22, r * 0.09, r * 0.62, "#d8362f")
  dot(g, 0, -r * 0.42, r * 0.17, "#7a1713")
}

// ─── Visitors ────────────────────────────────────────────────────────────────

/** A creature that swims or flies past to the right, about 2r wide. */
export function drawGuest(g: G, id: GuestId, r: number, time: number): void {
  const beat = Math.sin(time * 9)
  const paddle = Math.sin(time * 4)
  g.lineJoin = g.lineCap = "round"
  const shape = (fill: string, pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x * r, y * r)
    g.closePath()
    g.fillStyle = fill
    g.fill()
  }
  const line = (color: string, wide: number, pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x * r, y * r)
    g.strokeStyle = color
    g.lineWidth = wide * r
    g.stroke()
  }
  const eye = (x: number, y: number, s = 0.06) => dot(g, x * r, y * r, s * r, INK)
  const o = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => oval(g, x * r, y * r, rx * r, ry * r, fill, turn)
  /** A water bird: how long its neck is, and its colors. */
  const bird = (neck: number, body: string, head: string, bill: string) => {
    shape(body, [[-0.95, -0.35], [-0.5, 0.2], [-0.4, -0.2]])
    o(-0.1, 0.1, 0.7, 0.34, body)
    line(head, 0.18, [[0.4, 0], [0.52, -0.2 - neck * 0.5], [0.5, -0.3 - neck]])
    o(0.55, -0.38 - neck, 0.22, 0.19, head)
    shape(bill, [[0.72, -0.46 - neck], [1.05, -0.32 - neck], [0.72, -0.26 - neck]])
    eye(0.6, -0.43 - neck, 0.045)
    o(-0.2, 0.02, 0.4, 0.18, "rgba(255,255,255,0.25)", 0.15)
  }
  switch (id) {
    case "duck":
      bird(0.05, "#8a6a4a", "#2c7a53", "#f0b429")
      break
    case "swan":
      bird(0.55, "#fafafa", "#fafafa", "#e8762c")
      break
    case "goose":
      bird(0.3, "#a9a294", "#2f2f33", "#33333a")
      break
    case "turtle":
      for (const [x, y] of [[-0.5, 0.35], [0.45, 0.35]] as const) o(x + paddle * 0.06, y, 0.24, 0.11, "#7da05a", 0.4)
      o(0.82, 0.02, 0.24, 0.19, "#8fb566")
      o(0, 0, 0.72, 0.45, "#4f6b33")
      for (const x of [-0.35, 0, 0.35]) o(x, -0.08, 0.15, 0.18, "#7f9a4c")
      eye(0.9, -0.03)
      break
    case "ladybird":
      for (const s of [-1, 1]) o(-0.1, s * 0.2 - 0.2, 0.55, 0.16 + beat * 0.08, "rgba(255,255,255,0.6)", s * 0.5)
      o(0, 0, 0.55, 0.42, "#d8342b")
      o(0.5, 0, 0.22, 0.26, INK)
      line(INK, 0.05, [[-0.55, 0], [0.4, 0]])
      for (const [x, y] of [[-0.2, -0.2], [0.15, -0.22], [-0.2, 0.2], [0.15, 0.22]] as const) eye(x, y, 0.09)
      break
    case "carp":
    case "moonfish":
      shape(id === "carp" ? "#e2602c" : "#cdd6f2", [[-0.6, 0], [-1.05, -0.35 + beat * 0.08], [-1.05, 0.35 + beat * 0.08]])
      o(0, 0, id === "carp" ? 0.75 : 0.6, id === "carp" ? 0.32 : 0.58, id === "carp" ? "#f27b38" : "#eef2ff")
      o(-0.1, -0.1, 0.2, 0.14, id === "carp" ? "#fff3e0" : "#b9c5ea")
      o(0.1, 0.2, 0.16, 0.09, "#ffffff")
      eye(0.45, -0.08)
      break
    case "bat":
      for (const s of [-1, 1]) {
        const wing = [[0, -0.05], [s * 0.5, -0.45 - beat * 0.2], [s * 1.05, -0.1 - beat * 0.3], [s * 0.7, 0.05], [s * 0.45, 0.22], [s * 0.2, 0.12], [0, -0.05]] as const
        // A moonlit edge, or it is lost on dark water.
        line("#e6d9f5", 0.12, wing)
        shape("#4b3a5e", wing)
      }
      o(0, 0.02, 0.27, 0.33, "#e6d9f5")
      o(0, 0.02, 0.22, 0.28, "#6a5480")
      shape("#6a5480", [[-0.2, -0.1], [-0.17, -0.42], [0, -0.2], [0.17, -0.42], [0.2, -0.1]])
      eye(-0.08, -0.07, 0.04)
      eye(0.08, -0.07, 0.04)
      break
    case "otter":
      // On its back, with a shell.
      o(-0.1, 0.08, 0.85, 0.24, "#7b5536")
      o(0, 0, 0.55, 0.15, "#caa27c")
      o(0.75, -0.08, 0.26, 0.23, "#7b5536")
      o(0.82, -0.02, 0.16, 0.12, "#e0c4a4")
      eye(0.72, -0.14, 0.035)
      eye(0.9, -0.14, 0.035)
      o(0.12, -0.14 + paddle * 0.03, 0.15, 0.1, "#f3dfe6")
      break
    case "beaver":
      o(-0.85, 0.08, 0.35, 0.15, "#5b4030", paddle * 0.12)
      o(-0.05, 0.05, 0.62, 0.32, "#8a5c38")
      o(0.6, -0.12, 0.29, 0.26, "#8a5c38")
      o(0.82, -0.08, 0.1, 0.08, INK)
      shape("#ffffff", [[0.74, 0.02], [0.88, 0.02], [0.87, 0.18], [0.75, 0.18]])
      eye(0.62, -0.2, 0.045)
      break
    case "newt":
      line("#3b6e8f", 0.2, [[-1, 0.12 * paddle], [-0.6, -0.12 * paddle], [-0.2, 0.05], [0.4, 0]])
      shape("#f08a3c", [[-0.6, -0.1], [-0.4, -0.32], [-0.2, -0.12], [0, -0.32], [0.2, -0.1]])
      o(0.55, 0, 0.27, 0.18, "#4b86ab")
      for (const x of [-0.25, 0.3]) line("#4b86ab", 0.08, [[x, 0.05], [x - 0.1, 0.35]])
      eye(0.65, -0.06)
      break
    case "heron":
      for (const x of [-0.1, 0.12]) line("#5b5b4a", 0.05, [[x, 0.3], [x + paddle * 0.05, 1]])
      shape("#7f95a8", [[-0.95, 0.2], [0.2, -0.25], [0.25, 0.3]])
      o(0, 0.1, 0.45, 0.28, "#9fb3c4")
      line("#dfe7ee", 0.12, [[0.3, 0], [0.5, -0.35], [0.32, -0.65], [0.5, -0.95]])
      o(0.58, -1, 0.17, 0.12, "#dfe7ee")
      shape("#e8a52c", [[0.7, -1.06], [1.25, -0.95], [0.7, -0.93]])
      line(INK, 0.05, [[0.5, -1.06], [0.2, -1.12]])
      eye(0.62, -1.02, 0.03)
      break
    case "hedgehog":
      // In a walnut shell.
      for (let i = 0; i < 9; i++) line("#6b4f3a", 0.06, [[-0.4 + i * 0.09, -0.05], [-0.62 + i * 0.11, -0.48 - Math.sin(i / 2.6) * 0.16]])
      o(-0.05, -0.05, 0.46, 0.3, "#7d5f47")
      o(0.42, 0, 0.25, 0.18, "#e3c4a0")
      eye(0.66, -0.02, 0.05)
      eye(0.42, -0.07, 0.035)
      shape("#a5713c", [[-0.8, 0.1], [0.85, 0.1], [0.55, 0.45], [-0.5, 0.45]])
      break
    case "crab":
      for (const s of [-1, 1]) {
        for (const k of [0, 1, 2]) line("#b93a26", 0.06, [[s * 0.4, 0.05 + k * 0.08], [s * (0.75 - k * 0.08), 0.12 + k * 0.14 + paddle * 0.04]])
        line("#d94e33", 0.1, [[s * 0.42, -0.1], [s * 0.75, -0.4 - beat * 0.06]])
        o(s * 0.8, -0.5 - beat * 0.06, 0.19, 0.15, "#d94e33")
        line("#d94e33", 0.05, [[s * 0.15, -0.2], [s * 0.17, -0.45]])
        eye(s * 0.17, -0.48, 0.07)
      }
      o(0, 0, 0.52, 0.3, "#e2603f")
      break
    case "owl":
      for (const s of [-1, 1]) o(s * 0.6, -0.05 - beat * 0.12, 0.45, 0.17, "#8d6b4b", s * (-0.2 - beat * 0.25))
      o(0, 0, 0.38, 0.46, "#a98560")
      for (const s of [-1, 1]) {
        dot(g, s * 0.16 * r, -0.15 * r, 0.17 * r, "#fff3d0")
        eye(s * 0.16, -0.15, 0.08)
        shape("#a98560", [[s * 0.08, -0.36], [s * 0.32, -0.62], [s * 0.36, -0.28]])
      }
      shape("#e8a52c", [[-0.06, -0.06], [0.06, -0.06], [0, 0.1]])
      break
    case "boat":
      g.rotate(paddle * 0.06)
      shape("#ffffff", [[-0.9, 0], [0.9, 0], [0.55, 0.42], [-0.55, 0.42]])
      shape("#e6edf5", [[-0.45, 0], [0, -0.75], [0.45, 0]])
      line("#9fb0c4", 0.03, [[0, -0.75], [0, 0]])
      break
    case "butterfly":
      for (const s of [-1, 1]) {
        o(s * 0.4 * (0.6 + 0.4 * Math.abs(beat)), -0.2, 0.42 * (0.5 + 0.5 * Math.abs(beat)), 0.4, "#f29a2e", s * -0.5)
        o(s * 0.32 * (0.6 + 0.4 * Math.abs(beat)), 0.28, 0.28 * (0.5 + 0.5 * Math.abs(beat)), 0.26, "#d8562a", s * 0.5)
      }
      o(0, 0, 0.07, 0.42, INK)
      break
    case "whale":
      shape("#34608c", [[-0.8, 0.05], [-1.2, -0.4 + paddle * 0.06], [-0.95, -0.05], [-1.25, 0.1 + paddle * 0.06]])
      o(0, 0.05, 0.95, 0.5, "#3f73a6")
      o(0.2, 0.3, 0.7, 0.24, "#d9e8f5")
      eye(0.6, 0.02, 0.05)
      line("#d9f1ff", 0.06, [[0.1, -0.5], [0.05, -0.8], [-0.15, -0.95]])
      line("#d9f1ff", 0.06, [[0.05, -0.8], [0.3, -0.95]])
      break
  }
}

// ─── The toads ───────────────────────────────────────────────────────────────

export type HatId = "none" | "leaf" | "acorn" | "bow" | "shell" | "party" | "daisies" | "crown"
export type Mood = "calm" | "think" | "want" | "glad" | "gasp" | "proud"
export type Face = { readonly gazeX: number; readonly gazeY: number; /** 1 open, 0 shut. */ readonly lids: number; readonly mood: Mood; readonly breath: number; readonly tongue: boolean; /** Off the ground: its shadow is drawn where that is (`drawShade`). */ readonly aloft?: boolean }

/** A hat over 0, 0, about 2r wide. */
export function drawHat(g: G, id: HatId, r: number): void {
  g.lineJoin = g.lineCap = "round"
  g.strokeStyle = INK
  g.lineWidth = Math.max(1, r * 0.07)
  const path = (fill: string, draw: () => void) => {
    g.beginPath()
    draw()
    g.fillStyle = fill
    g.fill()
    g.stroke()
  }
  switch (id) {
    case "none":
      break
    case "leaf":
      path("#79b84a", () => {
        g.moveTo(-r, r * 0.1)
        g.quadraticCurveTo(-r * 0.1, -r * 1.1, r, -r * 0.2)
        g.quadraticCurveTo(r * 0.1, r * 0.5, -r, r * 0.1)
      })
      break
    case "acorn":
      path("#8a5a2b", () => {
        g.moveTo(-r * 0.85, r * 0.1)
        g.quadraticCurveTo(-r * 0.8, -r * 0.85, 0, -r * 0.85)
        g.quadraticCurveTo(r * 0.8, -r * 0.85, r * 0.85, r * 0.1)
        g.closePath()
      })
      path("#5e3b1a", () => g.rect(-r * 0.09, -r * 1.2, r * 0.18, r * 0.36))
      break
    case "bow":
      for (const s of [-1, 1]) path("#e0477a", () => {
        g.moveTo(0, 0)
        g.lineTo(s * r * 0.9, -r * 0.5)
        g.lineTo(s * r * 0.9, r * 0.45)
        g.closePath()
      })
      dot(g, 0, 0, r * 0.22, "#a82553")
      break
    case "shell":
      path("#e9a15b", () => g.arc(0, -r * 0.35, r * 0.62, 0, TAU))
      g.beginPath()
      for (let i = 0; i < 26; i++) g.lineTo(Math.cos(i * 0.36) * r * 0.5 * (1 - i / 28), -r * 0.35 + Math.sin(i * 0.36) * r * 0.5 * (1 - i / 28))
      g.stroke()
      break
    case "party":
      path("#3aa0d8", () => {
        g.moveTo(-r * 0.6, r * 0.15)
        g.lineTo(0, -r * 1.4)
        g.lineTo(r * 0.6, r * 0.15)
        g.closePath()
      })
      for (const [x, y] of [[-0.18, -0.2], [0.2, -0.05], [0.04, -0.7]] as const) dot(g, x * r, y * r, r * 0.11, "#ffe27a")
      dot(g, 0, -r * 1.42, r * 0.2, "#ff6f91")
      break
    case "daisies":
      for (let i = -2; i <= 2; i++) {
        const x = i * r * 0.42
        const y = i * i * r * 0.07 - r * 0.15
        for (let k = 0; k < 6; k++) dot(g, x + Math.cos((k * TAU) / 6) * r * 0.17, y + Math.sin((k * TAU) / 6) * r * 0.17, r * 0.11, "#ffffff")
        dot(g, x, y, r * 0.11, "#f2b01e")
      }
      break
    case "crown":
      path("#f4c430", () => {
        g.moveTo(-r * 0.8, r * 0.15)
        g.lineTo(-r * 0.9, -r * 0.75)
        g.lineTo(-r * 0.4, -r * 0.3)
        g.lineTo(0, -r * 0.95)
        g.lineTo(r * 0.4, -r * 0.3)
        g.lineTo(r * 0.9, -r * 0.75)
        g.lineTo(r * 0.8, r * 0.15)
        g.closePath()
      })
      dot(g, 0, -r * 0.15, r * 0.12, "#c8325a")
      break
  }
}
/**
 * Eight toads, eight shapes. `w` and `h`: the body. `eye`: how big, how far
 * apart, how high over the body. `legs`: how far the knees stick out.
 */
export type Build = { readonly w: number; readonly h: number; readonly top: number; readonly eye: number; readonly apart: number; readonly up: number; readonly legs: number; readonly mouth: number; readonly lids: number }
export const BUILDS: readonly Build[] = [
  // Dollop, a dumpling with sleepy lids.
  { w: 0.9, h: 0.92, top: 0.66, eye: 0.24, apart: 0.4, up: 0, legs: 0.62, mouth: 0.36, lids: 0.6 },
  // Skitter, thin, all eyes and knees.
  { w: 0.52, h: 1.12, top: 0.62, eye: 0.33, apart: 0.36, up: 0.08, legs: 0.78, mouth: 0.26, lids: 1 },
  // Glub, a bubble with small eyes and a big mouth.
  { w: 0.86, h: 1.2, top: 1.0, eye: 0.18, apart: 0.3, up: -0.02, legs: 0.5, mouth: 0.52, lids: 1 },
  // Wallow, wide and flat.
  { w: 1.12, h: 0.7, top: 0.8, eye: 0.22, apart: 0.66, up: 0.03, legs: 0.86, mouth: 0.7, lids: 0.85 },
  // Old Moss, a boulder.
  { w: 0.98, h: 1.08, top: 0.92, eye: 0.21, apart: 0.46, up: -0.08, legs: 0.6, mouth: 0.42, lids: 0.7 },
  // Thistle, a wedge with spikes.
  { w: 0.88, h: 1.0, top: 0.34, eye: 0.25, apart: 0.3, up: 0.02, legs: 0.76, mouth: 0.34, lids: 0.9 },
  // Ninepence, a pear with spectacles.
  { w: 0.8, h: 1.1, top: 0.4, eye: 0.27, apart: 0.29, up: 0.03, legs: 0.58, mouth: 0.3, lids: 1 },
  // Moonwart, tall, with stalks and lashes.
  { w: 0.66, h: 1.06, top: 0.7, eye: 0.24, apart: 0.46, up: 0.28, legs: 0.66, mouth: 0.32, lids: 0.95 },
]
/** The drawn eyes over the seat, in shares of the toad's size, with the lift of a hop: the top of the lids (or lashes), the foot, and how far out they go. */
export function eyesOf(who: number): { readonly top: number; readonly foot: number; readonly out: number } {
  const b = BUILDS[who] as Build
  const reach = b.eye * (who === 7 ? 1.4 : 1.08)
  return { top: (b.h + b.up + reach) * 1.16, foot: b.h + b.up - b.eye, out: b.apart + reach }
}
/** Where the tongue comes from, as a share of the toad's size over its seat. */
export const mouthOf = (who: number): number => -(BUILDS[who] as Build).h * 0.58

/** What toad `who` throws on the ground at 0, 0. */
export function drawShade(g: G, who: number, r: number): void {
  oval(g, 0, r * 0.05, r * ((BUILDS[who] as Build).w + 0.2), r * 0.16, "rgba(0, 20, 20, 0.3)")
}
/** Toad `who`, sitting with its seat at 0, 0. */
export function drawToad(g: G, who: number, r: number, face: Face, hat: HatId): void {
  const look = LOOKS[who] as PondLook
  const b = BUILDS[who] as Build
  const { mood, breath } = face
  g.lineJoin = g.lineCap = "round"
  const edge = () => {
    g.strokeStyle = INK
    g.lineWidth = Math.max(1.2, r * 0.045)
    g.stroke()
  }
  if (!face.aloft) drawShade(g, who, r)
  const w = r * (b.w + breath * 0.03)
  const t = r * b.h
  for (const s of [-1, 1]) {
    // Knees: a thin toad's stand high, a wide one's lie out.
    oval(g, s * r * b.legs, -r * (0.16 + (1 - b.w) * 0.22), r * 0.32, r * (0.22 + Math.max(0, 0.75 - b.w) * 0.3), look.skin, s * (b.w < 0.7 ? 1.1 : 0.45))
    edge()
  }
  if (who === 5) {
    // Thistle's spikes.
    for (let i = -4; i <= 4; i++) {
      const a = -Math.PI / 2 + i * 0.3
      const [cx, cy] = [Math.cos(a) * w * 0.78, -t * 0.42 + Math.sin(a) * t * 0.5]
      g.beginPath()
      g.moveTo(cx - r * 0.1, cy + r * 0.05)
      g.lineTo(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3)
      g.lineTo(cx + r * 0.1, cy + r * 0.05)
      g.fillStyle = "#b05aa6"
      g.fill()
      edge()
    }
  }
  g.beginPath()
  g.moveTo(-w, -r * 0.12)
  g.bezierCurveTo(-w * 1.08, -t * 0.7, -w * b.top, -t, 0, -t)
  g.bezierCurveTo(w * b.top, -t, w * 1.08, -t * 0.7, w, -r * 0.12)
  g.bezierCurveTo(w * 0.7, r * 0.1, -w * 0.7, r * 0.1, -w, -r * 0.12)
  g.fillStyle = look.skin
  g.fill()
  edge()
  // The throat fills as it thinks.
  const puff = mood === "think" ? 0.1 + breath * 0.12 : breath * 0.04
  oval(g, 0, -t * 0.24, w * (0.62 + puff), t * (0.23 + puff), look.belly)
  marks(g, who, r, w, t, look)
  for (const s of [-1, 1]) {
    oval(g, s * w * 0.48, 0, r * 0.2, r * 0.09, look.skin)
    edge()
  }
  // Eyes: the pupils lie flat, as a toad's do, and go where it looks.
  const lids = mood === "glad" ? 0 : face.lids * (mood === "calm" || mood === "proud" ? b.lids : mood === "gasp" ? 1.12 : 1)
  const er = r * b.eye
  const ey = -t - r * b.up
  for (const s of [-1, 1]) {
    const x = s * r * b.apart
    if (who === 7) {
      // Moonwart's stand on stalks.
      g.beginPath()
      g.moveTo(x * 0.8, -t * 0.86)
      g.lineTo(x, ey)
      g.strokeStyle = INK
      g.lineWidth = r * 0.24
      g.stroke()
      g.strokeStyle = look.skin
      g.lineWidth = r * 0.16
      g.stroke()
    }
    dot(g, x, ey, er, look.skin)
    edge()
    if (lids < 0.15) {
      g.beginPath()
      if (mood === "glad") g.arc(x, ey + er * 0.25, er * 0.56, Math.PI * 1.1, Math.PI * 1.9)
      else g.arc(x, ey - er * 0.2, er * 0.56, Math.PI * 0.1, Math.PI * 0.9)
      edge()
    } else {
      const open = Math.min(1.1, lids)
      const down = er * 0.72 * (1 - Math.min(1, open)) * 0.8
      oval(g, x, ey + down, er * 0.72, er * 0.72 * open, "#ffe9a3")
      oval(g, x + face.gazeX * er * 0.38, ey + down + face.gazeY * er * 0.36 * open, er * (mood === "gasp" ? 0.26 : 0.42), er * 0.27 * open, INK)
      dot(g, x + face.gazeX * er * 0.38 - er * 0.1, ey + down + face.gazeY * er * 0.36 * open - er * 0.1, er * 0.08, "#ffffff")
    }
    if (who === 7) {
      g.beginPath()
      for (const k of [0.2, 0.55, 0.9]) {
        g.moveTo(x + s * Math.cos(k) * er, ey - Math.sin(k) * er)
        g.lineTo(x + s * Math.cos(k) * er * 1.4, ey - Math.sin(k) * er * 1.4)
      }
      edge()
    }
  }
  if (who === 6) {
    // Ninepence's spectacles.
    g.strokeStyle = "#e8b923"
    g.lineWidth = r * 0.05
    for (const s of [-1, 1]) {
      g.beginPath()
      g.arc(s * r * b.apart, ey, er * 1.04, 0, TAU)
      g.stroke()
    }
  }
  // The mouth.
  const my = r * mouthOf(who)
  g.beginPath()
  if (face.tongue || mood === "gasp") {
    oval(g, 0, my, r * 0.16, r * (mood === "gasp" ? 0.13 : 0.09), "#7a1f2b")
    edge()
  } else {
    const wide = mood === "think" ? b.mouth * 0.5 : b.mouth
    const deep = mood === "glad" || mood === "proud" ? 0.24 : mood === "think" ? -0.03 : 0.1
    g.moveTo(-r * wide, my - r * 0.03)
    g.quadraticCurveTo(mood === "think" ? r * 0.1 : 0, my + r * deep, r * wide, my - r * 0.03)
    edge()
    if (mood === "want") {
      // It licks its lips: it could win next.
      oval(g, r * wide * 0.65, my + r * 0.06, r * 0.1, r * 0.07, "#f07a8c", 0.4)
      edge()
    }
  }
  if (hat !== "none") {
    g.save()
    g.translate(0, -t - r * 0.03)
    drawHat(g, hat, r * 0.37)
    g.restore()
  }
}
/** What each has on its skin. */
function marks(g: G, who: number, r: number, w: number, t: number, look: PondLook): void {
  const spots = (list: readonly (readonly [number, number, number])[], color = look.wart) => {
    for (const [x, y, s] of list) dot(g, x * w, y * t, s * r, color)
  }
  switch (who) {
    case 0:
      spots([[-0.72, -0.5, 0.09], [0.7, -0.56, 0.07], [0.8, -0.34, 0.05]])
      break
    case 1:
      // Racing stripes.
      g.strokeStyle = look.wart
      g.lineWidth = r * 0.07
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * w * 0.3, -t * 0.94)
        g.quadraticCurveTo(s * w * 0.86, -t * 0.7, s * w * 0.82, -t * 0.3)
        g.stroke()
      }
      break
    case 2:
      // Rings, like bubbles.
      g.strokeStyle = look.belly
      g.lineWidth = r * 0.03
      for (const [x, y, s] of [[-0.66, -0.7, 0.1], [0.62, -0.78, 0.07], [0.76, -0.56, 0.11], [-0.8, -0.44, 0.06]] as const) {
        g.beginPath()
        g.arc(x * w, y * t, s * r, 0, TAU)
        g.stroke()
      }
      break
    case 3:
      spots([[-0.8, -0.5, 0.06], [-0.62, -0.7, 0.05], [0.64, -0.7, 0.06], [0.8, -0.5, 0.05], [0.72, -0.32, 0.04], [-0.86, -0.3, 0.04]])
      break
    case 4: {
      // Moss on its brow, and a mushroom.
      g.beginPath()
      g.moveTo(-w * 0.9, -t * 0.6)
      for (let i = 0; i <= 8; i++) g.quadraticCurveTo(w * (-0.95 + i * 0.22), -t * (0.8 + 0.28 * Math.sin((i / 8) * Math.PI)), w * (-0.84 + i * 0.21), -t * (0.62 + 0.3 * Math.sin((i / 8) * Math.PI)))
      g.quadraticCurveTo(0, -t * 1.12, -w * 0.9, -t * 0.6)
      g.fillStyle = "#8fb23a"
      g.fill()
      oval(g, w * 0.78, -t * 0.86, r * 0.05, r * 0.12, "#f4ead2")
      oval(g, w * 0.78, -t * 0.86 - r * 0.12, r * 0.15, r * 0.08, "#cf4a34")
      break
    }
    case 6:
      // Coins.
      spots([[-0.7, -0.46, 0.09], [0.7, -0.4, 0.08], [0.56, -0.66, 0.06], [-0.52, -0.68, 0.05]], "#e8b923")
      break
    case 7:
      // A moon on its front.
      dot(g, 0, -t * 0.24, r * 0.15, "#f7e9a8")
      dot(g, r * 0.07, -t * 0.27, r * 0.13, look.belly)
      break
    default:
      break
  }
}

/** The tongue, from the mouth to where it lands, with a snail on its tip. */
export function drawTongue(g: G, fromX: number, fromY: number, x: number, y: number, r: number): void {
  g.lineCap = "round"
  for (const [color, wide] of [[INK, r * 0.16], ["#f07a8c", r * 0.11]] as const) {
    g.beginPath()
    g.moveTo(fromX, fromY)
    g.quadraticCurveTo((fromX + x) / 2 + r * 0.3, (fromY + y) / 2, x, y)
    g.strokeStyle = color
    g.lineWidth = Math.max(4, wide)
    g.stroke()
  }
}
/** Its eyes, in the water by the pad it wants: two lights with flat pupils. */
export function drawEyesOn(g: G, s: number, show: number): void {
  for (const k of [-1, 1]) {
    oval(g, k * s * 0.17, 0, s * 0.15, s * 0.15 * show, INK)
    oval(g, k * s * 0.17, 0, s * 0.12, s * 0.12 * show, "#ffd94a")
    oval(g, k * s * 0.17, 0, s * 0.075, s * 0.04 * show, INK)
  }
}

/** The hand that shows where: it points at 0, 0. */
export function drawHand(g: G, s: number): void {
  g.lineJoin = g.lineCap = "round"
  const shape = () => {
    g.beginPath()
    g.moveTo(-s * 0.09, s * 0.06)
    g.quadraticCurveTo(0, -s * 0.08, s * 0.09, s * 0.06)
    g.lineTo(s * 0.1, s * 0.42)
    g.quadraticCurveTo(s * 0.46, s * 0.44, s * 0.46, s * 0.66)
    g.quadraticCurveTo(s * 0.42, s * 1.0, s * 0.14, s * 1.02)
    g.quadraticCurveTo(-s * 0.2, s * 1.02, -s * 0.3, s * 0.7)
    g.quadraticCurveTo(-s * 0.36, s * 0.52, -s * 0.09, s * 0.62)
    g.closePath()
  }
  shape()
  g.fillStyle = "#ffffff"
  g.fill()
  g.strokeStyle = INK
  g.lineWidth = Math.max(2, s * 0.06)
  g.stroke()
}

/** A lantern of rushes, with `lit` of five fireflies in it. With silver moths there are two rows: the moths fly above. */
export function drawLantern(g: G, w: number, h: number, lit: number, half: boolean, moths: number, glow: string, dull: string, ink: string): void {
  g.lineWidth = 2.4
  g.strokeStyle = ink
  g.lineCap = "round"
  g.beginPath()
  g.roundRect(1.5, 1.5, w - 3, h - 3, h * 0.4)
  g.stroke()
  const y = moths > 0 ? h * 0.72 : h / 2
  for (let i = 0; i < 5; i++) {
    const x = (w * (i + 0.75)) / 5.5
    const r = Math.min(h * (moths > 0 ? 0.13 : 0.24), w * 0.075)
    if (i < lit) dot(g, x, y, r * 1.5, "rgba(255, 214, 74, 0.35)")
    dot(g, x, y, r, i < lit ? glow : dull)
    // Halfway there: half of it.
    if (half && i === lit) {
      g.beginPath()
      g.arc(x, y, r, Math.PI / 2, Math.PI * 1.5)
      g.fillStyle = glow
      g.fill()
    }
    // Lit is a shape too: wings.
    if (i < lit) for (const s of [-1, 1]) oval(g, x + s * r * 0.9, y - r * 0.9, r * 0.6, r * 0.32, ink, s * -0.6)
  }
  for (let i = 0; i < moths; i++) {
    g.save()
    g.translate(w / 2 + (i - (moths - 1) / 2) * w * 0.2, h * 0.3)
    drawMoth(g, h * 0.25)
    g.restore()
  }
}

/** Four broad wings, silver. */
export function drawMoth(g: G, r: number): void {
  for (const s of [-1, 1]) {
    oval(g, s * r * 0.5, -r * 0.2, r * 0.55, r * 0.4, INK, s * -0.5)
    oval(g, s * r * 0.5, -r * 0.2, r * 0.45, r * 0.31, "#eef3ff", s * -0.5)
    oval(g, s * r * 0.36, r * 0.36, r * 0.32, r * 0.26, "#c9d4ee", s * 0.5)
  }
  oval(g, 0, 0.05 * r, r * 0.1, r * 0.5, INK)
}

/** A pebble, painted with how the game was won. */
export function drawPebble(g: G, id: string, s: number, found: boolean): void {
  g.save()
  g.translate(s / 2, s / 2)
  if (!found) g.globalAlpha = 0.4
  oval(g, 0, 0, s * 0.47, s * 0.42, found ? "#d9cdb8" : "#9aa49c", -0.15)
  g.strokeStyle = INK
  g.lineWidth = s * 0.03
  g.stroke()
  const u = s * 0.17
  const spot = (x: number, y: number, on: 0 | 1 | 2) => (on === 0 ? dot(g, x * u, y * u, s * 0.022, INK) : on === 1 ? star(g, x * u, y * u, s * 0.085, "#c8325a") : ring(g, x * u, y * u, s * 0.055, "#5b3a7a"))
  const board = (row: string) => {
    for (const [i, c] of [...row].entries()) spot((i % 3) - 1, Math.floor(i / 3) - 1, Number(c) as 0 | 1 | 2)
  }
  switch (id) {
    case "across": board("000111000"); break
    case "down": board("010010010"); break
    case "slant": board("100010001"); break
    case "middle": board("111020000"); break
    case "saved": board("221000000"); break
    case "quick": board("111220000"); break
    case "second": board("200000111"); break
    case "corner": board("111100100"); break
    case "fork": board("101000100"); break
    case "late": board("121212111"); break
    case "fly":
      drawDragonfly(g, s * 0.3, 0, true)
      break
    default:
      g.beginPath()
      g.arc(0, 0, s * 0.2, -0.4, 4.2)
      g.stroke()
      star(g, s * 0.19, -s * 0.1, s * 0.1, "#c8325a")
  }
  g.restore()
}
function star(g: G, x: number, y: number, r: number, fill: string): void {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2
    const d = i % 2 === 0 ? r : r * 0.45
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  g.closePath()
  g.fillStyle = fill
  g.fill()
}
function ring(g: G, x: number, y: number, r: number, color: string): void {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.strokeStyle = color
  g.lineWidth = r * 0.7
  g.stroke()
}

export type Mark = "play" | "pond" | "pebble" | "bloom" | "hat" | "close" | "menu" | "home" | "lock" | "basket" | "check" | "clock" | "firefly" | "game" | "cup" | "row"
/** A small mark in an s × s box: brush strokes, thick and round. */
export function drawMark(g: G, name: Mark, s: number, color: string): void {
  g.scale(s / 24, s / 24)
  g.fillStyle = g.strokeStyle = color
  g.lineWidth = 2.8
  g.lineCap = g.lineJoin = "round"
  const line = (...pts: readonly (readonly [number, number])[]) => {
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
    g.stroke()
  }
  switch (name) {
    case "play":
      g.beginPath()
      g.moveTo(7, 5)
      g.quadraticCurveTo(21, 9, 20, 12)
      g.quadraticCurveTo(21, 15, 7, 19)
      g.closePath()
      g.fill()
      g.stroke()
      break
    case "pond":
      for (const [x, y] of [[7, 7], [17, 7], [7, 17], [17, 17]] as const) {
        g.beginPath()
        g.moveTo(x, y)
        g.arc(x, y, 4.4, 0.4, 5.9)
        g.closePath()
        g.fill()
      }
      break
    case "pebble":
      g.beginPath()
      g.ellipse(12, 13, 9.5, 7.5, -0.2, 0, TAU)
      g.stroke()
      star(g, 12, 13, 4.8, color)
      break
    case "bloom":
      for (let i = 0; i < 6; i++) {
        g.save()
        g.translate(12, 12)
        g.rotate((i * TAU) / 6)
        g.beginPath()
        g.moveTo(0, 0)
        g.quadraticCurveTo(5, -4, 10.5, 0)
        g.quadraticCurveTo(5, 4, 0, 0)
        g.fill()
        g.restore()
      }
      break
    case "hat":
      g.beginPath()
      g.moveTo(6, 16)
      g.lineTo(12, 3)
      g.lineTo(18, 16)
      g.closePath()
      g.fill()
      line([3, 19], [21, 19])
      break
    case "close":
      line([6, 6], [18, 18])
      line([18, 6], [6, 18])
      break
    case "menu":
      line([5, 7], [19, 6])
      line([5, 12], [19, 12])
      line([5, 18], [19, 17])
      break
    case "home":
      line([3.5, 12], [12, 4], [20.5, 12])
      line([6.5, 12], [7, 20], [17, 20], [17.5, 12])
      break
    case "lock":
      g.beginPath()
      g.roundRect(5, 11, 14, 10, 3)
      g.fill()
      g.beginPath()
      g.arc(12, 11, 4.4, Math.PI, 0)
      g.stroke()
      break
    case "basket":
      line([3, 10], [21, 10], [18, 20], [6, 20], [3, 10])
      g.beginPath()
      g.arc(12, 10, 6.5, Math.PI, 0)
      g.stroke()
      break
    case "check":
      line([5, 13], [10, 18], [19, 6])
      break
    case "clock":
      g.beginPath()
      g.arc(12, 12, 8.5, 0, TAU)
      g.stroke()
      line([12, 7], [12, 12], [15.5, 14])
      break
    case "firefly":
      dot(g, 12, 15, 5, color)
      for (const k of [-1, 1]) oval(g, 12 + k * 5, 8, 4.6, 2.3, color, k * -0.7)
      break
    case "game":
      line([9, 4], [9, 20])
      line([15, 4], [15, 20])
      line([4, 9], [20, 9])
      line([4, 15], [20, 15])
      break
    case "cup":
      star(g, 12, 12.5, 10.5, color)
      break
    case "row":
      for (const x of [4.5, 12, 19.5]) star(g, x, 12, 4.4, color)
      break
  }
}
