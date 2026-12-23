// What is drawn: five beds, their flowers, and who dances in them. Everything
// is cut from felt: flat shapes with a darker foot and one light on top, no
// outlines. Every kind of thing has a shape of its own, so that nothing is
// told by color alone.

import type { Dance } from "../core/dance.ts"
import { type Hat, hatAt } from "../core/hats.ts"
import { type Moth, mothAt } from "../core/moths.ts"

type G = CanvasRenderingContext2D
export type Look = {
  readonly sky: readonly [string, string]
  readonly hill: string
  readonly near: string
  readonly soil: string
  /** A square the beat falls on. */
  readonly beat: string
  readonly edge: string
  readonly light: string
  /** From the lowest row up. */
  readonly petals: readonly [string, string, string, string, string]
  readonly heart: string
  readonly leaf: string
}
export const LOOKS: readonly { readonly day: Look; readonly night: Look }[] = [
  {
    day: { sky: ["#bfe6dc", "#f6efc6"], hill: "#8ccf9b", near: "#5fb07c", soil: "#7a4f3c", beat: "#8f6048", edge: "#4c2f28", light: "#fff2a8", petals: ["#e8505b", "#f98a3c", "#ffd23f", "#ff9ecb", "#fdf6ff"], heart: "#5a2a3a", leaf: "#8bd17c" },
    night: { sky: ["#1b2b4b", "#3d5a70"], hill: "#28504f", near: "#1f4142", soil: "#4a3340", beat: "#5d4350", edge: "#241824", light: "#ffeaa0", petals: ["#e8505b", "#f98a3c", "#ffd23f", "#ff9ecb", "#fdf6ff"], heart: "#4a2032", leaf: "#6fb47a" },
  },
  {
    day: { sky: ["#d8d3ea", "#f4dcc4"], hill: "#b1a0c9", near: "#8674a8", soil: "#4a4766", beat: "#5e5a80", edge: "#2d2a45", light: "#ffd98a", petals: ["#c8743a", "#e3a23f", "#f2d06b", "#9ad6cf", "#eef4f2"], heart: "#3a2440", leaf: "#7fb7a5" },
    night: { sky: ["#1e1a38", "#4a3a5e"], hill: "#3a3157", near: "#2c2546", soil: "#35324e", beat: "#474468", edge: "#17142a", light: "#ffd98a", petals: ["#d5814a", "#e3a23f", "#f2d06b", "#9ad6cf", "#eef4f2"], heart: "#2a1a30", leaf: "#6aa392" },
  },
  {
    day: { sky: ["#8fb8cf", "#d6e6d8"], hill: "#5d9aa0", near: "#3f7f86", soil: "#2f5250", beat: "#3e6865", edge: "#17302f", light: "#d8fbff", petals: ["#d83f87", "#ff7a59", "#ffc145", "#b9f09a", "#f3fbff"], heart: "#4b1738", leaf: "#8ede9d" },
    night: { sky: ["#122a3a", "#2f5a63"], hill: "#1f4650", near: "#173740", soil: "#24403f", beat: "#335654", edge: "#0c1d1e", light: "#c6f6ff", petals: ["#e2539a", "#ff7a59", "#ffc145", "#b9f09a", "#f3fbff"], heart: "#3a102b", leaf: "#74c486" },
  },
  {
    day: { sky: ["#f5b38a", "#fbe0b0"], hill: "#d67f6b", near: "#b45a5b", soil: "#5a2f4c", beat: "#70405f", edge: "#35182f", light: "#ffe58f", petals: ["#3fa7c4", "#58d0b0", "#ffd05a", "#ff8f6b", "#fff3e2"], heart: "#3d1836", leaf: "#a5cc7a" },
    night: { sky: ["#2a1740", "#7a3c55"], hill: "#4d2850", near: "#3a1d42", soil: "#432641", beat: "#583555", edge: "#1e0e24", light: "#ffdf80", petals: ["#4db7d4", "#58d0b0", "#ffd05a", "#ff8f6b", "#fff3e2"], heart: "#2c1029", leaf: "#93b86c" },
  },
  {
    day: { sky: ["#46406e", "#7f86b0"], hill: "#575285", near: "#3e3a68", soil: "#25264a", beat: "#33355f", edge: "#131430", light: "#b6fff0", petals: ["#7c6bff", "#3fc1ff", "#45f0c0", "#d6ff7a", "#ffd6fb"], heart: "#1a1440", leaf: "#58a9a0" },
    night: { sky: ["#14122c", "#36365e"], hill: "#2a2850", near: "#1e1c3c", soil: "#1e1f3d", beat: "#2c2d52", edge: "#0b0b1e", light: "#b6fff0", petals: ["#8a7aff", "#3fc1ff", "#45f0c0", "#d6ff7a", "#ffd6fb"], heart: "#120d30", leaf: "#4a958d" },
  },
]
export const lookOf = (bed: number, dark: boolean): Look => {
  const l = LOOKS[bed] ?? (LOOKS[0] as (typeof LOOKS)[number])
  return dark ? l.night : l.day
}

const TAU = Math.PI * 2
const dot = (g: G, x: number, y: number, r: number, color?: string): void => {
  if (color) g.fillStyle = color
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
const egg = (g: G, x: number, y: number, rx: number, ry: number, color?: string, turn = 0): void => {
  if (color) g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), turn, 0, TAU)
  g.fill()
}
const shape = (g: G, color: string, path: () => void): void => {
  g.fillStyle = color
  g.beginPath()
  path()
  g.closePath()
  g.fill()
}
const line = (g: G, color: string, width: number, path: () => void): void => {
  g.strokeStyle = color
  g.lineWidth = width
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  path()
  g.stroke()
}
export function block(g: G, x: number, y: number, w: number, h: number, r: number, color: string): void {
  g.fillStyle = color
  g.beginPath()
  g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)))
  g.fill()
}

// ─── Flowers ─────────────────────────────────────────────────────────────────

/** A flower from above, round 0, 0. `seed` is its shape, and its instrument; `row` its color, and lower notes are bigger. */
export function drawFlower(g: G, look: Look, seed: number, row: number, r: number): void {
  const color = look.petals[row] as string
  const big = r * (1.06 - row * 0.05)
  for (const s of [-1, 1]) egg(g, s * r * 0.62, r * 0.66, r * 0.36, r * 0.17, look.leaf, s * 0.6)
  if (seed === 0) {
    // Round petals: something struck.
    for (let i = 0; i < 6; i++) dot(g, Math.cos((i * TAU) / 6 - 0.5) * big * 0.52, Math.sin((i * TAU) / 6 - 0.5) * big * 0.52, big * 0.4, color)
    dot(g, 0, 0, big * 0.34, look.heart)
    dot(g, -big * 0.1, -big * 0.1, big * 0.1, color)
  } else if (seed === 1) {
    // Long thin ones: something plucked.
    for (let i = 0; i < 9; i++) egg(g, Math.cos((i * TAU) / 9) * big * 0.52, Math.sin((i * TAU) / 9) * big * 0.52, big * 0.44, big * 0.15, color, (i * TAU) / 9)
    dot(g, 0, 0, big * 0.24, look.heart)
  } else {
    // A cup: something blown.
    shape(g, color, () => {
      g.moveTo(-big * 0.72, -big * 0.6)
      g.quadraticCurveTo(-big * 0.36, -big * 0.2, 0, -big * 0.78)
      g.quadraticCurveTo(big * 0.36, -big * 0.2, big * 0.72, -big * 0.6)
      g.quadraticCurveTo(big * 0.9, big * 0.7, 0, big * 0.74)
      g.quadraticCurveTo(-big * 0.9, big * 0.7, -big * 0.72, -big * 0.6)
    })
    egg(g, 0, big * 0.12, big * 0.3, big * 0.36, look.heart)
    dot(g, 0, big * 0.24, big * 0.13, color)
  }
}
/** What grows in the bed of drums: a gourd that booms, a mushroom that taps, a pod that rattles. */
export function drawDrum(g: G, look: Look, row: number, r: number): void {
  if (row === 0) {
    for (const x of [-0.42, 0.42, 0]) egg(g, x * r, r * 0.12, r * (x === 0 ? 0.4 : 0.46), r * 0.62, look.petals[x === 0 ? 1 : 0])
    line(g, look.leaf, r * 0.17, () => {
      g.moveTo(0, -r * 0.44)
      g.quadraticCurveTo(r * 0.02, -r * 0.72, r * 0.26, -r * 0.76)
    })
  } else if (row === 1) {
    block(g, -r * 0.22, -r * 0.1, r * 0.44, r * 0.82, r * 0.18, look.petals[4])
    shape(g, look.petals[3], () => {
      g.moveTo(-r * 0.8, r * 0.06)
      g.quadraticCurveTo(-r * 0.7, -r * 0.8, 0, -r * 0.8)
      g.quadraticCurveTo(r * 0.7, -r * 0.8, r * 0.8, r * 0.06)
    })
    for (const [x, y, s] of [[-0.36, -0.22, 0.14], [0.1, -0.48, 0.13], [0.4, -0.16, 0.1]] as const) dot(g, x * r, y * r, s * r, look.petals[4])
  } else {
    shape(g, look.leaf, () => {
      g.moveTo(-r * 0.2, -r * 0.86)
      g.quadraticCurveTo(r * 1, -r * 0.1, r * 0.16, r * 0.84)
      g.quadraticCurveTo(-r * 0.8, r * 0.2, -r * 0.2, -r * 0.86)
    })
    for (const [x, y] of [[0.02, -0.4], [0.13, 0], [0.08, 0.4]] as const) dot(g, x * r, y * r, r * 0.15, look.petals[2])
  }
}
/** A petal on the wind: an open edge with little in it, so it is never taken for a flower. */
export function drawPetal(g: G, look: Look, r: number, turn: number): void {
  g.save()
  g.rotate(turn)
  const leaf = () => {
    g.moveTo(0, -r * 0.7)
    g.quadraticCurveTo(r * 0.7, 0, 0, r * 0.7)
    g.quadraticCurveTo(-r * 0.7, 0, 0, -r * 0.7)
  }
  g.save()
  g.globalAlpha *= 0.35
  shape(g, look.light, leaf)
  g.restore()
  line(g, look.light, Math.max(2, r * 0.17), leaf)
  g.restore()
}

