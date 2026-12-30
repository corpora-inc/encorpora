// Who lives in the garden, drawn in code by the hand that drew the birds: a
// round body, a big head, bright eyes. Most are one shape with many looks; a
// few (the snail, the frog, the moth) are their own. Each stands on its feet
// at x, y and is about `s` tall.

import { edgeOn, mix } from "./themes.ts"

type G = CanvasRenderingContext2D
const TAU = Math.PI * 2
const INK = "#2a1c22"

export type CritterPose = { readonly t: number; readonly blink?: boolean; readonly hop?: number; readonly look?: number }

/** While this is set, everything is drawn in it and a little larger: the edge, laid down before the drawing itself. */
let edge: string | null = null
const EDGE = 0.045
const oval = (g: G, x: number, y: number, a: number, b: number, turn: number, c: string) => {
  const more = edge ? EDGE / 2 : 0
  g.fillStyle = edge ?? c
  g.beginPath()
  g.ellipse(x, y, a + more, b + more, turn, 0, TAU)
  g.fill()
}
/** The still shapes, read once. */
const shapes = new Map<string, Path2D>()
const path = (g: G, d: string, c: string) => {
  let shape = shapes.get(d)
  if (!shape) {
    shape = new Path2D(d)
    shapes.set(d, shape)
  }
  g.fillStyle = edge ?? c
  g.fill(shape)
  if (!edge) return
  g.strokeStyle = edge
  g.lineWidth = EDGE
  g.stroke(shape)
}
const line = (g: G, d: string, c: string, w: number) => {
  g.strokeStyle = edge ?? c
  g.lineWidth = w + (edge ? EDGE : 0)
  g.stroke(new Path2D(d))
}

type Ears = "long" | "round" | "point" | "tiny" | "flop" | "fawn"
type Critter = {
  readonly body: string
  readonly belly: string
  readonly dark: string
  readonly ears: Ears
  readonly nose: string
  readonly tail: "bush" | "puff" | "thin" | "ring" | "curl" | "none"
  readonly marks?: "mask" | "stripe" | "spots" | "patches" | "wool" | "horn" | "kid" | "snout" | "teeth"
  readonly wide?: number
  /** On four feet, seen from the side: how long its legs, its body and how deep, how high it carries its head and how large. Left out: it sits up. */
  readonly four?: { readonly legs: number; readonly long: number; readonly deep: number; readonly neck: number; readonly head: number }
  /** Sitting up: taller than most, or smaller altogether. */
  readonly tall?: number
  readonly small?: number
  /** Larger ears than most. */
  readonly ear?: number
  /** What it sits in, or holds. */
  readonly with?: "hill" | "branch" | "bamboo" | "acorn"
}

const CRITTERS: Readonly<Record<string, Critter>> = {
  rabbit: { body: "#d9c3a8", belly: "#fff6e8", dark: "#b5977a", ears: "long", nose: "#f08a96", tail: "puff" },
  mouse: { body: "#a9b0c0", belly: "#eef1f7", dark: "#7e869a", ears: "round", nose: "#f58fa3", tail: "thin", wide: 0.86, small: 0.74, ear: 1.7 },
  squirrel: { body: "#c4602c", belly: "#ffeeda", dark: "#8f4218", ears: "point", nose: "#5a2f1c", tail: "none", wide: 0.84, with: "acorn" },
  mole: { body: "#5b5266", belly: "#7d7389", dark: "#3e3748", ears: "tiny", nose: "#ff9fb0", tail: "none", marks: "snout", wide: 1.1, with: "hill" },
  cat: { body: "#f2a94e", belly: "#fff3dc", dark: "#cf7f2a", ears: "point", nose: "#e8707f", tail: "curl", marks: "stripe", wide: 0.92 },
  piglet: { body: "#ffb3bf", belly: "#ffd6dc", dark: "#e68899", ears: "flop", nose: "#e0788b", tail: "curl", marks: "snout", four: { legs: 0.11, long: 0.66, deep: 0.44, neck: -0.06, head: 0.84 } },
  fox: { body: "#ee7a33", belly: "#fff7ec", dark: "#8c3b18", ears: "point", nose: "#2a1c22", tail: "bush", marks: "mask", four: { legs: 0.2, long: 0.56, deep: 0.25, neck: 0.12, head: 0.8 } },
  lamb: { body: "#fbf6ec", belly: "#ffffff", dark: "#5b4a48", ears: "flop", nose: "#5b4a48", tail: "puff", marks: "wool", four: { legs: 0.17, long: 0.58, deep: 0.38, neck: 0.04, head: 0.68 } },
  badger: { body: "#6d6f7a", belly: "#d9dbe2", dark: "#26262e", ears: "round", nose: "#26262e", tail: "puff", marks: "stripe", four: { legs: 0.07, long: 0.78, deep: 0.33, neck: -0.05, head: 0.7 } },
  fawn: { body: "#c98a55", belly: "#fff0dc", dark: "#8f5a30", ears: "fawn", nose: "#40261a", tail: "puff", marks: "spots", four: { legs: 0.33, long: 0.46, deep: 0.23, neck: 0.24, head: 0.66 } },
  otter: { body: "#8a6248", belly: "#e9cfae", dark: "#5f402c", ears: "tiny", nose: "#2f1e17", tail: "thin", wide: 0.72, tall: 1.55, small: 0.84 },
  kid: { body: "#efe6d6", belly: "#ffffff", dark: "#a08a70", ears: "flop", nose: "#a8707a", tail: "puff", marks: "kid", four: { legs: 0.2, long: 0.5, deep: 0.32, neck: 0.08, head: 0.86 } },
  koala: { body: "#9fa9b8", belly: "#eef1f5", dark: "#747f90", ears: "round", nose: "#33303c", tail: "none", marks: "patches", wide: 0.96, small: 0.86, ear: 1.35, with: "branch" },
  raccoon: { body: "#8f949f", belly: "#dfe2e8", dark: "#34343e", ears: "point", nose: "#26262e", tail: "ring", marks: "mask", four: { legs: 0.1, long: 0.54, deep: 0.36, neck: 0.04, head: 0.84 } },
  bear: { body: "#96613a", belly: "#e2b98a", dark: "#6c4224", ears: "round", nose: "#33201a", tail: "puff", marks: "patches", wide: 1.36 },
  panda: { body: "#c9552b", belly: "#4a2620", dark: "#7c2c14", ears: "point", nose: "#2a1c22", tail: "ring", marks: "patches", wide: 1.0, small: 0.9, with: "bamboo" },
  unicorn: { body: "#fff6fd", belly: "#ffffff", dark: "#c9a4f2", ears: "point", nose: "#f0a0c0", tail: "bush", marks: "horn", four: { legs: 0.27, long: 0.5, deep: 0.27, neck: 0.2, head: 0.72 } },
}

