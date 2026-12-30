// How each mountain looks: its colours (in the light of this time round), the
// landmark on its ridge, and the small things that lie about its deck. The
// first five palettes are in theme.ts. Drawn into the still bitmaps of
// backdrop.ts, so none of it costs a frame anything.

import { glow, mix, withAlpha } from "./sprites.ts"
import { PALETTES, type Palette } from "./theme.ts"

type Row = readonly [skyTop: string, skyMid: string, skyLow: string, far: string, mid: string, near: string, moon: string, glow: string, water: string, deck: string, stone: string, drift: Palette["drift"], snow?: string]

const ROWS: Readonly<Record<string, Row>> = {
  coral: ["#0f2a55", "#2f7fa8", "#ffc9a0", "#3f7f9a", "#2a5f7c", "#1a4058", "#fff0d0", "#ffc07a", "#4fe0e0", "#c9a070", "#e8a090", "snow"],
  dune: ["#3a1a4a", "#c9605a", "#ffcf80", "#b86a4a", "#8a4a3a", "#5a2e2e", "#fff0c0", "#ffb04a", "#4fd0c0", "#d0a060", "#d8b080", "embers"],
  bamboo: ["#0f2a30", "#3f8a6a", "#e8f0a0", "#4a9a6a", "#347a50", "#1f4a35", "#fffbd0", "#ffe08a", "#5ad8b8", "#a89048", "#8aa080", "petals"],
  crag: ["#14142e", "#3a4270", "#8a8ac0", "#4a4f7a", "#343a60", "#20243f", "#d8e0ff", "#ffe06a", "#5ab0f0", "#75686a", "#6a6f8a", "stars"],
  maple: ["#2e1638", "#a84a3a", "#ffb860", "#a8503a", "#7a382f", "#4a2424", "#ffeac0", "#ffb04a", "#48c0b8", "#a8683e", "#9a8070", "petals"],
  crystal: ["#1a1040", "#4a3a9a", "#a8e8f8", "#6a5ac0", "#4a3f90", "#2c2660", "#eafcff", "#8af0ff", "#6ae8ff", "#7a7ab0", "#8a90d0", "stars", "#d8f8ff"],
  mushroom: ["#1c1838", "#5a4080", "#f0a8b8", "#6a4a80", "#4c3868", "#2e2445", "#fff0e0", "#ff9ab0", "#7adcb0", "#8a6a50", "#7a7078", "fireflies"],
  lantern: ["#1a0f2e", "#7a2f4a", "#ffa850", "#6a2f48", "#4c2238", "#301626", "#ffd890", "#ffa040", "#4ab8b0", "#94553a", "#7a6068", "embers"],
  aurora: ["#081830", "#1f6a78", "#90f0c0", "#2f6a80", "#234e66", "#163448", "#f0fff8", "#b0ffd8", "#60e0e0", "#70808a", "#80a0b0", "snow", "#eafff8"],
  rain: ["#1e2a3e", "#4a6a85", "#b8d0d8", "#56758a", "#40596e", "#2a3c4c", "#e0ecf4", "#ffd890", "#5ac0e0", "#7c6e5e", "#7c8c94", "snow"],
  lava: ["#1e0a18", "#8a1f28", "#ff8a30", "#5a2230", "#3e1822", "#260e16", "#ffc890", "#ff7a30", "#3ac0b8", "#6a4640", "#5a464c", "embers"],
  ridge: ["#141a38", "#3f5a80", "#d0c0e0", "#4a5a88", "#38486e", "#242f4c", "#f4f0ff", "#ffd8a0", "#5ac8d8", "#8a7060", "#78809a", "fireflies"],
  sunflower: ["#2a2050", "#c0703a", "#ffe070", "#a87838", "#6a7a38", "#3e4e28", "#fff4c0", "#ffd040", "#50d0b8", "#c09048", "#a89868", "petals"],
  glacier: ["#0a2040", "#3080b0", "#d8f4ff", "#70a8c8", "#4a80a8", "#2c5478", "#ffffff", "#ffe0a0", "#50d0f0", "#8aa0b0", "#a8c8d8", "snow", "#ffffff"],
  cherry: ["#3a2458", "#c06a98", "#ffe0e0", "#a86a98", "#7e4e7c", "#523454", "#fff4f0", "#ffb0b8", "#68d8d0", "#b07860", "#b098a8", "petals"],
  moon: ["#02020c", "#0c1030", "#28305c", "#a8a8c0", "#80809c", "#56566e", "#6ab8ff", "#fff0b0", "#8ad8ff", "#b4b4c8", "#c4c4d4", "stars"],
}

