// Frogs, drawn in code. The child's are bright, with one of twenty skins; the
// rival's are toads, deep in colour, bumpy and heavy-browed: two silhouettes
// and two brightnesses, so nobody needs colour to tell them apart.
//
// A frog's origin is where it sits; r is about half its width.

import type { BotId } from "../core/bots.ts"
import { fade, mix } from "./themes.ts"

type G = CanvasRenderingContext2D
type Mark = "none" | "stripe" | "spots" | "bands" | "speckle" | "moss" | "glass" | "stars" | "mask" | "warts" | "sides" | "stripes"

export type Skin = {
  readonly body: string
  readonly shade: string
  readonly belly: string
  readonly toes: string
  readonly iris: string
  readonly mark: Mark
  readonly ink: string
  readonly toad?: boolean
  /** What its body has that no other has: each kind of frog is its own shape, not only its own colour. */
  readonly shape?: "slit" | "tufts" | "clear" | "round" | "horns" | "webs" | "snout" | "tail" | "nose" | "pouch" | "tall" | "rider" | "pads" | "hump" | "knees" | "cheeks" | "feelers" | "low" | "ball"
}

export const FROG_SKINS: Record<string, Skin> = {
  leaf: { body: "#b9ea4e", shade: "#7dbb2c", belly: "#f6ffd9", toes: "#ffb347", iris: "#ffd84a", mark: "sides", ink: "#fff7b8" },
  lemon: { body: "#ffe04a", shade: "#e2ab1c", belly: "#fff8cf", toes: "#ffcb2e", iris: "#3a2a1c", mark: "none", ink: "#ffffff", shape: "tall" },
  berry: { body: "#ff6a5e", shade: "#cf3540", belly: "#ffd3c4", toes: "#5d8cff", iris: "#2a1c2a", mark: "speckle", ink: "#8f1f35", shape: "rider" },
  tomato: { body: "#ff8a4a", shade: "#db5426", belly: "#ffe9b8", toes: "#ff9d5c", iris: "#ffe27a", mark: "stripe", ink: "#d2461f", shape: "round" },
  milk: { body: "#eef3f4", shade: "#a9bcc6", belly: "#ffffff", toes: "#8fe0d8", iris: "#ffd86b", mark: "bands", ink: "#8b6b58", shape: "pads" },
  sky: { body: "#69c6ff", shade: "#2f86df", belly: "#d6f2ff", toes: "#4aa6f5", iris: "#1d2540", mark: "spots", ink: "#173a7c", shape: "hump" },
  wood: { body: "#e9b98a", shade: "#b9804f", belly: "#fff3df", toes: "#dda270", iris: "#ffcf66", mark: "mask", ink: "#6a3f28", shape: "knees" },
  redeye: { body: "#86e65a", shade: "#3fae3f", belly: "#ffffff", toes: "#ff8b2e", iris: "#ff3b30", mark: "sides", ink: "#4a7dff", shape: "slit" },
  moor: { body: "#a9c0ff", shade: "#6c86e6", belly: "#eef1ff", toes: "#93abff", iris: "#ffe08a", mark: "stripe", ink: "#dfe7ff", shape: "cheeks" },
  moss: { body: "#c3cf7a", shade: "#83944a", belly: "#eef1cf", toes: "#a9b765", iris: "#f2e6a0", mark: "moss", ink: "#7f9a48", shape: "tufts" },
  glass: { body: "#c9f5c4", shade: "#86cf9c", belly: "#f3fff2", toes: "#dcfbd2", iris: "#ffe27a", mark: "glass", ink: "#ff6f86", shape: "clear" },
  moon: { body: "#dcd3ff", shade: "#9a8be0", belly: "#ffffff", toes: "#fff0b8", iris: "#ffe9a0", mark: "stars", ink: "#fff6c9", shape: "feelers" },
  horned: { body: "#c8e08a", shade: "#7f9a3f", belly: "#fff6da", toes: "#d9a866", iris: "#ffcf5a", mark: "bands", ink: "#8a4f2c", shape: "horns" },
  flyer: { body: "#7fe3a8", shade: "#2fa578", belly: "#fff3b8", toes: "#ffd23f", iris: "#fff0a0", mark: "sides", ink: "#ffef9a", shape: "webs" },
  rainy: { body: "#f6dfb8", shade: "#c99f6a", belly: "#fffaf0", toes: "#ecc99a", iris: "#3a2a1c", mark: "mask", ink: "#b98a58", shape: "ball" },
  paradox: { body: "#9fdc6e", shade: "#4f9a5a", belly: "#fdf3c4", toes: "#86c46a", iris: "#ffd86b", mark: "stripe", ink: "#d8b34a", shape: "tail" },
  purple: { body: "#c99ae0", shade: "#8a5bb0", belly: "#f3e2fa", toes: "#b283cf", iris: "#2a1c2a", mark: "none", ink: "#ffffff", shape: "snout" },
  pinocchio: { body: "#e8c86a", shade: "#a98534", belly: "#fff7d8", toes: "#d3a94a", iris: "#ff9f6b", mark: "speckle", ink: "#7c5a1e", shape: "nose" },
  striped: { body: "#ffe14d", shade: "#d9a31e", belly: "#fff9d6", toes: "#f2c52e", iris: "#fff0a0", mark: "stripes", ink: "#2b2a22", shape: "low" },
  pouch: { body: "#d8b98f", shade: "#9a7448", belly: "#fff4e2", toes: "#c8a474", iris: "#ffd86b", mark: "spots", ink: "#8d6a3f", shape: "pouch" },
}