/** Where the head goes, and how large, once the body is drawn. */
type Neck = { readonly x: number; readonly y: number; readonly s: number }

function tailOf(g: G, c: Critter): void {
  if (c.tail === "bush" || c.tail === "ring") {
    path(g, "M0 .06C-.3 .1 -.42 -.18 -.3 -.44C-.24 -.56 -.08 -.52 -.1 -.38C-.12 -.22 -.02 -.18 .08 -.12Z", c.marks === "horn" ? "#ff9ed2" : c.body)
    if (c.tail === "ring") for (const [x, y, a] of [[-0.24, -0.06, 0.5], [-0.27, -0.22, 0.1], [-0.2, -0.4, -0.5]] as const) oval(g, x, y, 0.1, 0.032, a, c.dark)
    else path(g, "M-.3 -.44C-.24 -.56 -.08 -.52 -.1 -.38C-.14 -.42 -.24 -.42 -.31 -.36Z", c.marks === "horn" ? "#ffe07a" : c.belly)
  } else if (c.tail === "puff") oval(g, -0.08, -0.02, 0.09, 0.085, 0, c.marks === "wool" ? c.body : c.belly)
  else if (c.tail === "thin") line(g, "M0 .04C-.16 .08 -.3 .02 -.32 -.12", c.dark, 0.045)
  else if (c.tail === "curl") line(g, "M0 .04C-.18 .06 -.26 -.1 -.18 -.22C-.13 -.29 -.04 -.24 -.09 -.17", c.dark, 0.05)
}

/** On four feet, from the side. */
function standing(g: G, c: Critter, p: CritterPose, f: NonNullable<Critter["four"]>): Neck {
  const wag = Math.sin(p.t * 1.9) * 0.12
  const y = -(f.legs + f.deep / 2)
  const back = -f.long / 2 - 0.02
  g.save()
  g.translate(back + 0.05, y - f.deep * 0.12)
  if (c.tail === "bush" && c.marks !== "horn") {
    // A fox carries it low and long behind.
    g.rotate(wag * 0.7)
    g.scale(0.84, 0.95)
    path(g, "M.06 -.07C-.12 -.12 -.32 -.06 -.42 .1C-.3 .2 -.08 .16 .06 .07Z", c.body)
    path(g, "M-.42 .1C-.4 .04 -.35 0 -.3 -.03C-.28 .04 -.27 .1 -.25 .15C-.31 .17 -.38 .15 -.42 .1Z", c.belly)
  } else if (c.marks === "horn") {
    g.rotate(wag * 0.7)
    path(g, "M.05 -.08C-.12 -.16 -.24 -.02 -.2 .16C-.18 .26 -.26 .28 -.28 .3C-.14 .34 -.06 .24 -.07 .12C-.08 .04 -.02 .02 .05 .04Z", "#ff9ed2")
    path(g, "M.04 -.03C-.08 -.08 -.15 .02 -.12 .16C-.11 .22 -.14 .26 -.17 .28C-.09 .27 -.06 .2 -.07 .12C-.08 .05 -.02 .03 .04 .03Z", "#ffe07a")
  } else {
    g.rotate(wag)
    if (c.tail === "ring") g.scale(0.9, 0.95)
    tailOf(g, c)
  }
  g.restore()
  const leg = (x: number, color: string) => {
    g.strokeStyle = edge ?? color
    g.lineWidth = (f.legs > 0.2 ? 0.065 : 0.1) + (edge ? EDGE : 0)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x, -0.035)
    g.stroke()
    oval(g, x + 0.012, -0.03, f.legs > 0.2 ? 0.045 : 0.062, 0.03, 0, c.dark)
  }
  const coat = c.marks === "wool" ? c.dark : c.body
  for (const x of [-0.22, 0.34]) leg(x * f.long, mix(coat, c.dark, 0.45))
  for (const x of [-0.36, 0.2]) leg(x * f.long, coat)
  const breath = Math.sin(p.t * 2.1) * 0.006
  if (c.marks === "wool") for (let i = 0; i < 12; i++) oval(g, Math.cos((i / 12) * TAU) * f.long * 0.42, y + Math.sin((i / 12) * TAU) * f.deep * 0.4, 0.1, 0.1, 0, i % 2 ? c.body : mix(c.body, "#b9a98f", 0.14))
  oval(g, 0, y, f.long / 2, f.deep / 2 + breath, 0, c.body)
  if (f.neck > 0.1) {
    g.strokeStyle = edge ?? c.body
    g.lineWidth = 0.17 + (edge ? EDGE : 0)
    g.beginPath()
    g.moveTo(f.long * 0.32, y)
    g.lineTo(f.long * 0.44, y - f.deep * 0.4 - f.neck * 0.7)
    g.stroke()
  }
  oval(g, 0.02, y + f.deep * 0.24, f.long * 0.36, f.deep * 0.22, 0, c.belly)
  if (c.marks === "spots") for (const [x, dy] of [[-0.16, -0.06], [-0.09, -0.02], [-0.04, -0.07], [0.04, -0.05], [-0.13, 0.02]] as const) oval(g, x, y + dy, 0.022, 0.018, 0, "#fff3df")
  return { x: f.long * 0.46, y: -(f.legs + f.deep) - f.neck - 0.02, s: f.head }
}

