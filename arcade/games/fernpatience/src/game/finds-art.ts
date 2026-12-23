// The leaf book's pictures: 48 finds from a handful of painters, each with its
// own outline. Drawn in a box 100 across, middle at 0, 0. A gold one is the
// same find in gold leaf.

import type { Art } from "../core/finds.ts"
import { drawSuit, type G } from "./suits.ts"

const GOLD = { tone: "#e9b93a", vein: "#8a5c08" }

type Ink = { readonly tone: string; readonly vein: string }

const dot = (g: G, x: number, y: number, r: number, ry = r, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, r, ry, turn, 0, Math.PI * 2)
  g.fill()
}

function line(g: G, width: number, ...points: readonly (readonly [number, number])[]): void {
  g.lineWidth = width
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.stroke()
}

/** A blade from (0,0) up to (0,-len), `wide` across at `belly` of the way. */
function blade(g: G, len: number, wide: number, belly = 0.45): void {
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(wide * 0.9, -len * belly * 0.6, wide * 0.7, -len * (belly + 0.3), 0, -len)
  g.bezierCurveTo(-wide * 0.7, -len * (belly + 0.3), -wide * 0.9, -len * belly * 0.6, 0, 0)
  g.fill()
}

function leaf(g: G, shape: string, c: Ink): void {
  g.fillStyle = c.tone
  g.strokeStyle = c.vein
  const veins = (n: number, reach: number) => {
    line(g, 2.4, [0, 46], [0, -36])
    for (let i = 0; i < n; i++) {
      const y = 22 - (i * 48) / n
      const x = reach * Math.sin(Math.PI * (0.25 + (i / n) * 0.65))
      line(g, 1.4, [0, y], [x, y - 11])
      line(g, 1.4, [0, y], [-x, y - 11])
    }
  }
  if (shape === "oak") {
    g.beginPath()
    g.moveTo(0, 34)
    const lobes = [[14, 24, 24, 14], [30, 8, 14, 2], [36, -10, 17, -12], [32, -28, 12, -28], [16, -46, 0, -44]] as const
    for (const [cx, cy, x, y] of lobes) g.quadraticCurveTo(cx + 6, cy, x, y)
    for (const [cx, cy, x, y] of [...lobes].reverse().map((l, i, all) => [l[0], l[1], all[i + 1]?.[2] ?? 0, all[i + 1]?.[3] ?? 34] as const)) g.quadraticCurveTo(-cx - 6, cy, -x, y)
    g.fill()
    veins(4, 20)
  } else if (shape === "maple") {
    drawSuit(g, 2, 0, 0, 88, c.tone)
    for (const [x, y] of [[0, -34], [30, -8], [-30, -8], [22, 12], [-22, 12]] as const) line(g, 2, [0, 26], [x, y])
  } else if (shape === "birch") {
    g.beginPath()
    g.moveTo(0, 32)
    const n = 9
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const x = 34 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.8 * (1 - t * 0.2)
      const y = 28 - t * 74
      g.lineTo(x, y)
      g.lineTo(x * 0.9, y - 5)
    }
    for (let i = n; i >= 0; i--) {
      const t = i / n
      const x = 34 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.8 * (1 - t * 0.2)
      const y = 28 - t * 74
      g.lineTo(-x * 0.9, y - 5)
      g.lineTo(-x, y)
    }
    g.fill()
    veins(5, 22)
  } else if (shape === "beech") {
    g.save()
    g.translate(0, 34)
    blade(g, 80, 48, 0.5)
    g.restore()
    veins(6, 24)
  } else if (shape === "ginkgo") {
    g.beginPath()
    g.moveTo(0, 20)
    g.quadraticCurveTo(-30, 8, -46, -14)
    g.quadraticCurveTo(-40, -36, -22, -36)
    g.quadraticCurveTo(-8, -42, -2, -16)
    g.quadraticCurveTo(4, -42, 20, -37)
    g.quadraticCurveTo(40, -36, 46, -14)
    g.quadraticCurveTo(30, 8, 0, 20)
    g.fill()
    line(g, 3, [0, 18], [3, 34], [10, 46])
    for (let i = -4; i <= 4; i++) line(g, 1, [0, 18], [i * 9.5, -28 + Math.abs(i) * 4.6])
  } else if (shape === "holly") {
    g.beginPath()
    g.moveTo(0, 38)
    const pts = [[26, 26, 12, 14], [34, 4, 14, -4], [30, -20, 10, -22], [6, -34, 0, -48]] as const
    for (const [px, py, x, y] of pts) {
      g.quadraticCurveTo(px * 0.4, py + 4, px, py)
      g.quadraticCurveTo(px * 0.5, py - 4, x, y)
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const [px, py] = pts[i] as (typeof pts)[number]
      const next = pts[i - 1]
      g.quadraticCurveTo(-px * 0.5, py - 4, -px, py)
      g.quadraticCurveTo(-px * 0.4, py + 4, next ? -next[2] : 0, next ? next[3] : 38)
    }
    g.fill()
    veins(4, 14)
    g.fillStyle = c.tone === GOLD.tone ? c.vein : "#d3332b"
    dot(g, -10, 40, 7)
    dot(g, 9, 43, 7)
  } else if (shape === "willow") {
    for (const [x, a] of [[-16, -0.32], [14, 0.26]] as const) {
      g.save()
      g.translate(x * 0.3, 42)
      g.rotate(a)
      blade(g, 88, 17, 0.4)
      line(g, 1.8, [0, 4], [0, -80])
      g.restore()
    }
  } else {
    // Rowan: leaflets in pairs.
    line(g, 2.4, [0, 46], [0, -30])
    for (let i = 0; i < 6; i++) {
      const y = 30 - i * 11.4
      for (const d of [-1, 1]) {
        g.save()
        g.translate(0, y)
        g.rotate(d * 1.12)
        blade(g, 33 - i * 1.6, 11)
        g.restore()
      }
    }
    g.save()
    g.translate(0, -26)
    blade(g, 24, 11)
    g.restore()
  }
}