const LIGHT: Readonly<Record<string, { top: string; mid: string; low: string; k: number; drift?: Palette["drift"]; snow?: string }>> = {
  dawn: { top: "#7ab0e8", mid: "#ffc0b0", low: "#fff0c8", k: 0.66 },
  snow: { top: "#8098c0", mid: "#c8d8ec", low: "#ffffff", k: 0.55, drift: "snow", snow: "#ffffff" },
  bloom: { top: "#5a8ad8", mid: "#ffa8d0", low: "#e8ffd0", k: 0.5, drift: "petals" },
}

const made = new Map<string, Palette>()

/** The colours of a look: a place's id, and after a colon the light it is in. */
export function paletteOf(look: string): Palette {
  let pal = made.get(look)
  if (pal) return pal
  const [id = "ember", light = ""] = look.split(":")
  const row = ROWS[id]
  pal = row
    ? { skyTop: row[0], skyMid: row[1], skyLow: row[2], far: row[3], mid: row[4], near: row[5], snow: row[12] ?? null, moon: row[6], glow: row[7], water: row[8], waterDeep: mix(row[8], "#104060", 0.45), deck: row[9], deckDark: mix(row[9], "#2a1420", 0.38), stone: row[10], stoneDark: mix(row[10], "#201828", 0.36), drift: row[11] }
    : (PALETTES[id] ?? (PALETTES["ember"] as Palette))
  const l = LIGHT[light]
  if (l) {
    const up = (c: string, to: string, k: number) => mix(c, to, k)
    pal = {
      ...pal,
      skyTop: up(pal.skyTop, l.top, l.k),
      skyMid: up(pal.skyMid, l.mid, l.k),
      skyLow: up(pal.skyLow, l.low, l.k),
      far: up(pal.far, l.mid, 0.35),
      mid: up(pal.mid, l.mid, 0.22),
      near: up(pal.near, l.top, 0.15),
      deck: up(pal.deck, l.low, 0.22),
      deckDark: up(pal.deckDark, l.low, 0.12),
      stone: up(pal.stone, l.low, 0.25),
      drift: l.drift ?? pal.drift,
      snow: l.snow ?? pal.snow,
    }
  }
  made.set(look, pal)
  return pal
}

const ell = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, c: string, rot = 0) => {
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
  g.fill()
}
const poly = (g: CanvasRenderingContext2D, c: string, ...p: number[]) => {
  g.fillStyle = c
  g.beginPath()
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] as number, p[i + 1] as number)
  g.closePath()
  g.fill()
}