/** Sitting up, facing out. */
function sitting(g: G, c: Critter, p: CritterPose): Neck {
  const k = c.wide ?? 1
  const tall = c.tall ?? 1
  const breath = 1 + Math.sin(p.t * 2.1) * 0.012
  if (c.with === "branch") {
    // Up a stump of a gum tree.
    line(g, "M-.16 0V-.98", "#a9826a", 0.13)
    line(g, "M-.16 -.8C-.24 -.86 -.3 -.86 -.36 -.92M-.16 -.12H-.2", "#a9826a", 0.05)
    for (const [x, y, a] of [[-0.4, -0.96, -0.7], [-0.34, -0.84, 0.5], [-0.1, -1, -1.2]] as const) oval(g, x, y, 0.075, 0.032, a, "#7fae6a")
    g.translate(0.08, 0)
  }
  if (c.with === "acorn") {
    // All tail: up behind the back and over at the top.
    g.save()
    g.translate(-0.14, -0.05)
    g.rotate(Math.sin(p.t * 1.9) * 0.05)
    path(g, "M.08 .04C-.2 .08 -.4 -.12 -.36 -.42C-.34 -.72 -.2 -.96 .02 -.96C.12 -.96 .14 -.84 .05 -.8C-.08 -.74 -.06 -.6 -.02 -.46C.04 -.3 .06 -.16 .12 -.1Z", c.body)
    path(g, "M0 0C-.18 0 -.28 -.18 -.25 -.42C-.23 -.62 -.16 -.78 -.04 -.84C-.14 -.68 -.13 -.56 -.09 -.42C-.05 -.26 -.02 -.14 0 0Z", mix(c.body, "#ffe2c4", 0.45))
    g.restore()
  } else {
    g.save()
    g.translate(-0.2 * k, -0.14)
    g.rotate(Math.sin(p.t * 1.9) * 0.12)
    tailOf(g, c)
    g.restore()
  }
  if (c.with !== "hill") for (const x of [-0.13, 0.13]) oval(g, x * k, -0.035, 0.1, 0.045, 0, c.dark)
  g.save()
  g.scale(1 / breath, breath * tall)
  oval(g, 0, -0.24, 0.25 * k, 0.22, 0, c.body)
  oval(g, 0.03, -0.2, 0.16 * k, 0.155, 0, c.belly)
  if (c.with !== "hill") for (const x of [-0.15, 0.19]) oval(g, x * k, -0.2, 0.05, 0.085, x > 0 ? 0.35 : -0.35, mix(c.body, c.dark, 0.3))
  g.restore()
  if (c.with === "acorn") {
    oval(g, 0.05, -0.2, 0.06, 0.07, 0, "#c98f45")
    path(g, "M-.03 -.23C-.02 -.31 .12 -.31 .13 -.23Z", "#7a4f28")
  } else if (c.with === "bamboo") {
    line(g, "M.3 .0L.36 -.98", "#7fb24a", 0.055)
    line(g, "M.29 -.3L.35 -.31M.32 -.6L.38 -.61", "#5b8a32", 0.02)
    for (const [x, y, a] of [[0.46, -0.86, 0.4], [0.27, -0.94, -2.6], [0.45, -0.52, 0.2]] as const) oval(g, x, y, 0.09, 0.028, a, "#93c65a")
    oval(g, 0.24, -0.3, 0.09, 0.05, -0.3, c.body)
  } else if (c.with === "hill") {
    // Just up, with half the lawn on its shoulders.
    path(g, "M-.5 0C-.42 -.16 -.3 -.24 -.18 -.22C-.06 -.3 .1 -.28 .2 -.22C.32 -.24 .44 -.14 .52 0Z", "#8a5d3e")
    for (const [x, y] of [[-0.3, -0.12], [0, -0.17], [0.28, -0.1], [-0.12, -0.06]] as const) oval(g, x, y, 0.035, 0.022, 0, "#6b4630")
    for (const x of [-0.17, 0.2]) {
      oval(g, x, -0.27, 0.075, 0.05, x > 0 ? 0.3 : -0.3, c.nose)
      line(g, `M${x - 0.03} -.27V-.21M${x} -.27V-.2M${x + 0.03} -.27V-.21`, mix(c.nose, "#5a1f30", 0.35), 0.014)
    }
  }
  return { x: 0.02, y: 0.24 - 0.44 * tall - 0.4, s: 1 }
}