function fronds(g: G, shape: string, c: Ink): void {
  g.fillStyle = c.tone
  g.strokeStyle = c.vein
  const spray = (len: number, wide: number, n: number, round = false) => {
    line(g, 2, [0, 0], [0, -len])
    for (let i = 1; i < n; i++) {
      const t = i / n
      const size = wide * Math.sin(Math.PI * (0.22 + t * 0.76)) ** 0.8
      for (const d of [-1, 1]) {
        g.save()
        g.translate(0, -len * t)
        g.rotate(d * (1.25 - t * 0.35))
        if (round) dot(g, 0, -size * 0.55, size * 0.34, size * 0.55)
        // Air between the leaflets: that is what makes it a fern.
        else blade(g, size, Math.min(size * 0.42, (len / n) * 0.92))
        g.restore()
      }
    }
  }
  if (shape === "male") {
    g.translate(0, 46)
    spray(94, 42, 11)
  } else if (shape === "hart") {
    g.save()
    g.translate(-3, 46)
    g.rotate(0.06)
    blade(g, 94, 27, 0.4)
    line(g, 2.6, [0, 2], [0, -84])
    for (let i = 0; i < 9; i++) for (const d of [-1, 1]) line(g, 1.4, [d * 3, -16 - i * 7], [d * 10, -20 - i * 7])
    g.restore()
  } else if (shape === "maiden") {
    line(g, 2, [0, 48], [-2, 10], [-26, -30])
    line(g, 2, [-1, 16], [22, -34])
    line(g, 1.6, [-1, 10], [0, -40])
    for (const [ex, ey] of [[-26, -30], [22, -34], [0, -42]] as const)
      for (let i = 0; i < 5; i++) {
        const t = 0.35 + i * 0.16
        const x = ex * t
        const y = 12 + (ey - 12) * t
        for (const d of [-1, 1]) {
          g.save()
          g.translate(x + d * 7, y + 2)
          g.rotate(d * 0.7)
          g.beginPath()
          g.moveTo(0, 6)
          g.lineTo(-8, -3)
          g.quadraticCurveTo(0, -10, 8, -3)
          g.fill()
          g.restore()
        }
      }
  } else if (shape === "spleen") {
    for (const [x, a] of [[-6, -0.45], [0, 0], [6, 0.45]] as const) {
      g.save()
      g.translate(x, 44)
      g.rotate(a)
      spray(76 - Math.abs(a) * 26, 15, 12, true)
      g.restore()
    }
  } else if (shape === "oakfern") {
    line(g, 2.4, [0, 48], [0, 12])
    for (const [a, len] of [[0, 58], [-1.15, 48], [1.15, 48]] as const) {
      g.save()
      g.translate(0, 14)
      g.rotate(a)
      spray(len, 25, 8)
      g.restore()
    }
  } else if (shape === "horsetail") {
    line(g, 5, [0, 48], [0, -40])
    g.strokeStyle = c.tone
    for (let i = 0; i < 6; i++) {
      const y = 28 - i * 13
      for (let k = -4; k <= 4; k++) {
        if (k === 0) continue
        g.lineWidth = 1.8
        g.beginPath()
        g.moveTo(0, y)
        g.quadraticCurveTo(k * (6 - i * 0.5), y - 2, k * (9 - i * 0.9), y - 15 + Math.abs(k))
        g.stroke()
      }
    }
    dot(g, 0, -42, 6, 9)
  } else if (shape === "moss") {
    dot(g, 0, 26, 44, 20)
    g.strokeStyle = c.tone
    for (let i = 0; i < 26; i++) {
      const x = -40 + i * 3.2
      const y = 26 - Math.sqrt(Math.max(0, 1 - (x / 44) ** 2)) * 20
      line(g, 3, [x, y + 6], [x + ((i * 7) % 5) - 2, y - 7])
    }
    g.strokeStyle = c.vein
    g.fillStyle = c.vein
    for (const [x, y] of [[-20, -12], [-4, -28], [12, -18], [26, -6]] as const) {
      line(g, 1.8, [x * 0.9, 12], [x, y])
      dot(g, x + 2, y - 3, 3.6, 6, 0.4)
    }
  } else {
    // The fiddlehead's coil.
    g.strokeStyle = c.tone
    g.lineCap = "round"
    g.beginPath()
    g.moveTo(8, 48)
    g.quadraticCurveTo(24, 10, 22, -12)
    g.lineWidth = 11
    g.stroke()
    g.beginPath()
    for (let i = 0; i <= 40; i++) {
      const a = 0.05 - (i / 40) * Math.PI * 3.6
      const r = 24 - (i / 40) * 19
      g.lineTo(-2 + Math.cos(a) * r, -14 + Math.sin(a) * r)
    }
    g.lineWidth = 9
    g.stroke()
    g.strokeStyle = c.vein
    g.lineWidth = 2
    g.stroke()
  }
}