/** The rivals' toads: deep, each rival its own hue. */
export const TOAD_SKINS: Record<BotId, Skin> = {
  dabble: { body: "#8a5a2c", shade: "#5a3617", belly: "#d9a565", toes: "#734820", iris: "#ffd23f", mark: "warts", ink: "#b98042", toad: true },
  dozer: { body: "#7a4a5e", shade: "#4d2a3b", belly: "#c99aa8", toes: "#633a4c", iris: "#ffc9a0", mark: "warts", ink: "#a56e84", toad: true },
  zizz: { body: "#1f6f86", shade: "#0f4557", belly: "#7cc3cf", toes: "#185a6e", iris: "#ff9a5c", mark: "warts", ink: "#3b9cb4", toad: true },
  nibble: { body: "#7d3f27", shade: "#4e2315", belly: "#cf906c", toes: "#66311d", iris: "#ffe27a", mark: "warts", ink: "#aa6242", toad: true },
  mossback: { body: "#4a5630", shade: "#2b341a", belly: "#a3ae78", toes: "#3b4626", iris: "#ff9f43", mark: "warts", ink: "#76854d", toad: true },
  tumble: { body: "#8c2f3f", shade: "#581825", belly: "#dc8c8c", toes: "#722533", iris: "#ffe08a", mark: "warts", ink: "#b95a66", toad: true },
  duskwing: { body: "#47398c", shade: "#2a2059", belly: "#a096d6", toes: "#3a2e76", iris: "#ffcc4d", mark: "warts", ink: "#7365bb", toad: true },
  moonfin: { body: "#233a63", shade: "#121f3b", belly: "#8fa9d0", toes: "#1b2f52", iris: "#ff8a4c", mark: "warts", ink: "#4a6a9f", toad: true },
}

export type Face = {
  /** Where the eyes look, -1 to 1 each way. */
  lookX: number
  lookY: number
  /** 0 open, 1 shut. */
  blink: number
  mood: "calm" | "glad" | "wow" | "croak" | "sleepy"
}

export const CALM: Face = { lookX: 0, lookY: 0, blink: 0, mood: "calm" }

const seeded = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

function outline(g: G): void {
  // One line round body and eyes: a wide loaf with two bumps.
  g.beginPath()
  g.moveTo(-0.8, 0.22)
  g.bezierCurveTo(-0.92, -0.16, -0.78, -0.38, -0.7, -0.46)
  g.bezierCurveTo(-0.74, -0.86, -0.2, -0.92, -0.16, -0.54)
  g.quadraticCurveTo(0, -0.5, 0.16, -0.54)
  g.bezierCurveTo(0.2, -0.92, 0.74, -0.86, 0.7, -0.46)
  g.bezierCurveTo(0.78, -0.38, 0.92, -0.16, 0.8, 0.22)
  g.bezierCurveTo(0.72, 0.62, 0.36, 0.66, 0, 0.66)
  g.bezierCurveTo(-0.36, 0.66, -0.72, 0.62, -0.8, 0.22)
  g.closePath()
}

function toes(g: G, x: number, y: number, s: number, out: number): void {
  for (const k of [-1, 0, 1]) {
    g.beginPath()
    g.ellipse(x + (k * 0.115 + out * 0.03) * s, y + Math.abs(k) * -0.02 * s, 0.075 * s, 0.085 * s, 0, 0, Math.PI * 2)
    g.fill()
  }
}

