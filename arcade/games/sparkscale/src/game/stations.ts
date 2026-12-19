// The five stations, drawn at their tier: plain wood, painted, tiled, gilded,
// canopied, starlit. What stands still is painted once into two layers (behind
// the guest, in front of it); only the moving bits (brushes, water, fans,
// lamps) are drawn each frame. Every function draws with the station's floor
// at the origin and `S` as its size.

import { glow, mix, withAlpha } from "./sprites.ts"
import { type Palette, ROOFS, TIER_TRIM } from "./theme.ts"

/** The box a station's layers cover, in units of its size, around its floor. */
export const STATION_BOX = { left: -0.82, right: 0.82, top: -1.5, bottom: 0.32 } as const

type Roof = { tile: string; edge: string; trim: string }

const GOLD = "#f2c03a"
/** How high a canopy's eaves are, in units of S. */
const CANOPY = 0.98
const GOLD_LIGHT = "#fff0a0"
const TOWELS = ["#ff8a8a", "#7fd3f5", "#ffe36a", "#8fe07a", "#ff9ad0", "#c9a8ff"] as const

function roofOf(roof: string): Roof {
  return ROOFS[roof] ?? (ROOFS["cedar"] as Roof)
}

function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
}

/** The deck's size at a tier: it widens as the station grows. */
export function deckRadius(tier: number): { rx: number; ry: number } {
  return { rx: 0.5 + tier * 0.04, ry: 0.17 + tier * 0.013 }
}

/** Where the guest stands at a station (offset from its floor), in units of S. */
export function guestSpot(i: number, tier: number): { x: number; y: number } {
  if (i === 3) return { x: 0.05, y: 0 }
  if (i === 4) return { x: 0, y: tier >= 3 ? -0.13 : -0.06 }
  return { x: 0, y: 0 }
}

/** The otters' things behind a station: a towel rack, a bigger one, a bench, a hut. */
function crewThings(g: CanvasRenderingContext2D, crewTier: number, S: number, pal: Palette): void {
  if (crewTier <= 0) return
  const wood = mix(pal.deckDark, "#000000", 0.1)
  if (crewTier >= 4) {
    // The otters' own little hut, behind the rack.
    const hx = S * 0.6
    const hy = -S * 0.2
    g.fillStyle = mix(pal.deck, "#ffffff", 0.2)
    g.fillRect(hx - S * 0.16, hy - S * 0.3, S * 0.32, S * 0.3)
    g.fillStyle = "#8a4a3a"
    g.beginPath()
    g.moveTo(hx - S * 0.22, hy - S * 0.28)
    g.lineTo(hx, hy - S * 0.46)
    g.lineTo(hx + S * 0.22, hy - S * 0.28)
    g.closePath()
    g.fill()
    g.fillStyle = mix(pal.glow, "#ffffff", 0.3)
    g.beginPath()
    g.arc(hx, hy - S * 0.17, S * 0.05, 0, Math.PI * 2)
    g.fill()
  }
  if (crewTier >= 3) {
    // A bench on the other side with a stack of folded towels.
    const bx = -S * 0.62
    const by = -S * 0.12
    g.fillStyle = wood
    g.fillRect(bx - S * 0.15, by - S * 0.1, S * 0.3, S * 0.035)
    g.fillRect(bx - S * 0.13, by - S * 0.07, S * 0.03, S * 0.07)
    g.fillRect(bx + S * 0.1, by - S * 0.07, S * 0.03, S * 0.07)
    for (let k = 0; k < 3; k++) {
      g.fillStyle = TOWELS[k] as string
      g.fillRect(bx - S * 0.08, by - S * 0.13 - k * S * 0.03, S * 0.16, S * 0.028)
    }
  }
  // The rack: two posts and a bar; a second bar for a bigger crew.
  const rx = S * 0.56
  const ry = -S * 0.1
  const bars = crewTier >= 2 ? 2 : 1
  const rw = S * (crewTier >= 2 ? 0.3 : 0.22)
  g.fillStyle = wood
  g.fillRect(rx - rw / 2, ry - S * 0.36, S * 0.025, S * 0.36)
  g.fillRect(rx + rw / 2 - S * 0.025, ry - S * 0.36, S * 0.025, S * 0.36)
  for (let b = 0; b < bars; b++) {
    const y = ry - S * (0.34 - b * 0.14)
    g.fillStyle = wood
    g.fillRect(rx - rw / 2, y, rw, S * 0.02)
    const n = crewTier >= 2 ? 3 : 3
    for (let k = 0; k < n; k++) {
      const tx = rx - rw / 2 + S * 0.03 + (k * (rw - S * 0.06)) / (n - 1) - S * 0.03
      g.fillStyle = TOWELS[(k + b * 3) % TOWELS.length] as string
      g.fillRect(tx, y + S * 0.015, S * 0.06, S * 0.1)
      g.fillStyle = "rgba(255,255,255,0.4)"
      g.fillRect(tx, y + S * 0.085, S * 0.06, S * 0.012)
    }
  }
}

