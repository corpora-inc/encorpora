// The table: a clearing on the woodland floor, painted once per size. Six of
// them, each by day and at dusk. The middle stays calm so cards read; the life
// is at the edges, and in the motes that drift over it.

import { Rng } from "../core/rng.ts"
import { drawSuit, type G } from "./suits.ts"

type Tone = { readonly top: string; readonly low: string; readonly dab: string; readonly dab2: string; readonly leaf: readonly string[]; readonly fern: string; readonly fern2: string; readonly ground: string; readonly ground2: string; readonly mote: string }
export type Table = { readonly day: Tone; readonly dusk: Tone; readonly extra: "none" | "leaves" | "pond" | "heather" | "snow" | "flowers" }

export const TABLES: Readonly<Record<string, Table>> = {
  moss: {
    extra: "none",
    day: { top: "#a9c98a", low: "#7fae74", dab: "#bcd89a", dab2: "#6d9d66", leaf: ["#d99a3e", "#c8662f", "#e3bd57"], fern: "#4c8a55", fern2: "#3a7348", ground: "#5b8c4d", ground2: "#46743f", mote: "255, 250, 210" },
    dusk: { top: "#355b53", low: "#264342", dab: "#426f60", dab2: "#10292a", leaf: ["#8c5a30", "#7a3d2a", "#93773a"], fern: "#2f6f5b", fern2: "#245349", ground: "#2e5a4c", ground2: "#21413b", mote: "255, 226, 130" },
  },
  autumn: {
    extra: "leaves",
    day: { top: "#ecc98a", low: "#d79f5e", dab: "#f5dba4", dab2: "#c98a4b", leaf: ["#c9402a", "#e58a2c", "#f0c03f", "#8f4a22"], fern: "#a8702e", fern2: "#8c5722", ground: "#b5763a", ground2: "#955b2a", mote: "255, 244, 214" },
    dusk: { top: "#6b4743", low: "#48333d", dab: "#81564d", dab2: "#2a1922", leaf: ["#8f2f28", "#a85a26", "#b0862f", "#5c2c22"], fern: "#80503d", fern2: "#603c36", ground: "#6f473c", ground2: "#4e3432", mote: "255, 200, 120" },
  },
  pond: {
    extra: "pond",
    day: { top: "#8fd0c9", low: "#5daeb6", dab: "#aee3da", dab2: "#4a9aa6", leaf: ["#7fb354", "#5f9a48"], fern: "#3f8f6c", fern2: "#2f775b", ground: "#6fa35a", ground2: "#548645", mote: "255, 255, 240" },
    dusk: { top: "#2a5a6f", low: "#1f3f56", dab: "#336f81", dab2: "#0a2337", leaf: ["#2f6a4c", "#24583f"], fern: "#2a6f69", fern2: "#215453", ground: "#326353", ground2: "#24473f", mote: "190, 240, 255" },
  },
  heather: {
    extra: "heather",
    day: { top: "#dcc4e6", low: "#b99ad0", dab: "#ead8f0", dab2: "#a583c0", leaf: ["#8d4f9e", "#c06fb4"], fern: "#8a5aa3", fern2: "#6f4588", ground: "#8f9a5c", ground2: "#727d45", mote: "255, 246, 255" },
    dusk: { top: "#534271", low: "#393054", dab: "#665187", dab2: "#1f1735", leaf: ["#6b3b82", "#8f4a86"], fern: "#634889", fern2: "#4c396a", ground: "#4e515e", ground2: "#383b49", mote: "236, 200, 255" },
  },
  snow: {
    extra: "snow",
    day: { top: "#e4eff7", low: "#bcd3e4", dab: "#f7fbff", dab2: "#a7c3d8", leaf: ["#8fb2c9", "#d0463b"], fern: "#7fa9b8", fern2: "#6893a5", ground: "#f2f8fd", ground2: "#d3e3ee", mote: "255, 255, 255" },
    dusk: { top: "#466490", low: "#30446a", dab: "#5879a5", dab2: "#182947", leaf: ["#5d7ea8", "#a53a3a"], fern: "#476c92", fern2: "#3a597b", ground: "#a6c0e0", ground2: "#7491b9", mote: "255, 255, 255" },
  },
  meadow: {
    extra: "flowers",
    day: { top: "#cfe08a", low: "#9cc567", dab: "#e2eda6", dab2: "#87b356", leaf: ["#f4f0de", "#f0b7cf", "#f5d44e"], fern: "#6aa24a", fern2: "#548a3c", ground: "#7bb050", ground2: "#60943f", mote: "255, 255, 220" },
    dusk: { top: "#465483", low: "#2f3b62", dab: "#57669b", dab2: "#172142", leaf: ["#aab4e0", "#b98cc4", "#c9b86a"], fern: "#426f78", fern2: "#355862", ground: "#3f6a64", ground2: "#2e4e4f", mote: "220, 230, 255" },
  },
}