function critter(g: G, c: Critter, p: CritterPose): void {
  const k = c.four ? 1 : Math.min(1.06, c.wide ?? 1)
  g.save()
  if (c.small) g.scale(c.small, c.small)
  const neck = c.four ? standing(g, c, p, c.four) : sitting(g, c, p)
  // Head.
  g.translate(neck.x + (p.look ?? 0) * 0.02, neck.y)
  g.scale(neck.s, neck.s)
  g.rotate(Math.sin(p.t * 0.8) * 0.05)
  ears(g, c, p.t)
  if (c.marks === "wool") for (let i = 0; i < 6; i++) oval(g, -0.17 + i * 0.068, -0.18 - Math.sin((i / 5) * Math.PI) * 0.05, 0.065, 0.06, 0, c.body)
  oval(g, 0, 0, 0.25 * k, 0.22, 0, c.marks === "wool" ? c.dark : c.body)
  if (c.marks === "mask") {
    if (c.tail === "ring") {
      oval(g, -0.1, 0.01, 0.105, 0.07, -0.2, c.dark)
      oval(g, 0.12, 0.01, 0.105, 0.07, 0.2, c.dark)
    } else path(g, "M-.24 .02C-.16 .2 -.06 .21 .01 .21C.08 .21 .18 .2 .26 .02C.17 .0 .1 .06 .01 .06C-.08 .06 -.15 .0 -.24 .02Z", c.belly)
  } else if (c.marks === "stripe") {
    if (c.dark === "#26262e") {
      oval(g, 0, 0, 0.24, 0.21, 0, "#f4f5f8")
      path(g, "M-.19 -.14C-.12 -.2 -.07 -.2 -.05 -.19C-.05 -.04 -.07 .1 -.13 .17C-.2 .12 -.24 0 -.19 -.14ZM.21 -.14C.14 -.2 .09 -.2 .07 -.19C.07 -.04 .09 .1 .15 .17C.22 .12 .26 0 .21 -.14Z", c.dark)
    } else line(g, "M-.05 -.2V-.12M.01 -.21V-.11M.07 -.2V-.12M-.23 .0L-.16 .01M.25 .0L.18 .01", c.dark, 0.026)
  } else if (c.marks === "patches" && c.tail === "ring") {
    oval(g, -0.15, 0.08, 0.075, 0.09, 0.3, "#fff3e4")
    oval(g, 0.17, 0.08, 0.075, 0.09, -0.3, "#fff3e4")
    oval(g, -0.1, -0.11, 0.045, 0.025, -0.3, "#fff3e4")
    oval(g, 0.12, -0.11, 0.045, 0.025, 0.3, "#fff3e4")
  }
  const pale = c.marks === "wool" ? c.dark : c.marks === "mask" && c.tail !== "ring" ? c.belly : c.tail === "ring" ? "#fff3e4" : c.marks === "stripe" && c.dark === "#26262e" ? "#f4f5f8" : c.belly
  if (c.marks !== "snout") oval(g, 0.01, 0.09, 0.105, 0.078, 0, pale)
  // Eyes.
  const light = c.marks === "wool" || c.marks === "mask" || (c.marks === "stripe" && c.dark === "#26262e") || c.body === "#5b5266"
  for (const x of [-0.095, 0.115]) {
    if (p.blink) {
      line(g, `M${x - 0.035} -.005Q${x} .025 ${x + 0.035} -.005`, light ? "#fff6ea" : INK, 0.02)
      continue
    }
    if (light) oval(g, x, -0.005, 0.047, 0.052, 0, "#ffffff")
    oval(g, x + (p.look ?? 0) * 0.008, 0, 0.036, 0.042, 0, INK)
    oval(g, x - 0.011, -0.015, 0.013, 0.013, 0, "#ffffff")
  }
  // Nose and mouth.
  if (c.marks === "snout") {
    oval(g, 0.01, 0.075, 0.075, 0.055, 0, c.nose)
    for (const x of [-0.015, 0.035]) oval(g, x, 0.075, 0.011, 0.017, 0, mix(c.nose, "#5a1f30", 0.6))
    line(g, "M-.03 .15Q.01 .175 .05 .15", mix(c.dark, INK, 0.5), 0.016)
  } else {
    oval(g, 0.01, 0.055, c.ears === "round" && c.marks === "patches" ? 0.045 : 0.03, c.ears === "round" && c.marks === "patches" ? 0.05 : 0.022, 0, c.nose === c.dark && c.marks === "wool" ? "#f0a4ae" : c.nose)
    line(g, "M.01 .075V.1M.01 .1Q-.02 .13 -.05 .11M.01 .1Q.04 .13 .07 .11", c.marks === "wool" ? "#d9c8c0" : mix(c.dark, INK, 0.5), 0.015)
  }
  g.globalAlpha = 0.5
  for (const x of [-0.17, 0.19]) oval(g, x, 0.07, 0.035, 0.023, 0, "#ff8f8f")
  g.globalAlpha = 1
  if (c.marks === "horn") {
    path(g, "M-.02 -.18L.03 -.44L.08 -.18Z", "#ffd45e")
    line(g, "M-.005 -.24L.065 -.27M.01 -.31L.052 -.33", "#e6a92e", 0.014)
    path(g, "M-.05 -.21C-.2 -.26 -.3 -.12 -.26 .06C-.22 0 -.2 -.04 -.14 -.06C-.16 -.12 -.1 -.18 -.05 -.21Z", "#ff9ed2")
    path(g, "M-.04 -.2C-.13 -.2 -.19 -.13 -.19 -.03C-.15 -.07 -.12 -.08 -.09 -.09Z", "#8fd6ff")
  }
  if (c.marks === "kid") for (const [x, a] of [[-0.075, -0.25], [0.095, 0.25]] as const) {
    g.save()
    g.translate(x, -0.19)
    g.rotate(a)
    path(g, "M-.028 .02L0 -.13L.028 .02Z", "#8a7458")
    g.restore()
  }
  g.restore()
}