// ─── Dancers ─────────────────────────────────────────────────────────────────

/** How a dancer holds itself. Lengths are shares of its height. */
export type Pose = { readonly x: number; readonly y: number; readonly turn: number; readonly tall: number; readonly arms: number; readonly step: number; readonly asleep: boolean; /** -1 to 1: a spin seen from the side. */ readonly face: number }
const STILL: Pose = { x: 0, y: 0, turn: 0, tall: 1, arms: 0, step: 0, asleep: false, face: 1 }
/** Five ways to move: how high, how far it leans, how much its arms say, and how quick on its feet. */
const MANNER = [
  { lift: 1.15, lean: 1, arms: 1, quick: 1 },
  { lift: 0.55, lean: 1.5, arms: 0.7, quick: 0.5 },
  { lift: 0.85, lean: 0.8, arms: 1.5, quick: 1 },
  { lift: 0.8, lean: 1.2, arms: 1.1, quick: 2 },
  { lift: 1.35, lean: 0.7, arms: 1.7, quick: 0.5 },
] as const
/**
 * A dance as this dancer does it. Four phrases of eight beats: as it is, the
 * other way round, with a skip in it, and low with its arms up; so what is seen
 * all day is not one step.
 */
export function poseOf(dance: Dance | null, t: number, calm: boolean, who = 0): Pose {
  const m = MANNER[who] ?? MANNER[0]
  const plain = stepOf(dance, dance === "spin" || dance === "tumble" || dance === "bow" ? t : t * m.quick, calm)
  if (calm || dance === null) return plain
  const phrase = Math.floor(t / 8) % 4
  const skip = phrase === 2 ? Math.abs(Math.sin(t * Math.PI)) * 0.08 : 0
  const way = phrase === 1 ? -1 : 1
  const whole = dance === "tumble" || dance === "spin"
  return {
    ...plain,
    x: plain.x * way,
    y: plain.y * (dance === "tumble" ? 1 : m.lift) + skip * m.lift,
    turn: plain.turn * way * (whole ? 1 : m.lean),
    face: plain.face,
    tall: plain.tall * (phrase === 3 && !whole ? 0.94 : 1),
    arms: Math.max(-1, Math.min(1, plain.arms * m.arms + (phrase === 3 ? 0.5 : 0))),
    step: plain.step * way,
  }
}
/** Each dance at a moment. `t`: beats. `calm`: a held pose for each, and no motion. */
function stepOf(dance: Dance | null, t: number, calm: boolean): Pose {
  if (dance === null) return { ...STILL, asleep: true, tall: calm ? 0.9 : 0.9 + 0.025 * Math.sin(t * 1.4) }
  const wave = (n = 1) => (calm ? 1 : Math.sin(t * Math.PI * n))
  const up = calm ? 0.5 : Math.abs(Math.sin(t * Math.PI))
  switch (dance) {
    case "sway":
      return { ...STILL, turn: 0.16 * wave(0.5), arms: 0.3 * wave(0.5) }
    case "hop":
      return { ...STILL, y: 0.24 * up, tall: 0.88 + 0.2 * up, arms: up, step: wave(1) }
    case "spin":
      return { ...STILL, face: calm ? -1 : Math.cos(t * Math.PI), y: 0.05 * up, arms: 1 }
    case "stomp":
      return { ...STILL, x: 0.05 * wave(1), step: wave(1), tall: 1 - 0.1 * (1 - up), arms: -0.5 }
    case "tumble":
      return { ...STILL, turn: calm ? Math.PI : (t * Math.PI) % TAU, y: 0.22, arms: 0.8 }
    case "bow":
      return { ...STILL, turn: 0.55 * (calm ? 1 : Math.sin(t * Math.PI * 0.5) ** 3), arms: -0.8 }
    case "shimmy":
      return { ...STILL, x: 0.07 * wave(4), turn: 0.1 * wave(4), arms: wave(2), step: wave(4) }
    case "arch": {
      // Over a rainbow and back.
      const over = calm ? 0 : Math.sin(t * Math.PI * 0.5)
      return { ...STILL, x: 0.2 * over, y: 0.3 * (1 - over * over), turn: 0.3 * over, arms: 0.8 }
    }
    case "echo": {
      // A big hop, and the same one small.
      const big = calm || Math.floor(t) % 2 === 0
      return { ...STILL, y: (big ? 0.28 : 0.09) * up, tall: (big ? 0.86 : 0.95) + 0.18 * up, arms: big ? 1 : -0.2 }
    }
    case "leap":
      return { ...STILL, x: 0.16 * wave(1), y: 0.16 * (calm ? 1 : Math.abs(Math.cos(t * Math.PI))), turn: -0.34 * wave(1), arms: 0.7, step: wave(1) }
    case "swing": {
      // As a bell does, from the top.
      const a = 0.42 * (calm ? 1 : Math.sin(t * Math.PI * 0.5))
      return { ...STILL, turn: a, x: -0.34 * Math.sin(a), y: 0.06, arms: 1.2 * (calm ? 1 : -Math.sin(t * Math.PI * 0.5)) }
    }
    case "wade":
      return { ...STILL, x: 0.1 * (calm ? 1 : Math.sin(t * Math.PI * 0.25)), step: 2.4 * wave(0.5), y: 0.05 * up, arms: 0.2 }
    case "drift":
      // Its feet are off the ground the whole time.
      return { ...STILL, x: 0.16 * (calm ? 0 : Math.sin(t * Math.PI * 0.25)), y: 0.2 + 0.07 * (calm ? 0 : Math.sin(t * Math.PI * 0.5)), turn: 0.12 * (calm ? 1 : Math.cos(t * Math.PI * 0.25)), arms: 0.9 }
    case "hum":
      return { ...STILL, tall: 1.04 + 0.05 * (calm ? 0 : Math.sin(t * Math.PI * 6)), arms: 0.6 + 0.4 * wave(0.5), x: 0.012 * (calm ? 0 : Math.sin(t * Math.PI * 9)) }
  }
}

