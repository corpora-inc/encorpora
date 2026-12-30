// The sea friends, drawn in code: seventeen body plans, each friend a plan
// in its own colours. Asleep, awake or happy.

import type { Species } from "../core/creatures.ts"

type Ctx = CanvasRenderingContext2D
export type Mood = "sleep" | "awake" | "happy"

const INK = "#2a1f3d"

function eyes(g: Ctx, x: number, y: number, gap: number, s: number, mood: Mood): void {
  for (const dx of [-gap / 2, gap / 2]) {
    if (mood === "awake") {
      g.fillStyle = INK
      g.beginPath()
      g.ellipse(x + dx, y, s * 0.8, s, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(x + dx - s * 0.25, y - s * 0.35, s * 0.36, 0, Math.PI * 2)
      g.fill()
    } else {
      g.strokeStyle = INK
      g.lineWidth = Math.max(1, s * 0.5)
      g.lineCap = "round"
      g.beginPath()
      if (mood === "sleep") g.arc(x + dx, y - s * 0.3, s * 0.8, Math.PI * 0.15, Math.PI * 0.85)
      else g.arc(x + dx, y + s * 0.4, s * 0.85, Math.PI * 1.15, Math.PI * 1.85)
      g.stroke()
    }
  }
}

function cheeks(g: Ctx, x: number, y: number, gap: number, s: number): void {
  g.fillStyle = "rgba(255, 110, 140, 0.45)"
  for (const dx of [-gap / 2, gap / 2]) {
    g.beginPath()
    g.ellipse(x + dx, y, s * 1.1, s * 0.6, 0, 0, Math.PI * 2)
    g.fill()
  }
}

function smile(g: Ctx, x: number, y: number, s: number, mood: Mood): void {
  g.strokeStyle = INK
  g.lineWidth = Math.max(1, s * 0.35)
  g.lineCap = "round"
  g.beginPath()
  if (mood === "happy") g.arc(x, y - s * 0.4, s * 1.1, Math.PI * 0.2, Math.PI * 0.8)
  else g.arc(x, y - s * 0.6, s * 0.8, Math.PI * 0.3, Math.PI * 0.7)
  g.stroke()
}

function face(g: Ctx, x: number, y: number, r: number, mood: Mood): void {
  const s = r * 0.13
  eyes(g, x, y, r * 0.62, s, mood)
  cheeks(g, x, y + s * 2.1, r * 0.95, s)
  smile(g, x, y + s * 2.2, s, mood)
}

function blob(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  g.fillStyle = fill
  g.beginPath()
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  g.fill()
}

function shine(g: Ctx, x: number, y: number, r: number): void {
  g.fillStyle = "rgba(255,255,255,0.5)"
  g.beginPath()
  g.ellipse(x, y, r * 0.28, r * 0.14, -0.5, 0, Math.PI * 2)
  g.fill()
}

/** A friend at cx, cy, about r in radius. `t` sways the moving parts. */
export function drawCreature(g: Ctx, sp: Species, cx: number, cy: number, r: number, mood: Mood, t = 0): void {
  if (sp.glow) aura(g, cx, cy, r)
  drawBody(g, sp, cx, cy, r, mood, t)
  if (sp.glow) sparkles(g, cx, cy, r, t)
}

/** A shimmering friend's light. */
function aura(g: Ctx, cx: number, cy: number, r: number): void {
  const grad = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.45)
  grad.addColorStop(0, "rgba(255, 244, 190, 0.85)")
  grad.addColorStop(0.55, "rgba(255, 214, 120, 0.35)")
  grad.addColorStop(1, "rgba(255, 214, 120, 0)")
  g.fillStyle = grad
  g.beginPath()
  g.arc(cx, cy, r * 1.45, 0, Math.PI * 2)
  g.fill()
}

