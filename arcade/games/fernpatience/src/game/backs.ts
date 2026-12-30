// Card backs, drawn in code: eight, each a small pattern on its own colour in
// a pale border, so a stack of hidden cards reads as a stack at any size.

import { cardRadius } from "./faces.ts"
import { drawSuit, type G, roundRect } from "./suits.ts"

type Back = { readonly base: string; readonly deep: string; readonly mark: string; readonly paint: (g: G, u: number, b: Back) => void }

/** Every painter draws in a field 100 wide and 142 tall. */
const scatter = (paint: (x: number, y: number, i: number) => void, dx: number, dy: number) => {
  let i = 0
  for (let y = -dy; y < 142 + dy; y += dy) for (let x = (Math.round(y / dy) % 2 ? dx / 2 : 0) - dx; x < 100 + dx; x += dx) paint(x, y, i++)
}

const BACKS: Readonly<Record<string, Back>> = {
  fern: {
    base: "#2f7d5a",
    deep: "#1f5a42",
    mark: "#a9dcb4",
    paint: (g, _u, b) => {
      // Two fronds, curling to meet.
      for (const turn of [0, Math.PI]) {
        g.save()
        g.translate(50, 71)
        g.rotate(turn)
        g.strokeStyle = b.mark
        g.fillStyle = b.mark
        g.lineWidth = 3
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(34, 58)
        g.quadraticCurveTo(-26, 34, -10, -18)
        g.stroke()
        for (let i = 0; i < 8; i++) {
          const t = i / 8
          const x = 34 * (1 - t) ** 2 - 52 * t * (1 - t) - 10 * t * t
          const y = 58 * (1 - t) ** 2 + 68 * t * (1 - t) - 18 * t * t
          for (const d of [-1, 1]) {
            g.save()
            g.translate(x, y)
            g.rotate(-0.95 - t * -0.75 + d * 1.15 - 0.4)
            g.beginPath()
            g.ellipse(0, -(13 - t * 6), 3.6 - t, 12 - t * 6, 0, 0, Math.PI * 2)
            g.fill()
            g.restore()
          }
        }
        g.beginPath()
        g.arc(-4, -22, 7, Math.PI * 0.9, Math.PI * 2.6)
        g.stroke()
        g.restore()
      }
    },
  },
  toadstool: {
    base: "#c23b32",
    deep: "#8f2420",
    mark: "#fff1e2",
    paint: (g, _u, b) => {
      g.fillStyle = b.mark
      scatter(
        (x, y, i) => {
          g.beginPath()
          g.ellipse(x, y, 7 + (i % 3) * 2.4, 6 + (i % 2) * 2.4, 0.3, 0, Math.PI * 2)
          g.fill()
        },
        34,
        23,
      )
    },
  },
  acorn: {
    base: "#8a5a2c",
    deep: "#5f3b18",
    mark: "#f0c67c",
    paint: (g, _u, b) =>
      scatter(
        (x, y) => {
          g.fillStyle = b.mark
          g.beginPath()
          g.moveTo(x - 9, y)
          g.quadraticCurveTo(x - 8, y + 14, x, y + 18)
          g.quadraticCurveTo(x + 8, y + 14, x + 9, y)
          g.fill()
          g.fillStyle = "#4d7a3a"
          g.beginPath()
          g.ellipse(x, y - 1, 11, 6.5, 0, Math.PI, 0)
          g.fill()
          g.fillRect(x - 11, y - 2, 22, 3.6)
          g.fillRect(x - 1.4, y - 12, 2.8, 6)
        },
        38,
        33,
      ),
  },
  moth: {
    base: "#4b4a7c",
    deep: "#302f57",
    mark: "#e9dcff",
    paint: (g, _u, b) => {
      for (const [x, y, k] of [[50, 71, 1.5], [22, 24, 0.7], [78, 24, 0.7], [22, 118, 0.7], [78, 118, 0.7]] as const) {
        g.save()
        g.translate(x, y)
        g.scale(k, k)
        g.fillStyle = b.mark
        for (const d of [-1, 1]) {
          g.beginPath()
          g.moveTo(0, -8)
          g.quadraticCurveTo(d * 30, -26, d * 27, 0)
          g.quadraticCurveTo(d * 16, 6, 0, 4)
          g.fill()
          g.beginPath()
          g.moveTo(0, 0)
          g.quadraticCurveTo(d * 22, 4, d * 15, 20)
          g.quadraticCurveTo(d * 5, 18, 0, 6)
          g.fill()
          g.fillStyle = "#e7a24c"
          g.beginPath()
          g.arc(d * 17, -7, 3.4, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = b.mark
        }
        g.fillStyle = b.deep
        g.beginPath()
        g.ellipse(0, 2, 2.4, 11, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    },
  },
  river: {
    base: "#2a7fa3",
    deep: "#175a78",
    mark: "#c6eef5",
    paint: (g, _u, b) => {
      g.strokeStyle = b.mark
      g.lineWidth = 3.4
      for (let y = -6; y < 160; y += 13) {
        g.beginPath()
        for (let x = -6; x <= 106; x += 4) g.lineTo(x, y + Math.sin(x / 11 + y * 0.35) * 4.6)
        g.stroke()
      }
      g.fillStyle = "#f3a24a"
      for (const [x, y, d] of [[34, 48, 1], [66, 92, -1]] as const) {
        g.beginPath()
        g.ellipse(x, y, 13, 6.5, 0, 0, Math.PI * 2)
        g.moveTo(x + d * 10, y)
        g.lineTo(x + d * 21, y - 7)
        g.lineTo(x + d * 21, y + 7)
        g.fill()
      }
    },
  },
  weave: {
    base: "#c49a56",
    deep: "#8d6630",
    mark: "#eacb8e",
    paint: (g, _u, b) => {
      for (let y = 0; y < 150; y += 14)
        for (let x = 0; x < 110; x += 14) {
          const flat = (x / 14 + y / 14) % 2 === 0
          g.fillStyle = flat ? b.mark : "#b0843f"
          roundRect(g, x + (flat ? -2 : 2), y + (flat ? 2 : -2), flat ? 18 : 10, flat ? 10 : 18, 3)
          g.fill()
        }
    },
  },
  night: {
    base: "#1f2f5a",
    deep: "#121d3d",
    mark: "#ffe9a8",
    paint: (g, _u, b) => {
      g.fillStyle = b.mark
      g.beginPath()
      g.arc(56, 46, 21, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = b.base
      g.beginPath()
      g.arc(66, 40, 18, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = b.mark
      for (const [x, y, r] of [[18, 20, 4], [30, 78, 3], [76, 88, 5], [50, 108, 3.4], [20, 124, 4.4], [86, 124, 3], [84, 14, 3], [16, 52, 2.4], [62, 134, 2.6]] as const) {
        g.beginPath()
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 - Math.PI / 2
          const q = i % 2 ? r * 0.45 : r * 1.5
          g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
        }
        g.fill()
      }
    },
  },
  gold: {
    base: "#a57414",
    deep: "#6f4a06",
    mark: "#ffe08a",
    paint: (g, _u, b) =>
      scatter(
        (x, y, i) => {
          g.save()
          g.translate(x, y)
          g.rotate((i % 4) * 0.8 - 0.6)
          drawSuit(g, i % 4, 0, 0, 21, i % 3 ? b.mark : "#fff3c4")
          g.restore()
        },
        33,
        28,
      ),
  },
}

export function drawBack(g: G, id: string, w: number, h: number, dark: boolean): void {
  const b = BACKS[id] ?? (BACKS["fern"] as Back)
  const r = cardRadius(w)
  g.fillStyle = dark ? "#e9e2cf" : "#fffaf0"
  roundRect(g, 0, 0, w, h, r)
  g.fill()
  const edge = Math.max(2, w * 0.05)
  g.save()
  roundRect(g, edge, edge, w - edge * 2, h - edge * 2, r * 0.72)
  g.clip()
  const wash = g.createLinearGradient(0, 0, w, h)
  wash.addColorStop(0, b.base)
  wash.addColorStop(1, b.deep)
  g.fillStyle = wash
  g.fillRect(0, 0, w, h)
  g.save()
  g.scale(w / 100, h / 142)
  b.paint(g, w / 100, b)
  g.restore()
  g.restore()
  g.strokeStyle = dark ? "rgba(10, 16, 12, 0.55)" : "rgba(50, 42, 24, 0.45)"
  g.lineWidth = 1
  roundRect(g, 0.5, 0.5, w - 1, h - 1, r - 0.5)
  g.stroke()
}
