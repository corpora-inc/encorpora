// Bobbin, the puffling: a round ball of fluff with big eyes, small ears and a
// hat. Drawn in code at any size: in play, in the wardrobe, on the title.
// Squash and stretch come from the pose; nothing here knows about physics.

import type { Fur, Hat } from "./theme.ts"

export type Pose = {
  /** Tilt of the body, radians, screen space (clockwise positive). */
  tilt: number
  /** Stretch along `stretchAngle` (1: round). The other way squashes to keep the volume. */
  stretch: number
  stretchAngle: number
  /** Where the eyes look, -1..1 each way (screen space, y down). */
  lookX: number
  lookY: number
  /** 0 open .. 1 shut. */
  blink: number
  /** The hand holding the vine, relative to the centre in radii (screen space), or null. */
  handX: number | null
  handY: number | null
  mood: "calm" | "happy" | "wow" | "oops"
}

export const restPose = (): Pose => ({ tilt: 0, stretch: 1, stretchAngle: 0, lookX: 0.3, lookY: 0, blink: 0, handX: null, handY: null, mood: "calm" })

export type HeroLook = { readonly fur: Fur; readonly hat: Hat }

/**
 * Draw Bobbin centred at (cx, cy) in the context's units, `r` the body radius.
 * The context's transform is left as it was.
 */