function sparkles(g: Ctx, cx: number, cy: number, r: number, t: number): void {
  g.save()
  g.fillStyle = "#fff8d6"
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + t * 0.8
    const d = r * (1.05 + 0.1 * Math.sin(t * 3 + k))
    const x = cx + Math.cos(a) * d
    const y = cy + Math.sin(a) * d * 0.85
    const s = r * (0.16 + 0.05 * Math.sin(t * 5 + k * 2))
    g.beginPath()
    g.moveTo(x, y - s)
    g.quadraticCurveTo(x, y, x + s, y)
    g.quadraticCurveTo(x, y, x, y + s)
    g.quadraticCurveTo(x, y, x - s, y)
    g.quadraticCurveTo(x, y, x, y - s)
    g.fill()
  }
  g.restore()
}

function drawBody(g: Ctx, sp: Species, cx: number, cy: number, r: number, mood: Mood, t: number): void {
  const [a, b, c] = sp.colors
  const wob = Math.sin(t * 6) * 0.08
  // However faint the whole friend is drawn, its parts are fainter by the same share.
  const alpha = g.globalAlpha
  g.save()
  g.lineJoin = "round"
  g.lineCap = "round"
  switch (sp.plan) {
    case "crab": {
      g.strokeStyle = a
      g.lineWidth = r * 0.1
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          g.beginPath()
          g.moveTo(cx + side * r * 0.5, cy + r * 0.15 + k * r * 0.12)
          g.lineTo(cx + side * r * 0.95, cy + r * 0.35 + k * r * 0.16)
          g.stroke()
        }
        // claws
        const clx = cx + side * r * 0.95
        const cly = cy - r * 0.3 + wob * r * side
        g.beginPath()
        g.moveTo(cx + side * r * 0.55, cy - r * 0.05)
        g.lineTo(clx, cly + r * 0.2)
        g.stroke()
        blob(g, clx, cly, r * 0.26, r * 0.22, a)
        g.fillStyle = c
        g.beginPath()
        g.moveTo(clx + side * r * 0.05, cly - r * 0.05)
        g.lineTo(clx + side * r * 0.3, cly - r * 0.18)
        g.lineTo(clx + side * r * 0.28, cly + r * 0.02)
        g.closePath()
        g.fill()
      }
      // stalks
      g.strokeStyle = a
      g.lineWidth = r * 0.09
      for (const side of [-1, 1]) {
        g.beginPath()
        g.moveTo(cx + side * r * 0.2, cy - r * 0.25)
        g.lineTo(cx + side * r * 0.24, cy - r * 0.55)
        g.stroke()
      }
      blob(g, cx, cy + r * 0.05, r * 0.62, r * 0.44, a)
      blob(g, cx, cy + r * 0.18, r * 0.45, r * 0.22, b)
      shine(g, cx - r * 0.25, cy - r * 0.15, r)
      for (const side of [-1, 1]) blob(g, cx + side * r * 0.24, cy - r * 0.6, r * 0.14, r * 0.14, "#ffffff")
      eyes(g, cx, cy - r * 0.6, r * 0.48, r * 0.075, mood)
      cheeks(g, cx, cy + r * 0.08, r * 0.6, r * 0.09)
      smile(g, cx, cy + r * 0.12, r * 0.1, mood)
      break
    }
    case "star": {
      g.fillStyle = a
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const ang = -Math.PI / 2 + (k * Math.PI) / 5 + wob * 0.3
        const rr = k % 2 ? r * 0.45 : r * 0.98
        const px = cx + Math.cos(ang) * rr
        const py = cy + Math.sin(ang) * rr
        if (k === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.closePath()
      g.lineWidth = r * 0.22
      g.strokeStyle = a
      g.stroke()
      g.fill()
      g.fillStyle = b
      for (let k = 0; k < 5; k++) {
        const ang = -Math.PI / 2 + (k * 2 * Math.PI) / 5
        blob(g, cx + Math.cos(ang) * r * 0.62, cy + Math.sin(ang) * r * 0.62, r * 0.07, r * 0.07, b)
      }
      face(g, cx, cy + r * 0.02, r * 0.7, mood)
      break
    }
    case "snail": {
      blob(g, cx + r * 0.05, cy + r * 0.5, r * 0.85, r * 0.25, b)
      g.strokeStyle = b
      g.lineWidth = r * 0.08
      for (const dx of [0.55, 0.78]) {
        g.beginPath()
        g.moveTo(cx + r * dx, cy + r * 0.35)
        g.lineTo(cx + r * (dx + 0.08), cy - r * 0.1)
        g.stroke()
        blob(g, cx + r * (dx + 0.08), cy - r * 0.12, r * 0.07, r * 0.07, b)
      }
      blob(g, cx - r * 0.12, cy, r * 0.62, r * 0.6, a)
      g.strokeStyle = c
      g.lineWidth = r * 0.09
      g.beginPath()
      for (let k = 0; k < 40; k++) {
        const ang = k * 0.35
        const rr = r * 0.5 * (1 - k / 44)
        const px = cx - r * 0.12 + Math.cos(ang) * rr
        const py = cy + Math.sin(ang) * rr
        if (k === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.stroke()
      shine(g, cx - r * 0.35, cy - r * 0.3, r)
      eyes(g, cx + r * 0.67, cy + r * 0.38, r * 0.2, r * 0.06, mood)
      break
    }
    case "fish": {
      const tail = cx - r * 0.75
      g.fillStyle = c
      g.beginPath()
      g.moveTo(tail + r * 0.2, cy)
      g.lineTo(tail - r * 0.2, cy - r * (0.4 + wob))
      g.lineTo(tail - r * 0.12, cy)
      g.lineTo(tail - r * 0.2, cy + r * (0.4 - wob))
      g.closePath()
      g.fill()
      blob(g, cx, cy, r * 0.8, r * 0.55, a)
      blob(g, cx + r * 0.1, cy + r * 0.2, r * 0.5, r * 0.25, b)
      g.fillStyle = c
      g.beginPath()
      g.moveTo(cx - r * 0.2, cy - r * 0.48)
      g.quadraticCurveTo(cx + r * 0.1, cy - r * 0.85, cx + r * 0.3, cy - r * 0.45)
      g.closePath()
      g.fill()
      if (sp.key === "goby" || sp.key === "sculpin" || sp.key === "blenny") {
        g.fillStyle = c
        g.globalAlpha = alpha * 0.5
        for (const dx of [-0.25, 0.1]) blob(g, cx + r * dx, cy, r * 0.08, r * 0.4, c)
        g.globalAlpha = alpha
      }
      if (sp.key === "lantern") {
        for (let k = 0; k < 4; k++) blob(g, cx - r * 0.4 + k * r * 0.25, cy + r * 0.3, r * 0.06, r * 0.06, c)
      }
      if (sp.key === "angler") {
        g.strokeStyle = b
        g.lineWidth = r * 0.06
        g.beginPath()
        g.moveTo(cx + r * 0.35, cy - r * 0.45)
        g.quadraticCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 0.95, cy - r * 0.75)
        g.stroke()
        g.fillStyle = c
        g.shadowColor = c
        g.shadowBlur = r * 0.3
        blob(g, cx + r * 0.95, cy - r * 0.72, r * 0.13, r * 0.13, c)
        g.shadowBlur = 0
      }
      shine(g, cx - r * 0.1, cy - r * 0.25, r)
      eyes(g, cx + r * 0.42, cy - r * 0.08, 0, r * 0.1, mood)
      cheeks(g, cx + r * 0.45, cy + r * 0.12, 0, r * 0.1)
      smile(g, cx + r * 0.62, cy + r * 0.12, r * 0.08, mood)
      break
    }
    case "shrimp": {
      g.strokeStyle = a
      g.lineWidth = r * 0.06
      g.beginPath()
      g.moveTo(cx + r * 0.45, cy - r * 0.35)
      g.quadraticCurveTo(cx + r * 0.9, cy - r * 1, cx + r * 0.2, cy - r * 0.95)
      g.moveTo(cx + r * 0.4, cy - r * 0.35)
      g.quadraticCurveTo(cx + r * 1, cy - r * 0.7, cx + r * 0.95, cy - r * 0.2)
      g.stroke()
      for (let k = 4; k >= 0; k--) {
        const ang = Math.PI * (0.05 + k * 0.17)
        blob(g, cx + Math.cos(ang) * r * 0.45 - r * 0.05, cy + Math.sin(ang) * r * 0.45 - r * 0.05, r * (0.32 - k * 0.04), r * (0.27 - k * 0.03), k % 2 ? b : a, ang)
      }
      g.fillStyle = a
      g.beginPath()
      g.moveTo(cx - r * 0.6, cy + r * 0.05)
      g.lineTo(cx - r * 0.95, cy - r * 0.15)
      g.lineTo(cx - r * 0.9, cy + r * 0.25)
      g.closePath()
      g.fill()
      eyes(g, cx + r * 0.42, cy - r * 0.18, 0, r * 0.1, mood)
      break
    }
    case "turtle": {
      for (const [dx, dy] of [
        [-0.6, -0.35],
        [0.6, -0.35],
        [-0.55, 0.45],
        [0.55, 0.45],
      ] as const)
        blob(g, cx + dx * r, cy + dy * r, r * 0.25, r * 0.13, b, dx * dy > 0 ? 0.5 : -0.5)
      blob(g, cx, cy - r * 0.75, r * 0.3, r * 0.26, b)
      blob(g, cx, cy + r * 0.05, r * 0.7, r * 0.6, a)
      g.strokeStyle = c
      g.lineWidth = r * 0.06
      g.beginPath()
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3
        const px = cx + Math.cos(ang) * r * 0.25
        const py = cy + r * 0.05 + Math.sin(ang) * r * 0.25
        if (k === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.closePath()
      g.stroke()
      shine(g, cx - r * 0.3, cy - r * 0.25, r)
      eyes(g, cx, cy - r * 0.78, r * 0.26, r * 0.06, mood)
      break
    }
    case "seahorse": {
      g.strokeStyle = a
      g.lineWidth = r * 0.22
      g.beginPath()
      g.moveTo(cx, cy - r * 0.3)
      g.bezierCurveTo(cx + r * 0.45, cy, cx - r * 0.1, cy + r * 0.5, cx + r * 0.1, cy + r * 0.75)
      g.arc(cx - r * 0.05, cy + r * 0.75, r * 0.15, 0, Math.PI * 1.6)
      g.stroke()
      blob(g, cx + r * 0.05, cy + r * 0.05, r * 0.3, r * 0.42, a, 0.2)
      blob(g, cx + r * 0.12, cy + r * 0.1, r * 0.15, r * 0.3, b, 0.2)
      blob(g, cx - r * 0.05, cy - r * 0.48, r * 0.3, r * 0.28, a)
      g.fillStyle = a
      g.beginPath()
      g.ellipse(cx - r * 0.38, cy - r * 0.42, r * 0.22, r * 0.09, 0.2, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = c
      g.beginPath()
      g.moveTo(cx + r * 0.25, cy - r * 0.2)
      g.lineTo(cx + r * 0.5, cy - r * 0.05 + wob * r)
      g.lineTo(cx + r * 0.28, cy + r * 0.15)
      g.closePath()
      g.fill()
      eyes(g, cx + r * 0.02, cy - r * 0.52, 0, r * 0.08, mood)
      break
    }
    case "pup": {
      blob(g, cx, cy + r * 0.45, r * 0.6, r * 0.4, a)
      blob(g, cx, cy + r * 0.5, r * 0.38, r * 0.28, b)
      for (const side of [-1, 1]) blob(g, cx + side * r * 0.48, cy - r * 0.45, r * 0.13, r * 0.13, c)
      blob(g, cx, cy - r * 0.08, r * 0.62, r * 0.55, a)
      blob(g, cx, cy + r * 0.12, r * 0.32, r * 0.22, b)
      blob(g, cx, cy + r * 0.02, r * 0.1, r * 0.07, INK)
      g.strokeStyle = c
      g.lineWidth = r * 0.03
      for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          g.beginPath()
          g.moveTo(cx + side * r * 0.18, cy + r * (0.12 + k * 0.07))
          g.lineTo(cx + side * r * 0.45, cy + r * (0.06 + k * 0.12))
          g.stroke()
        }
      }
      shine(g, cx - r * 0.25, cy - r * 0.35, r)
      eyes(g, cx, cy - r * 0.18, r * 0.46, r * 0.075, mood)
      cheeks(g, cx, cy + r * 0.05, r * 0.72, r * 0.08)
      break
    }
    case "slug": {
      blob(g, cx, cy + r * 0.2, r * 0.9, r * 0.32, a)
      for (let k = 0; k < 7; k++) {
        const px = cx - r * 0.6 + k * r * 0.2
        const sway = Math.sin(t * 5 + k) * r * 0.05
        g.fillStyle = k % 2 ? b : c
        g.beginPath()
        g.ellipse(px + sway, cy - r * 0.2, r * 0.08, r * 0.24, sway / r, 0, Math.PI * 2)
        g.fill()
      }
      g.strokeStyle = c
      g.lineWidth = r * 0.07
      for (const dx of [0.62, 0.8]) {
        g.beginPath()
        g.moveTo(cx + r * dx, cy)
        g.lineTo(cx + r * (dx + 0.08), cy - r * 0.32)
        g.stroke()
      }
      shine(g, cx - r * 0.3, cy + r * 0.05, r)
      eyes(g, cx + r * 0.55, cy + r * 0.15, r * 0.22, r * 0.07, mood)
      break
    }
    case "urchin": {
      g.strokeStyle = a
      g.lineWidth = r * 0.07
      for (let k = 0; k < 18; k++) {
        const ang = (k * Math.PI * 2) / 18 + wob * 0.2
        g.beginPath()
        g.moveTo(cx + Math.cos(ang) * r * 0.4, cy + Math.sin(ang) * r * 0.4)
        g.lineTo(cx + Math.cos(ang) * r * 0.98, cy + Math.sin(ang) * r * 0.98)
        g.stroke()
      }
      blob(g, cx, cy, r * 0.55, r * 0.55, b)
      shine(g, cx - r * 0.2, cy - r * 0.22, r)
      face(g, cx, cy, r * 0.6, mood)
      break
    }
    case "octopus": {
      const squid = sp.key === "squid"
      g.strokeStyle = a
      g.lineWidth = r * 0.17
      for (let k = 0; k < 5; k++) {
        const x0 = cx - r * 0.5 + k * r * 0.25
        const sway = Math.sin(t * 4 + k) * r * 0.12
        g.beginPath()
        g.moveTo(x0, cy + r * 0.2)
        g.quadraticCurveTo(x0 + sway, cy + r * 0.6, x0 - sway * 0.5 + (k - 2) * r * 0.1, cy + r * 0.92)
        g.stroke()
      }
      if (squid) {
        g.fillStyle = a
        g.beginPath()
        g.moveTo(cx - r * 0.5, cy - r * 0.3)
        g.lineTo(cx, cy - r * 1.05)
        g.lineTo(cx + r * 0.5, cy - r * 0.3)
        g.closePath()
        g.fill()
        g.shadowColor = c
        g.shadowBlur = r * 0.25
        for (const dx of [-0.25, 0.25]) blob(g, cx + dx * r, cy - r * 0.55, r * 0.06, r * 0.06, c)
        g.shadowBlur = 0
      }
      blob(g, cx, cy - r * 0.15, r * 0.58, r * 0.52, a)
      for (const [dx, dy] of [
        [-0.3, -0.42],
        [0.3, -0.38],
        [0.05, -0.55],
      ] as const)
        blob(g, cx + dx * r, cy + dy * r, r * 0.06, r * 0.06, b)
      shine(g, cx - r * 0.25, cy - r * 0.45, r)
      face(g, cx, cy - r * 0.08, r * 0.6, mood)
      break
    }
    case "puffer": {
      g.fillStyle = c
      for (let k = 0; k < 14; k++) {
        const ang = (k * Math.PI * 2) / 14
        g.beginPath()
        g.moveTo(cx + Math.cos(ang - 0.12) * r * 0.62, cy + Math.sin(ang - 0.12) * r * 0.62)
        g.lineTo(cx + Math.cos(ang) * r * 0.88, cy + Math.sin(ang) * r * 0.88)
        g.lineTo(cx + Math.cos(ang + 0.12) * r * 0.62, cy + Math.sin(ang + 0.12) * r * 0.62)
        g.fill()
      }
      blob(g, cx, cy, r * 0.68, r * 0.65, a)
      blob(g, cx, cy + r * 0.25, r * 0.48, r * 0.3, b)
      blob(g, cx - r * 0.72, cy, r * 0.12, r * 0.22, c)
      shine(g, cx - r * 0.25, cy - r * 0.3, r)
      face(g, cx + r * 0.05, cy - r * 0.05, r * 0.68, mood)
      break
    }
    case "clam": {
      g.fillStyle = c
      g.beginPath()
      g.ellipse(cx, cy + r * 0.25, r * 0.85, r * 0.42, 0, 0, Math.PI)
      g.fill()
      g.fillStyle = a
      g.beginPath()
      g.ellipse(cx, cy + r * 0.2, r * 0.85, r * 0.42, 0, 0, Math.PI)
      g.fill()
      g.beginPath()
      g.ellipse(cx, cy - r * 0.05, r * 0.85, r * 0.5, 0, Math.PI, Math.PI * 2)
      g.fill()
      g.strokeStyle = b
      g.lineWidth = r * 0.05
      for (let k = -2; k <= 2; k++) {
        g.beginPath()
        g.moveTo(cx, cy - r * 0.05)
        g.lineTo(cx + k * r * 0.32, cy - r * 0.5)
        g.stroke()
      }
      blob(g, cx, cy + r * 0.12, r * 0.6, r * 0.2, b)
      blob(g, cx, cy + r * 0.1, r * 0.14, r * 0.14, "#ffffff")
      eyes(g, cx, cy + r * 0.04, r * 0.6, r * 0.07, mood)
      break
    }
    case "eel": {
      blob(g, cx, cy + r * 0.85, r * 0.45, r * 0.13, "rgba(0,0,0,0.25)")
      g.strokeStyle = a
      g.lineWidth = r * 0.28
      g.beginPath()
      g.moveTo(cx, cy + r * 0.85)
      g.bezierCurveTo(cx + r * 0.35, cy + r * 0.4, cx - r * (0.35 + wob), cy, cx + r * 0.05, cy - r * 0.45)
      g.stroke()
      g.strokeStyle = c
      g.lineWidth = r * 0.08
      g.setLineDash([r * 0.06, r * 0.14])
      g.stroke()
      g.setLineDash([])
      blob(g, cx + r * 0.08, cy - r * 0.55, r * 0.22, r * 0.2, a)
      eyes(g, cx + r * 0.14, cy - r * 0.6, 0, r * 0.07, mood)
      break
    }
    case "jelly": {
      g.strokeStyle = c
      g.lineWidth = r * 0.06
      g.globalAlpha = alpha * 0.8
      for (let k = 0; k < 5; k++) {
        const x0 = cx - r * 0.45 + k * r * 0.22
        g.beginPath()
        g.moveTo(x0, cy)
        g.bezierCurveTo(x0 + Math.sin(t * 3 + k) * r * 0.2, cy + r * 0.35, x0 - r * 0.1, cy + r * 0.6, x0 + Math.sin(t * 3 + k + 1) * r * 0.15, cy + r * 0.95)
        g.stroke()
      }
      g.globalAlpha = alpha * 0.9
      g.fillStyle = a
      g.beginPath()
      g.ellipse(cx, cy, r * 0.7, r * 0.65, 0, Math.PI, Math.PI * 2)
      g.quadraticCurveTo(cx, cy + r * 0.2, cx - r * 0.7, cy)
      g.fill()
      g.globalAlpha = alpha
      g.strokeStyle = b
      g.lineWidth = r * 0.05
      for (let k = 0; k < 4; k++) {
        g.beginPath()
        g.arc(cx - r * 0.27 + (k % 2) * r * 0.54, cy - r * 0.35 + Math.floor(k / 2) * r * 0.05, r * 0.1, 0, Math.PI * 2)
        g.stroke()
      }
      shine(g, cx - r * 0.3, cy - r * 0.45, r)
      face(g, cx, cy - r * 0.2, r * 0.55, mood)
      break
    }
    case "ray": {
      g.fillStyle = a
      g.beginPath()
      g.moveTo(cx, cy - r * 0.45)
      g.quadraticCurveTo(cx + r * 0.6, cy - r * (0.4 + wob), cx + r * 1, cy + r * 0.1)
      g.quadraticCurveTo(cx + r * 0.4, cy + r * 0.15, cx, cy + r * 0.45)
      g.quadraticCurveTo(cx - r * 0.4, cy + r * 0.15, cx - r * 1, cy + r * 0.1)
      g.quadraticCurveTo(cx - r * 0.6, cy - r * (0.4 - wob), cx, cy - r * 0.45)
      g.fill()
      g.strokeStyle = a
      g.lineWidth = r * 0.06
      g.beginPath()
      g.moveTo(cx, cy + r * 0.4)
      g.quadraticCurveTo(cx + r * 0.1, cy + r * 0.75, cx - r * 0.05, cy + r * 1)
      g.stroke()
      blob(g, cx, cy + r * 0.05, r * 0.32, r * 0.22, b)
      g.fillStyle = c
      for (const side of [-1, 1]) blob(g, cx + side * r * 0.2, cy - r * 0.42, r * 0.08, r * 0.14, c, side * 0.3)
      eyes(g, cx, cy - r * 0.15, r * 0.36, r * 0.07, mood)
      break
    }
    case "whale": {
      g.fillStyle = a
      g.beginPath()
      g.moveTo(cx - r * 0.55, cy + r * 0.05)
      g.lineTo(cx - r * 0.95, cy - r * (0.3 + wob))
      g.lineTo(cx - r * 0.85, cy + r * 0.05)
      g.lineTo(cx - r * 0.95, cy + r * (0.35 - wob))
      g.closePath()
      g.fill()
      blob(g, cx, cy, r * 0.72, r * 0.5, a)
      blob(g, cx + r * 0.05, cy + r * 0.22, r * 0.55, r * 0.24, b)
      g.strokeStyle = c
      g.lineWidth = r * 0.07
      g.beginPath()
      g.moveTo(cx + r * 0.55, cy - r * 0.25)
      g.lineTo(cx + r * 1.02, cy - r * 0.62)
      g.stroke()
      shine(g, cx - r * 0.15, cy - r * 0.25, r)
      eyes(g, cx + r * 0.35, cy - r * 0.08, 0, r * 0.09, mood)
      cheeks(g, cx + r * 0.38, cy + r * 0.12, 0, r * 0.1)
      break
    }
  }
  g.restore()
}