/** Two posts of the canopy (tiers 4 and 5), behind everything else. */
function canopyPosts(g: CanvasRenderingContext2D, tier: number, S: number, roof: Roof): void {
  if (tier < 4) return
  const { rx } = deckRadius(tier)
  g.fillStyle = tier >= 5 ? GOLD : roof.edge
  for (const side of [-1, 1]) g.fillRect(side * (rx - 0.06) * S - S * 0.022, -S * CANOPY, S * 0.044, S * CANOPY)
}

/** The canopy's roof, in front of everything. */
function canopyRoof(g: CanvasRenderingContext2D, tier: number, S: number, roof: Roof): void {
  if (tier < 4) return
  const { rx } = deckRadius(tier)
  const w = (rx + 0.08) * S
  const y = -S * CANOPY
  g.fillStyle = roof.tile
  g.beginPath()
  g.moveTo(-w - S * 0.06, y + S * 0.02)
  g.quadraticCurveTo(-w * 0.6, y, -w * 0.45, y - S * 0.2)
  g.lineTo(w * 0.45, y - S * 0.2)
  g.quadraticCurveTo(w * 0.6, y, w + S * 0.06, y + S * 0.02)
  g.closePath()
  g.fill()
  g.fillStyle = tier >= 5 ? GOLD : roof.edge
  g.fillRect(-w * 0.95, y - S * 0.01, w * 1.9, S * 0.035)
  g.fillStyle = tier >= 5 ? GOLD_LIGHT : roof.trim
  g.fillRect(-w * 0.45, y - S * 0.22, w * 0.9, S * 0.03)
  // A finial on top.
  g.beginPath()
  g.arc(0, y - S * 0.26, S * 0.04, 0, Math.PI * 2)
  g.fill()
  if (tier >= 5) {
    g.drawImage(glow("#fff3a0"), -S * 0.15, y - S * 0.41, S * 0.3, S * 0.3)
  }
}