/** Small things a dancer does when something is planted: over its dance, and gone in a moment. `k` runs 0 to 1, `u` is there and back. */
const SMALL: readonly ((u: number, k: number) => Partial<Record<"x" | "y" | "turn" | "tall" | "arms" | "step", number>>)[] = [
  (u) => ({ y: 0.1 * u }),
  (u) => ({ turn: 0.22 * u }),
  (u) => ({ turn: -0.22 * u }),
  (u) => ({ tall: -0.14 * u }),
  (u) => ({ tall: 0.13 * u, arms: 0.8 * u }),
  (u) => ({ arms: 1.2 * u }),
  (u, k) => ({ x: 0.05 * Math.sin(k * Math.PI * 6) * u }),
  (u, k) => ({ turn: 0.13 * Math.sin(k * Math.PI * 4) * u }),
  (u) => ({ x: 0.1 * u, step: u }),
  (u) => ({ x: -0.1 * u, step: -u }),
  (u, k) => ({ y: 0.08 * Math.abs(Math.sin(k * Math.PI * 2)), tall: 0.05 * u }),
  (u, k) => ({ arms: Math.sin(k * Math.PI * 5) * u }),
  (u, k) => ({ step: 1.6 * Math.sin(k * Math.PI * 4) * u, tall: -0.05 * u }),
  (u) => ({ y: 0.05 * u, turn: 0.12 * u, arms: 0.9 * u }),
]
export const GESTURES = SMALL.length
/** A pose with a small thing done over it. */
export function withGesture(p: Pose, which: number, k: number): Pose {
  const more = k < 0 || k >= 1 ? {} : (SMALL[which % SMALL.length]?.(Math.sin(k * Math.PI), k) ?? {})
  return { ...p, x: p.x + (more.x ?? 0), y: p.y + (more.y ?? 0), turn: p.turn + (more.turn ?? 0), tall: p.tall + (more.tall ?? 0), arms: Math.max(-1, Math.min(1.2, p.arms + (more.arms ?? 0))), step: p.step + (more.step ?? 0) }
}

const eyes = (g: G, x: number, y: number, r: number, gap: number, asleep: boolean, white = "#fffdf6", ink = "#2a1c2c"): void => {
  for (const s of [-1, 1]) {
    if (asleep) line(g, ink, r * 0.4, () => g.arc(x + s * gap, y, r * 0.8, 0.2, Math.PI - 0.2))
    else {
      dot(g, x + s * gap, y, r, white)
      dot(g, x + s * gap + r * 0.18, y + r * 0.1, r * 0.55, ink)
      dot(g, x + s * gap + r * 0.02, y - r * 0.18, r * 0.2, white)
    }
  }
}
const smile = (g: G, x: number, y: number, r: number, ink = "#2a1c2c"): void => line(g, ink, r * 0.34, () => g.arc(x, y, r, 0.25, Math.PI - 0.25))

