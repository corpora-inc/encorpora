// What is drawn: a pond at eye height, wet and round. Blossoms are all points,
// snails are all curves, so they are told apart with no color. Everything is
// drawn round 0, 0.

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2

export type PondLook = { readonly deep: string; readonly water: string; readonly pad: string; readonly rim: string; readonly skin: string; readonly belly: string; readonly wart: string }
export const LOOKS: readonly PondLook[] = [
  { deep: "#0f5a5e", water: "#2b8f86", pad: "#8fce5a", rim: "#4d8f35", skin: "#b98a4a", belly: "#f1ddb0", wart: "#8a5f2c" },
  { deep: "#1c4f7c", water: "#4a93b5", pad: "#a5d46a", rim: "#5a953c", skin: "#7fa04c", belly: "#e9efb9", wart: "#55722c" },
  { deep: "#5b4a1f", water: "#a08a3c", pad: "#7fbf63", rim: "#3f7d3a", skin: "#a5634a", belly: "#f3cdb0", wart: "#77402c" },
  { deep: "#27345e", water: "#5069a0", pad: "#7cc7a0", rim: "#38806a", skin: "#6d7fae", belly: "#d9dff3", wart: "#48578a" },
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
    g.strokeStyle = "#7d9a4a"
    g.lineWidth = r * 0.09
    g.stroke()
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

// ─── The toad ────────────────────────────────────────────────────────────────

export type HatId = "none" | "leaf" | "acorn" | "bow" | "shell" | "party" | "daisies" | "crown"
export type Mood = "calm" | "think" | "want" | "glad" | "gasp" | "proud"
export type Face = { readonly gazeX: number; readonly gazeY: number; /** 1 open, 0 shut. */ readonly lids: number; readonly mood: Mood; readonly breath: number; readonly tongue: boolean }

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
/** Where the tongue comes from, as shares of `r` from the toad's seat. */
export const MOUTH = { x: 0, y: -0.62 } as const

/** A toad sitting with its seat at 0, 0, about 2r wide and 1.5r tall. */
export function drawToad(g: G, r: number, look: PondLook, face: Face, hat: HatId): void {
  const { mood, breath } = face
  g.lineJoin = g.lineCap = "round"
  const edge = () => {
    g.strokeStyle = INK
    g.lineWidth = Math.max(1.2, r * 0.045)
    g.stroke()
  }
  oval(g, 0, r * 0.05, r * 1.02, r * 0.16, "rgba(0, 20, 20, 0.3)")
  for (const s of [-1, 1]) {
    oval(g, s * r * 0.72, -r * 0.2, r * 0.34, r * 0.25, look.skin, s * 0.5)
    edge()
  }
  // The body, wider as it breathes in.
  const w = r * (0.82 + breath * 0.03)
  g.beginPath()
  g.moveTo(-w, -r * 0.12)
  g.bezierCurveTo(-w * 1.08, -r * 0.8, -w * 0.62, -r * 1.12, 0, -r * 1.1)
  g.bezierCurveTo(w * 0.62, -r * 1.12, w * 1.08, -r * 0.8, w, -r * 0.12)
  g.bezierCurveTo(w * 0.7, r * 0.1, -w * 0.7, r * 0.1, -w, -r * 0.12)
  g.fillStyle = look.skin
  g.fill()
  edge()
  // The throat fills as it thinks.
  const puff = mood === "think" ? 0.1 + breath * 0.12 : breath * 0.04
  oval(g, 0, -r * 0.27, r * (0.52 + puff), r * (0.26 + puff), look.belly)
  for (const [x, y, s] of [[-0.6, -0.62, 0.07], [-0.46, -0.82, 0.05], [0.58, -0.68, 0.06], [0.66, -0.45, 0.05], [-0.7, -0.42, 0.045]] as const) dot(g, x * r, y * r, s * r, look.wart)
  for (const s of [-1, 1]) {
    oval(g, s * r * 0.4, r * 0.0, r * 0.2, r * 0.09, look.skin)
    edge()
  }
  // Eyes: the pupils lie flat, as a toad's do, and go where it looks.
  const lids = mood === "glad" ? Math.min(face.lids, 0.0) : face.lids * (mood === "gasp" ? 1.12 : 1)
  for (const s of [-1, 1]) {
    const [x, y] = [s * r * 0.42, -r * 1.08]
    dot(g, x, y, r * 0.27, look.skin)
    edge()
    if (lids < 0.15) {
      g.beginPath()
      if (mood === "glad") g.arc(x, y + r * 0.07, r * 0.15, Math.PI * 1.1, Math.PI * 1.9)
      else g.arc(x, y - r * 0.05, r * 0.15, Math.PI * 0.1, Math.PI * 0.9)
      edge()
      continue
    }
    oval(g, x, y, r * 0.19, r * 0.19 * Math.min(1.1, lids), "#ffe9a3")
    oval(g, x + face.gazeX * r * 0.1, y + face.gazeY * r * 0.095, r * (mood === "gasp" ? 0.07 : 0.11), r * 0.07 * lids, INK)
    dot(g, x + face.gazeX * r * 0.1 - r * 0.03, y + face.gazeY * r * 0.095 - r * 0.03, r * 0.02, "#ffffff")
  }
  // The mouth.
  const my = r * MOUTH.y
  g.beginPath()
  if (face.tongue || mood === "gasp") {
    oval(g, 0, my, r * 0.16, r * (mood === "gasp" ? 0.13 : 0.09), "#7a1f2b")
    edge()
  } else {
    const wide = mood === "think" ? 0.22 : 0.46
    const deep = mood === "glad" || mood === "proud" ? 0.24 : mood === "think" ? -0.03 : 0.1
    g.moveTo(-r * wide, my - r * 0.03)
    g.quadraticCurveTo(mood === "think" ? r * 0.1 : 0, my + r * deep, r * wide, my - r * 0.03)
    edge()
    if (mood === "want") {
      // It licks its lips: it could win next.
      oval(g, r * 0.3, my + r * 0.06, r * 0.1, r * 0.07, "#f07a8c", 0.4)
      edge()
    }
  }
  if (hat !== "none") {
    g.save()
    g.translate(0, -r * 1.14)
    drawHat(g, hat, r * 0.37)
    g.restore()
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

/** A lantern of rushes, with `lit` of five fireflies in it, and silver moths between them. */
export function drawLantern(g: G, w: number, h: number, lit: number, moths: number, glow: string, dull: string, ink: string): void {
  g.lineWidth = 2.4
  g.strokeStyle = ink
  g.lineCap = "round"
  g.beginPath()
  g.roundRect(1.5, 1.5, w - 3, h - 3, h * 0.4)
  g.stroke()
  for (let i = 0; i < 5; i++) {
    const x = (w * (i + 0.75)) / 5.5
    const r = Math.min(h * 0.24, w * 0.075)
    if (i < lit) dot(g, x, h / 2, r * 1.5, "rgba(255, 214, 74, 0.35)")
    dot(g, x, h / 2, r, i < lit ? glow : dull)
    // Lit is a shape too: wings.
    if (i < lit) for (const s of [-1, 1]) oval(g, x + s * r * 0.9, h / 2 - r * 0.9, r * 0.6, r * 0.32, ink, s * -0.6)
  }
  for (let i = 0; i < moths; i++) {
    g.save()
    g.translate((w * (i + 1.75)) / 5.5 - w / 11, h * 0.5)
    drawMoth(g, h * 0.36)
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
