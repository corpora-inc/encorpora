// What makes each roof its own, laid over the tiles between the ridge and the
// eave: blossoms, scallops, stars, a gold dome, waves, icicles, dragon scales.
// The same marks are on its swatch in the shop.

import type { RoofCut } from "./theme.ts"

type G = CanvasRenderingContext2D

/** Laid on a roof from (x0, ridge) to (x1, eave), narrower at the ridge by `lean` each side. */
export function dressRoof(g: G, cut: RoofCut, x0: number, x1: number, ridge: number, eave: number, lean: number, edge: string, trim: string): void {
  const H = eave - ridge
  const at = (k: number): [number, number] => [x0 + lean * (1 - k), x1 - lean * (1 - k)]
  g.save()
  switch (cut) {
    case "plain":
      break
    case "blossom": {
      const n = Math.max(3, Math.round((x1 - x0) / (H * 0.9)))
      for (let i = 0; i < n; i++) {
        const k = i % 2 ? 0.3 : 0.7
        const [a, b] = at(k)
        const x = a + ((b - a) * (i + 0.5)) / n
        const y = ridge + H * k
        g.fillStyle = trim
        for (let p = 0; p < 5; p++) {
          const q = (p / 5) * Math.PI * 2
          g.beginPath()
          g.arc(x + Math.cos(q) * H * 0.09, y + Math.sin(q) * H * 0.09, H * 0.075, 0, Math.PI * 2)
          g.fill()
        }
        g.fillStyle = "#ffd23a"
        g.beginPath()
        g.arc(x, y, H * 0.05, 0, Math.PI * 2)
        g.fill()
      }
      break
    }
    case "scallop":
    case "scales": {
      const rows = cut === "scales" ? 4 : 3
      g.strokeStyle = cut === "scales" ? trim : edge
      g.globalAlpha = 0.75
      g.lineWidth = Math.max(1, H * 0.035)
      for (let row = 0; row < rows; row++) {
        const k = (row + 0.6) / rows
        const [a, b] = at(k)
        const n = Math.max(3, Math.round((b - a) / (H * 0.42)))
        const w = (b - a) / n
        g.beginPath()
        for (let i = 0; i < n; i++) {
          const x = a + w * i + (row % 2 ? w / 2 : 0)
          if (x + w > b + 1) continue
          const y = ridge + H * k
          if (cut === "scales") {
            g.moveTo(x, y - H * 0.06)
            g.lineTo(x + w / 2, y + H * 0.12)
            g.lineTo(x + w, y - H * 0.06)
          } else {
            g.moveTo(x, y)
            g.arc(x + w / 2, y, w / 2, Math.PI, 0, true)
          }
        }
        g.stroke()
      }
      break
    }
    case "stars": {
      g.fillStyle = trim
      const n = Math.max(5, Math.round((x1 - x0) / (H * 0.55)))
      for (let i = 0; i < n; i++) {
        const k = 0.25 + ((i * 37) % 60) / 100
        const [a, b] = at(k)
        const x = a + ((b - a) * (i + 0.5)) / n
        const y = ridge + H * k
        const r = H * (i % 3 === 0 ? 0.12 : 0.07)
        g.beginPath()
        for (let p = 0; p < 8; p++) {
          const q = (p * Math.PI) / 4
          const rr = p % 2 ? r * 0.35 : r
          g.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr)
        }
        g.closePath()
        g.fill()
      }
      break
    }
    case "dome": {
      // A round gold dome at each end of the ridge, with a point on it.
      const [a, b] = at(0)
      const r = Math.min(H * 0.42, (b - a) * 0.12)
      for (const x of [a + r, b - r]) {
        g.fillStyle = edge
        g.fillRect(x - r * 0.8, ridge - r * 0.25, r * 1.6, r * 0.35)
        g.fillStyle = trim
        g.beginPath()
        g.moveTo(x - r * 0.85, ridge - r * 0.2)
        g.bezierCurveTo(x - r * 1.1, ridge - r * 0.9, x - r * 0.2, ridge - r, x, ridge - r * 1.5)
        g.bezierCurveTo(x + r * 0.2, ridge - r, x + r * 1.1, ridge - r * 0.9, x + r * 0.85, ridge - r * 0.2)
        g.closePath()
        g.fill()
        g.strokeStyle = edge
        g.lineWidth = Math.max(1, H * 0.03)
        g.stroke()
      }
      break
    }
    case "waves": {
      g.strokeStyle = trim
      g.globalAlpha = 0.8
      g.lineWidth = Math.max(1, H * 0.05)
      g.lineCap = "round"
      for (const k of [0.3, 0.55, 0.8]) {
        const [a, b] = at(k)
        const n = Math.max(4, Math.round((b - a) / (H * 0.5)))
        const w = (b - a) / n
        g.beginPath()
        g.moveTo(a, ridge + H * k)
        for (let i = 0; i < n; i++) g.quadraticCurveTo(a + w * (i + 0.5), ridge + H * (k + (i % 2 ? 0.12 : -0.12)), a + w * (i + 1), ridge + H * k)
        g.stroke()
      }
      break
    }
    case "icicles": {
      // Snow on the ridge, icicles along the eave.
      const [a, b] = at(0)
      g.fillStyle = "#ffffff"
      const n = Math.max(4, Math.round((b - a) / (H * 0.35)))
      g.beginPath()
      for (let i = 0; i <= n; i++) {
        const x = a + ((b - a) * i) / n
        g.moveTo(x + H * 0.16, ridge)
        g.arc(x, ridge, H * 0.16, 0, Math.PI * 2)
      }
      g.fill()
      const m = Math.max(6, Math.round((x1 - x0) / (H * 0.24)))
      const w = (x1 - x0) / m
      g.fillStyle = "#e8f8ff"
      for (let i = 0; i < m; i++) {
        const x = x0 + w * i
        g.beginPath()
        g.moveTo(x, eave)
        g.lineTo(x + w * 0.8, eave)
        g.lineTo(x + w * 0.4, eave + H * (0.14 + ((i * 7) % 5) * 0.05))
        g.closePath()
        g.fill()
      }
      break
    }
  }
  g.restore()
}