function caps(g: G, shape: string, c: Ink): void {
  const stem = (w: number, top: number, bottom: number, color: string, bulge = 1.3) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(-w, top)
    g.quadraticCurveTo(-w * 0.9, (top + bottom) / 2, -w * bulge, bottom)
    g.quadraticCurveTo(0, bottom + 6, w * bulge, bottom)
    g.quadraticCurveTo(w * 0.9, (top + bottom) / 2, w, top)
    g.fill()
  }
  const dome = (w: number, y: number, h: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(-w, y)
    g.bezierCurveTo(-w, y - h * 1.2, w, y - h * 1.2, w, y)
    g.quadraticCurveTo(0, y + 10, -w, y)
    g.fill()
  }
  if (shape === "round") {
    stem(13, -6, 40, c.vein, 1.7)
    dome(42, 0, 46, c.tone)
    g.fillStyle = "rgba(255,255,255,0.22)"
    dot(g, -14, -20, 12, 6, -0.4)
  } else if (shape === "flat") {
    stem(5, -14, 46, c.vein, 1.4)
    dome(46, -12, 26, c.tone)
    g.fillStyle = c.vein
    dot(g, 0, -29, 8, 4)
    for (const [x, y] of [[-26, -19], [-13, -25], [15, -25], [28, -18], [-3, -17], [10, -15]] as const) dot(g, x, y, 4, 2.4)
    dot(g, 0, 6, 11, 4)
  } else if (shape === "cone") {
    stem(6, 0, 46, c.tone, 1.2)
    g.fillStyle = c.tone
    g.beginPath()
    g.moveTo(-22, 16)
    g.bezierCurveTo(-24, -30, -8, -46, 0, -46)
    g.bezierCurveTo(8, -46, 24, -30, 22, 16)
    g.fill()
    g.fillStyle = c.vein
    for (let i = 0; i < 6; i++) dot(g, -19 + i * 7.6, 16 + (i % 2) * 5, 4.4, 6)
    g.strokeStyle = c.vein
    g.globalAlpha = 0.35
    for (let i = -2; i <= 2; i++) line(g, 1.6, [i * 8, 12], [i * 4, -30])
    g.globalAlpha = 1
  } else if (shape === "horn") {
    g.fillStyle = c.tone
    g.beginPath()
    g.moveTo(-5, 46)
    g.quadraticCurveTo(-8, 6, -40, -26)
    g.quadraticCurveTo(0, -42, 40, -26)
    g.quadraticCurveTo(10, 6, 6, 46)
    g.fill()
    g.fillStyle = c.vein
    dot(g, 0, -27, 38, 11)
    g.fillStyle = "rgba(0,0,0,0.35)"
    dot(g, 0, -24, 22, 6)
  } else if (shape === "shelf") {
    for (const [x, y, s] of [[6, 26, 0.8], [-8, 2, 1], [8, -20, 0.8]] as const) {
      for (const [k, color] of [[1, c.vein], [0.82, c.tone], [0.62, c.vein], [0.46, c.tone], [0.28, "#5d4636"]] as const) {
        g.fillStyle = color
        g.beginPath()
        g.moveTo(x - 40 * s * k, y - 8 * s)
        g.quadraticCurveTo(x - 34 * s * k, y + 18 * s * k, x, y + 20 * s * k)
        g.quadraticCurveTo(x + 34 * s * k, y + 18 * s * k, x + 40 * s * k, y - 8 * s)
        g.quadraticCurveTo(x, y - 18 * s, x - 40 * s * k, y - 8 * s)
        g.fill()
      }
    }
  } else if (shape === "puff") {
    g.fillStyle = c.tone
    dot(g, 0, 4, 38, 34)
    stem(18, 18, 42, c.tone, 0.8)
    g.fillStyle = c.vein
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4
      const r = 5.6 * Math.sqrt(i)
      dot(g, Math.cos(a) * r, Math.sin(a) * r - 2, 1.8)
    }
    g.globalAlpha = 0.5
    for (const [x, y, r] of [[-2, -38, 5], [8, -44, 4], [-11, -45, 3.4]] as const) dot(g, x, y, r)
    g.globalAlpha = 1
  } else if (shape === "honey") {
    for (const [x, y, s] of [[-22, 6, 0.7], [22, 2, 0.75], [0, -12, 0.95]] as const) {
      g.save()
      g.translate(x, y)
      g.scale(s, s)
      stem(7, 0, 50 - y * 0.5, "#e9cf9c", 1.2)
      dome(27, 0, 26, c.tone)
      g.fillStyle = c.vein
      dot(g, 0, -14, 9, 5)
      g.restore()
    }
  } else {
    for (const [x, y, s] of [[-14, 20, 0.8], [12, 0, 1]] as const) {
      g.save()
      g.translate(x, y)
      g.scale(s, s)
      stem(5, 8, 28, c.vein, 1.3)
      g.fillStyle = c.vein
      g.beginPath()
      g.moveTo(-34, -14)
      g.quadraticCurveTo(-26, 20, 0, 20)
      g.quadraticCurveTo(26, 20, 34, -14)
      g.fill()
      g.fillStyle = c.tone
      dot(g, 0, -14, 34, 13)
      g.fillStyle = "rgba(0,0,0,0.2)"
      dot(g, 0, -11, 23, 7)
      g.restore()
    }
  }
}