/** A dancer, its feet at 0, 0, `s` tall. Five of them, five ways to be built. */
export function drawDancer(g: G, who: number, s: number, p: Pose, hat: Hat | null = null): void {
  egg(g, p.x * s, 0, s * 0.3, s * 0.045, "rgba(20, 12, 30, 0.22)")
  g.save()
  g.translate(p.x * s, -p.y * s)
  // It turns about its middle, so that a tumble stays where it is.
  g.translate(0, -s * 0.45)
  g.rotate(p.turn)
  g.scale((Math.abs(p.face) < 0.15 ? 0.15 * (p.face < 0 ? -1 : 1) : p.face) / Math.sqrt(p.tall), p.tall)
  g.translate(0, s * 0.45)
  DRAW[who]?.(g, s, p)
  if (hat) {
    const [x, y, w] = CROWN[who] ?? CROWN[0]
    g.translate(x * s, y * s)
    drawHat(g, hat, w * s)
  }
  g.restore()
}
/** Where each one's hat sits, and how wide it is. */
const CROWN = [[0, -0.79, 0.34], [0, -0.77, 0.32], [0.13, -0.87, 0.24], [0.02, -0.86, 0.36], [0, -0.63, 0.34]] as const
/** Cloth and trimming. No cloth is dark: a hat must be seen on a night sky. */
export const CLOTH: readonly (readonly [string, string])[] = [["#e8505b", "#ffe3b0"], ["#ffd23f", "#b8433f"], ["#58b8a8", "#fff3d6"], ["#7c8fe0", "#ffe58f"], ["#f08ab8", "#7a2f5c"], ["#f4f0e4", "#d8344a"], ["#a98bee", "#ffe58f"]]
/** A hat, `w` wide, its brim's middle at 0, 0. Out of what grows in a garden. */
export function drawHat(g: G, h: Hat, w: number): void {
  const u = (n: number) => n * w
  const [cloth, trim] = CLOTH[h.color] as readonly [string, string]
  /** How high the trimming goes. */
  let top = 0.5
  const cone = (half: number, high: number, lean = 0) => shape(g, cloth, () => {
    g.moveTo(-u(half), u(0.03))
    g.lineTo(u(lean), -u(high))
    g.lineTo(u(half), u(0.03))
  })
  switch (h.shape) {
    case 0:
      cone(0.36, 0.85)
      top = 0.85
      break
    case 1:
      // An acorn's cup.
      shape(g, cloth, () => g.arc(0, 0, u(0.44), Math.PI, TAU))
      line(g, trim, u(0.05), () => {
        g.moveTo(-u(0.4), -u(0.12))
        g.lineTo(u(0.4), -u(0.12))
      })
      top = 0.44
      break
    case 2:
      block(g, -u(0.26), -u(0.62), u(0.52), u(0.62), u(0.05), cloth)
      block(g, -u(0.5), -u(0.08), u(1), u(0.12), u(0.06), cloth)
      top = 0.62
      break
    case 3:
      // A crown of three.
      shape(g, cloth, () => {
        g.moveTo(-u(0.4), u(0.02))
        for (const [x, y] of [[-0.44, -0.48], [-0.2, -0.22], [0, -0.56], [0.2, -0.22], [0.44, -0.48], [0.4, 0.02]] as const) g.lineTo(u(x), u(y))
      })
      top = 0.56
      break
    case 4:
      // A mushroom's.
      shape(g, cloth, () => {
        g.moveTo(-u(0.56), 0)
        g.quadraticCurveTo(-u(0.46), -u(0.62), 0, -u(0.62))
        g.quadraticCurveTo(u(0.46), -u(0.62), u(0.56), 0)
      })
      for (const [x, y] of [[-0.26, -0.24], [0.04, -0.42], [0.3, -0.2]] as const) dot(g, u(x), u(y), u(0.07), trim)
      top = 0.62
      break
    case 5:
      // Two leaves.
      for (const d of [-1, 1]) egg(g, d * u(0.24), -u(0.16), u(0.3), u(0.13), cloth, d * -0.5)
      top = 0.2
      break
    case 6:
      // A night cap, over to one side.
      shape(g, cloth, () => {
        g.moveTo(-u(0.4), u(0.02))
        g.quadraticCurveTo(-u(0.2), -u(0.72), u(0.34), -u(0.5))
        g.quadraticCurveTo(u(0.62), -u(0.36), u(0.58), -u(0.06))
        g.quadraticCurveTo(u(0.44), -u(0.3), u(0.4), u(0.02))
      })
      dot(g, u(0.58), -u(0.02), u(0.1), trim)
      top = 0.56
      break
    default:
      // A bell flower, upside down.
      shape(g, cloth, () => {
        g.moveTo(-u(0.52), u(0.04))
        g.quadraticCurveTo(-u(0.28), -u(0.08), -u(0.26), -u(0.4))
        g.quadraticCurveTo(0, -u(0.72), u(0.26), -u(0.4))
        g.quadraticCurveTo(u(0.28), -u(0.08), u(0.52), u(0.04))
        g.quadraticCurveTo(u(0.26), -u(0.04), 0, u(0.06))
        g.quadraticCurveTo(-u(0.26), -u(0.04), -u(0.52), u(0.04))
      })
      top = 0.55
  }
  if (h.trim === 0) block(g, -u(0.38), -u(0.09), u(0.76), u(0.12), u(0.05), trim)
  else if (h.trim === 1) dot(g, 0, -u(top), u(0.12), trim)
  else if (h.trim === 2) line(g, trim, u(0.06), () => {
    g.moveTo(u(0.2), -u(0.08))
    g.quadraticCurveTo(u(0.5), -u(0.5), u(0.36), -u(top + 0.2))
  })
  else if (h.trim === 3) {
    for (let i = 0; i < 5; i++) dot(g, u(0.24) + Math.cos((i * TAU) / 5) * u(0.09), -u(0.1) + Math.sin((i * TAU) / 5) * u(0.09), u(0.07), trim)
    dot(g, u(0.24), -u(0.1), u(0.05), cloth)
  } else for (const x of [-0.26, 0, 0.26]) dot(g, u(x), -u(0.04), u(0.06), trim)
}
const foot = (g: G, s: number, p: Pose, x: number, w: number, color: string): void => {
  for (const side of [-1, 1]) egg(g, side * x * s, -s * 0.035 - Math.max(0, side * p.step) * s * 0.09, w * s, s * 0.045, color)
}
const DRAW: readonly ((g: G, s: number, p: Pose) => void)[] = [
  // Dot: a round beetle, all spots and feelers.
  (g, s, p) => {
    foot(g, s, p, 0.16, 0.1, "#43233a")
    for (const d of [-1, 1]) line(g, "#43233a", s * 0.04, () => {
      g.moveTo(d * s * 0.28, -s * 0.36)
      g.lineTo(d * s * 0.43, -s * (0.36 + 0.18 * p.arms))
    })
    dot(g, 0, -s * 0.37, s * 0.33, "#d8344a")
    line(g, "#43233a", s * 0.025, () => {
      g.moveTo(0, -s * 0.5)
      g.lineTo(0, -s * 0.05)
    })
    for (const [x, y, r] of [[-0.17, -0.22, 0.06], [0.17, -0.22, 0.06], [-0.23, -0.42, 0.045], [0.23, -0.42, 0.045]] as const) dot(g, x * s, y * s, r * s, "#43233a")
    egg(g, 0, -s * 0.63, s * 0.25, s * 0.2, "#43233a")
    for (const d of [-1, 1]) {
      line(g, "#43233a", s * 0.026, () => {
        g.moveTo(d * s * 0.1, -s * 0.78)
        g.quadraticCurveTo(d * s * 0.14, -s * 0.92, d * s * (0.24 + 0.04 * p.arms), -s * 0.93)
      })
      dot(g, d * s * (0.24 + 0.04 * p.arms), -s * 0.93, s * 0.04, "#ffd23f")
    }
    eyes(g, 0, -s * 0.65, s * 0.075, s * 0.105, p.asleep, "#fffdf6", "#7a2f4c")
    smile(g, 0, -s * 0.57, s * 0.05, "#fbd7c9")
  },
  // Clonk: a bell that got up and walked. Its clapper is its tongue.
  (g, s, p) => {
    foot(g, s, p, 0.13, 0.09, "#6b3f2a")
    line(g, "#8a5a2c", s * 0.055, () => g.arc(0, -s * 0.86, s * 0.08, 0, TAU))
    shape(g, "#d99a3a", () => {
      g.moveTo(-s * 0.4, -s * 0.13)
      g.quadraticCurveTo(-s * 0.24, -s * 0.24, -s * 0.24, -s * 0.52)
      g.quadraticCurveTo(-s * 0.22, -s * 0.8, 0, -s * 0.8)
      g.quadraticCurveTo(s * 0.22, -s * 0.8, s * 0.24, -s * 0.52)
      g.quadraticCurveTo(s * 0.24, -s * 0.24, s * 0.4, -s * 0.13)
    })
    block(g, -s * 0.41, -s * 0.17, s * 0.82, s * 0.09, s * 0.045, "#a8692a")
    egg(g, -s * 0.12, -s * 0.6, s * 0.035, s * 0.12, "#f7d58a", 0.2)
    dot(g, s * 0.1 * p.arms, -s * 0.09, s * 0.07, "#c2475a")
    eyes(g, 0, -s * 0.47, s * 0.065, s * 0.1, p.asleep, "#fff7e2", "#4a2a1c")
    smile(g, 0, -s * 0.36, s * 0.06, "#6b3f2a")
  },
  // Stilt: nearly all legs, a wading bird with an umbrella of a crest.
  (g, s, p) => {
    for (const d of [-1, 1]) {
      const lift = Math.max(0, d * p.step) * s * 0.14
      line(g, "#e2703f", s * 0.03, () => {
        g.moveTo(d * s * 0.07, -s * 0.45)
        g.lineTo(d * s * (0.09 + lift / s), -s * 0.24 - lift * 0.5)
        g.lineTo(d * s * 0.08, -s * 0.02 - lift)
        g.lineTo(d * s * 0.08 + s * 0.09, -s * 0.02 - lift)
      })
    }
    egg(g, 0, -s * 0.52, s * 0.2, s * 0.13, "#2f7f9e", -0.12)
    egg(g, -s * 0.06, -s * (0.54 + 0.08 * p.arms), s * 0.15, s * 0.075, "#1f5f7c", -0.3 - 0.7 * p.arms)
    line(g, "#2f7f9e", s * 0.065, () => {
      g.moveTo(s * 0.13, -s * 0.56)
      g.quadraticCurveTo(s * 0.26, -s * 0.66, s * 0.13, -s * 0.78)
    })
    dot(g, s * 0.13, -s * 0.81, s * 0.085, "#2f7f9e")
    for (const [i, c] of ["#ff7a59", "#ffc145", "#d83f87"].entries()) {
      line(g, c, s * 0.026, () => {
        g.moveTo(s * 0.1, -s * 0.87)
        g.lineTo(s * (-0.03 + i * 0.08), -s * 0.98)
      })
      dot(g, s * (-0.03 + i * 0.08), -s * 0.98, s * 0.03, c)
    }
    shape(g, "#ffc145", () => {
      g.moveTo(s * 0.2, -s * 0.84)
      g.lineTo(s * 0.4, -s * 0.78)
      g.lineTo(s * 0.2, -s * 0.76)
    })
    if (p.asleep) line(g, "#fffdf6", s * 0.02, () => g.arc(s * 0.15, -s * 0.82, s * 0.03, 0.2, Math.PI - 0.2))
    else {
      dot(g, s * 0.15, -s * 0.82, s * 0.036, "#fffdf6")
      dot(g, s * 0.16, -s * 0.82, s * 0.02, "#17302f")
    }
  },
  // Zig: a lizard folded like a paper lantern, a light on the end of its tail.
  (g, s, p) => {
    foot(g, s, p, 0.12, 0.08, "#2b7d74")
    line(g, "#3fae98", s * 0.07, () => {
      g.moveTo(-s * 0.1, -s * 0.12)
      g.quadraticCurveTo(-s * 0.42, -s * 0.05, -s * 0.38, -s * (0.34 + 0.12 * p.arms))
    })
    dot(g, -s * 0.38, -s * (0.38 + 0.12 * p.arms), s * 0.12, "rgba(255, 226, 130, 0.35)")
    dot(g, -s * 0.38, -s * (0.38 + 0.12 * p.arms), s * 0.075, "#ffe58f")
    for (const [i, y] of [0.12, 0.24, 0.36, 0.48].entries()) {
      const w = [0.2, 0.22, 0.2, 0.17][i] as number
      shape(g, i % 2 ? "#58d0b0" : "#3fae98", () => {
        g.moveTo(-w * s, -(y + 0.06) * s)
        g.lineTo(-w * s * 0.72, -(y - 0.02) * s)
        g.lineTo(w * s * 0.72, -(y - 0.02) * s)
        g.lineTo(w * s, -(y + 0.06) * s)
        g.lineTo(w * s * 0.72, -(y + 0.13) * s)
        g.lineTo(-w * s * 0.72, -(y + 0.13) * s)
      })
    }
    for (const d of [-1, 1]) line(g, "#3fae98", s * 0.045, () => {
      g.moveTo(d * s * 0.16, -s * 0.46)
      g.lineTo(d * s * 0.29, -s * (0.42 + 0.2 * p.arms))
    })
    shape(g, "#58d0b0", () => {
      g.moveTo(-s * 0.27, -s * 0.66)
      g.lineTo(-s * 0.12, -s * 0.88)
      g.lineTo(s * 0.14, -s * 0.88)
      g.lineTo(s * 0.33, -s * 0.66)
      g.lineTo(s * 0.12, -s * 0.56)
      g.lineTo(-s * 0.14, -s * 0.56)
    })
    for (const x of [-0.06, 0.03, 0.12]) shape(g, "#ff8f6b", () => {
      g.moveTo((x - 0.045) * s, -s * 0.87)
      g.lineTo(x * s, -s * 0.98)
      g.lineTo((x + 0.045) * s, -s * 0.87)
    })
    eyes(g, s * 0.02, -s * 0.73, s * 0.062, s * 0.115, p.asleep)
    smile(g, s * 0.03, -s * 0.65, s * 0.05)
  },
  // Oom: a soft thing that lives in echoes. Mostly ears.
  (g, s, p) => {
    for (const d of [-1, 1]) {
      g.save()
      g.translate(d * s * 0.17, -s * 0.52)
      g.rotate(d * (0.55 - 0.35 * p.arms))
      egg(g, 0, -s * 0.2, s * 0.12, s * 0.27, "#6a5fc4")
      egg(g, 0, -s * 0.2, s * 0.06, s * 0.18, "#ff9fd0")
      g.restore()
    }
    foot(g, s, p, 0.17, 0.11, "#4d44a0")
    shape(g, "#7c6fdc", () => {
      g.moveTo(-s * 0.32, -s * 0.05)
      g.quadraticCurveTo(-s * 0.4, -s * 0.66, 0, -s * 0.66)
      g.quadraticCurveTo(s * 0.4, -s * 0.66, s * 0.32, -s * 0.05)
      g.quadraticCurveTo(0, s * 0.02, -s * 0.32, -s * 0.05)
    })
    egg(g, 0, -s * 0.2, s * 0.18, s * 0.14, "#b6fff0")
    egg(g, 0, -s * 0.2, s * 0.11, s * 0.08, "#ecfffb")
    eyes(g, 0, -s * 0.47, s * 0.085, s * 0.13, p.asleep)
    egg(g, 0, -s * 0.37, s * 0.035, s * (p.asleep ? 0.012 : 0.03), "#2a1c4c")
  },
]