/** A place's landmark, its foot at (x, y), `s` tall: what a child knows it by from far off. */
export function paintLandmark(g: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, pal: Palette): void {
  const dark = mix(pal.far, pal.near, 0.55)
  const lit = mix(pal.far, "#ffffff", 0.35)
  g.save()
  g.translate(x, y)
  switch (id) {
    case "ember":
    case "lava": {
      // A cone with a lit side, a glowing mouth and warm streaks down it.
      g.drawImage(glow("#ff8a3a"), -s * 0.32, -s * 1.12, s * 0.64, s * 0.64)
      poly(g, mix(pal.far, "#ffffff", 0.22), -s * 0.75, s * 0.1, -s * 0.12, -s * 0.8, s * 0.12, -s * 0.8, s * 0.75, s * 0.1)
      poly(g, dark, s * 0.02, s * 0.1, s * 0.04, -s * 0.76, s * 0.12, -s * 0.8, s * 0.75, s * 0.1)
      ell(g, 0, -s * 0.8, s * 0.12, s * 0.026, "#ffd07a")
      // Down the cone only: on an upright phone the hill in front hides the cone's lower half.
      const long = id === "lava" ? 0.6 : 0.42
      // One stream winding down, and two that ran over the lip and stopped.
      g.strokeStyle = "#ff7a2a"
      g.lineCap = "round"
      g.lineWidth = s * 0.045
      g.beginPath()
      g.moveTo(0, -s * 0.79)
      g.bezierCurveTo(-s * 0.07, -s * (0.79 - 0.2 * long), s * 0.09, -s * (0.79 - 0.36 * long), s * 0.02, -s * (0.79 - 0.62 * long))
      g.stroke()
      g.lineWidth = s * 0.03
      g.beginPath()
      g.moveTo(-s * 0.08, -s * 0.78)
      g.lineTo(-s * 0.105, -s * 0.72)
      g.moveTo(s * 0.08, -s * 0.78)
      g.lineTo(s * 0.105, -s * 0.735)
      g.stroke()
      break
    }
    case "glacier": {
      // A great arch of ice.
      const ice = mix(pal.water, "#ffffff", 0.55)
      g.lineCap = "round"
      for (const [c, w, off] of [
        [mix(pal.water, pal.far, 0.25), 0.3, 0.03],
        [ice, 0.2, 0],
      ] as const) {
        g.strokeStyle = c
        g.lineWidth = s * w
        g.beginPath()
        g.moveTo((-0.42 + off) * s, 0)
        g.bezierCurveTo((-0.4 + off) * s, -s * 0.95, (0.36 + off) * s, -s * 1.05, (0.42 + off) * s, 0)
        g.stroke()
      }
      for (const [dx, h] of [
        [-0.12, 0.16],
        [0.02, 0.24],
        [0.14, 0.14],
      ] as const)
        poly(g, "#ffffff", (dx - 0.03) * s, -s * 0.66, dx * s, -s * (0.66 - h), (dx + 0.03) * s, -s * 0.66)
      break
    }
    case "crystal": {
      // A cave mouth, with crystals alight inside.
      ell(g, 0, -s * 0.28, s * 0.62, s * 0.6, dark)
      ell(g, 0, -s * 0.2, s * 0.4, s * 0.42, mix(pal.skyTop, "#000000", 0.3))
      g.drawImage(glow(pal.glow), -s * 0.5, -s * 0.7, s, s)
      for (const [dx, h, c] of [
        [-0.2, 0.32, "#c8a8ff"],
        [0, 0.48, "#a8f4ff"],
        [0.19, 0.28, "#ffb8e8"],
      ] as const)
        poly(g, c, (dx - 0.07) * s, s * 0.05, (dx - 0.05) * s, -h * s * 0.8, dx * s, -h * s, (dx + 0.05) * s, -h * s * 0.75, (dx + 0.07) * s, s * 0.05)
      break
    }
    case "frost":
      for (const [dx, h, w] of [
        [-0.3, 0.6, 0.14],
        [0.05, 1, 0.17],
        [0.36, 0.7, 0.13],
      ] as const) {
        poly(g, mix(pal.water, "#ffffff", 0.45), (dx - w) * s, 0, (dx - w * 0.7) * s, -h * s * 0.8, dx * s, -h * s, dx * s, 0)
        poly(g, mix(pal.water, pal.far, 0.3), dx * s, 0, dx * s, -h * s, (dx + w * 0.7) * s, -h * s * 0.75, (dx + w) * s, 0)
      }
      break
    case "moss": {
      // A little house under a mossy hill, a light in its round door.
      ell(g, 0, 0, s * 0.62, s * 0.62, "#4f9a5a")
      ell(g, -s * 0.18, -s * 0.12, s * 0.34, s * 0.36, "#66b46a")
      ell(g, 0, -s * 0.06, s * 0.18, s * 0.2, "#5a3a2a")
      ell(g, 0, -s * 0.06, s * 0.14, s * 0.16, pal.glow)
      for (const [dx, dy] of [
        [-0.36, -0.36],
        [0.3, -0.44],
        [0.05, -0.56],
      ] as const)
        ell(g, dx * s, dy * s, s * 0.04, s * 0.04, "#fff0b0")
      g.fillStyle = "#7a5a4a"
      g.fillRect(s * 0.24, -s * 0.82, s * 0.1, s * 0.3)
      break
    }
    case "bamboo":
      for (let i = 0; i < 6; i++) {
        const bx = (i - 2.5) * s * 0.16
        const h = s * (0.7 + ((i * 37) % 10) / 30)
        g.fillStyle = i % 2 ? "#5aa860" : "#3f8a50"
        g.fillRect(bx, -h, s * 0.045, h)
        for (let k = 1; k < 4; k++) ell(g, bx + s * 0.09 * (k % 2 ? 1 : -1), -h * (0.4 + k * 0.17), s * 0.1, s * 0.03, "#7fd07a", k % 2 ? -0.5 : 0.5)
      }
      break
    case "cloud": {
      // A castle standing on a cloud.
      for (const [dx, w, h] of [
        [-0.26, 0.16, 0.5],
        [0.02, 0.2, 0.78],
        [0.28, 0.15, 0.44],
      ] as const) {
        g.fillStyle = "#fff0f8"
        g.fillRect((dx - w / 2) * s, -(h + 0.2) * s, w * s, h * s)
        poly(g, "#ff9ac0", (dx - w * 0.75) * s, -(h + 0.2) * s, dx * s, -(h + 0.46) * s, (dx + w * 0.75) * s, -(h + 0.2) * s)
        g.fillStyle = pal.glow
        g.fillRect((dx - 0.025) * s, -(h + 0.06) * s, s * 0.05, s * 0.09)
      }
      for (const [dx, rx] of [
        [-0.34, 0.3],
        [0.3, 0.32],
        [0, 0.42],
      ] as const)
        ell(g, dx * s, -s * 0.16, rx * s, s * 0.15, "#ffffff")
      break
    }
    case "cherry":
      // Two trees leaning together over a bridge.
      g.strokeStyle = "#c8403a"
      g.lineWidth = s * 0.06
      g.beginPath()
      g.arc(0, s * 0.28, s * 0.5, Math.PI * 1.2, Math.PI * 1.8)
      g.stroke()
      for (const f of [-1, 1]) {
        g.strokeStyle = "#5a3a34"
        g.lineWidth = s * 0.07
        g.beginPath()
        g.moveTo(f * s * 0.46, 0)
        g.quadraticCurveTo(f * s * 0.5, -s * 0.4, f * s * 0.2, -s * 0.62)
        g.stroke()
        for (const [dx, dy, rad] of [
          [0.2, -0.66, 0.2],
          [0.42, -0.58, 0.18],
          [0.3, -0.82, 0.17],
        ] as const)
          ell(g, f * dx * s, dy * s, rad * s, rad * s * 0.8, f > 0 ? "#ffb8d0" : "#ffa0c4")
      }
      break
    case "maple": {
      // One great tree.
      const leaf = "#ff7a3a"
      poly(g, "#5a3a34", -s * 0.06, 0, -s * 0.03, -s * 0.5, s * 0.03, -s * 0.5, s * 0.07, 0)
      for (const [dx, dy, r] of [
        [-0.24, -0.55, 0.2],
        [0.22, -0.58, 0.22],
        [0, -0.78, 0.26],
        [-0.02, -0.52, 0.2],
      ] as const)
        ell(g, dx * s, dy * s, r * s, r * s * 0.8, mix(leaf, "#ffffff", (r - 0.2) * 3))
      break
    }
    case "moon":
      // Home, blue and far, over the edge of the Moon.
      g.drawImage(glow("#8ad0ff"), -s * 0.75, -s * 1.35, s * 1.5, s * 1.5)
      ell(g, 0, -s * 0.6, s * 0.4, s * 0.4, "#3f8ae0")
      ell(g, -s * 0.12, -s * 0.72, s * 0.16, s * 0.1, "#6fd08a", 0.4)
      ell(g, s * 0.16, -s * 0.5, s * 0.14, s * 0.12, "#6fd08a", -0.5)
      ell(g, s * 0.02, -s * 0.88, s * 0.18, s * 0.05, "#ffffff")
      ell(g, -s * 0.1, -s * 0.32, s * 0.2, s * 0.05, "#e8f6ff")
      break
    case "star":
      // A tower with a dome and a slit of light.
      g.fillStyle = dark
      g.fillRect(-s * 0.16, -s * 0.6, s * 0.32, s * 0.6)
      g.beginPath()
      g.arc(0, -s * 0.6, s * 0.2, Math.PI, 0)
      g.fill()
      poly(g, "#fff3b0", -s * 0.02, -s * 0.62, s * 0.05, -s * 0.8, s * 0.09, -s * 0.78, s * 0.03, -s * 0.6)
      break
    case "coral":
      // A lighthouse.
      poly(g, "#fff4ea", -s * 0.12, 0, -s * 0.08, -s * 0.75, s * 0.08, -s * 0.75, s * 0.12, 0)
      for (const k of [0.15, 0.45]) poly(g, "#ff7a6a", -s * 0.115, -s * k, -s * 0.1, -s * (k + 0.15), s * 0.1, -s * (k + 0.15), s * 0.115, -s * k)
      g.drawImage(glow("#fff0a0"), -s * 0.4, -s * 1.22, s * 0.8, s * 0.8)
      ell(g, 0, -s * 0.82, s * 0.07, s * 0.07, "#fff6c0")
      break
    case "dune":
      for (const [dx, h] of [
        [-0.25, 0.6],
        [0.2, 0.9],
      ] as const) {
        poly(g, lit, (dx - h * 0.55) * s, 0, dx * s, -h * s, dx * s, 0)
        poly(g, dark, dx * s, 0, dx * s, -h * s, (dx + h * 0.55) * s, 0)
      }
      break
    case "crag":
      poly(g, dark, -s * 0.4, 0, -s * 0.2, -s * 0.9, 0, -s * 0.5, s * 0.15, -s, s * 0.45, 0)
      poly(g, "#ffe86a", s * 0.35, -s * 1.15, s * 0.2, -s * 0.8, s * 0.3, -s * 0.8, s * 0.2, -s * 0.5, s * 0.46, -s * 0.88, s * 0.35, -s * 0.88)
      break
    case "mushroom":
      for (const [dx, h, c] of [
        [-0.28, 0.55, "#ff9a7a"],
        [0.14, 0.95, "#e85a7a"],
      ] as const) {
        poly(g, "#fff0dc", (dx - 0.06) * s, 0, (dx - 0.04) * s, -h * s * 0.8, (dx + 0.04) * s, -h * s * 0.8, (dx + 0.06) * s, 0)
        g.fillStyle = c
        g.beginPath()
        g.ellipse(dx * s, -h * s * 0.72, h * s * 0.36, h * s * 0.3, 0, Math.PI, 0)
        g.fill()
        for (const k of [-0.18, 0.02, 0.17]) ell(g, (dx + k * h) * s, -h * s * (0.86 - Math.abs(k) * 0.3), s * 0.035, s * 0.03, "#fff6ea")
      }
      break
    case "lantern":
      for (let i = 0; i < 5; i++) {
        const lx = (i - 2) * s * 0.22
        const ly = -s * (0.45 + ((i * 53) % 10) / 16)
        g.drawImage(glow("#ffb04a"), lx - s * 0.2, ly - s * 0.2, s * 0.4, s * 0.4)
        ell(g, lx, ly, s * 0.06, s * 0.08, "#ffcf7a")
      }
      break
    case "aurora":
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = withAlpha(["#8affc8", "#8ad0ff", "#e0a0ff"][i] as string, 0.4)
        g.lineWidth = s * 0.14
        g.beginPath()
        g.moveTo(-s * 0.7, -s * (0.7 + i * 0.16))
        g.bezierCurveTo(-s * 0.2, -s * (1.1 + i * 0.16), s * 0.3, -s * (0.5 + i * 0.16), s * 0.9, -s * (0.95 + i * 0.14))
        g.stroke()
      }
      break
    case "rain":
      g.strokeStyle = withAlpha("#d8f0ff", 0.75)
      g.lineWidth = Math.max(1, s * 0.03)
      ell(g, -s * 0.12, -s * 0.85, s * 0.3, s * 0.14, "#dce8f0")
      ell(g, s * 0.16, -s * 0.9, s * 0.24, s * 0.16, "#c4d4e0")
      for (let i = 0; i < 6; i++) {
        g.beginPath()
        g.moveTo((i - 2.5) * s * 0.11, -s * 0.66)
        g.lineTo((i - 2.8) * s * 0.11, -s * 0.4)
        g.stroke()
      }
      break
    case "sunflower":
      for (const [dx, h] of [
        [-0.3, 0.6],
        [0, 0.9],
        [0.3, 0.7],
      ] as const) {
        g.fillStyle = "#4a8a3a"
        g.fillRect(dx * s - s * 0.015, -h * s, s * 0.03, h * s)
        for (let k = 0; k < 9; k++) ell(g, dx * s + Math.cos((k * Math.PI) / 4.5) * s * 0.09, -h * s + Math.sin((k * Math.PI) / 4.5) * s * 0.09, s * 0.05, s * 0.05, "#ffd23a")
        ell(g, dx * s, -h * s, s * 0.065, s * 0.065, "#7a4a2a")
      }
      break
    default:
      break
  }
  // It stands on a rise of the near ridge, so its foot is never a straight cut.
  if (id !== "aurora" && id !== "rain" && id !== "lantern" && id !== "ridge") ell(g, 0, s * 0.8, s * 1.25, s * 0.95, pal.mid)
  g.restore()
}