/** The round deck under every station, trimmed by its tier. */
function deck(g: CanvasRenderingContext2D, tier: number, S: number, pal: Palette): void {
  const { rx, ry } = deckRadius(tier)
  const trim = TIER_TRIM[tier] as string
  ell(g, 0, S * 0.02, rx * S, ry * S + S * 0.02, mix(pal.deckDark, "#000000", 0.15))
  ell(g, 0, 0, (rx - 0.02) * S, ry * S, trim)
  ell(g, 0, -S * 0.01, (rx - 0.07) * S, (ry - 0.035) * S, tier >= 5 ? mix(pal.deck, "#c9a8ff", 0.35) : mix(pal.deck, "#ffffff", 0.12))
  if (tier >= 2) {
    // Tiles: beads around the rim.
    const n = 14 + tier * 2
    g.fillStyle = tier >= 3 ? GOLD_LIGHT : mix(trim, "#ffffff", 0.45)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      g.beginPath()
      g.arc(Math.cos(a) * (rx - 0.045) * S, Math.sin(a) * (ry - 0.018) * S, S * 0.012, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (tier >= 5) {
    g.fillStyle = "rgba(255,246,200,0.8)"
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4
      const rr = 0.25 + (k % 3) * 0.08
      g.fillRect(Math.cos(a) * rr * S, Math.sin(a) * rr * 0.3 * S - S * 0.01, S * 0.015, S * 0.015)
    }
  }
}

/** Everything that stands still behind the guest. */
export function paintStationBack(g: CanvasRenderingContext2D, i: number, tier: number, crewTier: number, S: number, pal: Palette, roofName: string): void {
  const roof = roofOf(roofName)
  const trim = TIER_TRIM[tier] as string
  crewThings(g, crewTier, S, pal)
  canopyPosts(g, tier, S, roof)
  deck(g, tier, S, pal)
  const frame = tier >= 3 ? GOLD : tier >= 1 ? trim : pal.deckDark
  switch (i) {
    case 0: {
      // Soak Pool: a ring of stone (then wood slats, tiles, gold) round steaming water.
      const br = 0.4 + tier * 0.028
      if (tier >= 2) {
        // A mossy rock behind the pool.
        ell(g, -S * 0.18, -S * 0.2, S * 0.2, S * 0.14, pal.stoneDark)
        ell(g, -S * 0.22, -S * 0.27, S * 0.1, S * 0.05, withAlpha("#8fe07a", 0.55))
      }
      if (tier >= 3) {
        // A golden spout behind, pouring in.
        g.fillStyle = GOLD
        g.fillRect(S * 0.18, -S * 0.5, S * 0.06, S * 0.36)
        g.beginPath()
        g.ellipse(S * 0.14, -S * 0.5, S * 0.1, S * 0.06, 0, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "#2a1d1a"
        g.beginPath()
        g.arc(S * 0.11, -S * 0.52, S * 0.012, 0, Math.PI * 2)
        g.fill()
      }
      ell(g, 0, -S * 0.08, br * S, (br * 0.42) * S, tier >= 1 ? mix(pal.deckDark, "#000000", 0.05) : pal.stoneDark)
      if (tier >= 1) {
        // Wooden slats round the tub.
        g.strokeStyle = withAlpha(mix(pal.deck, "#ffffff", 0.2), 0.8)
        g.lineWidth = Math.max(1, S * 0.012)
        for (let k = 0; k < 10; k++) {
          const a = Math.PI + (k / 9) * Math.PI
          const x = Math.cos(a) * br * S
          const y = -S * 0.08 + Math.sin(a) * br * 0.42 * S
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x * 0.92, y + S * 0.05)
          g.stroke()
        }
      }
      ell(g, 0, -S * 0.1, (br - 0.07) * S, (br * 0.42 - 0.05) * S, pal.waterDeep)
      break
    }
    case 1: {
      // Scrub Brushes: a frame (painted, then gilded) for the brushes.
      g.fillStyle = frame
      const half = 0.36 + tier * 0.02
      g.fillRect(-S * half, -S * 0.66, S * 0.05, S * 0.64)
      g.fillRect(S * (half - 0.05), -S * 0.66, S * 0.05, S * 0.64)
      g.fillRect(-S * (half + 0.02), -S * 0.7, S * (half * 2 + 0.04), S * 0.06)
      if (tier >= 3) {
        // A soap bucket, foaming.
        g.fillStyle = "#7fa8c8"
        g.fillRect(-S * (half + 0.2), -S * 0.16, S * 0.13, S * 0.14)
        ell(g, -S * (half + 0.135), -S * 0.17, S * 0.08, S * 0.04, "#ffffff")
        ell(g, -S * (half + 0.1), -S * 0.2, S * 0.04, S * 0.03, "#ffffff")
      }
      break
    }
    case 2: {
      // Rinse Falls: bamboo spouts; a stone basin; a rock wall with a sheet of water.
      if (tier >= 3) {
        // Mossy rocks behind, where the falls come down.
        ell(g, -S * 0.16, -S * 0.36, S * 0.2, S * 0.3, mix(pal.stone, "#ffffff", 0.08))
        ell(g, S * 0.14, -S * 0.3, S * 0.2, S * 0.26, pal.stone)
        ell(g, -S * 0.02, -S * 0.6, S * 0.16, S * 0.2, mix(pal.stone, "#ffffff", 0.18))
        ell(g, -S * 0.12, -S * 0.72, S * 0.12, S * 0.05, withAlpha("#8fe07a", 0.75))
        ell(g, S * 0.16, -S * 0.5, S * 0.09, S * 0.04, withAlpha("#8fe07a", 0.65))
      }
      if (tier >= 2) ell(g, 0, -S * 0.04, S * 0.34, S * 0.12, pal.stoneDark)
      if (tier >= 2) ell(g, 0, -S * 0.05, S * 0.28, S * 0.09, pal.waterDeep)
      g.fillStyle = tier >= 3 ? "#9fd06a" : "#7fb04a"
      g.fillRect(S * 0.28, -S * 0.85, S * 0.07, S * 0.82)
      g.save()
      g.translate(S * 0.3, -S * 0.8)
      g.rotate(0.12)
      g.fillRect(-S * 0.36, -S * 0.03, S * 0.38, S * 0.06)
      g.restore()
      g.fillStyle = "#5a8a34"
      g.fillRect(S * 0.28, -S * 0.6, S * 0.07, S * 0.015)
      if (tier >= 1) {
        g.fillStyle = "#7fb04a"
        g.fillRect(-S * 0.36, -S * 0.7, S * 0.06, S * 0.68)
        g.save()
        g.translate(-S * 0.33, -S * 0.66)
        g.rotate(-0.2)
        g.fillRect(-S * 0.02, -S * 0.025, S * 0.24, S * 0.05)
        g.restore()
      }
      if (tier >= 3) {
        g.fillStyle = GOLD
        g.fillRect(S * 0.27, -S * 0.86, S * 0.09, S * 0.03)
        g.fillRect(S * 0.27, -S * 0.3, S * 0.09, S * 0.03)
      }
      break
    }
    case 3: {
      // Fluff Fans: one round fan, then a bigger one and a second; a towel line.
      if (tier >= 2) {
        g.strokeStyle = "rgba(60,40,30,0.6)"
        g.lineWidth = Math.max(1, S * 0.01)
        g.beginPath()
        g.moveTo(-S * 0.3, -S * 0.78)
        g.quadraticCurveTo(0, -S * 0.7, S * 0.36, -S * 0.78)
        g.stroke()
        for (let k = 0; k < 4; k++) {
          g.fillStyle = TOWELS[(k + 2) % TOWELS.length] as string
          g.fillRect(-S * 0.2 + k * S * 0.13, -S * 0.75 + Math.abs(k - 1.5) * S * 0.005, S * 0.08, S * 0.12)
        }
      }
      const fans = tier >= 2 ? 2 : 1
      for (let f = 0; f < fans; f++) {
        const fx = f === 0 ? -S * 0.34 : S * 0.4
        const fy = -S * (0.42 + (f === 0 ? tier * 0.02 : 0))
        g.fillStyle = frame
        g.fillRect(fx - S * 0.025, fy, S * 0.05, -fy)
        g.strokeStyle = tier >= 3 ? GOLD : mix(pal.deck, "#ffffff", 0.3)
        g.lineWidth = S * 0.03
        g.beginPath()
        g.arc(fx, fy, S * fanRadius(f, tier), 0, Math.PI * 2)
        g.stroke()
      }
      break
    }
    case 4: {
      // Shine Bench: a cushion and a lamp; a mirror; a gold pedestal.
      if (tier >= 2) {
        g.fillStyle = frame
        g.fillRect(-S * 0.03, -S * 0.75, S * 0.06, S * 0.3)
        ell(g, 0, -S * 0.82, S * 0.16, S * 0.2, tier >= 3 ? GOLD : frame)
        ell(g, 0, -S * 0.82, S * 0.13, S * 0.17, "#cfe8ff")
        ell(g, -S * 0.04, -S * 0.88, S * 0.03, S * 0.06, "rgba(255,255,255,0.7)")
      }
      if (tier >= 3) {
        ell(g, 0, -S * 0.02, S * 0.32, S * 0.1, mix(GOLD, "#000000", 0.2))
        g.fillStyle = GOLD
        g.fillRect(-S * 0.3, -S * 0.1, S * 0.6, S * 0.08)
        ell(g, 0, -S * 0.1, S * 0.3, S * 0.09, GOLD_LIGHT)
      }
      const lift = tier >= 3 ? S * 0.07 : 0
      ell(g, 0, -S * 0.05 - lift, S * 0.26, S * 0.08, tier >= 5 ? "#7a4ad0" : "#c8405a")
      ell(g, 0, -S * 0.08 - lift, S * 0.22, S * 0.06, tier >= 5 ? "#a07aff" : "#e8607a")
      const lamps = tier >= 1 ? 2 : 1
      for (let k = 0; k < lamps; k++) {
        const lx = k === 0 ? S * 0.36 : -S * 0.4
        g.fillStyle = frame
        g.fillRect(lx - S * 0.018, -S * 0.8, S * 0.035, S * 0.78)
      }
      break
    }
  }
}

/** Everything that stands still in front of the guest. */
export function paintStationFront(g: CanvasRenderingContext2D, i: number, tier: number, S: number, pal: Palette, roofName: string): void {
  const roof = roofOf(roofName)
  if (i === 0) {
    const br = 0.4 + tier * 0.028
    g.fillStyle = withAlpha(pal.water, 0.8)
    g.beginPath()
    g.ellipse(0, -S * 0.06, (br - 0.06) * S, (br * 0.42 - 0.07) * S, 0, 0, Math.PI)
    g.fill()
    ell(g, -S * 0.12, -S * 0.07, S * 0.08, S * 0.015, withAlpha("#ffffff", 0.35))
    g.strokeStyle = tier >= 3 ? GOLD : tier >= 2 ? (TIER_TRIM[tier] as string) : tier >= 1 ? mix(pal.deck, "#ffffff", 0.1) : pal.stone
    g.lineWidth = S * 0.06
    g.beginPath()
    g.ellipse(0, -S * 0.08, (br - 0.03) * S, (br * 0.42 - 0.03) * S, 0, 0.05 * Math.PI, 0.95 * Math.PI)
    g.stroke()
    if (tier >= 5) {
      // Lotus lights floating at the rim.
      for (const lx of [-0.28, 0.3]) {
        g.drawImage(glow("#ffd0f0"), lx * S - S * 0.1, -S * 0.15, S * 0.2, S * 0.2)
        ell(g, lx * S, -S * 0.05, S * 0.05, S * 0.02, "#ff9ad0")
      }
    }
  } else if (i === 2 && tier >= 2) {
    g.strokeStyle = pal.stone
    g.lineWidth = S * 0.04
    g.beginPath()
    g.ellipse(0, -S * 0.04, S * 0.32, S * 0.11, 0, 0.08 * Math.PI, 0.92 * Math.PI)
    g.stroke()
  }
  canopyRoof(g, tier, S, roof)
}

function fanRadius(f: number, tier: number): number {
  return f === 0 ? 0.17 + Math.min(tier, 3) * 0.02 : 0.15
}

/**
 * The moving parts, drawn each frame at the station's floor (x, y): brushes
 * spin, water pours, fans turn, lamps glow, a starlit station sparkles.
 */
export function animStation(g: CanvasRenderingContext2D, i: number, tier: number, S: number, x: number, y: number, t: number, working: boolean, busy: boolean, flowing: boolean): void {
  switch (i) {
    case 0: {
      if (tier >= 3 && flowing) {
        const wob = Math.sin(t * 18) * S * 0.006
        g.fillStyle = "rgba(200,248,255,0.7)"
        g.fillRect(x + S * 0.08 + wob, y - S * 0.5, S * 0.035, S * 0.38)
      }
      break
    }
    case 1: {
      const spin = busy ? t * 8 : 0
      const half = 0.36 + tier * 0.02
      const n = tier >= 2 ? 3 : 2
      for (let k = 0; k < n; k++) {
        const top = k === 2
        const side = k === 0 ? -1 : 1
        const bx = top ? x : x + side * S * (half - 0.09)
        const by = top ? y - S * 0.56 : y - S * 0.3
        const r = S * (top ? 0.1 : 0.12)
        g.fillStyle = top ? "#ffe36a" : side < 0 ? "#ff8a6a" : "#6ac8ff"
        g.beginPath()
        g.arc(bx, by, r, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = "rgba(255,255,255,0.8)"
        g.lineWidth = S * 0.02
        g.beginPath()
        for (let q = 0; q < 4; q++) {
          const a = spin * (top ? 1.3 : side) + (q * Math.PI) / 4
          g.moveTo(bx + Math.cos(a) * r * 0.92, by + Math.sin(a) * r * 0.92)
          g.lineTo(bx - Math.cos(a) * r * 0.92, by - Math.sin(a) * r * 0.92)
        }
        g.stroke()
      }
      break
    }
    case 2: {
      if (!flowing) break
      const k = working ? 1 : 0.4
      const wob = Math.sin(t * 20) * S * 0.01
      g.fillStyle = withAlpha("#cff8ff", 0.55 * k)
      g.fillRect(x - S * 0.06 + wob, y - S * 0.84, S * 0.07, S * 0.82)
      g.fillStyle = withAlpha("#ffffff", 0.5 * k)
      g.fillRect(x - S * 0.04 - wob, y - S * 0.84, S * 0.02, S * 0.82)
      if (tier >= 1) {
        g.fillStyle = withAlpha("#cff8ff", 0.45 * k)
        g.fillRect(x - S * 0.14 - wob, y - S * 0.7, S * 0.045, S * 0.68)
      }
      if (tier >= 3) {
        // The sheet of water down the rock.
        g.fillStyle = withAlpha("#e8fbff", 0.22 + 0.06 * Math.sin(t * 6))
        g.fillRect(x + S * 0.08, y - S * 0.76, S * 0.1, S * 0.74)
      }
      if (tier >= 5) {
        g.globalAlpha = 0.35
        for (let c = 0; c < 6; c++) {
          g.strokeStyle = ["#ff6b6b", "#ffb36b", "#ffe36b", "#7ee08a", "#6bc8ff", "#9a8cff"][c] as string
          g.lineWidth = S * 0.025
          g.beginPath()
          g.arc(x, y - S * 0.2, S * (0.62 - c * 0.025), Math.PI * 1.1, Math.PI * 1.9)
          g.stroke()
        }
        g.globalAlpha = 1
      }
      break
    }
    case 3: {
      const fans = tier >= 2 ? 2 : 1
      const a0 = working ? t * 14 : t * 0.5
      for (let f = 0; f < fans; f++) {
        const fx = x + (f === 0 ? -S * 0.34 : S * 0.4)
        const fy = y - S * (0.42 + (f === 0 ? tier * 0.02 : 0))
        const r = fanRadius(f, tier) * S
        for (let k = 0; k < 4; k++) {
          const a = (f === 0 ? a0 : -a0) + (k * Math.PI) / 2
          g.fillStyle = k % 2 ? "#fff4e0" : tier >= 3 ? "#ffe36a" : "#7fd3f5"
          g.beginPath()
          g.ellipse(fx + Math.cos(a) * r * 0.47, fy + Math.sin(a) * r * 0.47, r * 0.47, r * 0.2, a, 0, Math.PI * 2)
          g.fill()
        }
        if (working) {
          g.strokeStyle = withAlpha("#ffffff", 0.5)
          g.lineWidth = S * 0.015
          const dir = f === 0 ? 1 : -1
          g.beginPath()
          for (let k = 0; k < 3; k++) {
            const ly = fy - S * 0.08 + k * S * 0.08
            const o = ((t * 2 + k * 0.3) % 1) * S * 0.25
            g.moveTo(fx + dir * (S * 0.2 + o), ly)
            g.lineTo(fx + dir * (S * 0.32 + o), ly)
          }
          g.stroke()
        }
      }
      break
    }
    case 4: {
      const lamps = tier >= 1 ? 2 : 1
      for (let k = 0; k < lamps; k++) {
        const lx = x + (k === 0 ? S * 0.36 : -S * 0.4)
        g.globalAlpha = 0.6 + Math.sin(t * 3 + k) * 0.2
        g.drawImage(glow("#fff3a0"), lx - S * 0.24, y - S * 1.05, S * 0.48, S * 0.48)
        g.globalAlpha = 1
        g.fillStyle = tier >= 3 ? GOLD_LIGHT : "#ffe08a"
        g.beginPath()
        g.arc(lx, y - S * 0.82, S * 0.06, 0, Math.PI * 2)
        g.fill()
      }
      if (tier >= 5) {
        // A little crown floating over the guest.
        const cy = y - S * 0.62 + Math.sin(t * 2) * S * 0.02
        g.fillStyle = GOLD
        g.beginPath()
        g.moveTo(x - S * 0.08, cy)
        g.lineTo(x - S * 0.08, cy - S * 0.07)
        g.lineTo(x - S * 0.04, cy - S * 0.035)
        g.lineTo(x, cy - S * 0.09)
        g.lineTo(x + S * 0.04, cy - S * 0.035)
        g.lineTo(x + S * 0.08, cy - S * 0.07)
        g.lineTo(x + S * 0.08, cy)
        g.closePath()
        g.fill()
      }
      break
    }
  }
}