// ─── Signs ───────────────────────────────────────────────────────────────────

export type Mark = "play" | "home" | "close" | "pots" | "friends" | "new" | "packet" | "clock" | "sprout" | "drums" | "flowers" | "rake" | "back" | "next" | "prev" | "hand" | "lock" | "can0" | "can1" | "can2" | "ground0" | "ground1" | "ground2" | "duet" | "chord" | "groove" | "hat" | "compost" | "moths" | "basket" | "crate" | "putAway" | "cellar" | "full" | `wind-${string}` | `dance-${Dance}`
/** A sign, `s` square, from 0, 0. */
export function drawMark(g: G, name: Mark, s: number, ink: string, look: Look): void {
  const w = s * 0.095
  const u = (n: number) => n * s
  const arrow = (x: number, y: number, dx: number, dy: number) => line(g, ink, w, () => {
    g.moveTo(u(x) - u(dx) - u(dy) * 0.8, u(y) - u(dy) - u(dx) * 0.8)
    g.lineTo(u(x), u(y))
    g.lineTo(u(x) - u(dx) + u(dy) * 0.8, u(y) - u(dy) + u(dx) * 0.8)
  })
  const at = (x: number, y: number, draw: () => void) => {
    g.save()
    g.translate(u(x), u(y))
    draw()
    g.restore()
  }
  if (name.startsWith("dance-")) danceMark(g, name.slice(6) as Dance, s, ink)
  if (name.startsWith("wind-")) windMark(g, name.slice(5), s, ink)
  switch (name) {
    case "play":
      shape(g, ink, () => {
        g.moveTo(u(0.26), u(0.16))
        g.quadraticCurveTo(u(0.6), u(0.3), u(0.86), u(0.5))
        g.quadraticCurveTo(u(0.6), u(0.7), u(0.26), u(0.84))
      })
      return
    case "home":
      shape(g, ink, () => {
        g.moveTo(u(0.5), u(0.12))
        g.lineTo(u(0.92), u(0.5))
        g.lineTo(u(0.78), u(0.52))
        g.lineTo(u(0.78), u(0.86))
        g.lineTo(u(0.6), u(0.86))
        g.lineTo(u(0.6), u(0.62))
        g.lineTo(u(0.4), u(0.62))
        g.lineTo(u(0.4), u(0.86))
        g.lineTo(u(0.22), u(0.86))
        g.lineTo(u(0.22), u(0.52))
        g.lineTo(u(0.08), u(0.5))
      })
      return
    case "close":
      line(g, ink, w * 1.2, () => {
        g.moveTo(u(0.24), u(0.24))
        g.lineTo(u(0.76), u(0.76))
        g.moveTo(u(0.76), u(0.24))
        g.lineTo(u(0.24), u(0.76))
      })
      return
    case "next":
    case "prev": {
      const d = name === "next" ? 1 : -1
      arrow(0.5 + d * 0.16, 0.5, d * 0.26, 0)
      return
    }
    case "pots":
      drawPotShape(g, u(0.5), u(0.94), u(0.62), "#c9683f", "#a34f30")
      at(0.5, 0.3, () => drawFlower(g, look, 0, 2, u(0.24)))
      return
    case "friends":
      at(0.34, 0.95, () => drawDancer(g, 0, u(0.76), STILL))
      at(0.74, 0.95, () => drawDancer(g, 4, u(0.62), STILL))
      return
    case "moths":
      at(0.5, 0.5, () => drawMoth(g, mothAt(0), u(0.94)))
      return
    case "new":
      drawPotShape(g, u(0.5), u(0.94), u(0.62), "#c9683f", "#a34f30")
      line(g, ink, w * 1.2, () => {
        g.moveTo(u(0.5), u(0.06))
        g.lineTo(u(0.5), u(0.42))
        g.moveTo(u(0.32), u(0.24))
        g.lineTo(u(0.68), u(0.24))
      })
      return
    case "packet":
      block(g, u(0.18), u(0.1), u(0.64), u(0.8), u(0.06), "#fff3d6")
      block(g, u(0.18), u(0.1), u(0.64), u(0.17), u(0.05), "#e8505b")
      at(0.5, 0.58, () => drawFlower(g, look, 1, 1, u(0.22)))
      return
    case "clock":
      line(g, ink, w, () => g.arc(u(0.5), u(0.5), u(0.36), 0, TAU))
      line(g, ink, w, () => {
        g.moveTo(u(0.5), u(0.3))
        g.lineTo(u(0.5), u(0.5))
        g.lineTo(u(0.64), u(0.58))
      })
      return
    case "sprout":
      line(g, look.near, w, () => {
        g.moveTo(u(0.5), u(0.9))
        g.lineTo(u(0.5), u(0.42))
      })
      for (const d of [-1, 1]) egg(g, u(0.5 + d * 0.2), u(0.36), u(0.23), u(0.12), look.leaf, d * -0.5)
      return
    case "lock":
      egg(g, u(0.5), u(0.6), u(0.2), u(0.26), look.leaf)
      line(g, look.near, w, () => {
        g.moveTo(u(0.5), u(0.36))
        g.lineTo(u(0.5), u(0.9))
      })
      return
    case "drums":
      at(0.34, 0.56, () => drawDrum(g, look, 0, u(0.3)))
      at(0.72, 0.52, () => drawDrum(g, look, 1, u(0.25)))
      return
    case "flowers":
      at(0.35, 0.6, () => drawFlower(g, look, 0, 0, u(0.3)))
      at(0.7, 0.36, () => drawFlower(g, look, 0, 2, u(0.26)))
      return
    case "rake":
      line(g, "#b98148", w, () => {
        g.moveTo(u(0.84), u(0.1))
        g.lineTo(u(0.4), u(0.62))
      })
      line(g, ink, w * 0.9, () => {
        g.moveTo(u(0.2), u(0.46))
        g.lineTo(u(0.58), u(0.78))
        for (const i of [0, 1, 2, 3]) {
          g.moveTo(u(0.2 + i * 0.127), u(0.46 + i * 0.107))
          g.lineTo(u(0.09 + i * 0.127), u(0.6 + i * 0.107))
        }
      })
      return
    case "back":
      line(g, ink, w * 1.1, () => g.arc(u(0.52), u(0.54), u(0.28), Math.PI * 1.1, Math.PI * 2.7))
      arrow(0.23, 0.5, -0.02, 0.17)
      at(0.52, 0.54, () => drawFlower(g, look, 0, 2, u(0.15)))
      return
    case "hand":
      // One finger, from below.
      block(g, u(0.4), u(0.04), u(0.2), u(0.6), u(0.1), "#fffaf0")
      block(g, u(0.28), u(0.42), u(0.52), u(0.5), u(0.18), "#fffaf0")
      block(g, u(0.16), u(0.48), u(0.3), u(0.17), u(0.08), "#fffaf0")
      for (const x of [0.6, 0.7]) line(g, "#d9c8b4", w * 0.4, () => {
        g.moveTo(u(x), u(0.46))
        g.lineTo(u(x), u(0.62))
      })
      return
    case "can0":
    case "can1":
    case "can2": {
      block(g, u(0.36), u(0.3), u(0.4), u(0.42), u(0.08), "#5fa8d3")
      line(g, "#5fa8d3", w, () => {
        g.moveTo(u(0.4), u(0.6))
        g.lineTo(u(0.14), u(0.34))
        g.moveTo(u(0.76), u(0.38))
        g.quadraticCurveTo(u(1), u(0.46), u(0.76), u(0.64))
      })
      // One drop, two, three.
      for (let i = 0; i <= Number(name[3]); i++) egg(g, u(0.12 + i * 0.13), u(0.6 + (i % 2) * 0.14), u(0.045), u(0.075), ink)
      return
    }
    case "ground0":
      at(0.5, 0, () => drawMole(g, u(1), 0, true))
      return
    case "ground1":
      at(0.29, 0.1, () => drawMole(g, u(0.74), 0, true))
      at(0.72, 0.24, () => drawMole(g, u(0.74), 1, true))
      return
    case "ground2":
      at(0.5, 0, () => drawMole(g, u(1), 0, false))
      return
    case "chord":
      // Two flowers in one column, and how they ring.
      at(0.5, 0.3, () => drawFlower(g, look, 0, 2, u(0.2)))
      at(0.5, 0.74, () => drawFlower(g, look, 0, 0, u(0.22)))
      for (const d of [-1, 1]) for (const k of [0.3, 0.43]) line(g, ink, w * 0.55, () => g.arc(u(0.5), u(0.52), u(k), d < 0 ? Math.PI - 0.6 : -0.6, d < 0 ? Math.PI + 0.6 : 0.6))
      return
    case "groove":
      at(0.26, 0.62, () => drawDrum(g, look, 0, u(0.22)))
      at(0.56, 0.36, () => drawDrum(g, look, 1, u(0.2)))
      at(0.82, 0.64, () => drawDrum(g, look, 2, u(0.2)))
      return
    case "hat":
      at(0.5, 0.82, () => drawHat(g, hatAt(0), u(0.74)))
      return
    case "duet":
      // Two dancers, and what they sing.
      at(0.27, 0.97, () => drawDancer(g, 0, u(0.56), UPRIGHT))
      at(0.72, 0.97, () => drawDancer(g, 1, u(0.56), UPRIGHT))
      for (const [x, y] of [[0.3, 0.3], [0.62, 0.22]] as const) {
        dot(g, u(x), u(y), u(0.075), ink)
        line(g, ink, w * 0.6, () => {
          g.moveTo(u(x + 0.055), u(y))
          g.lineTo(u(x + 0.055), u(y - 0.18))
          g.lineTo(u(x + 0.15), u(y - 0.13))
        })
      }
      return
    case "compost":
      // A heap of earth, and something green out of it.
      shape(g, "#7a4f3c", () => {
        g.moveTo(u(0.06), u(0.9))
        g.quadraticCurveTo(u(0.3), u(0.36), u(0.5), u(0.46))
        g.quadraticCurveTo(u(0.78), u(0.36), u(0.94), u(0.9))
      })
      for (const [x, y] of [[0.3, 0.72], [0.52, 0.8], [0.68, 0.66]] as const) dot(g, u(x), u(y), u(0.04), "#c98a5e")
      line(g, look.leaf, w * 0.8, () => {
        g.moveTo(u(0.5), u(0.5))
        g.lineTo(u(0.5), u(0.26))
      })
      for (const d of [-1, 1]) egg(g, u(0.5 + d * 0.15), u(0.2), u(0.17), u(0.09), look.leaf, d * -0.5)
      return
    case "basket":
      // A round one with a handle, and notes in it.
      line(g, "#a8752f", w * 0.7, () => g.arc(u(0.5), u(0.5), u(0.32), Math.PI, TAU))
      for (const [x, y] of [[0.36, 0.42], [0.6, 0.36]] as const) {
        dot(g, u(x), u(y), u(0.075), ink)
        line(g, ink, w * 0.55, () => {
          g.moveTo(u(x + 0.055), u(y))
          g.lineTo(u(x + 0.055), u(y - 0.2))
        })
      }
      shape(g, "#d8a558", () => {
        g.moveTo(u(0.1), u(0.5))
        g.lineTo(u(0.9), u(0.5))
        g.quadraticCurveTo(u(0.84), u(0.94), u(0.5), u(0.94))
        g.quadraticCurveTo(u(0.16), u(0.94), u(0.1), u(0.5))
      })
      for (const y of [0.63, 0.77]) line(g, "#a8752f", w * 0.45, () => {
        g.moveTo(u(0.2), u(y))
        g.lineTo(u(0.8), u(y))
      })
      return
    case "crate":
      // The front of the cellar's box: what goes in, goes in behind it.
      shape(g, "#d8a558", () => {
        g.moveTo(u(0.06), u(0.52))
        g.lineTo(u(0.94), u(0.52))
        g.lineTo(u(0.82), u(0.98))
        g.lineTo(u(0.18), u(0.98))
      })
      for (const y of [0.66, 0.82]) line(g, "#a8752f", w * 0.45, () => {
        g.moveTo(u(0.16), u(y))
        g.lineTo(u(0.84), u(y))
      })
      return
    case "putAway":
    case "cellar":
      // A basket: a pot goes in, or looks out.
      if (name === "cellar") drawPotShape(g, u(0.5), u(0.66), u(0.5), "#d9774a", "#a34f30")
      else {
        line(g, ink, w, () => {
          g.moveTo(u(0.5), u(0.06))
          g.lineTo(u(0.5), u(0.38))
        })
        arrow(0.5, 0.42, 0, 0.18)
      }
      shape(g, "#d8a558", () => {
        g.moveTo(u(0.1), u(0.52))
        g.lineTo(u(0.9), u(0.52))
        g.lineTo(u(0.78), u(0.94))
        g.lineTo(u(0.22), u(0.94))
      })
      for (const y of [0.64, 0.78]) line(g, "#a8752f", w * 0.45, () => {
        g.moveTo(u(0.18), u(y))
        g.lineTo(u(0.82), u(y))
      })
      return
    case "full":
      // Room for no more, and glad of it.
      for (const [x, y, r1] of [[0.2, 0.34, 0], [0.8, 0.34, 3], [0.36, 0.17, 1], [0.64, 0.17, 4], [0.5, 0.33, 2]] as const) at(x, y, () => drawFlower(g, look, r1 % 3, r1, u(0.17)))
      drawPotShape(g, u(0.5), u(0.97), u(0.72), "#c9683f", "#a34f30")
      eyes(g, u(0.5), u(0.68), u(0.06), u(0.12), false)
      smile(g, u(0.5), u(0.76), u(0.07))
      return
  }
}
/** Who drums for the bed: a mole at a drum of its own. It stands from 0, 0, `s` high and wide. The other one is grey and has a tall drum. Not `up`: it sleeps on it. */
function drawMole(g: G, s: number, which: 0 | 1, up: boolean): void {
  const u = (n: number) => n * s
  const [fur, pale, skin] = which === 0 ? ["#8a6a58", "#c9a58c", "#e8505b"] : ["#7d8aa3", "#c3cddd", "#ffd23f"]
  const down = up ? 0 : 0.16
  egg(g, 0, u(0.44 + down), u(0.29), u(0.33 - down * 0.4), fur)
  egg(g, 0, u(0.5 + down), u(0.16), u(0.13), pale)
  egg(g, 0, u(0.43 + down), u(0.075), u(0.055), "#ff8fa3")
  eyes(g, 0, u(0.3 + down), u(0.055), u(0.12), !up)
  if (up) for (const d of [-1, 1]) {
    line(g, "#fff3d6", u(0.05), () => {
      g.moveTo(d * u(0.36), u(d < 0 ? 0.3 : 0.44))
      g.lineTo(d * u(0.13), u(0.62))
    })
    dot(g, d * u(0.35), u(d < 0 ? 0.32 : 0.46), u(0.07), pale)
  }
  const [w, top] = which === 0 ? [0.36, 0.68] : [0.24, 0.62]
  block(g, -u(w), u(top), u(w * 2), u(0.96 - top), u(0.05), skin)
  egg(g, 0, u(top), u(w), u(0.07), "#fff3d6")
  if (!up) for (const [x, y, r] of [[0.3, 0.26, 0.045], [0.39, 0.12, 0.065]] as const) dot(g, u(x), u(y), u(r), pale)
}

