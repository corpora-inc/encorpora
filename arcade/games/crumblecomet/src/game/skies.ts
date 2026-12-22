// The eight skies behind the walls. Each has a light, a ground line and one
// thing that moves. They stay darker than any block, so that a wall stands out.

import type { G } from "./art.ts"

type Look = { readonly top: string; readonly mid: string; readonly foot: string; readonly near: string; readonly far: string }
export const LOOKS: readonly Look[] = [
  { top: "#3b6f9c", mid: "#7a9dbb", foot: "#e79a78", near: "#8a4f5e", far: "#b06f74" },
  { top: "#3d5a78", mid: "#6a7f92", foot: "#c79a6c", near: "#6b4a44", far: "#8f6a57" },
  { top: "#2f5877", mid: "#4f86a3", foot: "#8cb9cc", near: "#3f6b88", far: "#5e93af" },
  { top: "#2c6b74", mid: "#4f9a94", foot: "#a7b98a", near: "#2f5d55", far: "#48796c" },
  { top: "#5a3a55", mid: "#8a4f58", foot: "#cf7a4e", near: "#40283c", far: "#643a48" },
  { top: "#5b4a86", mid: "#8a6aa3", foot: "#d391ab", near: "#583a68", far: "#7b5287" },
  { top: "#171a3e", mid: "#2a2f63", foot: "#50457f", near: "#14142f", far: "#24244f" },
  { top: "#7a4a2c", mid: "#a86a34", foot: "#d99a48", near: "#5e3420", far: "#85502c" },
  { top: "#14333f", mid: "#1f5a5a", foot: "#3f8f78", near: "#0f2a33", far: "#1b474d" },
  { top: "#3a1f33", mid: "#5c2f45", foot: "#96505a", near: "#26121f", far: "#46233a" },
]
const TAU = Math.PI * 2

function ridge(g: G, w: number, h: number, base: number, color: string, height: (x: number) => number): void {
  g.beginPath()
  g.moveTo(0, h)
  for (let i = 0; i <= 48; i++) g.lineTo((i / 48) * w, h - (base + height(i / 48)) * h)
  g.lineTo(w, h)
  g.closePath()
  g.fillStyle = color
  g.fill()
}
const puff = (g: G, x: number, y: number, r: number) => {
  g.beginPath()
  g.ellipse(x, y, r * 1.7, r * 0.5, 0, 0, TAU)
  g.ellipse(x - r * 0.5, y - r * 0.35, r * 0.7, r * 0.5, 0, 0, TAU)
  g.ellipse(x + r * 0.5, y - r * 0.25, r * 0.6, r * 0.42, 0, 0, TAU)
  g.fill()
}

