// Twelve owls, one hand: a body cut from one shape, a face like two moons,
// and what each one wears. `Pose` is all that moves.

import { CREAM, dot, type G, INK, oval, SERIF, slab } from "./cards.ts"

type Build = { readonly body: string; readonly wing: string; readonly face: string; readonly belly: string; readonly eye: string; readonly tuft: "none" | "short" | "long" | "curl"; readonly wide: number; readonly tall: number; readonly wears: string }
const BUILDS: readonly Build[] = [
  { body: "#e8dcc4", wing: "#cdbb98", face: "#fff7e6", belly: "#fff7e6", eye: "#ffb52e", tuft: "none", wide: 0.82, tall: 0.78, wears: "shell" },
  { body: "#8a5a34", wing: "#69401f", face: "#e9c99a", belly: "#c08d5a", eye: "#ffc83d", tuft: "short", wide: 1, tall: 0.92, wears: "leaf" },
  { body: "#c9482f", wing: "#9c3120", face: "#ffd9c4", belly: "#f0906f", eye: "#ffe17a", tuft: "none", wide: 0.95, tall: 0.86, wears: "spots" },
  { body: "#3f6f8f", wing: "#2a506b", face: "#dcecf2", belly: "#8fb8cc", eye: "#ffd05a", tuft: "short", wide: 1.02, tall: 0.96, wears: "scarf" },
  { body: "#d9a53a", wing: "#b07f1f", face: "#fff0c2", belly: "#f3d27e", eye: "#7fbf4d", tuft: "curl", wide: 0.92, tall: 0.94, wears: "flower" },
  { body: "#4c4a52", wing: "#33313a", face: "#d8c8b4", belly: "#7a7480", eye: "#ff8a3a", tuft: "short", wide: 1.12, tall: 0.95, wears: "apron" },
  { body: "#7b6a9c", wing: "#594a78", face: "#ece4f6", belly: "#b3a5cf", eye: "#ffd46e", tuft: "long", wide: 0.88, tall: 1.05, wears: "specs" },
  { body: "#b7702a", wing: "#8d5118", face: "#ffe3ae", belly: "#e8b05a", eye: "#fff0a0", tuft: "none", wide: 1.14, tall: 0.92, wears: "stripes" },
  { body: "#5f7d74", wing: "#43605a", face: "#d5e8df", belly: "#93b5aa", eye: "#8ff0e0", tuft: "long", wide: 1, tall: 1, wears: "crystal" },
  { body: "#eef2f7", wing: "#c6d0de", face: "#ffffff", belly: "#dfe6ef", eye: "#7cc4ff", tuft: "none", wide: 0.98, tall: 1.02, wears: "snow" },
  { body: "#8f2f5a", wing: "#6b1e41", face: "#ffd9e4", belly: "#c96a92", eye: "#ffe08a", tuft: "curl", wide: 0.9, tall: 1.08, wears: "ribbon" },
  { body: "#33405f", wing: "#222c45", face: "#c9d2e6", belly: "#66759c", eye: "#fff3b8", tuft: "long", wide: 1.18, tall: 1.12, wears: "crown" },
]

export type Pose = {
  /** Where it looks, -1 to 1 each way. */
  readonly look: readonly [number, number]
  /** 1 open, 0 shut. */
  readonly open: number
  /** Off its perch, as a share of its size. */
  readonly hop: number
  /** 0 folded, 1 up. */
  readonly wing: number
  readonly tilt: number
  readonly breath: number
}
export const REST: Pose = { look: [0, 0.4], open: 1, hop: 0, wing: 0, tilt: 0, breath: 0 }