/** Every wind draws what it does to three notes going up. */
function windMark(g: G, id: string, s: number, ink: string): void {
  const u = (n: number) => n * s
  const run = (pts: readonly (readonly [number, number])[], color: string, r = 0.07) => {
    line(g, color, s * 0.05, () => {
      for (const [i, [x, y]] of pts.entries()) {
        if (i) g.lineTo(u(x), u(y))
        else g.moveTo(u(x), u(y))
      }
    })
    for (const [x, y] of pts) dot(g, u(x), u(y), u(r), color)
  }
  const up = [[0.16, 0.7], [0.34, 0.5], [0.52, 0.3]] as const
  const faint = "rgba(130, 120, 130, 0.65)"
  switch (id) {
    case "canon":
      run(up, faint)
      run(up.map(([x, y]) => [x + 0.32, y + 0.12] as const), ink)
      return
    case "mirror":
      run([[0.14, 0.44], [0.5, 0.3], [0.86, 0.12]], faint)
      run([[0.14, 0.56], [0.5, 0.7], [0.86, 0.88]], ink)
      return
    case "slow":
      run([[0.12, 0.44], [0.24, 0.3], [0.36, 0.16]], faint, 0.055)
      run([[0.12, 0.86], [0.5, 0.68], [0.88, 0.5]], ink, 0.1)
      return
    case "back":
      run([[0.1, 0.72], [0.24, 0.5], [0.38, 0.28]], faint)
      run([[0.62, 0.28], [0.76, 0.5], [0.9, 0.72]], ink)
      return
    case "climb":
      run([[0.1, 0.86], [0.24, 0.72], [0.38, 0.58]], faint)
      run([[0.56, 0.44], [0.72, 0.3], [0.88, 0.16]], ink)
      return
    case "quick":
      for (const x of [0.14, 0.56]) run([[x, 0.72], [x + 0.13, 0.5], [x + 0.26, 0.28]], ink, 0.055)
      return
    case "ripple":
      for (const r of [0.12, 0.25, 0.38]) line(g, ink, s * 0.06, () => g.arc(u(0.3), u(0.72), u(r), -Math.PI * 0.55, 0.12))
      dot(g, u(0.3), u(0.72), u(0.07), ink)
      return
    default:
      // No wind: a leaf that hangs still.
      line(g, ink, s * 0.07, () => {
        g.moveTo(u(0.5), u(0.12))
        g.lineTo(u(0.5), u(0.34))
      })
      egg(g, u(0.5), u(0.58), u(0.17), u(0.27), faint)
  }
}
function danceMark(g: G, d: Dance, s: number, ink: string): void {
  const u = (n: number) => n * s
  const w = s * 0.1
  const tip = (x: number, y: number, a: number) => shape(g, ink, () => {
    for (const [k, r] of [[0, 0.17], [2.4, 0.15], [-2.4, 0.15]] as const) g.lineTo(u(x) + Math.cos(a + k) * u(r), u(y) + Math.sin(a + k) * u(r))
  })
  switch (d) {
    case "sway":
      line(g, ink, w, () => g.arc(u(0.5), u(0.2), u(0.5), Math.PI * 0.25, Math.PI * 0.75))
      tip(0.13, 0.56, Math.PI * 1.25)
      tip(0.87, 0.56, -Math.PI * 0.25)
      return
    case "hop":
      line(g, ink, w, () => {
        g.moveTo(u(0.14), u(0.82))
        g.quadraticCurveTo(u(0.32), u(-0.05), u(0.5), u(0.78))
        g.quadraticCurveTo(u(0.66), u(0.1), u(0.84), u(0.7))
      })
      return
    case "spin":
      line(g, ink, w, () => {
        for (let i = 0; i <= 40; i++) {
          const [a, r] = [i * 0.3, 0.05 + i * 0.0088]
          const [x, y] = [u(0.5 + Math.cos(a) * r), u(0.5 + Math.sin(a) * r)]
          if (i) g.lineTo(x, y)
          else g.moveTo(x, y)
        }
      })
      return
    case "stomp":
      for (const [x, y] of [[0.28, 0.62], [0.68, 0.36]] as const) {
        egg(g, u(x), u(y), u(0.13), u(0.2), ink)
        for (const i of [-1, 0, 1]) dot(g, u(x + i * 0.1), u(y - 0.27 + Math.abs(i) * 0.04), u(0.05), ink)
      }
      return
    case "tumble":
      line(g, ink, w, () => g.arc(u(0.5), u(0.5), u(0.32), -Math.PI * 0.4, Math.PI * 1.2))
      tip(0.24, 0.29, -Math.PI * 0.2)
      return
    case "bow":
      line(g, ink, w, () => {
        g.moveTo(u(0.3), u(0.88))
        g.lineTo(u(0.32), u(0.46))
        g.quadraticCurveTo(u(0.36), u(0.24), u(0.66), u(0.4))
      })
      dot(g, u(0.78), u(0.5), u(0.12), ink)
      return
    case "shimmy":
      for (const y of [0.26, 0.5, 0.74]) line(g, ink, w * 0.9, () => {
        g.moveTo(u(0.12), u(y))
        for (let i = 1; i <= 6; i++) g.lineTo(u(0.12 + i * 0.127), u(y + (i % 2 ? -0.08 : 0.08)))
      })
      return
    case "arch":
      for (const r of [0.4, 0.2]) line(g, ink, w, () => g.arc(u(0.5), u(0.74), u(r), Math.PI, TAU))
      return
    case "echo":
      // The same thing, large and then small.
      for (const [x, r] of [[0.3, 0.27], [0.8, 0.14]] as const) shape(g, ink, () => {
        g.moveTo(u(x), u(0.78 - r * 2.1))
        g.lineTo(u(x + r), u(0.78))
        g.lineTo(u(x - r), u(0.78))
      })
      return
    case "leap":
      // Up, and down.
      for (const [x, d] of [[0.3, -1], [0.7, 1]] as const) {
        line(g, ink, w, () => {
          g.moveTo(u(x), u(0.5 - d * 0.3))
          g.lineTo(u(x), u(0.5 + d * 0.2))
        })
        tip(x, 0.5 + d * 0.26, (d * Math.PI) / 2)
      }
      return
    case "swing":
      line(g, ink, w * 0.8, () => {
        g.moveTo(u(0.5), u(0.1))
        g.lineTo(u(0.74), u(0.6))
      })
      dot(g, u(0.76), u(0.66), u(0.16), ink)
      line(g, ink, w * 0.7, () => g.arc(u(0.5), u(0.1), u(0.76), Math.PI * 0.58, Math.PI * 0.72))
      return
    case "wade":
      // A great wave and two small ones.
      for (const [x, k] of [[0.06, 0.4], [0.46, 0.24], [0.7, 0.24]] as const) line(g, ink, w, () => g.arc(u(x + k / 2), u(0.6), u(k / 2), Math.PI, TAU))
      line(g, ink, w, () => {
        g.moveTo(u(0.06), u(0.8))
        g.lineTo(u(0.94), u(0.8))
      })
      return
    case "drift":
      egg(g, u(0.5), u(0.36), u(0.2), u(0.26), ink)
      for (const [x, y] of [[0.24, 0.8], [0.5, 0.86], [0.76, 0.8]] as const) dot(g, u(x), u(y), u(0.055), ink)
      return
    case "hum":
      dot(g, u(0.22), u(0.5), u(0.12), ink)
      for (const r of [0.28, 0.46, 0.64]) line(g, ink, w * 0.9, () => g.arc(u(0.22), u(0.5), u(r), -0.62, 0.62))
  }
}

