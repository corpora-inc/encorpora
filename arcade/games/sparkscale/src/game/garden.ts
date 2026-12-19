// The garden (area 3): a place for every wing the springs have found. Each
// site is painted once per tier into a bitmap: a Tea House, a Mud Bath, a
// Roof Garden terrace, a Kitchen, a Snow Plunge, a Festival stage, a Gift
// Shop, a Star Pool and a Wishing Well. Grander at levels 10, 25, 50 and 100;
// shuttered and dim when found but not opened; a faint outline with a flag
// when it is the next to find. Guests in the pools, steam, smoke and glows
// are drawn live on top.

import type { Species } from "../model/dragons.ts"
import { type DragonLook, drawDragon, star } from "./dragon.ts"
import { glow, mix, withAlpha } from "./sprites.ts"
import type { Palette } from "./theme.ts"

/** The box a site's bitmap covers, in units of its size, around its floor. */
export const SITE_BOX = { left: -0.62, right: 0.62, top: -1.2, bottom: 0.26 } as const

export type SiteMode = "open" | "shut" | "ghost"

const GOLD = "#f2c03a"
const GOLD_LIGHT = "#fff0a0"
const TRIMS = ["#a8784a", "#d8503a", "#3fa88a", GOLD, GOLD] as const
const FLAGS = ["#ff6b6b", "#ffe36b", "#6bc8ff", "#7ee08a", "#ff9ad0"] as const

function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
}

/** The lawn behind the garden: grass, a hedge, stepping stones between the sites. */
export function drawGardenGround(pal: Palette, w: number, h: number, top: number, spots: readonly { x: number; y: number }[], step: number): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const g = c.getContext("2d")
  if (!g) throw new Error("sparkscale needs a 2D canvas")
  const lawn = mix(pal.near, "#5fae5a", 0.45)
  const grad = g.createLinearGradient(0, top, 0, h)
  grad.addColorStop(0, mix(lawn, "#ffffff", 0.08))
  grad.addColorStop(1, mix(lawn, "#000000", 0.25))
  g.fillStyle = grad
  g.fillRect(0, top, w, h - top)
  // A hedge along the back, with round tops.
  g.fillStyle = mix(lawn, "#000000", 0.3)
  g.fillRect(0, top - h * 0.02, w, h * 0.035)
  for (let x = 0; x < w + h * 0.04; x += h * 0.04) {
    g.beginPath()
    g.arc(x, top - h * 0.02, h * 0.025, 0, Math.PI * 2)
    g.fill()
  }
  // Stepping stones from site to site.
  g.fillStyle = withAlpha(mix(pal.stone, "#ffffff", 0.25), 0.7)
  for (let i = 1; i < spots.length; i++) {
    const a = spots[i - 1] as { x: number; y: number }
    const b = spots[i] as { x: number; y: number }
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    const n = Math.max(2, Math.floor(d / (step * 0.22)))
    for (let k = 1; k < n; k++) {
      const x = a.x + ((b.x - a.x) * k) / n
      const y = a.y + ((b.y - a.y) * k) / n + step * 0.06
      g.beginPath()
      g.ellipse(x, y, step * 0.05, step * 0.022, 0, 0, Math.PI * 2)
      g.fill()
    }
  }
  // Tufts and flowers.
  let s = 97
  const r = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = 0; i < Math.min(140, w / 5); i++) {
    const x = r() * w
    const y = top + h * 0.02 + r() * (h - top)
    const k = r()
    g.fillStyle = k < 0.12 ? (FLAGS[i % FLAGS.length] as string) : withAlpha(mix(lawn, k < 0.5 ? "#ffffff" : "#000000", 0.25), 0.7)
    g.beginPath()
    g.ellipse(x, y, h * (k < 0.12 ? 0.004 : 0.007), h * 0.003, 0, 0, Math.PI * 2)
    g.fill()
  }
  return c
}