function seeds(g: G, shape: string, c: Ink): void {
  g.fillStyle = c.tone
  g.strokeStyle = c.vein
  if (shape === "acorn") {
    g.beginPath()
    g.moveTo(-23, -8)
    g.bezierCurveTo(-24, 22, -10, 36, 0, 44)
    g.bezierCurveTo(10, 36, 24, 22, 23, -8)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.3)"
    dot(g, -10, 10, 4, 14, 0.15)
    g.fillStyle = c.vein
    g.beginPath()
    g.ellipse(0, -8, 29, 20, 0, Math.PI, 0)
    g.fill()
    g.beginPath()
    g.roundRect(-30, -12, 60, 8, 4)
    g.fill()
    line(g, 5, [0, -26], [4, -42])
  } else if (shape === "cone") {
    for (let r = 0; r < 7; r++) {
      const n = r < 1 ? 1 : r < 6 ? 3 + (r % 2) : 2
      const half = 30 * Math.sin(Math.PI * (0.2 + r * 0.11))
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? 0 : -half + (2 * half * i) / (n - 1)
        const y = -36 + r * 11.6
        g.fillStyle = c.vein
        dot(g, x, y + 2, 11, 9.5)
        g.fillStyle = c.tone
        dot(g, x, y, 10, 8)
      }
    }
  } else if (shape === "key") {
    for (const d of [-1, 1]) {
      g.save()
      g.scale(d, 1)
      g.beginPath()
      g.moveTo(4, -24)
      g.bezierCurveTo(26, -30, 48, 2, 42, 34)
      g.bezierCurveTo(30, 34, 14, 8, 4, -10)
      g.fill()
      g.lineWidth = 1.2
      for (let i = 0; i < 5; i++) line(g, 1.2, [9 + i * 3, -17 + i * 2], [36 - i * 4, 26 - i * 5])
      g.fillStyle = c.vein
      dot(g, 8, -17, 9, 8)
      g.fillStyle = c.tone
      g.restore()
    }
    line(g, 3, [0, -20], [0, -44])
  } else if (shape === "conker") {
    g.fillStyle = "#7f9a4a"
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2
      g.beginPath()
      g.moveTo(Math.cos(a - 0.14) * 36, Math.sin(a - 0.14) * 36)
      g.lineTo(Math.cos(a) * 47, Math.sin(a) * 47)
      g.lineTo(Math.cos(a + 0.14) * 36, Math.sin(a + 0.14) * 36)
      g.fill()
    }
    dot(g, 0, 0, 38)
    g.fillStyle = "#f3ead2"
    dot(g, 0, 0, 32)
    g.fillStyle = c.tone
    dot(g, 0, 2, 26, 25)
    g.fillStyle = c.vein
    dot(g, 6, 13, 11, 8, -0.3)
    g.fillStyle = "rgba(255,255,255,0.45)"
    dot(g, -9, -9, 7, 4, -0.6)
  } else if (shape === "berries") {
    const spots = [[0, -8], [-18, -4], [17, -6], [-28, 10], [-9, 11], [10, 9], [28, 10], [-18, 26], [0, 27], [18, 25], [0, 42]] as const
    line(g, 3, [0, -46], [0, -20])
    for (const [x, y] of spots) line(g, 1.8, [0, -22], [x, y])
    for (const [x, y] of spots) {
      g.fillStyle = c.tone
      dot(g, x, y, 9.6)
      g.fillStyle = "rgba(255,255,255,0.45)"
      dot(g, x - 3, y - 3.4, 2.6)
    }
  } else if (shape === "hip") {
    line(g, 3, [0, -46], [0, -26])
    dot(g, 0, 2, 24, 31)
    g.fillStyle = "rgba(255,255,255,0.4)"
    dot(g, -9, -8, 4.6, 11, 0.2)
    g.fillStyle = c.vein
    for (let i = -2; i <= 2; i++) {
      g.save()
      g.translate(i * 3, 30)
      g.rotate(Math.PI - i * 0.42)
      blade(g, 19, 6)
      g.restore()
    }
  } else if (shape === "hazel") {
    g.fillStyle = c.vein
    for (let i = -3; i <= 3; i++) {
      g.save()
      g.translate(i * 8, 4)
      g.rotate(i * 0.32)
      blade(g, 44 - Math.abs(i) * 4, 13)
      g.restore()
    }
    g.fillStyle = c.tone
    g.beginPath()
    g.moveTo(0, 44)
    g.bezierCurveTo(-34, 30, -34, -14, 0, -14)
    g.bezierCurveTo(34, -14, 34, 30, 0, 44)
    g.fill()
    g.strokeStyle = "rgba(60,30,10,0.35)"
    for (let i = -2; i <= 2; i++) line(g, 1.6, [i * 9, -6 + Math.abs(i) * 4], [i * 6, 32 - Math.abs(i) * 3])
  } else {
    line(g, 4, [0, 48], [0, -4])
    g.strokeStyle = c.tone
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2
      const x = Math.cos(a) * 30
      const y = -12 + Math.sin(a) * 30
      line(g, 1.5, [0, -12], [x, y])
      for (const q of [-0.35, 0, 0.35]) line(g, 1.2, [x, y], [x + Math.cos(a + q) * 7, y + Math.sin(a + q) * 7])
    }
    g.fillStyle = c.vein
    dot(g, 0, -12, 7)
  }
}