/** Upright and awake: how a dancer stands in a pot, so that its face is seen. */
export const UPRIGHT: Pose = STILL
/** Where each dancer's eyes are, as a share of its height. */
export const EYES = [0.65, 0.47, 0.82, 0.73, 0.47] as const

const TINT: readonly (readonly [string, string, string])[] = [
  ["#f2b84b", "#fff0c2", "#8c4a2f"], ["#ef7f8f", "#ffe3e6", "#7d2f4e"], ["#7fc8c2", "#e6fff8", "#2d5f73"], ["#b79be8", "#f3eaff", "#533a8a"],
  ["#f08a4b", "#ffe2c2", "#6e2f2a"], ["#9ccf6b", "#f2ffd9", "#3f6b3a"], ["#e9e3d2", "#ffffff", "#8a7a66"], ["#6fa3ea", "#e2efff", "#2b3f7d"],
]
/** A moth, its middle at 0, 0, `s` across. `flap`: 1 open, 0 shut. */
export function drawMoth(g: G, m: Moth, s: number, flap = 1): void {
  const [wing, pale, dark] = TINT[m.tint] as readonly [string, string, string]
  const u = (n: number) => n * s
  for (const d of [-1, 1]) {
    g.save()
    g.scale(d * (0.25 + 0.75 * flap), 1)
    // The lower wing, and its tail.
    egg(g, u(0.2), u(0.2), u(0.17), u(0.15), dark, 0.5)
    if (m.tail > 0) line(g, dark, u(0.05), () => {
      g.moveTo(u(0.24), u(0.28))
      g.quadraticCurveTo(u(0.34), u(0.38), u(m.tail === 1 ? 0.2 : 0.4), u(0.48))
    })
    shape(g, wing, () => {
      g.moveTo(u(0.03), u(0.1))
      g.lineTo(u(0.03), u(-0.1))
      switch (m.wing) {
        case 0:
          g.quadraticCurveTo(u(0.2), u(-0.42), u(0.46), u(-0.34))
          g.quadraticCurveTo(u(0.52), u(0.02), u(0.2), u(0.14))
          return
        case 1:
          g.quadraticCurveTo(u(0.12), u(-0.5), u(0.3), u(-0.42))
          g.quadraticCurveTo(u(0.62), u(-0.16), u(0.3), u(0.16))
          return
        case 2:
          g.lineTo(u(0.5), u(-0.38))
          g.lineTo(u(0.42), u(-0.04))
          g.lineTo(u(0.28), u(0.18))
          return
        case 3:
          g.quadraticCurveTo(u(0.3), u(-0.24), u(0.5), u(-0.28))
          g.quadraticCurveTo(u(0.44), u(-0.12), u(0.5), u(0.02))
          g.quadraticCurveTo(u(0.36), u(0.06), u(0.32), u(0.18))
          return
        case 4:
          g.quadraticCurveTo(u(0.1), u(-0.36), u(0.28), u(-0.36))
          g.quadraticCurveTo(u(0.32), u(-0.22), u(0.46), u(-0.24))
          g.quadraticCurveTo(u(0.5), u(0.1), u(0.24), u(0.16))
          return
        default:
          g.quadraticCurveTo(u(0.44), u(-0.52), u(0.46), u(-0.12))
          g.quadraticCurveTo(u(0.42), u(0.14), u(0.16), u(0.16))
      }
    })
    const [x, y] = [0.29, -0.13]
    if (m.pattern === 0) {
      dot(g, u(x), u(y), u(0.095), pale)
      dot(g, u(x), u(y), u(0.045), dark)
    } else if (m.pattern === 1) for (const k of [0, 1]) line(g, pale, u(0.035), () => g.arc(u(0.04), u(0), u(0.2 + k * 0.12), -1.05, 0.15))
    else if (m.pattern === 2) for (const [a, b] of [[0.18, -0.16], [0.31, -0.22], [0.3, -0.05]] as const) dot(g, u(a), u(b), u(0.045), pale)
    else if (m.pattern === 3) for (const a of [-0.95, -0.55, -0.15]) line(g, pale, u(0.028), () => {
      g.moveTo(u(0.07), u(-0.02))
      g.lineTo(u(0.07 + Math.cos(a) * 0.28), u(-0.02 + Math.sin(a) * 0.28))
    })
    else if (m.pattern === 4) egg(g, u(x), u(y), u(0.12), u(0.05), pale, -0.6)
    else line(g, pale, u(0.035), () => {
      g.moveTo(u(0.14), u(0.02))
      for (const [a, b] of [[0.2, -0.14], [0.26, -0.02], [0.32, -0.2], [0.38, -0.08]] as const) g.lineTo(u(a), u(b))
    })
    g.restore()
  }
  egg(g, 0, u(0.03), u(0.06), u(0.19), dark)
  dot(g, 0, u(-0.17), u(0.075), dark)
  for (const d of [-1, 1]) {
    line(g, dark, u(0.022), () => {
      g.moveTo(d * u(0.03), u(-0.22))
      if (m.feeler === 0) g.quadraticCurveTo(d * u(0.06), u(-0.38), d * u(0.16), u(-0.4))
      else if (m.feeler === 1) g.lineTo(d * u(0.12), u(-0.42))
      else if (m.feeler === 2) g.bezierCurveTo(d * u(0.02), u(-0.36), d * u(0.18), u(-0.32), d * u(0.12), u(-0.44))
      else g.quadraticCurveTo(d * u(0.14), u(-0.3), d * u(0.08), u(-0.42))
    })
    if (m.feeler % 2 === 1) dot(g, d * u(m.feeler === 1 ? 0.12 : 0.08), u(-0.42), u(0.028), pale)
    dot(g, d * u(0.03), u(-0.18), u(0.022), "#fffdf6")
  }
}