/** An owl standing round 0, 0, about `r` to its head and to its feet. */
export function drawOwl(g: G, id: number, r: number, p: Pose = REST): void {
  const b = BUILDS[id] as Build
  g.save()
  g.translate(0, -p.hop * r)
  g.rotate(p.tilt * 0.16)
  g.scale(r * (1 + p.breath * 0.012), r * (1 - p.breath * 0.012))
  g.lineWidth = 0.055
  g.strokeStyle = INK
  g.lineJoin = g.lineCap = "round"
  const w = 0.66 * b.wide
  const top = 0.98 - 1.72 * b.tall
  // Feet, then wings behind, then the body in one cut with its tufts.
  g.strokeStyle = "#e0862a"
  g.lineWidth = 0.09
  for (const s of [-1, 1]) {
    g.beginPath()
    g.moveTo(s * 0.2 - 0.09, 1)
    g.lineTo(s * 0.2, 0.92)
    g.lineTo(s * 0.2 + 0.09, 1)
    g.stroke()
  }
  g.strokeStyle = INK
  g.lineWidth = 0.055
  const tuft = b.tuft === "none" ? 0 : b.tuft === "short" ? 0.16 : 0.32
  g.beginPath()
  g.moveTo(-w * 0.86, top + 0.12)
  if (tuft > 0) {
    if (b.tuft === "curl") g.bezierCurveTo(-w * 1.2, top - tuft, -w * 0.5, top - tuft, -w * 0.45, top + 0.04)
    else {
      g.lineTo(-w * 0.94, top - tuft)
      g.quadraticCurveTo(-w * 0.6, top - tuft * 0.3, -w * 0.34, top)
    }
  }
  g.quadraticCurveTo(0, top - (tuft > 0 ? 0 : 0.1), w * (tuft > 0 ? 0.34 : 0.86), top + (tuft > 0 ? 0 : 0.12))
  if (tuft > 0) {
    if (b.tuft === "curl") g.bezierCurveTo(w * 0.5, top - tuft, w * 1.2, top - tuft, w * 0.86, top + 0.12)
    else {
      g.quadraticCurveTo(w * 0.6, top - tuft * 0.3, w * 0.94, top - tuft)
      g.lineTo(w * 0.86, top + 0.12)
    }
  }
  g.bezierCurveTo(w * 1.24, top + 0.7, w * 1.12, 0.92, 0, 0.94)
  g.bezierCurveTo(-w * 1.12, 0.92, -w * 1.24, top + 0.7, -w * 0.86, top + 0.12)
  g.closePath()
  g.fillStyle = b.body
  g.fill()
  g.stroke()
  oval(g, 0, 0.5, w * 0.6, 0.36, b.belly)
  // Chest feathers, three rows of cuts.
  g.lineWidth = 0.035
  g.strokeStyle = b.wing
  for (const [x, y] of [[-0.18, 0.36], [0.18, 0.36], [0, 0.5], [-0.2, 0.62], [0.2, 0.62]] as const) {
    g.beginPath()
    g.arc(x * b.wide, y, 0.08, 0.2, Math.PI - 0.2)
    g.stroke()
  }
  under(g, b, w)
  g.strokeStyle = INK
  g.lineWidth = 0.055
  for (const s of [-1, 1]) {
    g.save()
    g.translate(s * w * 0.94, 0.02)
    g.rotate(s * (-0.12 - p.wing * 2))
    g.beginPath()
    g.moveTo(-s * 0.1, -0.12)
    g.bezierCurveTo(s * 0.26, 0, s * 0.24, 0.5, -s * 0.04, 0.68)
    g.bezierCurveTo(-s * 0.2, 0.4, -s * 0.2, 0.1, -s * 0.1, -0.12)
    g.closePath()
    g.fillStyle = b.wing
    g.fill()
    g.stroke()
    g.restore()
  }
  const fy = top + 0.46
  const er = 0.27 * Math.min(1, b.wide * 1.02)
  for (const s of [-1, 1]) {
    dot(g, s * er * 0.98, fy, er * 1.12, b.face)
  }
  for (const s of [-1, 1]) {
    const x = s * er * 0.98
    if (p.open > 0.08) {
      g.save()
      g.translate(x, fy)
      g.scale(1, p.open)
      dot(g, 0, 0, er * 0.8, b.eye)
      g.lineWidth = 0.04
      g.stroke()
      dot(g, p.look[0] * er * 0.3, p.look[1] * er * 0.3, er * 0.44, INK)
      dot(g, p.look[0] * er * 0.3 - er * 0.14, p.look[1] * er * 0.3 - er * 0.16, er * 0.14, "#ffffff")
      g.restore()
    } else {
      g.lineWidth = 0.055
      g.beginPath()
      g.arc(x, fy - er * 0.12, er * 0.56, 0.35, Math.PI - 0.35)
      g.stroke()
    }
  }
  g.beginPath()
  g.moveTo(-0.075, fy + 0.1)
  g.lineTo(0.075, fy + 0.1)
  g.lineTo(0, fy + 0.27)
  g.closePath()
  g.fillStyle = "#e8932e"
  g.fill()
  g.lineWidth = 0.04
  g.stroke()
  over(g, b, w, top, fy, er)
  g.restore()
}