function feather(g: G, shape: string, c: Ink): void {
  g.rotate(0.38)
  const vane = () => {
    g.beginPath()
    g.moveTo(0, 32)
    g.bezierCurveTo(22, 22, 24, -26, 2, -48)
    g.bezierCurveTo(-18, -30, -20, 16, 0, 32)
  }
  if (shape === "fluff") {
    g.strokeStyle = c.tone
    for (let i = 0; i < 26; i++) {
      const t = i / 26
      const w = 24 * Math.sin(Math.PI * (0.12 + t * 0.8))
      line(g, 3.4, [0, 32 - t * 74], [w, 24 - t * 78])
      line(g, 3.4, [0, 32 - t * 74], [-w, 24 - t * 78])
    }
  }
  g.fillStyle = c.tone
  vane()
  g.fill()
  g.save()
  vane()
  g.clip()
  g.fillStyle = c.vein
  g.strokeStyle = c.vein
  if (shape === "bar") for (let i = 0; i < 9; i++) line(g, 3.2, [0, 26 - i * 9], [26, 20 - i * 9])
  else if (shape === "spot") for (let i = 0; i < 6; i++) for (const d of [-1, 1]) dot(g, d * 11, 18 - i * 12, 5.6, 4)
  else if (shape === "eye") for (let i = 0; i < 7; i++) line(g, 3.6, [-24, 18 - i * 11], [0, 24 - i * 11], [24, 18 - i * 11])
  else if (shape === "tip") {
    g.fillRect(-30, -20, 60, 24)
    g.fillStyle = "#f6f0e2"
    dot(g, 2, -46, 12, 9)
  } else if (shape === "streak" || shape === "fluff") for (let i = 0; i < 5; i++) line(g, shape === "fluff" ? 3 : 5, [-24, 12 - i * 14], [24, 18 - i * 14])
  else if (shape === "wave")
    for (let i = 0; i < 6; i++) {
      g.lineWidth = 2.6
      g.beginPath()
      for (let x = -24; x <= 24; x += 4) g.lineTo(x, 18 - i * 12 + Math.sin(x / 4) * 2.6)
      g.stroke()
    }
  else {
    g.globalAlpha = 0.45
    g.fillRect(-30, 6, 60, 40)
    g.globalAlpha = 1
  }
  g.restore()
  g.strokeStyle = "rgba(255, 250, 235, 0.9)"
  line(g, 2.4, [0, 48], [0, 30], [1, -40])
}