/** What stands out past the body: behind it, before it is painted. */
function paintBehind(g: G, skin: Skin, rim: string): void {
  g.strokeStyle = rim
  g.lineWidth = 0.055
  g.lineJoin = "round"
  switch (skin.shape) {
    case "tufts":
      // A ragged edge of moss all round.
      for (let i = 0; i < 26; i++) {
        const a = Math.PI * (0.94 + (i / 25) * 1.12)
        const x = Math.cos(a) * 0.86
        const y = Math.sin(a) * 0.74 + 0.02
        g.fillStyle = i % 2 ? skin.shade : skin.body
        g.beginPath()
        g.arc(x, y, 0.085 + seeded(i + 3) * 0.05, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      return
    case "webs":
      // Feet like open fans.
      g.fillStyle = skin.toes
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * 0.6, 0.3)
        for (const [x, y] of [[1.02, 0.02], [0.99, 0.22], [1.08, 0.4], [0.95, 0.54], [0.96, 0.74], [0.72, 0.66]] as const) g.lineTo(s * x, y)
        g.closePath()
        g.fill()
        g.stroke()
      }
      return
    case "tail":
      // A bit of the tadpole it was.
      g.fillStyle = skin.shade
      g.beginPath()
      g.moveTo(0.5, 0.1)
      g.bezierCurveTo(0.96, 0.2, 1.06, -0.1, 0.94, -0.44)
      g.bezierCurveTo(1.12, -0.06, 1.12, 0.42, 0.6, 0.5)
      g.closePath()
      g.fill()
      g.stroke()
      return
    case "pouch":
      // Someone small looks out from behind.
      g.fillStyle = skin.body
      g.beginPath()
      g.ellipse(0, -0.68, 0.2, 0.24, 0, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      for (const s of [-1, 1]) {
        g.fillStyle = "#ffffff"
        g.beginPath()
        g.arc(s * 0.09, -0.8, 0.075, 0, Math.PI * 2)
        g.fill()
        g.stroke()
        g.fillStyle = "#15151f"
        g.beginPath()
        g.arc(s * 0.09, -0.79, 0.035, 0, Math.PI * 2)
        g.fill()
      }
      return
    case "rider": {
      // One of her tadpoles, on its way to a pool of its own.
      g.fillStyle = "#5a2440"
      g.beginPath()
      g.moveTo(0.1, -0.62)
      g.bezierCurveTo(0.2, -1.12, -0.26, -1.16, -0.28, -0.82)
      g.bezierCurveTo(-0.34, -1.0, -0.62, -1.12, -0.86, -0.98)
      g.bezierCurveTo(-0.66, -0.92, -0.52, -0.7, -0.24, -0.56)
      g.closePath()
      g.fill()
      g.stroke()
      g.fillStyle = "#ffffff"
      g.beginPath()
      g.arc(-0.01, -0.86, 0.065, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = "#15151f"
      g.beginPath()
      g.arc(0.005, -0.86, 0.034, 0, Math.PI * 2)
      g.fill()
      return
    }
    case "pads":
      // Arms wide, and a big round pad on every finger: it lives in the treetops.
      for (const s of [-1, 1]) {
        g.fillStyle = skin.body
        g.beginPath()
        g.moveTo(s * 0.62, 0.02)
        g.lineTo(s * 0.92, -0.22)
        g.lineTo(s * 0.98, -0.08)
        g.lineTo(s * 0.72, 0.24)
        g.closePath()
        g.fill()
        g.stroke()
        g.fillStyle = skin.toes
        for (const [x, y] of [[0.84, -0.44], [1.0, -0.3], [1.02, -0.08]] as const) {
          g.beginPath()
          g.arc(s * x, y, 0.1, 0, Math.PI * 2)
          g.fill()
          g.stroke()
        }
      }
      return
    case "slit":
      // One arm up a stem: it climbs by night.
      g.fillStyle = skin.body
      g.beginPath()
      g.moveTo(0.6, -0.02)
      g.quadraticCurveTo(0.98, -0.2, 0.86, -0.66)
      g.lineTo(1.0, -0.68)
      g.quadraticCurveTo(1.14, -0.1, 0.74, 0.2)
      g.closePath()
      g.fill()
      g.stroke()
      g.fillStyle = skin.toes
      for (const [x, y] of [[0.8, -0.8], [0.93, -0.88], [1.05, -0.78]] as const) {
        g.beginPath()
        g.arc(x, y, 0.075, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      return
    case "hump":
      // The high round back it is known by.
      g.fillStyle = skin.shade
      g.beginPath()
      g.moveTo(-0.62, -0.3)
      g.bezierCurveTo(-0.5, -1.22, 0.5, -1.22, 0.62, -0.3)
      g.closePath()
      g.fill()
      g.stroke()
      return
    case "knees":
      // Legs folded tall, ready for a long leap through the leaves.
      g.fillStyle = skin.shade
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * 0.5, 0.42)
        g.quadraticCurveTo(s * 0.74, -0.5, s * 0.96, -0.52)
        g.quadraticCurveTo(s * 1.12, -0.4, s * 0.98, 0.56)
        g.closePath()
        g.fill()
        g.stroke()
      }
      return
    case "cheeks":
      // Two round bubbles: how it sings.
      g.fillStyle = mix(skin.belly, skin.body, 0.25)
      for (const s of [-1, 1]) {
        g.beginPath()
        g.arc(s * 0.84, -0.04, 0.25, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      return
    case "feelers":
      // Two lights of its own.
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * 0.42, -0.6)
        g.quadraticCurveTo(s * 0.5, -1.0, s * 0.82, -0.94)
        g.stroke()
        g.fillStyle = "#fff2a0"
        g.beginPath()
        g.arc(s * 0.88, -0.92, 0.12, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      return
    case "ball":
      g.fillStyle = skin.shade
      g.beginPath()
      g.arc(0, -0.08, 0.92, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      return
    case "round":
      g.fillStyle = skin.shade
      g.beginPath()
      g.ellipse(0, 0.1, 0.98, 0.62, 0, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      return
  }
}

/** And over the face. */
function paintOver(g: G, skin: Skin): void {
  const rim = mix(skin.shade, "#10131c", 0.5)
  g.strokeStyle = rim
  g.lineWidth = 0.05
  g.lineJoin = "round"
  g.fillStyle = skin.body
  if (skin.shape === "horns") {
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(s * 0.27, -0.74)
      g.quadraticCurveTo(s * 0.5, -0.86, s * 0.64, -1.08)
      g.quadraticCurveTo(s * 0.72, -0.84, s * 0.66, -0.66)
      g.quadraticCurveTo(s * 0.46, -0.8, s * 0.27, -0.74)
      g.fill()
      g.stroke()
    }
  } else if (skin.shape === "nose") {
    g.beginPath()
    g.moveTo(-0.075, -0.22)
    g.quadraticCurveTo(-0.03, -0.5, 0.03, -0.62)
    g.quadraticCurveTo(0.06, -0.44, 0.075, -0.22)
    g.quadraticCurveTo(0, -0.17, -0.075, -0.22)
    g.fill()
    g.stroke()
  } else if (skin.shape === "snout") {
    g.fillStyle = mix(skin.belly, skin.body, 0.3)
    g.beginPath()
    g.ellipse(0, -0.24, 0.17, 0.12, 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.fillStyle = rim
    for (const s of [-1, 1]) {
      g.beginPath()
      g.arc(s * 0.06, -0.24, 0.025, 0, Math.PI * 2)
      g.fill()
    }
  }
}

/** Everything but the eyes and the mouth: painted once and kept. */
function paintBody(g: G, skin: Skin): void {
  const rim = mix(skin.shade, "#10131c", skin.toad ? 0.55 : 0.5)
  paintBehind(g, skin, rim)
  // Hind legs.
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    g.fillStyle = skin.toes
    g.strokeStyle = rim
    g.lineWidth = 0.07
    toes(g, 0.86, 0.56, 1.05, 1)
    g.beginPath()
    g.ellipse(0.72, 0.26, 0.27, 0.34, 0.35, 0, Math.PI * 2)
    g.fillStyle = skin.shade
    g.fill()
    g.stroke()
    g.restore()
  }
  outline(g)
  g.lineJoin = "round"
  g.lineWidth = 0.13
  g.strokeStyle = rim
  g.stroke()
  const body = g.createRadialGradient(-0.25, -0.5, 0.1, 0, 0, 1.15)
  body.addColorStop(0, mix(skin.body, "#ffffff", skin.toad ? 0.14 : 0.35))
  body.addColorStop(0.45, skin.body)
  body.addColorStop(1, skin.shade)
  g.fillStyle = body
  // The glass frog lets the pad show through.
  g.globalAlpha = skin.shape === "clear" ? 0.72 : 1
  if (skin.shape === "clear") {
    g.save()
    g.globalCompositeOperation = "destination-out"
    g.globalAlpha = 0.55
    g.fill()
    g.restore()
  }
  g.fill()
  g.globalAlpha = 1

  g.save()
  outline(g)
  g.clip()
  g.fillStyle = skin.belly
  g.globalAlpha = skin.toad ? 0.8 : 0.95
  g.beginPath()
  g.ellipse(0, 0.52, 0.5, 0.36, 0, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1
  paintMark(g, skin)
  g.restore()

  // Front feet.
  g.fillStyle = skin.toes
  g.strokeStyle = rim
  for (const s of [-1, 1]) {
    g.lineWidth = 0.05
    g.save()
    g.beginPath()
    g.ellipse(s * 0.32, 0.5, 0.115, 0.17, s * -0.2, 0, Math.PI * 2)
    g.fillStyle = skin.body
    g.fill()
    g.stroke()
    g.fillStyle = skin.toes
    toes(g, s * 0.34, 0.65, 1, s)
    g.restore()
  }
  if (!skin.toad) {
    g.fillStyle = "rgba(255, 110, 110, 0.32)"
    for (const s of [-1, 1]) {
      g.beginPath()
      g.ellipse(s * 0.58, 0.04, 0.12, 0.08, 0, 0, Math.PI * 2)
      g.fill()
    }
  }
  // A wet shine.
  g.fillStyle = `rgba(255, 255, 255, ${skin.toad ? 0.16 : 0.42})`
  g.beginPath()
  g.ellipse(-0.1, -0.4, 0.2, 0.06, -0.12, 0, Math.PI * 2)
  g.fill()
}

function paintMark(g: G, skin: Skin): void {
  g.fillStyle = skin.ink
  g.strokeStyle = skin.ink
  const dot = (x: number, y: number, r: number, squash = 1) => {
    g.beginPath()
    g.ellipse(x, y, r, r * squash, 0, 0, Math.PI * 2)
    g.fill()
  }
  switch (skin.mark) {
    case "none":
      return
    case "sides":
      g.lineWidth = 0.09
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * 0.72, -0.3)
        g.quadraticCurveTo(s * 0.9, 0.1, s * 0.6, 0.55)
        g.stroke()
      }
      return
    case "stripe":
      g.globalAlpha = 0.75
      g.beginPath()
      g.moveTo(-0.1, -0.6)
      g.quadraticCurveTo(0, -0.2, 0.1, -0.6)
      g.fill()
      for (const s of [-1, 1]) {
        g.beginPath()
        g.ellipse(s * 0.7, 0.12, 0.07, 0.32, s * -0.12, 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
      return
    case "spots":
      for (const [x, y, r] of [[0.02, -0.44, 0.09], [-0.7, -0.1, 0.12], [0.72, 0, 0.13], [-0.6, 0.3, 0.1], [0.58, 0.34, 0.09], [0.45, -0.72, 0.07], [-0.52, -0.74, 0.06]] as const) dot(x, y, r, 0.85)
      return
    case "stripes":
      g.lineWidth = 0.085
      for (const s of [-1, 1]) {
        for (const [x0, x1] of [[0.62, 0.42], [0.82, 0.64], [0.98, 0.86]] as const) {
          g.beginPath()
          g.moveTo(s * x0, -0.5)
          g.quadraticCurveTo(s * (x0 + 0.02), 0.05, s * x1, 0.62)
          g.stroke()
        }
        g.beginPath()
        g.moveTo(s * 0.1, -0.56)
        g.lineTo(s * 0.13, -0.32)
        g.stroke()
      }
      return
    case "speckle":
      g.globalAlpha = 0.6
      for (let i = 0; i < 26; i++) dot(seeded(i) * 1.6 - 0.8, seeded(i + 50) * 1.1 - 0.75, 0.025 + seeded(i + 90) * 0.02)
      g.globalAlpha = 1
      return
    case "bands":
      g.globalAlpha = 0.8
      g.lineWidth = 0.2
      g.beginPath()
      g.moveTo(-0.9, 0.12)
      g.quadraticCurveTo(-0.62, 0.02, -0.56, 0.4)
      g.moveTo(0.9, 0.12)
      g.quadraticCurveTo(0.62, 0.02, 0.56, 0.4)
      g.moveTo(-0.24, -0.5)
      g.quadraticCurveTo(0, -0.34, 0.24, -0.5)
      g.stroke()
      g.globalAlpha = 1
      return
    case "mask":
      for (const s of [-1, 1]) {
        g.beginPath()
        g.moveTo(s * 0.4, -0.4)
        g.quadraticCurveTo(s * 0.9, -0.42, s * 0.82, 0.14)
        g.quadraticCurveTo(s * 0.62, -0.06, s * 0.4, -0.4)
        g.fill()
      }
      return
    case "moss":
      for (let i = 0; i < 34; i++) {
        g.globalAlpha = 0.35 + seeded(i + 7) * 0.4
        dot(seeded(i) * 1.7 - 0.85, seeded(i + 31) * 0.95 - 0.78, 0.05 + seeded(i + 61) * 0.06, 0.8)
      }
      g.globalAlpha = 1
      return
    case "glass":
      g.globalAlpha = 0.75
      g.beginPath()
      g.moveTo(0.06, 0.6)
      g.bezierCurveTo(-0.16, 0.44, -0.04, 0.32, 0.06, 0.41)
      g.bezierCurveTo(0.16, 0.32, 0.28, 0.44, 0.06, 0.6)
      g.fill()
      g.globalAlpha = 0.5
      g.fillStyle = "#ffffff"
      for (let i = 0; i < 12; i++) dot(seeded(i + 4) * 1.4 - 0.7, seeded(i + 24) * 0.6 - 0.6, 0.03)
      g.globalAlpha = 1
      return
    case "stars":
      for (const [x, y, r] of [[0, -0.42, 0.1], [-0.68, 0.02, 0.1], [0.68, 0.1, 0.12], [-0.5, 0.34, 0.07], [0.5, -0.74, 0.06], [-0.46, -0.76, 0.05]] as const) star(g, x, y, r)
      return
    case "warts":
      for (const [x, y, r] of [[-0.66, -0.06, 0.08], [0.68, -0.02, 0.09], [-0.56, 0.26, 0.06], [0.6, 0.3, 0.06], [-0.04, -0.46, 0.06], [0.1, -0.38, 0.045], [0.5, -0.76, 0.05], [-0.54, -0.74, 0.05]] as const) {
        dot(x, y, r)
        g.fillStyle = mix(skin.ink, "#ffffff", 0.3)
        dot(x - r * 0.25, y - r * 0.3, r * 0.4)
        g.fillStyle = skin.ink
      }
      return
  }
}

export function star(g: G, x: number, y: number, r: number, points = 4): void {
  g.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2
    const d = i % 2 === 0 ? r : r * 0.42
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  g.closePath()
  g.fill()
}

const EYE = 0.45
const EYE_Y = -0.58

function paintFace(g: G, skin: Skin, face: Face): void {
  const wide = face.mood === "wow" ? 1.14 : 1
  for (const s of [-1, 1]) {
    const x = s * EYE
    if (face.blink > 0.82 || face.mood === "sleepy") {
      g.strokeStyle = mix(skin.shade, "#10131c", 0.6)
      g.lineWidth = 0.06
      g.lineCap = "round"
      g.beginPath()
      g.arc(x, EYE_Y - (face.mood === "glad" ? -0.03 : 0.05), 0.14, face.mood === "glad" ? Math.PI * 1.1 : Math.PI * 0.1, face.mood === "glad" ? Math.PI * 1.9 : Math.PI * 0.9)
      g.stroke()
      continue
    }
    const r = 0.2 * wide
    const dark = skin.iris === "#3a2a1c" || skin.iris === "#2a1c2a" || skin.iris === "#1d2540"
    g.fillStyle = dark ? "#ffffff" : mix(skin.iris, "#ffffff", 0.25)
    g.beginPath()
    g.arc(x, EYE_Y, r, 0, Math.PI * 2)
    g.fill()
    g.lineWidth = 0.035
    g.strokeStyle = "rgba(16, 19, 28, 0.55)"
    g.stroke()
    const px = x + face.lookX * 0.07
    const py = EYE_Y + face.lookY * 0.06
    g.fillStyle = dark ? skin.iris : "#15151f"
    g.beginPath()
    g.ellipse(px, py, (skin.shape === "slit" ? 0.045 : 0.125) * wide, (skin.toad ? 0.085 : 0.115) * wide, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "#ffffff"
    g.beginPath()
    g.arc(px - 0.04, py - 0.045, 0.042, 0, Math.PI * 2)
    g.fill()
    const lid = Math.max(face.blink, skin.toad ? 0.24 : 0)
    if (lid > 0.02) {
      g.save()
      g.beginPath()
      g.arc(x, EYE_Y, r + 0.03, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = skin.body
      g.save()
      g.translate(x, EYE_Y - r)
      if (skin.toad) g.rotate(s * 0.2)
      g.fillRect(-0.4, -0.3, 0.8, 0.3 + lid * r * 2)
      g.restore()
      g.restore()
    }
  }
  paintOver(g, skin)
  // The mouth.
  g.strokeStyle = mix(skin.shade, "#10131c", 0.68)
  g.lineCap = "round"
  g.lineWidth = 0.058
  if (face.mood === "wow") {
    g.fillStyle = "#5a2030"
    g.beginPath()
    g.ellipse(0, 0.03, 0.11, 0.13, 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  } else if (face.mood === "glad" || face.mood === "croak") {
    g.fillStyle = "#6a2436"
    g.beginPath()
    g.moveTo(-0.32, -0.1)
    g.quadraticCurveTo(0, face.mood === "croak" ? 0.42 : 0.3, 0.32, -0.1)
    g.quadraticCurveTo(0, 0.02, -0.32, -0.1)
    g.fill()
    g.stroke()
    g.fillStyle = "#ff8f98"
    g.beginPath()
    g.ellipse(0, 0.07, 0.12, 0.05, 0, 0, Math.PI * 2)
    g.fill()
  } else {
    g.beginPath()
    if (skin.toad) {
      g.moveTo(-0.36, -0.03)
      g.quadraticCurveTo(0, 0.05, 0.36, -0.05)
    } else {
      g.moveTo(-0.36, -0.12)
      g.quadraticCurveTo(0, 0.17, 0.36, -0.12)
    }
    g.stroke()
  }
}

const bodies = new Map<string, HTMLCanvasElement>()
const REACH = 1.12

function bodyOf(skin: Skin, r: number, scale: number): HTMLCanvasElement {
  const px = Math.max(8, Math.round(r * scale))
  const key = `${skin.body}${skin.mark}${skin.shape ?? ""}${px}`
  const known = bodies.get(key)
  if (known) return known
  if (bodies.size > 90) bodies.clear()
  const c = document.createElement("canvas")
  c.width = c.height = Math.ceil(px * REACH * 2)
  const g = c.getContext("2d")
  if (g) {
    g.translate(c.width / 2, c.height / 2)
    g.scale(px, px)
    paintBody(g, skin)
  }
  bodies.set(key, c)
  return c
}

/** A frog sitting at x, y. `stretch` above 1 is tall and thin, below 1 squashed; `scale` is the canvas's pixels per unit. */
export function drawFrog(g: G, skin: Skin, x: number, y: number, r: number, face: Face, options: { crown?: string | null; stretch?: number; tilt?: number; scale?: number; puff?: number; /** On its head, feet in the air. */ over?: boolean } = {}): void {
  const { crown = null, stretch = 1, tilt = 0, scale = 2, puff = 0, over = false } = options
  g.save()
  if (over) {
    g.translate(x, y)
    g.rotate(Math.PI)
    g.translate(-x, -y)
  }
  g.translate(x, y + r * 0.55)
  if (tilt) g.rotate(tilt)
  g.scale(1 / Math.sqrt(stretch), stretch)
  // Slim, and sitting up straight for all to see.
  if (skin.shape === "tall") g.scale(0.8, 1.16)
  // Long and flat: it would rather walk.
  else if (skin.shape === "low") g.scale(1.12, 0.8)
  g.translate(0, -r * 0.55)
  const body = bodyOf(skin, r, scale)
  if (puff > 0) {
    // The throat fills when it sings.
    g.fillStyle = mix(skin.belly, "#ffffff", 0.3)
    g.strokeStyle = fade(skin.shade, 0.8)
    g.lineWidth = r * 0.04
  }
  g.drawImage(body, -r * REACH, -r * REACH, r * REACH * 2, r * REACH * 2)
  if (puff > 0) {
    g.beginPath()
    g.ellipse(0, r * (0.34 + puff * 0.06), r * (0.2 + puff * 0.2), r * (0.12 + puff * 0.2), 0, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }
  g.scale(r, r)
  paintFace(g, skin, face)
  if (crown) drawCrown(g, crown, 0, -0.74, 0.44)
  g.restore()
}

// ─── What a frog wears when it has crossed ───────────────────────────────────

/** A crown standing on x, y, about s to each side. */
export function drawCrown(g: G, id: string, x: number, y: number, s: number): void {
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  g.lineJoin = "round"
  g.lineCap = "round"
  const dot = (cx: number, cy: number, r: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
  }
  const points = (from: string, to: string, edge: string, gems: readonly string[]) => {
    g.beginPath()
    g.moveTo(-0.72, 0.28)
    g.lineTo(-0.86, -0.52)
    g.lineTo(-0.42, -0.14)
    g.lineTo(0, -0.82)
    g.lineTo(0.42, -0.14)
    g.lineTo(0.86, -0.52)
    g.lineTo(0.72, 0.28)
    g.quadraticCurveTo(0, 0.48, -0.72, 0.28)
    g.closePath()
    const fill = g.createLinearGradient(0, -0.8, 0, 0.4)
    fill.addColorStop(0, from)
    fill.addColorStop(1, to)
    g.lineWidth = 0.18
    g.strokeStyle = edge
    g.stroke()
    g.fillStyle = fill
    g.fill()
    for (const [i, c] of gems.entries()) dot([-0.86, 0, 0.86, 0][i] as number, [-0.56, -0.86, -0.56, 0.06][i] as number, i === 3 ? 0.15 : 0.13, c)
  }
  switch (id) {
    case "daisy":
      for (let i = 0; i < 5; i++) {
        const a = -1.1 + i * 0.55
        const cx = Math.sin(a) * 0.86
        const cy = 0.32 - Math.cos(a) * 0.5
        // A shade under the petals, so they show on a white card too.
        for (let p = 0; p < 6; p++) {
          const b = (p / 6) * Math.PI * 2
          dot(cx + Math.cos(b) * 0.17, cy + Math.sin(b) * 0.17, 0.16, "#a9b8d6")
        }
        for (let p = 0; p < 6; p++) {
          const b = (p / 6) * Math.PI * 2
          dot(cx + Math.cos(b) * 0.17, cy + Math.sin(b) * 0.17, 0.125, "#ffffff")
        }
        dot(cx, cy, 0.12, "#ffc93c")
      }
      break
    case "leafy":
      for (const a of [-1.05, -0.55, 0, 0.55, 1.05]) {
        g.save()
        g.translate(Math.sin(a) * 0.62, 0.26 - Math.cos(a) * 0.12)
        g.rotate(a * 0.8)
        g.beginPath()
        g.moveTo(0, 0.12)
        g.quadraticCurveTo(-0.34, -0.36, 0, -0.92)
        g.quadraticCurveTo(0.34, -0.36, 0, 0.12)
        g.fillStyle = a === 0 ? "#7ed957" : "#4fb34a"
        g.strokeStyle = "#1f6b34"
        g.lineWidth = 0.09
        g.stroke()
        g.fill()
        g.restore()
      }
      dot(0, 0.2, 0.16, "#ff5d5d")
      break
    case "acorn":
      g.beginPath()
      g.moveTo(-0.86, 0.26)
      g.bezierCurveTo(-0.9, -0.7, 0.9, -0.7, 0.86, 0.26)
      g.quadraticCurveTo(0, 0.52, -0.86, 0.26)
      g.fillStyle = "#9a6236"
      g.strokeStyle = "#54301a"
      g.lineWidth = 0.13
      g.stroke()
      g.fill()
      g.strokeStyle = "#6f4224"
      g.lineWidth = 0.06
      for (const k of [-0.5, -0.17, 0.17, 0.5]) {
        g.beginPath()
        g.moveTo(k - 0.2, 0.32)
        g.lineTo(k + 0.16, -0.4)
        g.moveTo(k + 0.2, 0.32)
        g.lineTo(k - 0.16, -0.4)
        g.stroke()
      }
      g.strokeStyle = "#54301a"
      g.lineWidth = 0.18
      g.beginPath()
      g.moveTo(0, -0.46)
      g.quadraticCurveTo(0.04, -0.7, 0.2, -0.86)
      g.stroke()
      break
    case "toadstool":
      g.beginPath()
      g.moveTo(-0.98, 0.24)
      g.bezierCurveTo(-0.9, -0.96, 0.9, -0.96, 0.98, 0.24)
      g.quadraticCurveTo(0, 0.46, -0.98, 0.24)
      g.strokeStyle = "#7c1523"
      g.lineWidth = 0.13
      g.stroke()
      g.fillStyle = "#f04a4a"
      g.fill()
      for (const [cx, cy, r] of [[-0.46, -0.1, 0.17], [0.1, -0.38, 0.19], [0.58, 0, 0.14], [0.02, 0.14, 0.1]] as const) dot(cx, cy, r, "#fff6ea")
      break
    case "shell":
      for (const [i, a] of [-0.95, -0.48, 0, 0.48, 0.95].entries()) {
        const cx = Math.sin(a) * 0.72
        const cy = 0.1 - Math.cos(a) * 0.3
        g.beginPath()
        g.moveTo(cx, cy + 0.36)
        g.arc(cx, cy, 0.29, Math.PI * 0.85, Math.PI * 2.15)
        g.closePath()
        g.fillStyle = i % 2 ? "#ffd2e4" : "#c9f1ff"
        g.strokeStyle = "#5f6f9e"
        g.lineWidth = 0.08
        g.fill()
        g.stroke()
        g.beginPath()
        for (const k of [-0.14, 0, 0.14]) {
          g.moveTo(cx, cy + 0.32)
          g.lineTo(cx + k, cy - 0.2)
        }
        g.lineWidth = 0.035
        g.stroke()
      }
      dot(0, 0.32, 0.12, "#ffffff")
      break
    case "star":
      points("#fff3a8", "#ffb52e", "#8a4a10", ["#fff7d1", "#fff7d1", "#fff7d1", "#ff6a8a"])
      g.fillStyle = "#fffbe0"
      star(g, 0, -0.86, 0.36, 5)
      star(g, -0.86, -0.52, 0.24, 5)
      star(g, 0.86, -0.52, 0.24, 5)
      break
    case "boat":
      g.strokeStyle = "#4c6a94"
      g.lineWidth = 0.1
      g.beginPath()
      g.moveTo(-0.98, -0.12)
      g.lineTo(-0.34, -0.1)
      g.lineTo(0, -0.86)
      g.lineTo(0.34, -0.1)
      g.lineTo(0.98, -0.12)
      g.lineTo(0.56, 0.34)
      g.lineTo(-0.56, 0.34)
      g.closePath()
      g.stroke()
      g.fillStyle = "#ffffff"
      g.fill()
      g.fillStyle = "#cfe0f5"
      g.beginPath()
      g.moveTo(0, -0.86)
      g.lineTo(0.34, -0.1)
      g.lineTo(0, 0.34)
      g.closePath()
      g.fill()
      break
    case "bluebell":
      g.strokeStyle = "#2f7a3e"
      g.lineWidth = 0.09
      g.beginPath()
      g.moveTo(-0.7, 0.3)
      g.quadraticCurveTo(0, 0.42, 0.7, 0.3)
      g.stroke()
      for (const [cx, cy, turn] of [[-0.55, 0.02, -0.4], [0, -0.22, 0], [0.55, 0.02, 0.4]] as const) {
        g.save()
        g.translate(cx, cy)
        g.rotate(turn)
        g.beginPath()
        g.moveTo(-0.3, -0.42)
        g.lineTo(-0.14, -0.26)
        g.lineTo(0, -0.46)
        g.lineTo(0.14, -0.26)
        g.lineTo(0.3, -0.42)
        g.bezierCurveTo(0.28, 0.1, 0.16, 0.3, 0, 0.32)
        g.bezierCurveTo(-0.16, 0.3, -0.28, 0.1, -0.3, -0.42)
        g.closePath()
        g.strokeStyle = "#2e3f8f"
        g.stroke()
        g.fillStyle = "#7f9bff"
        g.fill()
        g.restore()
      }
      break
    case "teacup":
      g.strokeStyle = "#8a4660"
      g.lineWidth = 0.11
      g.beginPath()
      g.arc(0.68, -0.2, 0.22, -1.4, 1.5)
      g.stroke()
      g.beginPath()
      g.moveTo(-0.66, -0.6)
      g.lineTo(0.66, -0.6)
      g.bezierCurveTo(0.66, 0.1, 0.36, 0.28, 0, 0.28)
      g.bezierCurveTo(-0.36, 0.28, -0.66, 0.1, -0.66, -0.6)
      g.closePath()
      g.stroke()
      g.fillStyle = "#fff3f6"
      g.fill()
      dot(-0.26, -0.18, 0.12, "#ff9ec4")
      dot(0.14, -0.02, 0.1, "#ffc94a")
      dot(0.3, -0.36, 0.08, "#7fb8ff")
      g.beginPath()
      g.ellipse(0, 0.33, 0.66, 0.1, 0, 0, Math.PI * 2)
      g.fillStyle = "#ffd9e6"
      g.stroke()
      g.fill()
      break
    case "crescent":
      g.strokeStyle = "#3a3f86"
      g.lineWidth = 0.13
      g.beginPath()
      g.arc(0, -0.34, 0.58, Math.PI * 0.02, Math.PI * 0.98)
      g.quadraticCurveTo(0, 0.02, 0.58, -0.33)
      g.closePath()
      g.stroke()
      g.fillStyle = "#fff2c0"
      g.fill()
      g.fillStyle = "#ffffff"
      star(g, 0, -0.62, 0.24, 5)
      break
    case "sun": {
      g.fillStyle = "#ffb11f"
      g.strokeStyle = "#a4460d"
      g.lineWidth = 0.1
      g.beginPath()
      for (let i = 0; i <= 18; i++) {
        const a = Math.PI + (i / 18) * Math.PI
        const d = i % 2 === 0 ? 0.74 : 1.16
        g.lineTo(Math.cos(a) * d, 0.24 + Math.sin(a) * d)
      }
      g.closePath()
      g.stroke()
      g.fill()
      g.beginPath()
      g.arc(0, 0.24, 0.62, Math.PI, 0)
      g.closePath()
      g.fillStyle = "#ffe45c"
      g.fill()
      dot(0, 0, 0.14, "#ff6a3d")
      break
    }
    default:
      points("#ffe884", "#ffae1f", "#8a4a10", ["#fff4c4", "#fff4c4", "#fff4c4", "#ff5277"])
  }
  g.restore()
}