function ears(g: G, c: Critter, t: number): void {
  const twitch = Math.max(0, Math.sin(t * 1.3) - 0.93) * 3
  for (const side of [-1, 1]) {
    g.save()
    g.translate(side * 0.13 + 0.01, -0.13)
    g.scale(side * (c.ear ?? 1), c.ear ?? 1)
    if (c.ears === "long") {
      g.rotate(0.16 + (side > 0 ? twitch : 0))
      oval(g, 0, -0.17, 0.06, 0.2, 0, c.body)
      oval(g, 0, -0.16, 0.032, 0.15, 0, "#f7b6bd")
    } else if (c.ears === "round") {
      oval(g, 0.06, -0.03, 0.1, 0.1, 0, c.marks === "stripe" ? c.dark : c.body)
      oval(g, 0.06, -0.02, 0.06, 0.06, 0, c.marks === "stripe" ? "#f4f5f8" : mix(c.belly, "#f7a6b0", 0.4))
    } else if (c.ears === "point") {
      g.rotate(0.1 + (side > 0 ? twitch * 0.6 : 0))
      path(g, "M-.09 .05L.03 -.19L.12 .08Z", c.tail === "ring" && c.marks === "patches" ? "#fff3e4" : c.body)
      path(g, "M-.045 .03L.03 -.12L.08 .05Z", c.marks === "mask" ? c.dark : mix(c.belly, "#f7a6b0", 0.45))
    } else if (c.ears === "flop") {
      g.rotate(0.75)
      oval(g, 0.09, -0.04, 0.12, 0.05, 0.1, c.marks === "wool" ? c.dark : mix(c.body, c.dark, 0.4))
    } else if (c.ears === "fawn") {
      g.rotate(0.35 + (side > 0 ? twitch * 0.6 : 0))
      oval(g, 0.09, -0.05, 0.12, 0.055, -0.35, c.body)
      oval(g, 0.09, -0.05, 0.08, 0.03, -0.35, "#f7c9b6")
    } else oval(g, 0.05, 0, 0.045, 0.04, 0, c.dark)
    g.restore()
  }
}

const eyes = (g: G, x: number, y: number, gap: number, r: number, p: CritterPose) => {
  for (const ex of [x - gap, x + gap]) {
    if (p.blink) line(g, `M${ex - r} ${y}Q${ex} ${y + r} ${ex + r} ${y}`, INK, r * 0.5)
    else {
      oval(g, ex, y, r, r * 1.12, 0, INK)
      oval(g, ex - r * 0.3, y - r * 0.35, r * 0.36, r * 0.36, 0, "#ffffff")
    }
  }
}