/** A plot under a site: lawn, then a stone ring, flowers, gold lanterns, banners. */
function plot(g: CanvasRenderingContext2D, s: number, tier: number, pal: Palette): void {
  const rx = s * (0.5 + tier * 0.02)
  ell(g, 0, s * 0.02, rx, s * 0.14, withAlpha("#1a1020", 0.18))
  ell(g, 0, 0, rx * 0.96, s * 0.12, tier >= 1 ? mix(pal.stone, "#ffffff", 0.2) : withAlpha(mix(pal.stone, "#ffffff", 0.15), 0.6))
  if (tier >= 2) {
    // A ring of flowers.
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      g.fillStyle = FLAGS[k % FLAGS.length] as string
      g.beginPath()
      g.arc(Math.cos(a) * rx * 0.98, Math.sin(a) * s * 0.125, s * 0.018, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (tier >= 3) {
    // Gold lantern posts at the front corners.
    for (const side of [-1, 1]) {
      const x = side * rx * 0.88
      g.fillStyle = "#4a2a1a"
      g.fillRect(x - s * 0.012, -s * 0.28, s * 0.024, s * 0.28)
      g.drawImage(glow("#fff3a0"), x - s * 0.1, -s * 0.4, s * 0.2, s * 0.2)
      g.fillStyle = GOLD
      g.fillRect(x - s * 0.03, -s * 0.34, s * 0.06, s * 0.07)
    }
  }
  if (tier >= 4) {
    // Banners at the back.
    for (const side of [-1, 1]) {
      const x = side * rx * 0.7
      g.fillStyle = "#4a2a1a"
      g.fillRect(x - s * 0.01, -s * 0.9, s * 0.02, s * 0.8)
      g.fillStyle = side < 0 ? "#d8402a" : "#3a6ad0"
      g.beginPath()
      g.moveTo(x, -s * 0.88)
      g.lineTo(x + side * s * 0.12, -s * 0.86)
      g.lineTo(x + side * s * 0.12, -s * 0.62)
      g.lineTo(x + side * s * 0.06, -s * 0.66)
      g.lineTo(x, -s * 0.62)
      g.closePath()
      g.fill()
      g.fillStyle = GOLD
      g.beginPath()
      g.arc(x + side * s * 0.06, -s * 0.78, s * 0.025, 0, Math.PI * 2)
      g.fill()
    }
  }
}

/** A little building: a wall, a door or window, and a curved roof. */
function hut(g: CanvasRenderingContext2D, s: number, w: number, wallH: number, roofH: number, wall: string, roof: string, edge: string, y0 = 0): void {
  g.fillStyle = wall
  g.fillRect(-w / 2, y0 - wallH, w, wallH)
  const ry = y0 - wallH
  g.fillStyle = roof
  g.beginPath()
  g.moveTo(-w / 2 - s * 0.1, ry + s * 0.02)
  g.quadraticCurveTo(-w / 2 + s * 0.02, ry, -w * 0.32, ry - roofH)
  g.lineTo(w * 0.32, ry - roofH)
  g.quadraticCurveTo(w / 2 - s * 0.02, ry, w / 2 + s * 0.1, ry + s * 0.02)
  g.closePath()
  g.fill()
  g.fillStyle = edge
  g.fillRect(-w / 2 - s * 0.04, ry - s * 0.012, w + s * 0.08, s * 0.03)
  g.fillRect(-w * 0.32, ry - roofH - s * 0.012, w * 0.64, s * 0.025)
}

function lanternsAlong(g: CanvasRenderingContext2D, s: number, x0: number, x1: number, y: number, n: number, color: string): void {
  g.strokeStyle = "rgba(40,24,20,0.6)"
  g.lineWidth = Math.max(1, s * 0.008)
  g.beginPath()
  g.moveTo(x0, y)
  g.quadraticCurveTo((x0 + x1) / 2, y + s * 0.06, x1, y)
  g.stroke()
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n
    const x = x0 + (x1 - x0) * t
    const yy = y + s * 0.06 * 2 * t * (1 - t) + s * 0.03
    g.drawImage(glow("#ffcf7a"), x - s * 0.06, yy - s * 0.06, s * 0.12, s * 0.12)
    ell(g, x, yy, s * 0.022, s * 0.03, color)
  }
}

/** Paint a site at a tier. `plush` is the kinds met, for the Gift Shop's shelves. */
export function paintSite(g: CanvasRenderingContext2D, id: string, tier: number, s: number, pal: Palette, plush: readonly DragonLook[]): void {
  const trim = TRIMS[Math.min(tier, 4)] as string
  const gold = tier >= 3
  plot(g, s, tier, pal)
  const wall = mix(pal.deck, "#ffffff", 0.4)
  switch (id) {
    case "tea": {
      // Tea House: a round-windowed pavilion; a second roof, lanterns, a cherry tree.
      if (tier >= 4) {
        g.fillStyle = "#6a4028"
        g.fillRect(s * 0.38, -s * 0.5, s * 0.04, s * 0.5)
        ell(g, s * 0.4, -s * 0.6, s * 0.16, s * 0.13, "#ffb0c8")
        ell(g, s * 0.32, -s * 0.54, s * 0.09, s * 0.07, "#ff9ab8")
      }
      const w = s * (0.56 + tier * 0.03)
      hut(g, s, w, s * 0.32, s * 0.16, wall, "#4f8f5f", gold ? GOLD : trim)
      if (tier >= 2) hut(g, s, w * 0.6, s * 0.12, s * 0.12, wall, "#4f8f5f", gold ? GOLD : trim, -s * 0.48)
      ell(g, 0, -s * 0.17, s * 0.09, s * 0.09, mix(pal.glow, "#ffffff", 0.3))
      g.strokeStyle = gold ? GOLD : "#6a4028"
      g.lineWidth = s * 0.015
      g.beginPath()
      g.arc(0, -s * 0.17, s * 0.09, 0, Math.PI * 2)
      g.moveTo(-s * 0.09, -s * 0.17)
      g.lineTo(s * 0.09, -s * 0.17)
      g.stroke()
      if (tier >= 1) lanternsAlong(g, s, -w / 2, w / 2, -s * 0.33, 4, "#ff7a4a")
      // A low table with a teapot and cups.
      g.fillStyle = "#7a4a2e"
      g.fillRect(-s * 0.2, -s * 0.03, s * 0.4, s * 0.03)
      ell(g, -s * 0.05, -s * 0.07, s * 0.05, s * 0.04, "#e8f4ff")
      g.fillStyle = "#e8f4ff"
      g.fillRect(-s * 0.01, -s * 0.09, s * 0.05, s * 0.012)
      g.fillRect(s * 0.06, -s * 0.06, s * 0.035, s * 0.03)
      g.fillRect(s * 0.12, -s * 0.06, s * 0.035, s * 0.03)
      break
    }
    case "mud":
    case "snow":
    case "star": {
      // The pools: a rim of rock round warm mud, cold snow water, or starry water.
      const rx = s * (0.38 + tier * 0.025)
      const ry = s * (0.15 + tier * 0.01)
      if (id === "snow") {
        ell(g, -s * 0.3, -s * 0.12, s * 0.2, s * 0.1, "#f2f8ff")
        ell(g, s * 0.34, -s * 0.1, s * 0.16, s * 0.08, "#f2f8ff")
        if (tier >= 2) {
          // A snow house at the back.
          ell(g, s * 0.3, -s * 0.2, s * 0.14, s * 0.13, "#ffffff")
          ell(g, s * 0.24, -s * 0.13, s * 0.04, s * 0.05, "#9fb8d8")
        }
        if (tier >= 1) {
          // A snowman.
          ell(g, -s * 0.38, -s * 0.16, s * 0.06, s * 0.06, "#ffffff")
          ell(g, -s * 0.38, -s * 0.26, s * 0.045, s * 0.045, "#ffffff")
          g.fillStyle = "#ff8a3a"
          g.fillRect(-s * 0.37, -s * 0.27, s * 0.03, s * 0.01)
        }
      }
      if (id === "mud") {
        // Reeds.
        g.strokeStyle = "#6a8a3a"
        g.lineWidth = s * 0.012
        g.beginPath()
        for (let k = 0; k < 5 + tier; k++) {
          const x = -rx * 0.9 + k * s * 0.04
          g.moveTo(x, -s * 0.06)
          g.lineTo(x - s * 0.02, -s * (0.22 + (k % 3) * 0.04))
        }
        g.stroke()
        g.fillStyle = "#7a4a2e"
        for (let k = 0; k < 3; k++) g.fillRect(-rx * 0.9 + k * s * 0.08 - s * 0.01, -s * (0.26 + (k % 2) * 0.03), s * 0.02, s * 0.06)
      }
      if (id === "star") {
        // Crystal rocks round the starry pool.
        for (const [x, h] of [
          [-0.36, 0.22],
          [0.38, 0.28],
          [0.3, 0.16],
        ] as const) {
          g.fillStyle = "#b8a8ff"
          g.beginPath()
          g.moveTo(s * x - s * 0.04, -s * 0.06)
          g.lineTo(s * x, -s * h)
          g.lineTo(s * x + s * 0.04, -s * 0.06)
          g.closePath()
          g.fill()
        }
        if (tier >= 2) {
          // A moon arch.
          g.strokeStyle = gold ? GOLD : "#d8d0ff"
          g.lineWidth = s * 0.03
          g.beginPath()
          g.arc(0, -s * 0.12, rx * 0.85, Math.PI * 1.05, Math.PI * 1.95)
          g.stroke()
          star(g, 0, -s * 0.12 - rx * 0.85, s * 0.05, GOLD_LIGHT)
        }
      }
      if (id === "mud" && tier >= 2) {
        // A wooden deck at the side.
        g.fillStyle = mix(pal.deck, "#ffffff", 0.1)
        g.fillRect(rx * 0.5, -s * 0.04, s * 0.22, s * 0.06)
      }
      const rim = id === "snow" ? "#c8dcf0" : id === "star" ? "#4a3a7a" : pal.stoneDark
      const deep = id === "snow" ? "#5ab8e0" : id === "star" ? "#1a1250" : "#6a4a2a"
      ell(g, 0, -s * 0.06, rx, ry, gold ? GOLD : rim)
      ell(g, 0, -s * 0.07, rx * 0.86, ry * 0.76, deep)
      if (id === "star") {
        g.fillStyle = "#fff6c8"
        for (let k = 0; k < 10; k++) g.fillRect(Math.cos(k * 2.3) * rx * 0.7, -s * 0.07 + Math.sin(k * 2.3) * ry * 0.5, s * 0.012, s * 0.012)
      }
      if (tier >= 1) lanternsAlong(g, s, -rx, rx, -s * 0.42, 3 + tier, id === "star" ? "#c9a8ff" : id === "snow" ? "#9ff0ff" : "#ff9a5a")
      break
    }
    case "roof": {
      // Roof Garden: a terrace up a flight of stone steps, with planters and a rail.
      const w = s * (0.7 + tier * 0.03)
      const th = s * 0.36
      g.fillStyle = mix(pal.stone, "#000000", 0.1)
      g.fillRect(-w / 2, -th, w, th)
      g.fillStyle = mix(pal.stone, "#ffffff", 0.2)
      g.fillRect(-w / 2 - s * 0.02, -th - s * 0.04, w + s * 0.04, s * 0.05)
      // Steps.
      for (let k = 0; k < 4; k++) {
        g.fillStyle = mix(pal.stone, "#ffffff", 0.1 + k * 0.06)
        g.fillRect(-s * 0.12 + k * s * 0.01, -th * ((k + 1) / 4), s * 0.24 - k * s * 0.02, th / 4)
      }
      // The rail.
      g.strokeStyle = gold ? GOLD : trim
      g.lineWidth = s * 0.012
      g.beginPath()
      g.moveTo(-w / 2, -th - s * 0.12)
      g.lineTo(w / 2, -th - s * 0.12)
      for (let k = 0; k <= 8; k++) {
        const x = -w / 2 + (w * k) / 8
        g.moveTo(x, -th - s * 0.12)
        g.lineTo(x, -th - s * 0.04)
      }
      g.stroke()
      // Planters.
      for (const x of [-w * 0.42, w * 0.42]) {
        g.fillStyle = "#b8643a"
        g.fillRect(x - s * 0.05, -th - s * 0.12, s * 0.1, s * 0.08)
        ell(g, x, -th - s * 0.16, s * 0.07, s * 0.06, "#5fbf5a")
        if (tier >= 2) ell(g, x + s * 0.02, -th - s * 0.19, s * 0.02, s * 0.02, "#ff7aa0")
      }
      if (tier >= 1) {
        // A pergola over the terrace.
        g.fillStyle = "#7a4a2e"
        g.fillRect(-w * 0.3, -th - s * 0.5, s * 0.025, s * 0.46)
        g.fillRect(w * 0.3 - s * 0.025, -th - s * 0.5, s * 0.025, s * 0.46)
        g.fillRect(-w * 0.36, -th - s * 0.52, w * 0.72, s * 0.03)
        ell(g, -w * 0.15, -th - s * 0.53, s * 0.12, s * 0.04, "#6fcf6a")
        ell(g, w * 0.15, -th - s * 0.53, s * 0.12, s * 0.04, "#6fcf6a")
        if (tier >= 2) for (let k = 0; k < 5; k++) ell(g, -w * 0.25 + k * w * 0.12, -th - s * 0.5, s * 0.015, s * 0.015, "#ff9ad0")
      }
      break
    }
    case "kitchen": {
      // Kitchen: a hut with a chimney and a counter of bamboo steamers.
      const w = s * (0.6 + tier * 0.03)
      g.fillStyle = mix(pal.stoneDark, "#000000", 0.1)
      g.fillRect(w * 0.18, -s * 0.72, s * 0.08, s * 0.3)
      if (tier >= 2) g.fillRect(-w * 0.28, -s * 0.66, s * 0.06, s * 0.24)
      hut(g, s, w, s * 0.34, s * 0.14, wall, "#a8503a", gold ? GOLD : trim)
      // The doorway, warm inside.
      g.fillStyle = mix(pal.glow, "#ffffff", 0.2)
      g.fillRect(-s * 0.08, -s * 0.28, s * 0.16, s * 0.28)
      g.fillStyle = "#ffffff"
      for (let k = 0; k < 3; k++) g.fillRect(-s * 0.08 + k * s * 0.055, -s * 0.28, s * 0.045, s * 0.07)
      if (tier >= 1) {
        // A striped awning.
        for (let k = 0; k < 6; k++) {
          g.fillStyle = k % 2 ? "#ffffff" : "#e85a4a"
          g.fillRect(-w / 2 + (w * k) / 6, -s * 0.34, w / 6, s * 0.05)
        }
      }
      // The counter with steamers.
      g.fillStyle = "#7a4a2e"
      g.fillRect(-w * 0.48, -s * 0.1, w * 0.3, s * 0.1)
      for (let k = 0; k < 1 + Math.min(tier, 3); k++) {
        ell(g, -w * 0.42 + (k % 2) * s * 0.07, -s * 0.12 - Math.floor(k / 2) * s * 0.04, s * 0.04, s * 0.02, "#d8b06a")
      }
      break
    }
    case "festival": {
      // Festival: a stage with a big drum, lanterns and banners.
      const w = s * (0.74 + tier * 0.03)
      g.fillStyle = mix(pal.deckDark, "#000000", 0.1)
      g.fillRect(-w / 2, -s * 0.14, w, s * 0.14)
      g.fillStyle = mix(pal.deck, "#ffffff", 0.15)
      g.fillRect(-w / 2 - s * 0.02, -s * 0.17, w + s * 0.04, s * 0.04)
      // Posts and a top beam.
      g.fillStyle = gold ? GOLD : "#d8402a"
      g.fillRect(-w / 2, -s * 0.78, s * 0.04, s * 0.62)
      g.fillRect(w / 2 - s * 0.04, -s * 0.78, s * 0.04, s * 0.62)
      g.fillRect(-w / 2 - s * 0.05, -s * 0.8, w + s * 0.1, s * 0.05)
      // The drum.
      g.fillStyle = "#a8503a"
      g.fillRect(-s * 0.1, -s * 0.42, s * 0.2, s * 0.24)
      ell(g, 0, -s * 0.42, s * 0.1, s * 0.035, "#f2e6c8")
      g.fillStyle = gold ? GOLD : "#4a2a1a"
      g.fillRect(-s * 0.12, -s * 0.2, s * 0.03, s * 0.04)
      g.fillRect(s * 0.09, -s * 0.2, s * 0.03, s * 0.04)
      lanternsAlong(g, s, -w / 2, w / 2, -s * 0.74, 3 + Math.min(tier, 3) * 2, "#ff5a4a")
      if (tier >= 1) {
        // Bunting.
        for (let k = 0; k < 8; k++) {
          g.fillStyle = FLAGS[k % FLAGS.length] as string
          const x = -w / 2 + (w * (k + 0.5)) / 8
          g.beginPath()
          g.moveTo(x - s * 0.03, -s * 0.75)
          g.lineTo(x + s * 0.03, -s * 0.75)
          g.lineTo(x, -s * 0.67)
          g.closePath()
          g.fill()
        }
      }
      break
    }
    case "shop": {
      // Gift Shop: a stall with a striped awning and shelves of plush dragons.
      const w = s * (0.7 + tier * 0.03)
      g.fillStyle = wall
      g.fillRect(-w / 2, -s * 0.56, w, s * 0.56)
      g.fillStyle = mix(pal.deckDark, "#000000", 0.1)
      const shelves = 2 + Math.min(tier, 2)
      const sh = s * 0.5
      for (let k = 0; k < shelves; k++) g.fillRect(-w / 2 + s * 0.03, -s * 0.06 - (sh * (k + 0.2)) / shelves, w - s * 0.06, s * 0.02)
      // Plush dragons of the kinds met, smallest on top.
      const per = Math.max(3, Math.floor(w / (s * 0.12)))
      let n = 0
      for (let k = 0; k < shelves && n < plush.length; k++) {
        const y = -s * 0.06 - (sh * (k + 0.2)) / shelves
        for (let j = 0; j < per && n < plush.length; j++, n++) {
          const x = -w / 2 + s * 0.08 + (j * (w - s * 0.16)) / Math.max(1, per - 1)
          drawDragon(g, x, y, s * 0.11, plush[n] as DragonLook, { f: j % 2 ? -1 : 1, t: n * 1.7, mood: "happy", soot: 0, flap: 0, shine: 0, squash: 1 })
        }
      }
      // The awning.
      for (let k = 0; k < 7; k++) {
        g.fillStyle = k % 2 ? "#ffffff" : tier >= 3 ? GOLD : "#ff7aa0"
        g.beginPath()
        const x0 = -w / 2 - s * 0.05 + ((w + s * 0.1) * k) / 7
        const x1 = -w / 2 - s * 0.05 + ((w + s * 0.1) * (k + 1)) / 7
        g.moveTo(x0, -s * 0.72)
        g.lineTo(x1, -s * 0.72)
        g.lineTo(x1, -s * 0.6)
        g.quadraticCurveTo((x0 + x1) / 2, -s * 0.55, x0, -s * 0.6)
        g.closePath()
        g.fill()
      }
      g.fillStyle = gold ? GOLD : trim
      g.fillRect(-w / 2 - s * 0.05, -s * 0.75, w + s * 0.1, s * 0.035)
      break
    }
    case "well": {
      // Wishing Well: a stone ring, a little roof, a bucket on a rope.
      const r = s * (0.22 + tier * 0.015)
      g.fillStyle = "#6a4028"
      g.fillRect(-r - s * 0.02, -s * 0.66, s * 0.035, s * 0.6)
      g.fillRect(r - s * 0.015, -s * 0.66, s * 0.035, s * 0.6)
      g.fillStyle = gold ? GOLD : "#a8503a"
      g.beginPath()
      g.moveTo(-r - s * 0.12, -s * 0.6)
      g.lineTo(0, -s * 0.82)
      g.lineTo(r + s * 0.12, -s * 0.6)
      g.closePath()
      g.fill()
      g.strokeStyle = "#c8a878"
      g.lineWidth = s * 0.008
      g.beginPath()
      g.moveTo(0, -s * 0.6)
      g.lineTo(0, -s * 0.38)
      g.stroke()
      g.fillStyle = "#8a5a3c"
      g.fillRect(-s * 0.03, -s * 0.38, s * 0.06, s * 0.06)
      ell(g, 0, -s * 0.16, r, r * 0.35, pal.stoneDark)
      g.fillStyle = pal.stone
      g.fillRect(-r, -s * 0.16, r * 2, s * 0.14)
      ell(g, 0, -s * 0.02, r, r * 0.3, pal.stone)
      ell(g, 0, -s * 0.16, r * 0.82, r * 0.26, "#1a2a4a")
      g.strokeStyle = withAlpha(pal.stoneDark, 0.8)
      g.lineWidth = s * 0.008
      g.beginPath()
      for (let k = 1; k < 4; k++) {
        g.moveTo(-r + (2 * r * k) / 4, -s * 0.15)
        g.lineTo(-r + (2 * r * k) / 4, -s * 0.03)
      }
      g.stroke()
      if (tier >= 1) for (const x of [-r - s * 0.12, r + s * 0.12]) ell(g, x, -s * 0.04, s * 0.05, s * 0.025, "#ff9ad0")
      break
    }
  }
}

/** Shutters and boards over a found place not yet opened, and a sign with a plus. */
export function paintShut(g: CanvasRenderingContext2D, s: number, pal: Palette): void {
  g.strokeStyle = mix(pal.deckDark, "#000000", 0.2)
  g.lineWidth = s * 0.035
  g.beginPath()
  g.moveTo(-s * 0.22, -s * 0.36)
  g.lineTo(s * 0.22, -s * 0.12)
  g.moveTo(s * 0.22, -s * 0.36)
  g.lineTo(-s * 0.22, -s * 0.12)
  g.stroke()
}

/** A flag on a pole, for the next place to find. */
export function paintFlag(g: CanvasRenderingContext2D, s: number): void {
  g.fillStyle = "rgba(255,246,224,0.8)"
  g.fillRect(-s * 0.01, -s * 0.72, s * 0.02, s * 0.7)
  g.fillStyle = "#ffcf5a"
  g.beginPath()
  g.moveTo(s * 0.01, -s * 0.72)
  g.lineTo(s * 0.2, -s * 0.66)
  g.lineTo(s * 0.01, -s * 0.58)
  g.closePath()
  g.fill()
}

/**
 * Guests bathing in a pool: up to three, sitting in the water up to their
 * chests, with the water's near edge drawn over them.
 */
export function drawPoolGuests(g: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, tier: number, guests: readonly Species[], n: number, t: number, sparkle: (sp: Species) => boolean): void {
  const rx = s * (0.38 + tier * 0.025)
  const ry = s * (0.15 + tier * 0.01)
  const ds = s * 0.3
  for (let k = 0; k < n && guests.length > 0; k++) {
    const sp = guests[k % guests.length] as Species
    const gx = x + (k - (n - 1) / 2) * rx * 0.55
    const gy = y - s * 0.03 + (k % 2) * s * 0.02
    if (sparkle(sp)) {
      g.globalAlpha = 0.5 + Math.sin(t * 3 + k) * 0.2
      g.drawImage(glow("#fff3a0"), gx - ds, gy - ds * 1.6, ds * 2, ds * 2)
      g.globalAlpha = 1
    }
    drawDragon(g, gx, gy, ds, sp, { f: k % 2 ? -1 : 1, t: t + k * 1.3, mood: Math.sin(t * 0.7 + k) > 0.3 ? "happy" : "calm", soot: 0, flap: 0, shine: 0, squash: 1 + Math.sin(t * 2 + k) * 0.03 })
  }
  // The water's near half, over their bellies.
  const water = id === "snow" ? "#7fd6f2" : id === "star" ? "#3a2a8a" : "#8a6038"
  g.fillStyle = withAlpha(water, 0.92)
  g.beginPath()
  g.ellipse(x, y - s * 0.07, rx * 0.86, ry * 0.76, 0, -0.15, Math.PI + 0.15)
  g.fill()
  g.fillStyle = withAlpha("#ffffff", id === "mud" ? 0.12 : 0.3)
  g.beginPath()
  g.ellipse(x - rx * 0.3, y - s * 0.04, rx * 0.2, ry * 0.08, 0, 0, Math.PI * 2)
  g.fill()
}

export { GOLD }