function wings(g: G, shape: string, c: Ink): void {
  const each = (paint: () => void) => {
    for (const d of [-1, 1]) {
      g.save()
      g.scale(d, 1)
      paint()
      g.restore()
    }
  }
  const pair = (ux: number, uy: number, lx: number, ly: number) =>
    each(() => {
      g.fillStyle = c.tone
      g.beginPath()
      g.moveTo(2, -8)
      g.bezierCurveTo(ux * 0.4, uy * 1.4, ux * 1.15, uy * 1.2, ux, uy * 0.4)
      g.quadraticCurveTo(ux * 0.7, 6, 2, 4)
      g.fill()
      g.beginPath()
      g.moveTo(2, 0)
      g.bezierCurveTo(lx * 1.1, 0, lx * 1.2, ly * 0.8, lx * 0.6, ly)
      g.quadraticCurveTo(lx * 0.2, ly, 2, 10)
      g.fill()
    })
  if (shape === "dragon") {
    each(() => {
      g.globalAlpha = 0.75
      g.fillStyle = c.tone
      for (const a of [-0.16, 0.26]) {
        g.save()
        g.translate(2, -14)
        g.rotate(Math.PI / 2 + a)
        blade(g, 46, 11, 0.6)
        g.restore()
      }
      g.globalAlpha = 1
    })
    g.fillStyle = c.vein
    for (let i = 0; i < 8; i++) dot(g, 0, -10 + i * 7.4, 4.6 - i * 0.24, 5)
    dot(g, 0, -20, 8, 9)
    g.fillStyle = "#d3332b"
    dot(g, -5, -30, 5)
    dot(g, 5, -30, 5)
    return
  }
  if (shape === "plume") {
    g.strokeStyle = c.tone
    each(() => {
      for (let i = 0; i < 5; i++) {
        const a = -0.5 + i * 0.3
        const x = Math.cos(a) * 44
        const y = -4 + Math.sin(a) * 34
        line(g, 5, [2, -4], [x, y])
        for (let k = 2; k < 8; k++) line(g, 1.4, [(x * k) / 8, -4 + ((y + 4) * k) / 8 - 5], [(x * k) / 8 + 4, -4 + ((y + 4) * k) / 8 + 5])
      }
    })
  } else if (shape === "broad") {
    pair(42, -38, 32, 34)
    g.fillStyle = "#e08a2c"
    each(() => {
      dot(g, 22, -16, 4)
      dot(g, 18, 14, 4)
    })
  } else if (shape === "tail") {
    pair(45, -36, 32, 30)
    each(() => {
      g.fillStyle = c.tone
      g.beginPath()
      g.moveTo(16, 24)
      g.lineTo(22, 47)
      g.lineTo(26, 22)
      g.fill()
      g.strokeStyle = c.vein
      for (const [x, y] of [[20, -28], [30, -26], [38, -18]] as const) line(g, 3.4, [6, -6], [x, y])
      line(g, 5, [42, -26], [36, -4])
      line(g, 5, [31, 6], [24, 28])
      g.fillStyle = "#d3332b"
      dot(g, 13, 24, 4)
      g.fillStyle = "#5f86d0"
      dot(g, 24, 18, 3)
    })
  } else if (shape === "round") {
    pair(36, -34, 30, 34)
    g.strokeStyle = c.vein
    each(() => {
      g.lineWidth = 3.4
      g.beginPath()
      g.moveTo(20, -36)
      g.quadraticCurveTo(38, -30, 34, -12)
      g.stroke()
      for (let i = 0; i < 4; i++) {
        g.fillStyle = "#fff"
        dot(g, 28 - i * 5, 12 + i * 6, 2)
      }
    })
  } else if (shape === "comma") {
    each(() => {
      g.fillStyle = c.tone
      g.beginPath()
      for (const [x, y] of [[2, -8], [16, -36], [30, -40], [34, -30], [44, -26], [36, -14], [40, -4], [28, 0], [34, 12], [26, 18], [28, 30], [16, 27], [10, 36], [2, 10]] as const) g.lineTo(x, y)
      g.fill()
      g.fillStyle = c.vein
      for (const [x, y, r] of [[18, -24, 4], [27, -18, 4.4], [15, -10, 3.4], [18, 10, 4], [25, -30, 3]] as const) dot(g, x, y, r)
    })
  } else if (shape === "moon") {
    pair(45, -34, 28, 26)
    each(() => {
      g.fillStyle = c.tone
      g.beginPath()
      g.moveTo(8, 20)
      g.bezierCurveTo(10, 36, 24, 38, 18, 49)
      g.bezierCurveTo(32, 40, 26, 28, 26, 16)
      g.fill()
      g.fillStyle = c.vein
      dot(g, 24, -18, 5)
      g.fillStyle = "#fff8d8"
      dot(g, 24, -18, 2.6)
      g.fillStyle = c.vein
      dot(g, 18, 10, 3.6)
    })
    g.strokeStyle = c.vein
    each(() => line(g, 3, [2, -12], [24, -32], [43, -28]))
  } else {
    // The hawk moth: long, swept wings.
    each(() => {
      g.fillStyle = c.vein
      g.beginPath()
      g.moveTo(2, -18)
      g.quadraticCurveTo(26, -20, 48, 12)
      g.quadraticCurveTo(26, 12, 3, 8)
      g.fill()
      g.fillStyle = c.tone
      g.beginPath()
      g.moveTo(3, 2)
      g.quadraticCurveTo(22, 10, 26, 24)
      g.quadraticCurveTo(12, 24, 2, 16)
      g.fill()
      g.strokeStyle = c.tone
      line(g, 3, [8, -8], [36, 4])
    })
  }
  const body = shape === "hawk" ? 40 : 26
  g.fillStyle = c.vein
  g.beginPath()
  g.ellipse(0, -14 + body * 0.5, shape === "hawk" ? 6.4 : 4, body * 0.75, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = c.vein
  each(() => {
    line(g, 1.8, [1, -22], [9, -38])
    dot(g, 9, -38, 2.2)
  })
}

/** One find, `size` across, its middle at x, y. */
export function drawFind(g: G, art: Art, x: number, y: number, size: number, gold = false): void {
  const ink: Ink = gold ? GOLD : art
  g.save()
  g.translate(x, y)
  g.scale(size / 100, size / 100)
  if (art.kind === "leaf") leaf(g, art.shape, ink)
  else if (art.kind === "frond") fronds(g, art.shape, ink)
  else if (art.kind === "cap") caps(g, art.shape, ink)
  else if (art.kind === "seed") seeds(g, art.shape, ink)
  else if (art.kind === "feather") feather(g, art.shape, ink)
  else wings(g, art.shape, ink)
  g.restore()
}