/** A small thing that belongs to a place, on its deck. */
export function paintProp(g: CanvasRenderingContext2D, id: string, light: string, x: number, y: number, s: number, k: number, pal: Palette): void {
  g.save()
  g.translate(x, y)
  ell(g, 0, 0, s * 0.42, s * 0.1, "rgba(20,10,30,0.18)")
  if (light === "snow" || id === "frost" || id === "glacier") {
    ell(g, 0, -s * 0.08, s * 0.4, s * 0.2, "#f4faff")
    ell(g, s * 0.12, -s * 0.18, s * 0.2, s * 0.14, "#ffffff")
  } else if (light === "bloom" || id === "cherry" || id === "cloud" || id === "sunflower") {
    const c = id === "sunflower" ? "#ffd23a" : k % 2 ? "#ff9ac8" : "#fff0f6"
    for (const dx of [-0.2, 0.05, 0.26]) {
      g.fillStyle = "#5aa850"
      g.fillRect(dx * s, -s * 0.3, s * 0.03, s * 0.3)
      for (let a = 0; a < 5; a++) ell(g, dx * s + s * 0.015 + Math.cos(a * 1.257) * s * 0.07, -s * 0.34 + Math.sin(a * 1.257) * s * 0.07, s * 0.05, s * 0.05, c)
      ell(g, dx * s + s * 0.015, -s * 0.34, s * 0.04, s * 0.04, "#ffb84a")
    }
  } else if (id === "coral") {
    poly(g, "#ffb8a0", -s * 0.22, 0, -s * 0.28, -s * 0.2, -s * 0.12, -s * 0.36, s * 0.08, -s * 0.36, s * 0.24, -s * 0.2, s * 0.18, 0)
    g.strokeStyle = "#e88a7a"
    g.lineWidth = Math.max(1, s * 0.025)
    for (const dx of [-0.12, 0, 0.1]) {
      g.beginPath()
      g.moveTo(-s * 0.02, 0)
      g.lineTo(dx * 1.4 * s - s * 0.02, -s * 0.32)
      g.stroke()
    }
  } else if (id === "mushroom") {
    g.fillStyle = "#fff0dc"
    g.fillRect(-s * 0.05, -s * 0.22, s * 0.1, s * 0.22)
    g.fillStyle = k % 2 ? "#e85a7a" : "#ff9a5a"
    g.beginPath()
    g.ellipse(0, -s * 0.2, s * 0.24, s * 0.2, 0, Math.PI, 0)
    g.fill()
    for (const dx of [-0.1, 0.07]) ell(g, dx * s, -s * 0.29, s * 0.035, s * 0.03, "#fff6ea")
  } else if (id === "maple") {
    for (let i = 0; i < 6; i++) ell(g, (((i * 41) % 10) / 10 - 0.5) * s * 0.7, -s * 0.03 - (i % 3) * s * 0.05, s * 0.09, s * 0.05, ["#ff7a3a", "#ffb04a", "#d84a3a"][i % 3] as string, i)
  } else if (id === "crystal" || id === "star" || id === "moon") {
    for (const [dx, h] of [
      [-0.15, 0.26],
      [0.06, 0.42],
      [0.22, 0.2],
    ] as const)
      poly(g, mix(pal.water, "#ffffff", 0.2 + h), (dx - 0.07) * s, 0, (dx - 0.04) * s, -h * s * 0.8, dx * s, -h * s, (dx + 0.06) * s, -h * s * 0.7, (dx + 0.07) * s, 0)
  } else if (id === "lantern") {
    g.fillStyle = mix(pal.stone, "#ffffff", 0.2)
    g.fillRect(-s * 0.06, -s * 0.24, s * 0.12, s * 0.24)
    g.drawImage(glow("#ffb04a"), -s * 0.35, -s * 0.68, s * 0.7, s * 0.7)
    g.fillStyle = "#ffd890"
    g.fillRect(-s * 0.1, -s * 0.4, s * 0.2, s * 0.16)
    poly(g, pal.stoneDark, -s * 0.18, -s * 0.4, 0, -s * 0.54, s * 0.18, -s * 0.4)
  } else if (id === "bamboo" || id === "moss") {
    for (let i = 0; i < 5; i++) poly(g, i % 2 ? "#6fc06a" : "#4f9a54", (i - 2) * s * 0.09, 0, (i - 2) * s * 0.17, -s * (0.3 + (i % 2) * 0.1), (i - 2) * s * 0.09 + s * 0.06, 0)
  } else if (id === "rain") {
    ell(g, 0, 0, s * 0.42, s * 0.13, withAlpha("#a8e0ff", 0.75))
    ell(g, -s * 0.08, -s * 0.02, s * 0.18, s * 0.04, withAlpha("#ffffff", 0.6))
  } else {
    // Warm stones.
    ell(g, -s * 0.12, -s * 0.09, s * 0.2, s * 0.13, pal.stone)
    ell(g, s * 0.14, -s * 0.07, s * 0.15, s * 0.1, mix(pal.stone, "#ffffff", 0.15))
    ell(g, 0, -s * 0.21, s * 0.13, s * 0.09, mix(pal.stone, "#ffffff", 0.28))
    if (id === "lava" || id === "ember") g.drawImage(glow("#ff8a4a"), -s * 0.25, -s * 0.3, s * 0.5, s * 0.4)
  }
  g.restore()
}