/** What is worn on the body. */
function under(g: G, b: Build, w: number): void {
  g.save()
  switch (b.wears) {
    case "spots":
      for (const [x, y, r] of [[-0.42, 0.2, 0.08], [0.44, 0.3, 0.09], [-0.36, 0.6, 0.07], [0.34, 0.68, 0.06], [0.02, 0.76, 0.07]] as const) dot(g, x * b.wide, y, r, INK)
      break
    case "stripes":
      g.strokeStyle = "#4a2c10"
      g.lineWidth = 0.1
      for (const y of [0.32, 0.54, 0.76]) {
        g.beginPath()
        g.moveTo(-w * 0.5, y)
        g.quadraticCurveTo(0, y + 0.12, w * 0.5, y)
        g.stroke()
      }
      break
    case "apron":
      g.beginPath()
      g.moveTo(-0.3, 0.26)
      g.lineTo(0.3, 0.26)
      g.lineTo(0.42, 0.86)
      g.lineTo(-0.42, 0.86)
      g.closePath()
      g.fillStyle = "#a5673a"
      g.fill()
      g.strokeStyle = INK
      g.lineWidth = 0.04
      g.stroke()
      g.strokeRect(-0.13, 0.5, 0.26, 0.2)
      break
    case "scarf":
      g.strokeStyle = "#e85d3a"
      g.lineWidth = 0.17
      g.beginPath()
      g.moveTo(-w * 0.8, 0.12)
      g.quadraticCurveTo(0, 0.42, w * 0.8, 0.12)
      g.moveTo(w * 0.3, 0.26)
      g.lineTo(w * 0.42, 0.68)
      g.stroke()
      break
    case "ribbon":
      for (const s of [-1, 1]) oval(g, s * 0.15, 0.24, 0.15, 0.1, "#ffd46e", s * 0.4)
      dot(g, 0, 0.24, 0.07, "#e8a81c")
      break
    default:
      break
  }
  g.restore()
}

/** What is worn on the head. */
function over(g: G, b: Build, w: number, top: number, fy: number, er: number): void {
  g.save()
  g.strokeStyle = INK
  g.lineWidth = 0.045
  switch (b.wears) {
    case "shell":
      // Half an eggshell, still on.
      g.beginPath()
      g.moveTo(-0.42, top + 0.14)
      g.bezierCurveTo(-0.4, top - 0.4, 0.4, top - 0.4, 0.42, top + 0.14)
      for (let i = 1; i <= 6; i++) g.lineTo(0.42 - i * 0.14, top + (i % 2 ? 0.02 : 0.14))
      g.closePath()
      g.fillStyle = "#cfe6ea"
      g.fill()
      g.stroke()
      break
    case "leaf":
      oval(g, 0.08, top - 0.12, 0.26, 0.12, "#6fae45", -0.5)
      g.stroke()
      break
    case "flower":
      for (let i = 0; i < 5; i++) dot(g, 0.34 + Math.cos(i * 1.257) * 0.11, top + 0.06 + Math.sin(i * 1.257) * 0.11, 0.085, "#ffffff")
      dot(g, 0.34, top + 0.06, 0.08, "#e8683a")
      break
    case "specs":
      g.lineWidth = 0.06
      for (const s of [-1, 1]) {
        dot(g, s * er * 0.98, fy, er * 1.02)
        g.stroke()
      }
      break
    case "stripes":
      // A straw hat, like a hive.
      for (const [y, k] of [[0.06, 0.52], [-0.07, 0.4], [-0.19, 0.26], [-0.29, 0.12]] as const) {
        oval(g, 0, top + y, k, 0.09, "#f0c860")
        g.stroke()
      }
      break
    case "crystal":
      for (const [x, h] of [[-0.2, 0.22], [0, 0.36], [0.2, 0.24]] as const) {
        g.beginPath()
        g.moveTo(x - 0.09, top + 0.06)
        g.lineTo(x, top - h)
        g.lineTo(x + 0.09, top + 0.06)
        g.closePath()
        g.fillStyle = "#a8f5ea"
        g.fill()
        g.stroke()
      }
      break
    case "snow":
      g.beginPath()
      g.moveTo(-0.4, top + 0.1)
      g.quadraticCurveTo(0, top - 0.75, 0.42, top + 0.1)
      g.closePath()
      g.fillStyle = "#6fa8dc"
      g.fill()
      g.stroke()
      slab(g, -0.46, top + 0.02, 0.92, 0.16, 0.08)
      g.fillStyle = "#ffffff"
      g.fill()
      g.stroke()
      dot(g, 0.02, top - 0.36, 0.11, "#ffffff")
      g.stroke()
      break
    case "crown":
      g.beginPath()
      g.moveTo(-w * 0.4, top + 0.06)
      for (let i = 0; i <= 6; i++) g.lineTo(-w * 0.4 + (i * w * 0.8) / 6, top - (i % 2 ? 0.3 : 0.12))
      g.lineTo(w * 0.4, top + 0.06)
      g.closePath()
      g.fillStyle = "#ffcf4a"
      g.fill()
      g.stroke()
      break
    default:
      break
  }
  g.restore()
}

/** What it says, in a bubble over 0, 0 with its tail down there. */
export function drawSaid(g: G, text: string, px: number, alpha: number): void {
  g.save()
  g.globalAlpha *= alpha
  g.font = `800 ${px}px ${SERIF}`
  g.textAlign = "center"
  g.textBaseline = "middle"
  const w = g.measureText(text).width + px * 1.3
  slab(g, -w / 2, -px * 0.95, w, px * 1.9, px * 0.7)
  g.fillStyle = CREAM
  g.fill()
  g.strokeStyle = INK
  g.lineWidth = 2
  g.stroke()
  g.fillStyle = INK
  g.fillText(text, 0, px * 0.05)
  g.restore()
}