export function drawHero(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, pose: Pose, look: HeroLook): void {
  const fur = look.fur
  g.save()
  g.translate(cx, cy)
  // The arm first, behind the body: a short fluffy arm reaching for the vine.
  if (pose.handX !== null && pose.handY !== null) {
    const hl = Math.hypot(pose.handX, pose.handY) || 1
    const ux = pose.handX / hl
    const uy = pose.handY / hl
    g.strokeStyle = fur.ear
    g.lineCap = "round"
    g.lineWidth = r * 0.42
    g.beginPath()
    g.moveTo(ux * r * 0.5, uy * r * 0.5)
    g.lineTo(ux * r * 1.45, uy * r * 1.45)
    g.stroke()
    g.fillStyle = fur.body
    g.beginPath()
    g.arc(ux * r * 1.45, uy * r * 1.45, r * 0.27, 0, Math.PI * 2)
    g.fill()
  }
  // Squash and stretch along their own axis, then the tilt.
  g.rotate(pose.stretchAngle)
  g.scale(pose.stretch, 1 / pose.stretch)
  g.rotate(pose.tilt - pose.stretchAngle)

  // Ears.
  for (const side of [-1, 1]) {
    g.save()
    g.translate(side * r * 0.52, -r * 0.72)
    g.rotate(side * 0.38)
    g.fillStyle = fur.body
    g.beginPath()
    g.ellipse(0, 0, r * 0.3, r * 0.42, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = fur.ear
    g.beginPath()
    g.ellipse(0, r * 0.04, r * 0.16, r * 0.26, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }

  // The fluffy body: a circle with soft bumps round its edge.
  const grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1)
  grad.addColorStop(0, fur.belly)
  grad.addColorStop(0.55, fur.body)
  grad.addColorStop(1, fur.ear)
  g.fillStyle = grad
  g.beginPath()
  const bumps = 11
  for (let i = 0; i <= bumps; i++) {
    const a0 = (i / bumps) * Math.PI * 2
    const a1 = ((i + 0.5) / bumps) * Math.PI * 2
    const a2 = ((i + 1) / bumps) * Math.PI * 2
    if (i === 0) g.moveTo(Math.cos(a0) * r, Math.sin(a0) * r)
    g.quadraticCurveTo(Math.cos(a1) * r * 1.1, Math.sin(a1) * r * 1.1, Math.cos(a2) * r, Math.sin(a2) * r)
  }
  g.closePath()
  g.fill()

  // Belly.
  g.fillStyle = fur.belly
  g.globalAlpha = 0.75
  g.beginPath()
  g.ellipse(0, r * 0.38, r * 0.55, r * 0.42, 0, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1

  // Freckles (some furs).
  if (fur.freckles) {
    g.fillStyle = fur.freckles
    for (const [fx, fy] of [
      [-0.62, -0.2],
      [0.66, -0.1],
      [-0.35, -0.62],
      [0.3, -0.7],
      [0.05, -0.85],
    ] as const) {
      g.beginPath()
      g.arc(fx * r, fy * r, r * 0.06, 0, Math.PI * 2)
      g.fill()
    }
  }

  // Eyes, looking where Bobbin is going.
  const ex = r * 0.34
  const ey = -r * 0.12
  const lx = Math.max(-1, Math.min(1, pose.lookX)) * r * 0.08
  const ly = Math.max(-1, Math.min(1, pose.lookY)) * r * 0.08
  const open = 1 - Math.max(0, Math.min(1, pose.blink))
  for (const side of [-1, 1]) {
    const x = side * ex + lx
    const y = ey + ly
    if (pose.mood === "oops") {
      // Squeezed shut: two little arcs.
      g.strokeStyle = "#2a1c3a"
      g.lineWidth = r * 0.09
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(x - side * r * 0.12, y - r * 0.1)
      g.lineTo(x + side * r * 0.08, y)
      g.lineTo(x - side * r * 0.12, y + r * 0.1)
      g.stroke()
      continue
    }
    if (open < 0.15) {
      g.strokeStyle = "#2a1c3a"
      g.lineWidth = r * 0.08
      g.lineCap = "round"
      g.beginPath()
      g.arc(x, y - r * 0.02, r * 0.13, 0.15 * Math.PI, 0.85 * Math.PI)
      g.stroke()
      continue
    }
    const big = pose.mood === "wow" ? 1.15 : 1
    g.fillStyle = "#2a1c3a"
    g.beginPath()
    g.ellipse(x, y, r * 0.16 * big, r * 0.21 * big * open, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.arc(x - r * 0.05, y - r * 0.08 * open, r * 0.065 * big, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(x + r * 0.05, y + r * 0.06 * open, r * 0.03, 0, Math.PI * 2)
    g.fill()
  }
  // Cheeks.
  g.fillStyle = "rgba(255, 110, 150, 0.45)"
  for (const side of [-1, 1]) {
    g.beginPath()
    g.ellipse(side * r * 0.58, r * 0.14, r * 0.14, r * 0.09, 0, 0, Math.PI * 2)
    g.fill()
  }
  // Mouth.
  g.strokeStyle = "#2a1c3a"
  g.fillStyle = "#7a2f4f"
  g.lineWidth = r * 0.07
  g.lineCap = "round"
  if (pose.mood === "wow") {
    g.beginPath()
    g.ellipse(lx * 0.5, r * 0.2, r * 0.09, r * 0.12, 0, 0, Math.PI * 2)
    g.fill()
  } else if (pose.mood === "happy") {
    g.beginPath()
    g.moveTo(lx * 0.5 - r * 0.15, r * 0.13)
    g.quadraticCurveTo(lx * 0.5, r * 0.36, lx * 0.5 + r * 0.15, r * 0.13)
    g.closePath()
    g.fill()
  } else if (pose.mood === "oops") {
    g.beginPath()
    g.arc(lx * 0.5, r * 0.25, r * 0.07, 0, Math.PI * 2)
    g.fill()
  } else {
    g.beginPath()
    g.arc(lx * 0.5, r * 0.1, r * 0.1, 0.2 * Math.PI, 0.8 * Math.PI)
    g.stroke()
  }

  drawHat(g, r, look.hat.id)
  g.restore()
}

function drawHat(g: CanvasRenderingContext2D, r: number, id: string): void {
  if (id === "none") return
  g.save()
  g.translate(0, -r * 0.88)
  switch (id) {
    case "sprout": {
      g.strokeStyle = "#3e9b4f"
      g.lineWidth = r * 0.09
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(0, r * 0.1)
      g.quadraticCurveTo(r * 0.05, -r * 0.2, 0, -r * 0.35)
      g.stroke()
      g.fillStyle = "#6fdc6a"
      for (const side of [-1, 1]) {
        g.beginPath()
        g.ellipse(side * r * 0.2, -r * 0.38, r * 0.22, r * 0.11, side * -0.5, 0, Math.PI * 2)
        g.fill()
      }
      break
    }
    case "acorn": {
      g.fillStyle = "#8a5a2b"
      g.beginPath()
      g.ellipse(0, 0, r * 0.62, r * 0.34, 0, Math.PI, 0)
      g.fill()
      g.fillStyle = "#b07a3c"
      g.fillRect(-r * 0.66, -r * 0.04, r * 1.32, r * 0.12)
      g.strokeStyle = "#6b4220"
      g.lineWidth = r * 0.05
      for (let i = -2; i <= 2; i++) {
        g.beginPath()
        g.moveTo(i * r * 0.2, -r * 0.05)
        g.lineTo(i * r * 0.2 + r * 0.1, -r * 0.27)
        g.stroke()
      }
      g.strokeStyle = "#5a3a1a"
      g.lineWidth = r * 0.09
      g.lineCap = "round"
      g.beginPath()
      g.moveTo(0, -r * 0.33)
      g.quadraticCurveTo(r * 0.06, -r * 0.5, r * 0.18, -r * 0.52)
      g.stroke()
      break
    }
    case "flowers": {
      const colors = ["#ff7fb0", "#ffd84d", "#8fd3ff", "#c9a2ff", "#ff9a5c"]
      for (let i = 0; i < 5; i++) {
        const a = Math.PI + (i / 4) * Math.PI
        const fx = Math.cos(a) * r * 0.62
        const fy = Math.sin(a) * r * 0.25 + r * 0.05
        g.fillStyle = colors[i] as string
        for (let k = 0; k < 5; k++) {
          const pa = (k / 5) * Math.PI * 2
          g.beginPath()
          g.arc(fx + Math.cos(pa) * r * 0.1, fy + Math.sin(pa) * r * 0.1, r * 0.08, 0, Math.PI * 2)
          g.fill()
        }
        g.fillStyle = "#fff6c4"
        g.beginPath()
        g.arc(fx, fy, r * 0.06, 0, Math.PI * 2)
        g.fill()
      }
      break
    }
    case "beanie": {
      g.fillStyle = "#ff6b6b"
      g.beginPath()
      g.ellipse(0, r * 0.05, r * 0.6, r * 0.5, 0, Math.PI, 0)
      g.fill()
      g.fillStyle = "#ffffff"
      g.fillRect(-r * 0.62, -r * 0.02, r * 1.24, r * 0.16)
      g.fillStyle = "#ffe45c"
      g.fillRect(-r * 0.52, -r * 0.26, r * 1.04, r * 0.1)
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(0, -r * 0.5, r * 0.15, 0, Math.PI * 2)
      g.fill()
      break
    }
    case "wizard": {
      g.fillStyle = "#5b3fd1"
      g.beginPath()
      g.moveTo(-r * 0.62, r * 0.08)
      g.quadraticCurveTo(-r * 0.1, -r * 0.4, r * 0.25, -r * 1.25)
      g.quadraticCurveTo(r * 0.25, -r * 0.4, r * 0.62, r * 0.08)
      g.closePath()
      g.fill()
      g.fillStyle = "#3d2a99"
      g.beginPath()
      g.ellipse(0, r * 0.06, r * 0.72, r * 0.14, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#ffe45c"
      star(g, -r * 0.05, -r * 0.35, r * 0.13)
      star(g, r * 0.18, -r * 0.75, r * 0.08)
      break
    }
    case "crown": {
      g.fillStyle = "#ffcf3f"
      g.beginPath()
      g.moveTo(-r * 0.5, r * 0.1)
      g.lineTo(-r * 0.55, -r * 0.35)
      g.lineTo(-r * 0.25, -r * 0.12)
      g.lineTo(0, -r * 0.45)
      g.lineTo(r * 0.25, -r * 0.12)
      g.lineTo(r * 0.55, -r * 0.35)
      g.lineTo(r * 0.5, r * 0.1)
      g.closePath()
      g.fill()
      g.fillStyle = "#ff4f8b"
      g.beginPath()
      g.arc(0, -r * 0.05, r * 0.08, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#5cc8ff"
      g.beginPath()
      g.arc(-r * 0.3, 0, r * 0.06, 0, Math.PI * 2)
      g.arc(r * 0.3, 0, r * 0.06, 0, Math.PI * 2)
      g.fill()
      break
    }
    case "feather":
      g.fillStyle = "#3f4fa8"
      g.beginPath()
      g.moveTo(-r * 0.1, r * 0.1)
      g.bezierCurveTo(-r * 0.5, -r * 0.3, -r * 0.2, -r * 0.9, r * 0.35, -r)
      g.bezierCurveTo(r * 0.45, -r * 0.5, r * 0.25, -r * 0.1, -r * 0.1, r * 0.1)
      g.fill()
      g.strokeStyle = "#cfd8ff"
      g.lineWidth = r * 0.05
      g.beginPath()
      g.moveTo(-r * 0.1, r * 0.1)
      g.quadraticCurveTo(0, -r * 0.5, r * 0.3, -r * 0.92)
      g.stroke()
      break
    case "bell":
      g.fillStyle = "#8f8bff"
      g.beginPath()
      g.moveTo(-r * 0.6, r * 0.18)
      g.bezierCurveTo(-r * 0.5, -r * 0.6, r * 0.5, -r * 0.6, r * 0.6, r * 0.18)
      for (let i = 0; i < 4; i++) g.quadraticCurveTo(r * (0.45 - i * 0.3), r * -0.02, r * (0.3 - i * 0.3), r * 0.18)
      g.fill()
      g.strokeStyle = "#4f9b4f"
      g.lineWidth = r * 0.09
      g.beginPath()
      g.moveTo(0, -r * 0.4)
      g.quadraticCurveTo(r * 0.02, -r * 0.62, r * 0.2, -r * 0.66)
      g.stroke()
      break
    case "mushroom":
      g.fillStyle = "#ff5a4e"
      g.beginPath()
      g.moveTo(-r * 0.78, r * 0.12)
      g.bezierCurveTo(-r * 0.7, -r * 0.8, r * 0.7, -r * 0.8, r * 0.78, r * 0.12)
      g.quadraticCurveTo(0, r * 0.28, -r * 0.78, r * 0.12)
      g.fill()
      g.fillStyle = "#fff3e0"
      for (const [sx, sy, sr] of [
        [-0.42, -0.12, 0.12],
        [0.02, -0.34, 0.14],
        [0.44, -0.1, 0.11],
      ] as const) {
        g.beginPath()
        g.arc(sx * r, sy * r, sr * r, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "earmuffs":
      g.strokeStyle = "#e8f2ff"
      g.lineWidth = r * 0.12
      g.beginPath()
      g.arc(0, r * 0.72, r * 0.98, Math.PI * 1.12, Math.PI * 1.88)
      g.stroke()
      for (const side of [-1, 1]) {
        g.fillStyle = "#ff8fb4"
        g.beginPath()
        g.arc(side * r * 0.95, r * 0.5, r * 0.26, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = "#ffd0e0"
        g.beginPath()
        g.arc(side * r * 0.95, r * 0.46, r * 0.13, 0, Math.PI * 2)
        g.fill()
      }
      break
    case "snap":
      for (const side of [-1, 1]) {
        g.fillStyle = side < 0 ? "#ff7a9c" : "#e8456f"
        g.beginPath()
        g.moveTo(0, r * 0.12)
        g.bezierCurveTo(side * r * 0.75, r * 0.05, side * r * 0.7, -r * 0.7, side * r * 0.12, -r * 0.62)
        g.bezierCurveTo(side * r * 0.3, -r * 0.3, side * r * 0.1, -r * 0.1, 0, r * 0.12)
        g.fill()
      }
      g.fillStyle = "#ffe07a"
      g.beginPath()
      g.arc(0, -r * 0.12, r * 0.12, 0, Math.PI * 2)
      g.fill()
      break
    case "halo":
      for (const [color, width] of [
        ["#d8962a", 0.17],
        ["#ffe98a", 0.1],
      ] as const) {
        g.strokeStyle = color
        g.lineWidth = r * width
        g.beginPath()
        g.ellipse(0, -r * 0.34, r * 0.5, r * 0.15, 0, 0, Math.PI * 2)
        g.stroke()
      }
      break
    case "lantern":
      g.fillStyle = "#ff9d4d"
      g.beginPath()
      g.ellipse(0, -r * 0.3, r * 0.4, r * 0.36, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#ffe39a"
      g.beginPath()
      g.ellipse(0, -r * 0.3, r * 0.2, r * 0.33, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#7a3b2a"
      g.fillRect(-r * 0.2, -r * 0.72, r * 0.4, r * 0.1)
      g.fillRect(-r * 0.2, -r * 0.02, r * 0.4, r * 0.1)
      break
    case "comet":
      g.fillStyle = "#8fd8ff"
      g.beginPath()
      g.moveTo(-r * 0.15, -r * 0.5)
      g.quadraticCurveTo(-r * 0.7, -r * 0.7, -r * 1.05, -r * 0.35)
      g.quadraticCurveTo(-r * 0.6, -r * 0.35, -r * 0.05, -r * 0.02)
      g.fill()
      g.fillStyle = "#fff0a0"
      star(g, r * 0.1, -r * 0.25, r * 0.42)
      break
    default:
      break
  }
  g.restore()
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 === 0 ? r : r * 0.45
    if (i === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
}