/**
 * The Great Sleeper across the far ridge, `w` wide with its back at (x, y):
 * so big that it was a mountain. Clean parts shine green-gold; the rest is
 * dark with soot. Awake, its eye is open and it smiles.
 */
export function paintSleeper(g: CanvasRenderingContext2D, x: number, y: number, w: number, clean: number, breath: number, pal: Palette): void {
  const s = w / 2
  const soot = mix(pal.near, "#1a1428", 0.3)
  const col = (part: number) => (clean > part ? "#5ac8a0" : soot)
  const lit = (part: number) => (clean > part ? "#d8f8c8" : mix(soot, pal.moon, 0.3))
  g.save()
  g.translate(x, y)
  g.scale(1, 1 + breath * 0.02)
  // Tail, wrapping round the front.
  g.strokeStyle = col(0)
  g.lineCap = "round"
  g.lineWidth = s * 0.13
  g.beginPath()
  g.moveTo(-s * 0.55, -s * 0.08)
  g.quadraticCurveTo(-s * 1.02, -s * 0.02, -s * 0.94, -s * 0.24)
  g.stroke()
  // Body.
  ell(g, -s * 0.12, -s * 0.12, s * 0.6, s * 0.32, col(2))
  for (let i = 0; i < 7; i++) {
    const a = -s * 0.56 + i * s * 0.145
    const top = -s * 0.12 - Math.sqrt(Math.max(0, 1 - ((a + s * 0.12) / (s * 0.6)) ** 2)) * s * 0.32
    poly(g, lit(2), a - s * 0.06, top + s * 0.03, a, top - s * 0.1, a + s * 0.06, top + s * 0.03)
  }
  // Moonlight along its back.
  g.strokeStyle = withAlpha(pal.moon, clean > 2 ? 0.7 : 0.4)
  g.lineWidth = Math.max(1.5, s * 0.016)
  g.beginPath()
  g.ellipse(-s * 0.12, -s * 0.12, s * 0.6, s * 0.32, 0, Math.PI * 1.04, Math.PI * 1.96)
  g.stroke()
  // Wing, folded.
  g.fillStyle = clean > 1 ? "#3fa890" : mix(soot, "#000000", 0.15)
  g.beginPath()
  g.moveTo(s * 0.12, -s * 0.2)
  g.quadraticCurveTo(-s * 0.2, -s * 0.62, -s * 0.6, -s * 0.3)
  g.quadraticCurveTo(-s * 0.36, -s * 0.3, -s * 0.3, -s * 0.12)
  g.quadraticCurveTo(-s * 0.08, -s * 0.22, s * 0.12, -s * 0.2)
  g.fill()
  // Neck and head, resting.
  g.strokeStyle = col(3)
  g.lineWidth = s * 0.2
  g.beginPath()
  g.moveTo(s * 0.34, -s * 0.14)
  g.quadraticCurveTo(s * 0.5, -s * 0.34, s * 0.64, -s * 0.16)
  g.stroke()
  for (const dx of [0.6, 0.74]) poly(g, clean > 4 ? "#fff2c0" : mix(soot, "#ffffff", 0.2), dx * s, -s * 0.26, (dx - 0.1) * s, -s * 0.52, (dx + 0.07) * s, -s * 0.28)
  ell(g, s * 0.7, -s * 0.15, s * 0.19, s * 0.15, col(5))
  ell(g, s * 0.86, -s * 0.1, s * 0.12, s * 0.09, col(5))
  g.strokeStyle = "#1c1430"
  g.lineWidth = Math.max(1.5, s * 0.02)
  g.beginPath()
  if (clean > 5) {
    ell(g, s * 0.73, -s * 0.19, s * 0.045, s * 0.055, "#ffffff")
    ell(g, s * 0.74, -s * 0.185, s * 0.028, s * 0.04, "#1c1430")
    g.beginPath()
    g.arc(s * 0.85, -s * 0.1, s * 0.07, 0.2, 2.2)
  } else g.arc(s * 0.72, -s * 0.2, s * 0.045, 0.2, Math.PI - 0.2)
  g.stroke()
  g.restore()
}

/** Where a part of the Sleeper is, from its middle, in half-widths. */
export const SLEEPER_SPOTS = [
  [-0.86, -0.14],
  [-0.26, -0.36],
  [0.05, -0.16],
  [0.46, -0.26],
  [0.66, -0.42],
  [0.76, -0.14],
] as const