export function drawSky(g: G, sky: number, w: number, h: number, t: number): void {
  const p = LOOKS[sky] ?? (LOOKS[0] as Look)
  const shade = g.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, p.top)
  shade.addColorStop(0.55, p.mid)
  shade.addColorStop(1, p.foot)
  g.fillStyle = shade
  g.fillRect(0, 0, w, h)
  const m = Math.min(w, h)
  switch (sky) {
    case 0:
      // The sun, a yolk.
      g.fillStyle = "rgba(255,236,190,0.22)"
      g.beginPath()
      g.arc(w * 0.8, h * 0.8, m * 0.3 + Math.sin(t * 0.7) * m * 0.01, 0, TAU)
      g.fill()
      g.fillStyle = "rgba(255,206,110,0.6)"
      g.beginPath()
      g.arc(w * 0.8, h * 0.8, m * 0.15, 0, TAU)
      g.fill()
      ridge(g, w, h, 0.1, p.far, (x) => Math.sin(x * 7) * 0.02)
      ridge(g, w, h, 0.05, p.near, (x) => Math.sin(x * 5 + 2) * 0.02)
      break
    case 1:
      // Flat-topped cliffs, stacked like crackers.
      ridge(g, w, h, 0.05, p.far, (x) => [0.1, 0.17, 0.17, 0.05, 0.12, 0.2, 0.08][Math.floor(x * 6.99)] ?? 0)
      ridge(g, w, h, 0.02, p.near, (x) => [0.07, 0.03, 0.09, 0.09, 0.02, 0.06, 0.1][Math.floor(x * 6.99)] ?? 0)
      break
    case 2:
      ridge(g, w, h, 0.06, p.far, (x) => Math.abs(((x * 5) % 1) - 0.5) * 0.24)
      ridge(g, w, h, 0.03, p.near, (x) => Math.abs(((x * 3 + 0.3) % 1) - 0.5) * 0.14)
      g.fillStyle = "rgba(255,255,255,0.55)"
      for (let i = 0; i < 34; i++) {
        const y = ((i * 0.137 + t * (0.02 + (i % 5) * 0.004)) % 1) * h
        g.fillRect(((i * 0.618) % 1) * w + Math.sin(t + i) * 6, y, 2 + (i % 2), 2 + (i % 2))
      }
      break
    case 3:
      // Winds the birds ride on.
      g.lineCap = "round"
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = "rgba(255,255,255,0.16)"
        g.lineWidth = m * 0.02
        g.beginPath()
        for (let k = 0; k <= 24; k++) {
          const x = (k / 24) * w
          const y = h * (0.12 + i * 0.15) + Math.sin(k * 0.45 + i * 1.7 + t * 0.4) * m * 0.035
          if (k === 0) g.moveTo(x, y)
          else g.lineTo(x, y)
        }
        g.stroke()
      }
      ridge(g, w, h, 0.05, p.near, (x) => Math.max(0, Math.sin(x * 21)) * 0.05)
      break
    case 4:
      // Chimneys, and what comes out of them.
      ridge(g, w, h, 0.05, p.far, (x) => ([0.02, 0.2, 0.04, 0.04, 0.14, 0.03, 0.24, 0.05, 0.1, 0.02][Math.floor(x * 9.99)] ?? 0))
      g.fillStyle = "rgba(255,226,200,0.2)"
      for (const [k, x, y] of [[0, 0.15, 0.74], [1, 0.45, 0.8], [2, 0.65, 0.7]] as const) for (let i = 0; i < 3; i++) {
        const u = (t * 0.09 + i / 3 + k * 0.21) % 1
        g.globalAlpha = 1 - u
        puff(g, w * x + u * m * 0.08, h * (y - u * 0.35), m * (0.03 + u * 0.05))
      }
      g.globalAlpha = 1
      ridge(g, w, h, 0.03, p.near, (x) => (Math.floor(x * 13) % 2) * 0.03)
      break
    case 5:
      // Hills, iced.
      ridge(g, w, h, 0.09, "#e8b9cf", (x) => Math.abs(Math.sin(x * 6.4)) * 0.11)
      ridge(g, w, h, 0.05, p.far, (x) => Math.abs(Math.sin(x * 6.4)) * 0.1 + Math.sin(x * 40) * 0.006)
      ridge(g, w, h, 0.02, p.near, (x) => Math.abs(Math.sin(x * 4 + 1)) * 0.07)
      break
    case 6:
      for (let i = 0; i < 46; i++) {
        g.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 0.8 + i * 1.9))
        g.fillStyle = "#fff3cf"
        const r = 1 + (i % 3) * 0.6
        g.fillRect(((i * 0.618) % 1) * w, ((i * 0.271) % 0.86) * h, r, r)
      }
      g.globalAlpha = 1
      // A roof with its windows lit.
      ridge(g, w, h, 0.05, p.near, (x) => ([0.03, 0.09, 0.09, 0.05, 0.05, 0.12, 0.12, 0.02][Math.floor(x * 7.99)] ?? 0))
      g.fillStyle = "rgba(255,196,92,0.75)"
      for (const [x, y] of [[0.19, 0.91], [0.3, 0.93], [0.68, 0.88], [0.8, 0.9], [0.5, 0.95]] as const) g.fillRect(w * x, h * y, m * 0.026, m * 0.034)
      break
    case 8:
      // Curtains of light, drifting as the wall does.
      for (let i = 0; i < 4; i++) {
        g.beginPath()
        const at = w * (0.1 + i * 0.27) + Math.sin(t * 0.3 + i) * m * 0.1
        g.moveTo(at, 0)
        g.quadraticCurveTo(at + m * 0.14, h * 0.35, at - m * 0.02, h * 0.72)
        g.lineTo(at + m * 0.16, h * 0.66)
        g.quadraticCurveTo(at + m * 0.3, h * 0.3, at + m * 0.17, 0)
        g.closePath()
        g.fillStyle = i % 2 ? "rgba(150,255,205,0.13)" : "rgba(170,190,255,0.12)"
        g.fill()
      }
      ridge(g, w, h, 0.03, p.near, (x) => Math.sin(x * 6) * 0.02)
      break
    case 9:
      // Pans on their hooks.
      for (let i = 0; i < 6; i++) {
        const x = w * (0.08 + i * 0.17)
        const swing = Math.sin(t * 0.8 + i * 1.3) * m * 0.012
        g.strokeStyle = g.fillStyle = "rgba(255,214,200,0.14)"
        g.lineWidth = m * 0.012
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x + swing, h * (0.12 + (i % 3) * 0.07))
        g.stroke()
        g.beginPath()
        g.arc(x + swing, h * (0.12 + (i % 3) * 0.07) + m * 0.07, m * 0.07, 0, TAU)
        g.fill()
      }
      ridge(g, w, h, 0.05, p.near, () => 0)
      break
    default: {
      // Comb.
      const r = m * 0.085
      g.strokeStyle = "rgba(255,226,150,0.22)"
      g.lineWidth = m * 0.008
      for (let row = 0; row * r * 1.5 < h + r; row++) for (let c = 0; c * r * 1.74 < w + r * 2; c++) {
        const x = c * r * 1.74 + (row % 2) * r * 0.87
        const y = row * r * 1.5
        g.beginPath()
        for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos((k / 6) * TAU + TAU / 12) * r, y + Math.sin((k / 6) * TAU + TAU / 12) * r)
        g.closePath()
        if ((row * 7 + c * 3) % 11 === Math.floor(t * 0.5) % 11) {
          g.fillStyle = "rgba(255,220,130,0.16)"
          g.fill()
        }
        g.stroke()
      }
      ridge(g, w, h, 0.04, p.near, (x) => Math.sin(x * 9) * 0.015)
    }
  }
  if (sky !== 2 && sky < 6) {
    g.fillStyle = "rgba(255,255,255,0.13)"
    for (let i = 0; i < 4; i++) puff(g, (((i * 0.31 + t * 0.006 * (1 + i * 0.3)) % 1.3) - 0.15) * w, h * (0.12 + i * 0.2), m * (0.06 + (i % 2) * 0.03))
  }
}