/** How a friend in the sand is just now. */
export type Doze = {
  /** Seconds, for its breath and its "z"; still if left at 0. */
  readonly t: number
  /** Fast asleep, stirring (its line is nearly full), or peeking (this drop would wake it). */
  readonly state: "asleep" | "stirring" | "peeking"
}
const STILL: Doze = { t: 0, state: "asleep" }

/** A friend asleep in the sand: a mound with its sleepy top showing, breathing, and a "z" that drifts up. */
export function drawSleeper(g: Ctx, sp: Species, x: number, y: number, c: number, sand: string, covered: boolean, doze: Doze = STILL): void {
  if (covered) {
    // Under a tile: a little peek at the corner, so a child remembers who is waiting.
    g.save()
    g.beginPath()
    g.arc(x + c * 0.8, y + c * 0.22, c * 0.17, 0, Math.PI * 2)
    g.fillStyle = "rgba(255,255,255,0.9)"
    g.fill()
    g.clip()
    drawCreature(g, sp, x + c * 0.8, y + c * 0.27, c * 0.2, "sleep")
    g.restore()
    g.strokeStyle = sp.colors[0]
    g.lineWidth = Math.max(1, c * 0.035)
    g.beginPath()
    g.arc(x + c * 0.8, y + c * 0.22, c * 0.17, 0, Math.PI * 2)
    g.stroke()
    return
  }
  // Big enough to read at a glance: most of the friend shows above a low mound, with a soft light behind.
  const glow = g.createRadialGradient(x + c / 2, y + c * 0.5, c * 0.1, x + c / 2, y + c * 0.5, c * 0.55)
  glow.addColorStop(0, "rgba(255, 255, 255, 0.55)")
  glow.addColorStop(1, "rgba(255, 255, 255, 0)")
  g.fillStyle = glow
  g.fillRect(x, y, c, c)
  g.save()
  g.beginPath()
  g.rect(x - c * 0.1, y - c * 0.1, c * 1.2, c * 0.9)
  g.clip()
  // Each breathes in its own time, from the sand up.
  const { t, state } = doze
  const own = x * 0.013 + y * 0.021
  const breath = t === 0 ? 0 : Math.sin(t * (state === "asleep" ? 1.9 : 3.4) + own)
  const lean = t === 0 ? 0 : state === "stirring" ? Math.sin(t * 7 + own) * 0.05 * Math.max(0, Math.sin(t * 1.3 + own)) : 0
  g.translate(x + c / 2, y + c * 0.84)
  g.rotate(lean)
  g.scale(1 - breath * 0.018, 1 + breath * 0.035 + (state === "peeking" ? 0.08 : 0))
  drawCreature(g, sp, 0, -c * 0.28, c * 0.44, state === "peeking" ? "awake" : "sleep")
  g.restore()
  g.fillStyle = sand
  g.beginPath()
  g.ellipse(x + c / 2, y + c * 0.84, c * 0.48, c * 0.13, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "rgba(255,255,255,0.35)"
  g.beginPath()
  g.ellipse(x + c * 0.4, y + c * 0.8, c * 0.2, c * 0.04, 0, 0, Math.PI * 2)
  g.fill()
  if (state === "peeking") return
  // "z z": white with a dark edge, so it reads on any floor.
  g.textAlign = "center"
  g.lineJoin = "round"
  for (const [dx, dy, size] of [
    [0.82, 0.2, 0.26],
    [0.97, 0.04, 0.18],
  ] as const) {
    // Each "z" rises, swings and fades, and starts again.
    const p = t === 0 ? 0 : (t * 0.35 + own + dx) % 1
    const rise = p * c * 0.12
    const sway = t === 0 ? 0 : Math.sin(t * 1.6 + own + dx * 4) * c * 0.03
    g.globalAlpha = p > 0.75 ? (1 - p) * 4 : p < 0.15 && t > 0 ? p / 0.15 : 1
    g.font = `900 ${Math.round(c * size)}px ui-rounded, system-ui, sans-serif`
    g.lineWidth = Math.max(1.5, c * 0.05)
    g.strokeStyle = "rgba(30, 40, 80, 0.75)"
    g.strokeText("z", x + c * dx + sway, y + c * dy - rise)
    g.fillStyle = "#ffffff"
    g.fillText("z", x + c * dx + sway, y + c * dy - rise)
    g.globalAlpha = 1
  }
}