const OWN: Readonly<Record<string, (g: G, p: CritterPose) => void>> = {
  snail: (g, p) => {
    const s = Math.sin(p.t * 1.2) * 0.03
    path(g, "M-.42 -.02C-.3 -.14 .1 -.12 .24 -.2C.3 -.3 .24 -.42 .34 -.46C.46 -.5 .52 -.36 .48 -.24C.42 -.06 .3 0 .1 0H-.36Z", "#e3b283")
    line(g, `M.36 -.44L${0.3 + s} -.62M.43 -.44L${0.48 + s} -.62`, "#e3b283", 0.035)
    oval(g, 0.3 + s, -0.63, 0.035, 0.035, 0, INK)
    oval(g, 0.48 + s, -0.63, 0.035, 0.035, 0, INK)
    oval(g, -0.06, -0.3, 0.28, 0.27, 0, "#a14f9e")
    line(g, "M-.06 -.3C0 -.36 .08 -.3 .04 -.22C-.02 -.12 -.18 -.16 -.2 -.3C-.2 -.46 0 -.5 .12 -.38", "#efb6ec", 0.045)
    line(g, "M.38 -.3Q.42 -.27 .46 -.31", "#8a5a3a", 0.018)
  },
  hedgehog: (g, p) => {
    for (const x of [-0.14, 0.1]) oval(g, x, -0.03, 0.07, 0.035, 0, "#8a5c3c")
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.98 + (i / 10) * 0.98)
      const r = 0.42 - ring * 0.09
      g.save()
      g.translate(-0.08 + Math.cos(a) * r * 0.86, -0.2 + Math.sin(a) * r)
      g.rotate(a + Math.PI / 2 + Math.sin(p.t * 1.6 + i) * 0.03)
      path(g, "M-.035 .1L0 -.06L.035 .1Z", ["#6b4630", "#8a5d3e", "#a87750"][ring] as string)
      g.restore()
    }
    oval(g, -0.06, -0.22, 0.31, 0.2, 0, "#9a6b48")
    path(g, "M.02 -.38C.22 -.42 .32 -.26 .44 -.17C.46 -.1 .36 -.06 .22 -.05C.06 -.04 -.04 -.12 -.02 -.24Z", "#f3d3ab")
    oval(g, 0.45, -0.17, 0.038, 0.034, 0, INK)
    eyes(g, 0.23, -0.24, 0.055, 0.03, p)
    oval(g, 0.02, -0.36, 0.055, 0.055, 0, "#d9a679")
    line(g, "M.28 -.12Q.33 -.09 .38 -.12", "#8a5c3c", 0.016)
  },
  frog: (g, p) => {
    for (const s of [-1, 1]) {
      oval(g, s * 0.27, -0.1, 0.13, 0.09, s * 0.3, "#4d9e3a")
      oval(g, s * 0.25, -0.025, 0.12, 0.03, 0, "#6cc04c")
    }
    oval(g, 0, -0.24, 0.29, 0.22, 0, "#6cc04c")
    oval(g, 0, -0.17, 0.2, 0.14, 0, "#e2f4b4")
    for (const s of [-1, 1]) {
      oval(g, s * 0.15, -0.46, 0.1, 0.1, 0, "#6cc04c")
      oval(g, s * 0.15, -0.47, 0.066, 0.068, 0, "#ffffff")
    }
    eyes(g, 0, -0.465, 0.145, 0.04, p)
    line(g, "M-.17 -.31Q0 -.2 .17 -.31", "#2f6d22", 0.024)
    const puff = 0.04 + Math.max(0, Math.sin(p.t * 1.5)) * 0.03
    oval(g, 0, -0.2 + puff * 0.2, puff * 1.6, puff, 0, "#f4fbd8")
  },
  ladybird: (g, p) => {
    for (const x of [-0.18, -0.02, 0.14]) line(g, `M${x} -.08L${x - 0.03} 0`, INK, 0.03)
    oval(g, 0.26, -0.2, 0.13, 0.12, 0, "#2b2530")
    path(g, "M-.36 -.08C-.36 -.38 -.16 -.44 -.04 -.44C.14 -.44 .24 -.3 .24 -.08Z", "#ee3b34")
    line(g, "M-.04 -.44C-.02 -.3 -.04 -.2 -.06 -.08", "#2b2530", 0.025)
    for (const [x, y, r] of [[-0.21, -0.27, 0.052], [-0.24, -0.14, 0.04], [0.1, -0.29, 0.048], [0.1, -0.15, 0.042]] as const) oval(g, x, y, r, r, 0, "#2b2530")
    for (const x of [0.27, 0.35]) oval(g, x, -0.22, 0.036, p.blink ? 0.008 : 0.04, 0, "#ffffff")
    line(g, "M.24 -.3C.24 -.4 .28 -.44 .32 -.46M.3 -.3C.34 -.38 .38 -.4 .42 -.4", "#2b2530", 0.018)
  },
  tortoise: (g, p) => {
    for (const x of [-0.24, 0.12]) oval(g, x, -0.05, 0.08, 0.055, 0, "#8fae55")
    path(g, "M.2 -.12C.3 -.12 .3 -.34 .36 -.4C.46 -.48 .58 -.38 .54 -.26C.5 -.14 .36 -.04 .24 -.04Z", "#a5c566")
    path(g, "M-.44 -.08C-.42 -.42 -.16 -.5 -.06 -.5C.12 -.5 .3 -.36 .3 -.08Z", "#b0733c")
    path(g, "M-.14 -.4L.02 -.4L.08 -.26L-.06 -.17L-.2 -.26Z", "#d99b56")
    path(g, "M-.36 -.24L-.26 -.3L-.24 -.16L-.4 -.12ZM.14 -.3L.24 -.22L.27 -.12L.13 -.17Z", "#d99b56")
    line(g, "M-.46 -.08H.32", "#8a5526", 0.05)
    eyes(g, 0.455, -0.32, 0.035, 0.026, p)
    line(g, "M.44 -.24Q.49 -.21 .53 -.25", "#5f7a2f", 0.018)
  },
  bee: (g, p) => {
    const up = Math.sin(p.t * 3) * 0.03
    g.translate(0, -0.12 + up)
    const flap = Math.abs(Math.sin(p.t * 24))
    for (const [x, a] of [[-0.1, -0.5], [0.08, 0.3]] as const) oval(g, x, -0.46, 0.1, 0.12 + flap * 0.06, a, "rgba(225,244,252,0.92)")
    oval(g, 0, -0.22, 0.32, 0.22, 0, "#ffc71f")
    if (edge) return
    g.save()
    g.beginPath()
    g.ellipse(0, -0.22, 0.32, 0.22, 0, 0, TAU)
    g.clip()
    g.fillStyle = "#ffc71f"
    g.fillRect(-0.4, -0.5, 0.8, 0.6)
    g.fillStyle = "#4a3320"
    g.fillRect(-0.2, -0.5, 0.09, 0.6)
    g.fillRect(-0.02, -0.5, 0.09, 0.6)
    g.restore()
    eyes(g, 0.2, -0.25, 0.045, 0.032, p)
    line(g, "M.17 -.16Q.21 -.13 .25 -.16", "#4a3320", 0.018)
    line(g, "M.2 -.42C.22 -.5 .26 -.52 .3 -.52M.12 -.43C.12 -.52 .16 -.56 .2 -.56", "#4a3320", 0.018)
  },
  duckling: (g, p) => {
    for (const x of [-0.06, 0.08]) path(g, `M${x} -.1L${x - 0.03} 0H${x + 0.09}Z`, "#f08a2c")
    path(g, "M-.36 -.36C-.3 -.3 -.24 -.34 -.14 -.36C.1 -.4 .26 -.3 .24 -.18C.2 -.06 -.02 -.06 -.12 -.08C-.28 -.1 -.38 -.2 -.36 -.36Z", "#ffd84a")
    g.save()
    g.translate(-0.06, -0.24)
    g.rotate(Math.sin(p.t * 2.3) * 0.12)
    oval(g, -0.02, 0, 0.13, 0.08, 0.2, "#f2bd2a")
    g.restore()
    oval(g, 0.16, -0.5, 0.17, 0.165, 0, "#ffe06b")
    path(g, "M.12 -.65C.12 -.74 .18 -.76 .22 -.75C.18 -.72 .19 -.69 .2 -.65Z", "#ffe06b")
    path(g, "M.28 -.52C.38 -.53 .44 -.48 .46 -.45C.4 -.41 .32 -.42 .27 -.44Z", "#f08a2c")
    eyes(g, 0.19, -0.53, 0.055, 0.028, p)
  },
  worm: (g, p) => {
    const s = Math.sin(p.t * 1.8) * 0.05
    oval(g, 0, -0.02, 0.3, 0.06, 0, "#7a5236")
    line(g, `M-.12 -.03C-.16 -.3 .02 -.3 ${0.02 + s} -.5`, "#f09a8f", 0.15)
    for (const [x, y] of [[-0.12, -0.14], [-0.1, -0.24]] as const) line(g, `M${x - 0.06} ${y}L${x + 0.07} ${y - 0.02}`, "#d97b72", 0.02)
    oval(g, 0.02 + s, -0.54, 0.1, 0.1, 0, "#f6aaa0")
    eyes(g, 0.03 + s, -0.56, 0.04, 0.024, p)
    line(g, `M${s} -.5Q${0.03 + s} -.47 ${0.06 + s} -.5`, "#b0584f", 0.016)
    oval(g, 0.02, -0.01, 0.2, 0.04, 0, "#9a6b48")
  },
  caterpillar: (g, p) => {
    for (const [i, x] of [-0.36, -0.2, -0.04, 0.12].entries()) oval(g, x, -0.13 - Math.abs(Math.sin(p.t * 1.7 + i * 0.8)) * 0.07, 0.115, 0.115, 0, i % 2 ? "#7ccf43" : "#58b03a")
    const y = -0.27
    oval(g, 0.3, y, 0.17, 0.165, 0, "#8edb52")
    line(g, `M.24 ${y - 0.14}L.2 ${y - 0.27}M.34 ${y - 0.14}L.4 ${y - 0.27}`, "#3d7a2a", 0.022)
    oval(g, 0.2, y - 0.29, 0.034, 0.034, 0, "#ff7a45")
    oval(g, 0.4, y - 0.29, 0.034, 0.034, 0, "#ff7a45")
    eyes(g, 0.32, y - 0.02, 0.055, 0.028, p)
    line(g, `M.28 ${y + 0.07}Q.32 ${y + 0.1} .36 ${y + 0.07}`, "#23501d", 0.018)
  },
  dragonfly: (g, p) => {
    g.translate(0, -0.18 + Math.sin(p.t * 2.6) * 0.03)
    const f = Math.sin(p.t * 26) * 0.12
    for (const [x, a] of [[-0.08, -2.2 + f], [0.06, -1.9 - f], [-0.02, -0.75 + f], [0.1, -1.05 - f]] as const) {
      g.save()
      g.translate(x, -0.24)
      g.rotate(a)
      oval(g, 0.2, 0, 0.21, 0.055, 0, "rgba(155,232,224,0.85)")
      g.restore()
    }
    line(g, "M.12 -.2L-.42 -.1", "#0e8a8a", 0.07)
    line(g, "M-.12 -.17L-.13 -.14M-.24 -.15L-.25 -.12", "#7fe0d6", 0.09)
    oval(g, 0.2, -0.22, 0.12, 0.11, 0, "#0b6d70")
    for (const x of [0.17, 0.27]) oval(g, x, -0.27, 0.06, 0.062, 0, "#ff6f5e")
    eyes(g, 0.22, -0.27, 0.05, 0.022, p)
  },
  hen: (g, p) => {
    for (const x of [-0.06, 0.08]) line(g, `M${x} -.12V-.01M${x - 0.04} 0H${x + 0.06}`, "#f0a02c", 0.028)
    path(g, "M-.44 -.6C-.34 -.62 -.24 -.46 -.12 -.42C.02 -.4 .08 -.5 .1 -.62C.12 -.76 .32 -.76 .34 -.6C.36 -.4 .3 -.1 .02 -.1C-.26 -.1 -.42 -.28 -.44 -.6Z", "#fbf3e6")
    path(g, "M-.26 -.36C-.12 -.4 .06 -.34 .08 -.24C-.02 -.14 -.2 -.18 -.26 -.36Z", "#e6d2b2")
    path(g, "M.12 -.7C.1 -.8 .16 -.82 .18 -.76C.2 -.86 .27 -.85 .26 -.76C.3 -.82 .36 -.78 .32 -.69Z", "#e8412f")
    path(g, "M.33 -.62L.45 -.57L.33 -.53Z", "#f0a02c")
    oval(g, 0.32, -0.48, 0.03, 0.05, 0, "#e8412f")
    eyes(g, 0.25, -0.61, 0.045, 0.024, p)
  },
  bat: (g, p) => {
    g.translate(0, -0.1 + Math.sin(p.t * 2.4) * 0.04)
    const f = Math.sin(p.t * 7) * 0.25
    for (const s of [-1, 1]) {
      g.save()
      g.scale(s, 1)
      g.translate(0.12, -0.3)
      g.rotate(f - 0.1)
      path(g, "M0 -.06C.14 -.2 .3 -.18 .42 -.06C.36 -.06 .34 0 .34 .06C.28 0 .22 .02 .2 .1C.14 .04 .06 .06 0 .12Z", "#6a4f8f")
      g.restore()
      path(g, s < 0 ? "M-.15 -.42L-.16 -.62L-.02 -.48Z" : "M.15 -.42L.16 -.62L.02 -.48Z", "#4f3a70")
    }
    oval(g, 0, -0.32, 0.18, 0.19, 0, "#7d5fa8")
    oval(g, 0, -0.24, 0.1, 0.09, 0, "#cdb6e8")
    eyes(g, 0, -0.35, 0.065, 0.034, p)
    line(g, "M-.05 -.26Q0 -.22 .05 -.26", INK, 0.018)
    path(g, "M-.03 -.248L-.018 -.215L-.004 -.242ZM.03 -.248L.018 -.215L.004 -.242Z", "#ffffff")
  },
  moth: (g, p) => {
    g.translate(0, -0.24 + Math.sin(p.t * 1.8) * 0.04)
    const f = 0.72 + 0.28 * Math.abs(Math.sin(p.t * 3))
    for (const s of [-1, 1]) {
      g.save()
      g.scale(s * f, 1)
      path(g, "M.03 -.28C.12 -.62 .44 -.66 .48 -.46C.5 -.3 .28 -.2 .04 -.22Z", "#a6e8cf")
      path(g, "M.04 -.24C.24 -.24 .36 -.14 .3 -.02C.26 .08 .24 .14 .26 .2C.14 .12 .06 -.02 .04 -.2Z", "#c6f2de")
      oval(g, 0.31, -0.45, 0.055, 0.055, 0, "#fff6c2")
      oval(g, 0.31, -0.45, 0.025, 0.025, 0, "#7a5bb5")
      g.restore()
    }
    oval(g, 0, -0.22, 0.06, 0.18, 0, "#fff8ee")
    line(g, "M-.02 -.38C-.06 -.46 -.1 -.48 -.14 -.48M.02 -.38C.06 -.46 .1 -.48 .14 -.48", "#e0b45c", 0.024)
    eyes(g, 0, -0.33, 0.03, 0.02, p)
  },
}