/** What a flower stands in: dark, so that every petal stands out from it without its color, struck or not. */
export const dugEarth = (look: Look): string => look.edge

/** A clay pot, standing on `y`. */
export function drawPotShape(g: G, x: number, y: number, w: number, color: string, dark: string): void {
  shape(g, color, () => {
    g.moveTo(x - w * 0.42, y - w * 0.62)
    g.lineTo(x + w * 0.42, y - w * 0.62)
    g.lineTo(x + w * 0.3, y)
    g.lineTo(x - w * 0.3, y)
  })
  block(g, x - w * 0.5, y - w * 0.78, w, w * 0.22, w * 0.06, dark)
}
/** The place a bed is in: a sky, two hills, and one thing found nowhere else. */
export function drawPlace(g: G, look: Look, bed: number, w: number, h: number, t: number): void {
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, look.sky[0])
  sky.addColorStop(1, look.sky[1])
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const m = Math.min(w, h)
  const drift = (n: number) => Math.sin(t * 0.25 + n) * m * 0.012
  if (bed === 0) {
    dot(g, w * 0.82, h * 0.16 + drift(0), m * 0.09, look.light)
    for (const [x, y, r] of [[0.2, 0.2, 0.07], [0.3, 0.17, 0.09], [0.41, 0.21, 0.06]] as const) dot(g, w * x + drift(1) * 2, h * y, m * r, "rgba(255, 255, 255, 0.42)")
  } else if (bed === 1) {
    // Rings of mist, as a struck gong would leave.
    for (const r of [0.12, 0.2, 0.29]) line(g, "rgba(255, 233, 190, 0.35)", m * 0.018, () => g.arc(w * 0.76, h * 0.24, m * r + drift(r * 9), 0, TAU))
    dot(g, w * 0.76, h * 0.24, m * 0.06, look.light)
  } else if (bed === 2) {
    line(g, "rgba(230, 250, 255, 0.4)", Math.max(1.5, m * 0.005), () => {
      for (let i = 0; i < 34; i++) {
        const x = ((i * 0.618) % 1) * w * 1.1
        const y = (((i * 0.377) % 1) * h + t * h * 0.22) % h
        g.moveTo(x, y)
        g.lineTo(x - m * 0.012, y + m * 0.05)
      }
    })
  } else if (bed === 3) {
    for (const [x, y, n] of [[0.12, 0.16, 0], [0.36, 0.1, 2], [0.66, 0.15, 4], [0.9, 0.09, 1]] as const) {
      line(g, "rgba(60, 20, 40, 0.35)", Math.max(1, m * 0.004), () => {
        g.moveTo(w * x, 0)
        g.lineTo(w * x + drift(n), h * y)
      })
      egg(g, w * x + drift(n), h * y + m * 0.04, m * 0.036, m * 0.048, look.petals[n])
      egg(g, w * x + drift(n), h * y + m * 0.04, m * 0.016, m * 0.04, look.light)
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const [x, len] = [w * (i / 8), h * (0.07 + ((i * 0.37) % 1) * 0.12)]
      shape(g, look.near, () => {
        g.moveTo(x - m * 0.05, 0)
        g.lineTo(x, len)
        g.lineTo(x + m * 0.05, 0)
      })
    }
    for (let i = 0; i < 12; i++) dot(g, ((i * 0.618) % 1) * w, h * (0.15 + ((i * 0.29) % 1) * 0.5) + drift(i), m * 0.007, look.light)
  }
  for (const [color, y, k] of [[look.hill, 0.6, 1], [look.near, 0.76, -1]] as const) shape(g, color, () => {
    g.moveTo(0, h * (y + 0.05 * k))
    g.bezierCurveTo(w * 0.3, h * (y - 0.09), w * 0.6, h * (y + 0.09), w, h * (y - 0.05 * k))
    g.lineTo(w, h)
    g.lineTo(0, h)
  })
}