const table = (id: string): Table => TABLES[id] ?? (TABLES["moss"] as Table)
export const tone = (id: string, dark: boolean): Tone => (dark ? table(id).dusk : table(id).day)

export function frond(g: G, x: number, y: number, length: number, turn: number, bend: number, color: string): void {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.fillStyle = color
  g.strokeStyle = color
  g.lineWidth = Math.max(1, length * 0.018)
  g.lineCap = "round"
  const at = (t: number) => ({ x: bend * length * t * t, y: -length * t })
  g.beginPath()
  for (let i = 0; i <= 12; i++) {
    const p = at(i / 12)
    g.lineTo(p.x, p.y)
  }
  g.stroke()
  const n = 13
  g.beginPath()
  for (let i = 1; i < n; i++) {
    const t = i / n
    const p = at(t)
    const size = length * 0.26 * Math.sin(Math.PI * (0.18 + t * 0.8)) ** 0.8
    const lean = Math.atan2(2 * bend * t, 1)
    for (const d of [-1, 1]) {
      const a = lean + d * 1.12
      const tx = p.x + Math.sin(a) * size
      const ty = p.y - Math.cos(a) * size
      const nx = Math.cos(a) * size * 0.17
      const ny = Math.sin(a) * size * 0.17
      g.moveTo(p.x, p.y)
      g.quadraticCurveTo((p.x + tx) / 2 + nx, (p.y + ty) / 2 + ny, tx, ty)
      g.quadraticCurveTo((p.x + tx) / 2 - nx, (p.y + ty) / 2 - ny, p.x, p.y)
    }
  }
  g.fill()
  g.restore()
}

/** A small fallen leaf. */
export function fallen(g: G, x: number, y: number, size: number, turn: number, color: string): void {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, -size)
  g.quadraticCurveTo(size * 0.75, -size * 0.2, 0, size)
  g.quadraticCurveTo(-size * 0.75, -size * 0.2, 0, -size)
  g.fill()
  g.strokeStyle = "rgba(0,0,0,0.18)"
  g.lineWidth = Math.max(0.7, size * 0.08)
  g.beginPath()
  g.moveTo(0, -size * 0.8)
  g.lineTo(0, size * 1.35)
  g.stroke()
  g.restore()
}