export const VISITOR_ART: readonly string[] = [...Object.keys(CRITTERS), ...Object.keys(OWN)]

/** The colours along the outline of each: the coat, and what else of it a pale bed or a dark one could swallow. */
const COATS: Readonly<Record<string, readonly string[]>> = { snail: ["#e3b283"], hedgehog: ["#9a6b48"], frog: ["#6cc04c"], ladybird: ["#ee3b34", "#2b2430"], tortoise: ["#b0733c", "#a9c66b"], bee: ["#ffc71f", "#ffffff"], duckling: ["#ffd84a"], worm: ["#f09a8f"], caterpillar: ["#7ccf43"], dragonfly: ["#9be8e0"], hen: ["#fbf3e6"], bat: ["#6a4f8f"], moth: ["#c6f2de"] }
/** Tails, stripes and manes of another colour than the coat. */
const TRIMS: Readonly<Record<string, readonly string[]>> = { badger: ["#ffffff", "#2b2430"], panda: ["#ffffff", "#2b2430"], unicorn: ["#ffffff"], kid: ["#ffffff"], otter: ["#ffffff", "#5a4030"] }
const coatOf = (id: string): readonly string[] => COATS[id] ?? [CRITTERS[id]?.body ?? "#888888", ...(TRIMS[id] ?? [])]

/** Someone who lives here, standing at x, y. `on`: the colour they stand before, for an edge where theirs is too near it. */
export function drawVisitor(g: G, id: string, x: number, y: number, s: number, p: CritterPose, flip = false, on?: string): void {
  g.save()
  g.translate(x, y - (p.hop ?? 0) * s)
  g.scale(flip ? -s : s, s)
  g.lineCap = "round"
  g.lineJoin = "round"
  const draw = () => {
    g.save()
    const own = OWN[id]
    if (own) own(g, p)
    else {
      const c = CRITTERS[id]
      if (c) critter(g, c, p)
    }
    g.restore()
  }
  edge = on ? edgeOn(on, ...coatOf(id)) : null
  if (edge) draw()
  edge = null
  draw()
  g.restore()
}