/** A toadstool of the table's own colour; at dusk it gives a little light. */
function toadstool(g: G, x: number, y: number, size: number, id: string, dark: boolean): void {
  const caps: Readonly<Record<string, string>> = { moss: "#d0503a", autumn: "#e0913a", pond: "#4fa9b8", heather: "#a86cc0", snow: "#8fb4d8", meadow: "#ee8fb0" }
  const cap = caps[id] ?? "#d0503a"
  if (dark) {
    const light = g.createRadialGradient(x, y - size * 0.7, 1, x, y - size * 0.7, size * 2.4)
    light.addColorStop(0, "rgba(255, 226, 150, 0.3)")
    light.addColorStop(1, "rgba(255, 226, 150, 0)")
    g.fillStyle = light
    g.fillRect(x - size * 2.4, y - size * 3.1, size * 4.8, size * 4.8)
  }
  g.fillStyle = dark ? "rgba(0,0,0,0.25)" : "rgba(40,50,20,0.2)"
  g.beginPath()
  g.ellipse(x, y, size * 0.5, size * 0.1, 0, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = dark ? 0.85 : 1
  g.fillStyle = "#f3e6cc"
  g.beginPath()
  g.moveTo(x - size * 0.13, y - size * 0.7)
  g.quadraticCurveTo(x - size * 0.1, y - size * 0.3, x - size * 0.2, y)
  g.quadraticCurveTo(x, y + size * 0.07, x + size * 0.2, y)
  g.quadraticCurveTo(x + size * 0.1, y - size * 0.3, x + size * 0.13, y - size * 0.7)
  g.fill()
  g.fillStyle = cap
  g.beginPath()
  g.moveTo(x - size * 0.56, y - size * 0.6)
  g.bezierCurveTo(x - size * 0.5, y - size * 1.25, x + size * 0.5, y - size * 1.25, x + size * 0.56, y - size * 0.6)
  g.quadraticCurveTo(x, y - size * 0.44, x - size * 0.56, y - size * 0.6)
  g.fill()
  g.fillStyle = "rgba(255, 250, 236, 0.9)"
  for (const [a, b, r] of [[-0.26, -0.78, 0.09], [0.04, -0.95, 0.1], [0.3, -0.74, 0.08]] as const) {
    g.beginPath()
    g.arc(x + a * size, y + b * size, r * size, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

export function paintTable(g: G, W: number, H: number, id: string, dark: boolean, ground: { x: number; y: number; w: number; h: number; wide: boolean }): void {
  const t = table(id)
  const c = dark ? t.dusk : t.day
  const rng = new Rng(4177)
  const wash = g.createLinearGradient(0, 0, W * 0.25, H)
  wash.addColorStop(0, c.top)
  wash.addColorStop(1, c.low)
  g.fillStyle = wash
  g.fillRect(0, 0, W, H)

  // Soft dabs of moss, larger toward the edges.
  const unit = Math.sqrt(W * H)
  for (let i = 0; i < 90; i++) {
    const x = rng.next() * W
    const y = rng.next() * H
    const edge = Math.min(1, Math.hypot(x / W - 0.5, y / H - 0.5) * 1.7)
    const r = unit * (0.02 + rng.next() * 0.05)
    g.globalAlpha = 0.07 + edge * 0.12
    g.fillStyle = i % 2 ? c.dab : c.dab2
    g.beginPath()
    g.ellipse(x, y, r * 1.6, r, rng.next() * 3, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1

  if (t.extra === "pond") {
    g.strokeStyle = dark ? "rgba(150, 220, 235, 0.13)" : "rgba(255, 255, 255, 0.4)"
    g.lineWidth = 1.5
    for (let i = 0; i < 9; i++) {
      const x = rng.next() * W
      const y = rng.next() * H
      for (let r = 1; r <= 3; r++) {
        g.beginPath()
        g.ellipse(x, y, r * unit * 0.035, r * unit * 0.014, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
  }

  // Light through the trees.
  g.save()
  g.globalCompositeOperation = dark ? "screen" : "soft-light"
  for (let i = 0; i < 4; i++) {
    const x = W * (0.05 + i * 0.3) + rng.next() * W * 0.1
    const w = W * (0.06 + rng.next() * 0.09)
    const beam = g.createLinearGradient(x, 0, x + H * 0.3, H)
    beam.addColorStop(0, dark ? "rgba(120, 170, 190, 0.16)" : "rgba(255, 255, 230, 0.75)")
    beam.addColorStop(1, "rgba(255, 255, 255, 0)")
    g.fillStyle = beam
    g.beginPath()
    g.moveTo(x, -10)
    g.lineTo(x + w, -10)
    g.lineTo(x + w * 2.4 + H * 0.3, H)
    g.lineTo(x + H * 0.3, H)
    g.fill()
  }
  g.restore()

  // Ferns reach in from the corners.
  const f = Math.min(W, H) * 0.42
  g.globalAlpha = dark ? 0.75 : 0.62
  const corners = [
    [0, H * 0.98, 0.5],
    [W, H * 0.98, -0.5],
    [0, H * 0.02, 2.4],
    [W, H * 0.02, -2.4],
  ] as const
  for (const [x, y, a] of corners) {
    for (let i = 0; i < 3; i++) frond(g, x, y, f * (0.62 + i * 0.2), a + (i - 1) * 0.5, (i - 1) * 0.35 + (a > 0 ? 0.2 : -0.2), i % 2 ? c.fern : c.fern2)
  }
  g.globalAlpha = 1

  // A tall frame has a lot of floor under the cards: things grow there, low and at the sides.
  if (H > W * 1.35) {
    const u = Math.min(W * 0.2, H * 0.09)
    g.globalAlpha = dark ? 0.8 : 0.7
    for (const [x, y, a] of [[-0.02, 0.66, 0.9], [1.02, 0.6, -0.9], [1.02, 0.8, -0.7], [-0.02, 0.84, 0.6]] as const) for (let i = 0; i < 3; i++) frond(g, W * x, H * y, u * (1.3 + i * 0.35), a + (i - 1) * 0.45, (i - 1) * 0.3, i % 2 ? c.fern : c.fern2)
    g.globalAlpha = 1
    for (const [x, y, k] of [[0.09, 0.715, 1], [0.17, 0.728, 0.62], [0.9, 0.655, 0.8], [0.83, 0.862, 1.05], [0.93, 0.872, 0.6], [0.36, 0.8, 0.5]] as const) toadstool(g, W * x, H * y, u * 0.62 * k, id, dark)
  }

  // Things that fell: near the edges, few over the middle.
  const many = t.extra === "leaves" ? 70 : t.extra === "flowers" ? 60 : t.extra === "heather" ? 80 : 26
  for (let i = 0; i < many; i++) {
    const side = rng.int(4)
    const along = rng.next()
    const deep = rng.next() ** 2 * 0.2
    const x = side === 0 ? deep * W : side === 1 ? W - deep * W : along * W
    const y = side === 2 ? deep * H * 0.6 : side === 3 ? H - deep * H : along * H
    const color = rng.pick(c.leaf)
    const size = unit * (0.008 + rng.next() * 0.009)
    if (t.extra === "flowers") {
      g.fillStyle = color
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        g.beginPath()
        g.arc(x + Math.cos(a) * size * 0.6, y + Math.sin(a) * size * 0.6, size * 0.42, 0, Math.PI * 2)
        g.fill()
      }
      g.fillStyle = dark ? "#c99a3a" : "#e8a21c"
      g.beginPath()
      g.arc(x, y, size * 0.36, 0, Math.PI * 2)
      g.fill()
    } else if (t.extra === "heather") {
      g.fillStyle = color
      for (let k = 0; k < 7; k++) {
        g.beginPath()
        g.arc(x + ((k % 2) - 0.5) * size * 0.5, y - k * size * 0.42, size * 0.3 * (1 - k * 0.08), 0, Math.PI * 2)
        g.fill()
      }
    } else if (t.extra === "snow") {
      g.globalAlpha = dark ? 0.35 : 0.9
      g.fillStyle = "#fff"
      g.beginPath()
      g.ellipse(x, y, size * 1.8, size * 0.9, 0, 0, Math.PI * 2)
      g.fill()
      g.globalAlpha = 1
    } else fallen(g, x, y, size, rng.next() * 6, color)
  }
  if (t.extra === "pond") {
    for (const [x, y, r] of [[W * 0.03, H * 0.42, 0.05], [W * 0.98, H * 0.55, 0.06], [W * 0.95, H * 0.3, 0.035]] as const) {
      g.fillStyle = c.leaf[0] as string
      g.beginPath()
      g.moveTo(x, y)
      g.ellipse(x, y, unit * r, unit * r * 0.6, 0, 0.35, Math.PI * 2 - 0.1)
      g.fill()
    }
  }

  // Darker toward the rim, so the middle holds the eye.
  const rim = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.hypot(W, H) * 0.6)
  rim.addColorStop(0, "rgba(0,0,0,0)")
  rim.addColorStop(1, dark ? "rgba(3, 10, 14, 0.5)" : "rgba(50, 60, 20, 0.22)")
  g.fillStyle = rim
  g.fillRect(0, 0, W, H)

  // The ground Burr stands on.
  const { x, y, w, h } = ground
  const soil = g.createLinearGradient(0, y, 0, y + h)
  soil.addColorStop(0, c.ground)
  soil.addColorStop(1, c.ground2)
  g.fillStyle = soil
  g.beginPath()
  if (ground.wide) {
    g.moveTo(0, H)
    g.lineTo(0, y + h * 0.1)
    g.bezierCurveTo(W * 0.2, y - h * 0.06, W * 0.34, y + h * 0.3, W * 0.5, y + h * 0.16)
    g.bezierCurveTo(W * 0.68, y, W * 0.82, y + h * 0.26, W, y + h * 0.04)
    g.lineTo(W, H)
  } else {
    g.moveTo(x - w * 0.3, H)
    g.bezierCurveTo(x, y + h * 0.1, x + w, y + h * 0.1, x + w * 1.3, H)
  }
  g.fill()
  // Blades along its edge.
  g.strokeStyle = c.ground
  g.lineWidth = 2
  g.lineCap = "round"
  g.beginPath()
  const from = ground.wide ? 0 : x - w * 0.02
  const to = ground.wide ? W : x + w * 1.02
  for (let bx = from; bx < to; bx += 9) {
    const q = (bx - from) / Math.max(1, to - from)
    const by = ground.wide ? y + h * (0.16 + 0.05 * Math.sin(q * 9)) : H - (H - (y + h * 0.34)) * Math.sin(Math.PI * Math.min(1, Math.max(0, q))) ** 0.7
    g.moveTo(bx, by + 6)
    g.lineTo(bx + (rng.next() - 0.5) * 7, by - 2 - rng.next() * 5)
  }
  g.stroke()
}

/** An empty place: pressed into the moss, with what belongs there. */
export function paintSlot(g: G, x: number, y: number, w: number, h: number, r: number, kind: "column" | "home" | "stock" | "cell", suit: number, dark: boolean): void {
  g.save()
  g.fillStyle = dark ? "rgba(2, 14, 14, 0.34)" : "rgba(48, 66, 22, 0.2)"
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
  g.strokeStyle = dark ? "rgba(190, 230, 205, 0.26)" : "rgba(255, 255, 240, 0.65)"
  g.lineWidth = 1.5
  g.beginPath()
  g.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, r)
  g.stroke()
  const ink = dark ? "rgba(205, 238, 216, 0.42)" : "rgba(40, 60, 24, 0.42)"
  if (kind === "home" && suit >= 0) drawSuit(g, suit, x + w / 2, y + h / 2, w * 0.56, ink)
  else if (kind === "home") {
    // The spider kind: a web waits for a whole run.
    g.strokeStyle = ink
    g.lineWidth = Math.max(1, w * 0.02)
    g.beginPath()
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3
      g.moveTo(x + w / 2, y + h / 2)
      g.lineTo(x + w / 2 + Math.cos(a) * w * 0.36, y + h / 2 + Math.sin(a) * w * 0.36)
    }
    for (const q of [0.14, 0.25]) {
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3
        if (i === 0) g.moveTo(x + w / 2 + Math.cos(a) * w * q, y + h / 2 + Math.sin(a) * w * q)
        else g.lineTo(x + w / 2 + Math.cos(a) * w * q, y + h / 2 + Math.sin(a) * w * q)
      }
    }
    g.stroke()
  } else if (kind === "stock") {
    // Turn it over: an arrow going round.
    g.strokeStyle = ink
    g.fillStyle = ink
    g.lineWidth = w * 0.075
    g.lineCap = "round"
    const cx = x + w / 2
    const cy = y + h / 2
    const q = w * 0.2
    g.beginPath()
    g.arc(cx, cy, q, -Math.PI * 0.35, Math.PI * 1.25)
    g.stroke()
    const a = -Math.PI * 0.35
    g.beginPath()
    g.moveTo(cx + Math.cos(a) * q - w * 0.13, cy + Math.sin(a) * q - w * 0.05)
    g.lineTo(cx + Math.cos(a) * q + w * 0.09, cy + Math.sin(a) * q - w * 0.12)
    g.lineTo(cx + Math.cos(a) * q + w * 0.06, cy + Math.sin(a) * q + w * 0.12)
    g.fill()
  } else if (kind === "cell") {
    // A burrow in the bank.
    g.fillStyle = dark ? "rgba(0, 6, 8, 0.6)" : "rgba(50, 40, 18, 0.45)"
    g.beginPath()
    g.moveTo(x + w * 0.18, y + h * 0.7)
    g.bezierCurveTo(x + w * 0.16, y + h * 0.3, x + w * 0.84, y + h * 0.3, x + w * 0.82, y + h * 0.7)
    g.closePath()
    g.fill()
    g.strokeStyle = ink
    g.lineWidth = Math.max(1.2, w * 0.03)
    g.stroke()
  }
  g.restore()
}
