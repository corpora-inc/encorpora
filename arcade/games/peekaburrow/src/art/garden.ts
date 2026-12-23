// The things errands bring, set out in the gardens. Each stands in the -1..1
// box with its foot at y 0.9.

import { THINGS } from "../core/garden.ts"
import { drawThing } from "./things.ts"
import { drawHat } from "./folk.ts"
import { drawNod } from "./icons.ts"
import { blob, box, type G, heart, leaf, oval, poly, seg, shape, shine, stroke } from "./pen.ts"

const WOOD = "#b98a5a"
const DEEP = "#8a5a34"
const M = 0.075
const post = (g: G, x: number, y0: number, y1 = 0.88, w = 0.12, c = DEEP) => box(g, x - w / 2, y0, w, y1 - y0, 0.03, c, M * 0.8)

const DRAW: Record<(typeof THINGS)[number], (g: G) => void> = {
  bench: (g) => {
    for (const x of [-0.62, 0.62]) post(g, x, -0.1)
    for (const y of [-0.16, 0.08]) box(g, -0.86, y, 1.72, 0.19, 0.06, WOOD, M)
    box(g, -0.9, 0.36, 1.8, 0.2, 0.06, "#d0a070", M)
  },
  birdbath: (g) => {
    poly(g, [[-0.16, 0.1], [0.16, 0.1], [0.3, 0.88], [-0.3, 0.88]], "#b7b2ae", M)
    shape(g, "#cfcac6", (p) => {
      p.moveTo(-0.78, -0.14)
      p.quadraticCurveTo(0, 0.6, 0.78, -0.14)
      p.closePath()
    }, M)
    oval(g, 0, -0.14, 0.78, 0.18, "#8fd0ea", M)
    for (const x of [-0.3, 0.1, 0.42]) seg(g, x, -0.34, x, -0.5, 0.06, "#8fd0ea")
  },
  swing: (g) => {
    for (const s of [-1, 1]) {
      seg(g, s * 0.62, -0.74, s * 0.88, 0.88, 0.14, DEEP)
      seg(g, s * 0.26, -0.7, s * 0.26, 0.4, 0.045, "#6b4a2a")
    }
    seg(g, -0.72, -0.76, 0.72, -0.76, 0.16, WOOD)
    box(g, -0.4, 0.38, 0.8, 0.14, 0.04, "#d8495a", M)
  },
  beehive: (g) => {
    for (const x of [-0.4, 0.4]) post(g, x, 0.6)
    box(g, -0.7, 0.5, 1.4, 0.16, 0.05, WOOD, M)
    for (const [y, w] of [[0.34, 0.6], [0.1, 0.62], [-0.14, 0.52], [-0.36, 0.34]] as const) box(g, -w, y - 0.12, w * 2, 0.27, 0.13, "#f0b848", M)
    oval(g, 0, 0.3, 0.12, 0.13, "#6b4a2a", 0)
    for (const [x, y] of [[0.8, -0.4], [-0.8, -0.1]] as const) {
      oval(g, x, y, 0.1, 0.075, "#ffd042", 0.035)
      oval(g, x, y - 0.1, 0.07, 0.05, "#ffffff", 0.025)
    }
  },
  letterbox: (g) => {
    post(g, 0, 0.1, 0.88, 0.16)
    shape(g, "#d8495a", (p) => {
      p.moveTo(-0.6, 0.3)
      p.lineTo(-0.6, -0.16)
      p.ellipse(0, -0.16, 0.6, 0.42, 0, Math.PI, 0)
      p.lineTo(0.6, 0.3)
      p.closePath()
    }, M)
    box(g, -0.34, -0.14, 0.68, 0.12, 0.04, "#3b2420", 0)
    poly(g, [[-0.22, -0.1], [0.3, -0.1], [0.22, -0.42], [-0.3, -0.42]], "#fffaf0", 0.05)
    heart(g, 0, -0.27, 0.08, "#d8495a")
  },
  pond: (g) => {
    blob(g, [[-1, 0.62], [-0.6, 0.3], [0.1, 0.36], [0.7, 0.26], [1, 0.62], [0.5, 0.94], [-0.4, 0.92]], "#8fd0ea", M)
    shine(g, -0.3, 0.52, 0.26, 0.05, 0.8, 0)
    oval(g, 0.36, 0.66, 0.24, 0.1, "#5fae4c", 0.05)
    oval(g, 0.36, 0.56, 0.1, 0.08, "#ffd0de", 0.035)
    for (const [x, h] of [[-0.74, -0.34], [-0.58, -0.1]] as const) {
      seg(g, x, 0.46, x, h, 0.06, "#4f9145")
      oval(g, x, h, 0.07, 0.17, DEEP, 0.04)
    }
  },
  leafpile: (g) => {
    blob(g, [[-0.96, 0.9], [-0.7, 0.3], [-0.2, -0.1], [0.3, -0.06], [0.76, 0.34], [0.96, 0.9]], "#d8762f", M)
    for (const [x, y, t, c] of [[-0.6, 0.6, -0.5, "#e2c24a"], [-0.1, 0.3, 0.4, "#e2a03c"], [0.3, 0.7, -0.2, "#d8452f"], [0.4, 0.3, 2.6, "#e2c24a"], [-0.2, 0.76, 0.2, "#e2a03c"], [0.5, -0.4, -0.6, "#e2a03c"], [-0.7, -0.2, 0.7, "#d8452f"]] as const) leaf(g, x, y, 0.44, 0.17, t, c, 0.045)
  },
  easel: (g) => {
    seg(g, -0.2, -0.7, -0.62, 0.88, 0.1, DEEP)
    seg(g, 0.2, -0.7, 0.62, 0.88, 0.1, DEEP)
    box(g, -0.6, -0.56, 1.2, 0.94, 0.04, "#fffaf0", M)
    oval(g, 0, -0.1, 0.32, 0.3, "#e0403a", 0.05)
    for (const [x, y] of [[-0.14, -0.18], [0.14, -0.14], [0, 0.04]] as const) oval(g, x, y, 0.06, 0.06, "#3f3b47", 0)
    box(g, -0.72, 0.38, 1.44, 0.12, 0.04, WOOD, M * 0.8)
  },
  washing: (g) => {
    for (const x of [-0.86, 0.86]) post(g, x, -0.6)
    stroke(g, (p) => {
      p.moveTo(-0.86, -0.5)
      p.quadraticCurveTo(0, -0.26, 0.86, -0.5)
    }, 0.045, "#6b4a2a")
    box(g, -0.66, -0.42, 0.4, 0.56, 0.04, "#5a86c9", M * 0.8)
    poly(g, [[-0.16, -0.36], [0.22, -0.36], [0.3, 0.2], [0.08, 0.2], [0.03, -0.02], [-0.02, 0.2], [-0.24, 0.2]], "#e2585a", M * 0.8)
    box(g, 0.36, -0.4, 0.34, 0.4, 0.04, "#ffd042", M * 0.8)
  },
  scarecrow: (g) => {
    post(g, 0, 0)
    seg(g, -0.82, 0, 0.82, 0, 0.12, DEEP)
    poly(g, [[-0.62, -0.12], [0.62, -0.12], [0.62, 0.12], [0.34, 0.14], [0.42, 0.62], [-0.42, 0.62], [-0.34, 0.14], [-0.62, 0.12]], "#5a86c9", M)
    oval(g, 0, -0.4, 0.3, 0.3, "#f6dfc0", M)
    for (const x of [-0.11, 0.11]) oval(g, x, -0.42, 0.045, 0.055, "#3b2420", 0)
    stroke(g, (p) => p.arc(0, -0.36, 0.12, 0.3, Math.PI - 0.3), 0.045)
    poly(g, [[-0.5, -0.56], [-0.2, -0.62], [0, -0.98], [0.2, -0.62], [0.5, -0.56]], "#e2b04f", M)
  },
  picnic: (g) => {
    poly(g, [[-1, 0.88], [-0.6, 0.42], [0.66, 0.42], [1, 0.88]], "#fffaf0", M)
    for (const x of [-0.5, 0, 0.5]) poly(g, [[x - 0.13, 0.88], [x * 0.8 - 0.09, 0.42], [x * 0.8 + 0.09, 0.42], [x + 0.13, 0.88]], "#e2585a", 0)
    poly(g, [[-0.16, 0.5], [0.6, 0.5], [0.6, 0.18]], "#ffc93f", M)
    box(g, -0.72, 0.1, 0.5, 0.42, 0.06, WOOD, M)
    stroke(g, (p) => p.arc(-0.47, 0.1, 0.22, Math.PI, 0), 0.07, DEEP)
  },
  barrel: (g) => {
    shape(g, WOOD, (p) => {
      p.moveTo(-0.5, -0.34)
      p.quadraticCurveTo(-0.74, 0.28, -0.5, 0.88)
      p.lineTo(0.5, 0.88)
      p.quadraticCurveTo(0.74, 0.28, 0.5, -0.34)
      p.closePath()
    }, M)
    for (const y of [-0.08, 0.6]) seg(g, -0.58, y, 0.58, y, 0.11, "#5a6a80")
    oval(g, 0, -0.34, 0.5, 0.14, "#8fd0ea", M)
    for (const [x, y] of [[-0.1, -0.7], [0.3, -0.86], [0.1, -0.58]] as const) oval(g, x, y, 0.05, 0.09, "#8fd0ea", 0.03)
  },
  boat: (g) => {
    seg(g, 0, 0.4, 0, -0.9, 0.08, DEEP)
    poly(g, [[0.08, -0.84], [0.72, 0.2], [0.08, 0.2]], "#fffaf0", M)
    poly(g, [[-0.08, -0.6], [-0.56, 0.2], [-0.08, 0.2]], "#ffd042", M)
    shape(g, "#d8495a", (p) => {
      p.moveTo(-0.92, 0.36)
      p.lineTo(0.92, 0.36)
      p.quadraticCurveTo(0.7, 0.88, 0.4, 0.88)
      p.lineTo(-0.4, 0.88)
      p.quadraticCurveTo(-0.7, 0.88, -0.92, 0.36)
    }, M)
  },
  windmill: (g) => {
    poly(g, [[-0.28, -0.2], [0.28, -0.2], [0.44, 0.88], [-0.44, 0.88]], "#fff1d6", M)
    poly(g, [[-0.36, -0.16], [0, -0.56], [0.36, -0.16]], "#5a86c9", M)
    box(g, -0.13, 0.52, 0.26, 0.36, 0.1, DEEP, 0.05)
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(0, -0.18)
      g.rotate((i * Math.PI) / 2 + 0.5)
      box(g, 0.04, -0.09, 0.72, 0.19, 0.03, "#fffaf0", 0.05)
      g.restore()
    }
    oval(g, 0, -0.18, 0.08, 0.08, "#d8495a", 0.04)
  },
  wheelbarrow: (g) => {
    seg(g, -0.98, 0.1, 0.2, 0.54, 0.11, DEEP)
    seg(g, -0.44, 0.44, -0.5, 0.88, 0.1, DEEP)
    blob(g, [[-0.56, 0.02], [-0.3, -0.4], [0.1, -0.5], [0.5, -0.3], [0.66, 0.04]], "#8b5e42", M)
    poly(g, [[-0.66, 0], [0.8, 0], [0.5, 0.54], [-0.36, 0.54]], "#4fae9f", M)
    oval(g, 0.62, 0.66, 0.24, 0.24, "#5a5664", M)
    oval(g, 0.62, 0.66, 0.08, 0.08, "#fffaf0", 0.03)
  },
  rosearch: (g) => {
    stroke(g, (p) => {
      p.moveTo(-0.66, 0.88)
      p.lineTo(-0.66, 0)
      p.ellipse(0, 0, 0.66, 0.76, 0, Math.PI, 0)
      p.lineTo(0.66, 0.88)
    }, 0.24, "#3b2420")
    stroke(g, (p) => {
      p.moveTo(-0.66, 0.86)
      p.lineTo(-0.66, 0)
      p.ellipse(0, 0, 0.66, 0.76, 0, Math.PI, 0)
      p.lineTo(0.66, 0.86)
    }, 0.13, "#6bb34a")
    for (const [x, y] of [[-0.66, 0.6], [-0.68, 0.14], [-0.54, -0.4], [-0.14, -0.74], [0.3, -0.68], [0.62, -0.26], [0.68, 0.24], [0.64, 0.7]] as const) oval(g, x, y, 0.14, 0.14, "#ff7f9b", 0.045)
  },
  hammock: (g) => {
    for (const s of [-1, 1]) seg(g, s * 0.86, -0.5, s * 0.8, 0.88, 0.15, DEEP)
    shape(g, "#ffd042", (p) => {
      p.moveTo(-0.84, -0.3)
      p.quadraticCurveTo(0, 0.86, 0.84, -0.3)
      p.quadraticCurveTo(0, 0.4, -0.84, -0.3)
    }, M)
    for (const x of [-0.3, 0, 0.3]) seg(g, x, 0.08 - Math.abs(x) * 0.2, x, 0.24 - Math.abs(x) * 0.3, 0.09, "#e2585a")
  },
  telescope: (g) => {
    for (const x of [-0.46, 0, 0.46]) seg(g, 0, 0.12, x, 0.88, 0.1, DEEP)
    g.save()
    g.translate(0, 0)
    g.rotate(-0.55)
    box(g, -0.7, -0.14, 0.7, 0.28, 0.05, "#5a86c9", M)
    box(g, 0, -0.2, 0.72, 0.4, 0.05, "#7fa6dd", M)
    box(g, 0.66, -0.25, 0.14, 0.5, 0.04, "#ffcf3f", M)
    g.restore()
  },
  seesaw: (g) => {
    poly(g, [[-0.26, 0.88], [0, 0.3], [0.26, 0.88]], "#5a86c9", M)
    seg(g, -0.94, 0.6, 0.94, 0.02, 0.24, "#3b2420")
    seg(g, -0.94, 0.6, 0.94, 0.02, 0.13, "#e2585a")
    for (const [x, y] of [[-0.66, 0.4], [0.66, 0]] as const) seg(g, x, y + 0.08, x, y - 0.2, 0.08, DEEP)
  },
  sundial: (g) => {
    poly(g, [[-0.2, 0.2], [0.2, 0.2], [0.34, 0.88], [-0.34, 0.88]], "#cfcac6", M)
    oval(g, 0, 0.12, 0.74, 0.24, "#e6e1dc", M)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      seg(g, Math.cos(a) * 0.56, 0.12 + Math.sin(a) * 0.17, Math.cos(a) * 0.64, 0.12 + Math.sin(a) * 0.2, 0.045, "#6d6a75")
    }
    poly(g, [[-0.1, 0.12], [0.34, 0.16], [-0.1, -0.5]], "#ffcf3f", M)
  },
  bridge: (g) => {
    blob(g, [[-0.96, 0.9], [-0.6, 0.66], [0.6, 0.66], [0.96, 0.9]], "#8fd0ea", 0.05)
    shape(g, "#cf7a5a", (p) => {
      p.moveTo(-1, 0.8)
      p.quadraticCurveTo(0, -0.34, 1, 0.8)
      p.lineTo(0.62, 0.8)
      p.quadraticCurveTo(0, 0.24, -0.62, 0.8)
      p.closePath()
    }, M)
    for (const x of [-0.66, -0.24, 0.24, 0.66]) seg(g, x, 0.5 - (0.44 - x * x) * 0.5, x, 0.06 - (0.44 - x * x) * 0.5, 0.08, DEEP)
    stroke(g, (p) => {
      p.moveTo(-0.74, 0.18)
      p.quadraticCurveTo(0, -0.46, 0.74, 0.18)
    }, 0.09, DEEP)
  },
  bandstand: (g) => {
    box(g, -0.86, 0.62, 1.72, 0.26, 0.04, "#fff1d6", M)
    for (const x of [-0.7, -0.3, 0.3, 0.7]) post(g, x, -0.24, 0.62, 0.08, "#fffaf0")
    poly(g, [[-0.96, -0.16], [0, -0.82], [0.96, -0.16]], "#e2585a", M)
    poly(g, [[-0.32, -0.16], [0, -0.82], [0.32, -0.16]], "#fffaf0", 0.05)
    oval(g, 0, -0.86, 0.07, 0.07, "#ffcf3f", 0.04)
    oval(g, 0, 0.48, 0.18, 0.13, "#ffcf3f", 0.05)
  },
  oven: (g) => {
    box(g, 0.24, -0.86, 0.26, 0.6, 0.04, "#c07a5a", M)
    shape(g, "#cf7a5a", (p) => {
      p.moveTo(-0.84, 0.88)
      p.lineTo(-0.84, 0.3)
      p.ellipse(0, 0.3, 0.84, 0.74, 0, Math.PI, 0)
      p.lineTo(0.84, 0.88)
      p.closePath()
    }, M)
    shape(g, "#3b2420", (p) => {
      p.moveTo(-0.44, 0.6)
      p.ellipse(0, 0.5, 0.44, 0.42, 0, Math.PI, 0)
      p.lineTo(0.44, 0.6)
      p.closePath()
    }, M)
    oval(g, 0, 0.46, 0.28, 0.14, "#ffb03a", 0)
    oval(g, 0, 0.4, 0.22, 0.12, "#e9b06a", 0.045)
  },
  snowman: (g) => {
    oval(g, 0, 0.44, 0.54, 0.46, "#f6fbff", M)
    oval(g, 0, -0.26, 0.38, 0.36, "#f6fbff", M)
    for (const x of [-0.13, 0.13]) oval(g, x, -0.32, 0.045, 0.055, "#3b2420", 0)
    poly(g, [[-0.02, -0.24], [0.36, -0.14], [-0.02, -0.1]], "#f08a3c", 0.04)
    seg(g, -0.34, 0.04, 0.34, 0.04, 0.16, "#d8495a")
    seg(g, 0.2, 0.04, 0.28, 0.4, 0.14, "#d8495a")
    box(g, -0.42, -0.66, 0.84, 0.1, 0.03, "#3f3b47", 0.04)
    box(g, -0.27, -0.98, 0.54, 0.36, 0.04, "#3f3b47", 0.04)
  },
  lighthouse: (g) => {
    poly(g, [[-0.26, -0.44], [0.26, -0.44], [0.44, 0.88], [-0.44, 0.88]], "#fffaf0", M)
    poly(g, [[-0.31, -0.12], [0.31, -0.12], [0.36, 0.22], [-0.36, 0.22]], "#e2585a", 0)
    poly(g, [[-0.4, 0.54], [0.4, 0.54], [0.44, 0.86], [-0.44, 0.86]], "#e2585a", 0)
    box(g, -0.38, -0.5, 0.76, 0.1, 0.03, "#5a5664", 0.05)
    box(g, -0.2, -0.78, 0.4, 0.3, 0.03, "#ffe08a", M)
    poly(g, [[-0.28, -0.76], [0, -1], [0.28, -0.76]], "#e2585a", M)
    for (const s of [-1, 1]) poly(g, [[s * 0.26, -0.68], [s * 0.98, -0.86], [s * 0.98, -0.46]], "rgba(255,224,138,0.55)", 0)
  },
  nod: (g) => {
    box(g, -0.7, 0.5, 1.4, 0.38, 0.05, "#cfcac6", M)
    box(g, -0.3, 0.6, 0.6, 0.16, 0.03, "#ffcf3f", 0.04)
    g.save()
    g.translate(0, 0.02)
    g.scale(0.78, 0.78)
    drawNod(g, "asleep")
    g.restore()
  },
  balloon: (g) => {
    for (const s of [-1, 1]) seg(g, s * 0.4, 0.06, s * 0.2, 0.56, 0.045, "#6b4a2a")
    shape(g, "#e2585a", (p) => {
      p.moveTo(-0.3, 0.16)
      p.bezierCurveTo(-1.1, -0.5, -0.6, -1, 0, -1)
      p.bezierCurveTo(0.6, -1, 1.1, -0.5, 0.3, 0.16)
      p.closePath()
    }, M)
    shape(g, "#ffd042", (p) => {
      p.moveTo(-0.12, 0.16)
      p.bezierCurveTo(-0.44, -0.4, -0.3, -0.96, 0, -1)
      p.bezierCurveTo(0.3, -0.96, 0.44, -0.4, 0.12, 0.16)
      p.closePath()
    }, 0.05)
    box(g, -0.27, 0.54, 0.54, 0.34, 0.07, WOOD, M)
  },
  signpost: (g) => {
    post(g, 0, -0.8, 0.88, 0.16)
    poly(g, [[-0.5, -0.66], [0.5, -0.66], [0.78, -0.45], [0.5, -0.24], [-0.5, -0.24]], "#d0a070", M)
    poly(g, [[0.44, -0.1], [-0.5, -0.1], [-0.78, 0.11], [-0.5, 0.32], [0.44, 0.32]], WOOD, M)
    heart(g, 0, -0.45, 0.1, "#d8495a")
    for (const x of [-0.24, 0, 0.24]) oval(g, x, 0.11, 0.05, 0.05, "#fffaf0", 0)
  },
  stools: (g) => {
    for (const [x, y, r] of [[-0.52, 0.2, 0.42], [0.5, 0.06, 0.46], [0.02, 0.5, 0.36]] as const) {
      box(g, x - r * 0.34, y, r * 0.68, 0.88 - y, 0.08, "#fff1d6", M)
      shape(g, "#e2585a", (p) => {
        p.ellipse(x, y + 0.06, r, r * 0.62, 0, Math.PI, 0)
        p.closePath()
      }, M)
      for (const k of [-0.45, 0.1, 0.5]) oval(g, x + k * r, y - r * (0.24 - Math.abs(k) * 0.12), r * 0.13, r * 0.11, "#fff6e6", 0)
    }
  },
  campfire: (g) => {
    blob(g, [[-0.4, 0.56], [-0.42, 0], [-0.1, -0.2], [0, -0.74], [0.24, -0.16], [0.44, 0.04], [0.4, 0.56]], "#ff8a2e", M)
    blob(g, [[-0.2, 0.56], [-0.2, 0.22], [0, -0.2], [0.2, 0.24], [0.2, 0.56]], "#ffe08a", 0)
    seg(g, -0.7, 0.86, 0.62, 0.52, 0.24, "#3b2420")
    seg(g, -0.7, 0.86, 0.62, 0.52, 0.13, WOOD)
    seg(g, 0.7, 0.86, -0.62, 0.52, 0.24, "#3b2420")
    seg(g, 0.7, 0.86, -0.62, 0.52, 0.13, "#a9764f")
  },
  slide: (g) => {
    for (const x of [-0.72, -0.4]) seg(g, x, -0.5, x, 0.88, 0.1, DEEP)
    for (const y of [-0.16, 0.18, 0.52]) seg(g, -0.72, y, -0.4, y, 0.08, DEEP)
    shape(g, "#5a86c9", (p) => {
      p.moveTo(-0.76, -0.6)
      p.lineTo(-0.3, -0.6)
      p.quadraticCurveTo(0.1, 0.56, 0.96, 0.62)
      p.lineTo(0.96, 0.86)
      p.quadraticCurveTo(-0.16, 0.86, -0.46, -0.36)
      p.lineTo(-0.76, -0.36)
      p.closePath()
    }, M)
    for (const x of [-0.72, -0.36]) seg(g, x, -0.6, x, -0.9, 0.08, "#e2585a")
    seg(g, -0.72, -0.9, -0.36, -0.9, 0.08, "#e2585a")
  },
  well: (g) => {
    for (const x of [-0.5, 0.5]) post(g, x, -0.44)
    poly(g, [[-0.86, -0.3], [0, -0.86], [0.86, -0.3]], "#d8495a", M)
    seg(g, 0, -0.32, 0, 0.12, 0.05, "#6b4a2a")
    box(g, -0.17, 0, 0.34, 0.26, 0.05, WOOD, M)
    box(g, -0.66, 0.26, 1.32, 0.62, 0.08, "#b7b2ae", M)
    for (const [x, y] of [[-0.4, 0.46], [0, 0.46], [0.4, 0.46], [-0.2, 0.68], [0.2, 0.68]] as const) seg(g, x - 0.1, y, x + 0.1, y, 0.05, "#8a8480")
  },
  tent: (g) => {
    poly(g, [[-0.98, 0.88], [0, -0.66], [0.98, 0.88]], "#4fae9f", M)
    poly(g, [[-0.66, 0.88], [0, -0.66], [-0.36, 0.88]], "#fff6dc", 0)
    poly(g, [[0.66, 0.88], [0, -0.66], [0.36, 0.88]], "#fff6dc", 0)
    poly(g, [[-0.3, 0.88], [0, -0.1], [0.3, 0.88]], "#3b2420", M)
    seg(g, 0, -0.66, 0, -0.96, 0.06, DEEP)
    poly(g, [[0.02, -0.96], [0.4, -0.86], [0.02, -0.74]], "#ffd042", 0.05)
  },
  trampoline: (g) => {
    for (const x of [-0.7, -0.24, 0.24, 0.7]) seg(g, x, 0.4, x * 1.08, 0.88, 0.09, "#5a6a80")
    oval(g, 0, 0.36, 0.94, 0.26, "#5a86c9", M)
    oval(g, 0, 0.36, 0.68, 0.16, "#3f3b47", 0)
    for (const [x, y] of [[-0.3, -0.3], [0.3, -0.3]] as const) stroke(g, (p) => p.arc(x, y, 0.22, Math.PI * 1.15, Math.PI * 1.85), 0.07, "#fffaf0")
    seg(g, 0, -0.1, 0, -0.64, 0.08, "#fffaf0")
    poly(g, [[-0.16, -0.56], [0, -0.84], [0.16, -0.56]], "#fffaf0", 0.05)
  },
  target: (g) => {
    for (const s of [-1, 1]) seg(g, s * 0.2, 0.2, s * 0.6, 0.88, 0.11, DEEP)
    for (const [r, c] of [[0.74, "#fffaf0"], [0.55, "#e2585a"], [0.36, "#fffaf0"], [0.17, "#e2585a"]] as const) oval(g, 0, -0.1, r, r, c, r > 0.7 ? M : 0.04)
    seg(g, 0.06, -0.14, 0.72, -0.62, 0.06, DEEP)
    poly(g, [[0.6, -0.66], [0.86, -0.86], [0.8, -0.54]], "#5a86c9", 0.05)
  },
  piano: (g) => {
    box(g, -0.84, -0.6, 1.68, 0.8, 0.06, "#8a5f42", M)
    box(g, -0.62, -0.44, 1.24, 0.32, 0.04, "#a9764f", 0.05)
    box(g, -0.92, 0.12, 1.84, 0.26, 0.04, "#fffaf0", M)
    for (let i = 0; i < 8; i++) seg(g, -0.7 + i * 0.2, 0.14, -0.7 + i * 0.2, 0.26, 0.09, "#3b2420")
    for (const x of [-0.72, 0.72]) post(g, x, 0.4, 0.88, 0.15)
    box(g, -0.3, 0.6, 0.6, 0.28, 0.05, "#d8495a", M)
  },
  flowercart: (g) => {
    for (const [x, y, c] of [[-0.5, -0.24, "#ff9ec2"], [-0.16, -0.42, "#ffd84a"], [0.2, -0.36, "#c49cff"], [0.5, -0.2, "#ff8f7a"], [0, -0.12, "#ffffff"]] as const) {
      seg(g, x, y, x * 0.8, 0.2, 0.07, "#4f9145")
      for (let i = 0; i < 5; i++) oval(g, x + Math.cos(i * 1.257) * 0.12, y + Math.sin(i * 1.257) * 0.12, 0.09, 0.09, c, 0.025)
      oval(g, x, y, 0.07, 0.07, "#ffc93f", 0)
    }
    seg(g, 0.6, 0.3, 0.98, 0, 0.09, DEEP)
    poly(g, [[-0.76, 0.1], [0.74, 0.1], [0.62, 0.52], [-0.64, 0.52]], "#4fae9f", M)
    oval(g, -0.24, 0.62, 0.27, 0.27, "#fff1d6", M)
    for (let i = 0; i < 3; i++) seg(g, -0.24 + Math.cos(i * 1.05) * 0.24, 0.62 + Math.sin(i * 1.05) * 0.24, -0.24 - Math.cos(i * 1.05) * 0.24, 0.62 - Math.sin(i * 1.05) * 0.24, 0.045, DEEP)
    post(g, 0.44, 0.52)
  },
  sandcastle: (g) => {
    const sand = "#f0cc82"
    for (const x of [-0.62, 0.62]) {
      box(g, x - 0.24, -0.06, 0.48, 0.94, 0.03, sand, M)
      for (const k of [-0.16, 0, 0.16]) box(g, x + k - 0.05, -0.2, 0.1, 0.17, 0.01, sand, 0.05)
    }
    box(g, -0.42, 0.24, 0.84, 0.64, 0.03, "#f6d898", M)
    box(g, -0.2, -0.3, 0.4, 0.56, 0.03, sand, M)
    seg(g, 0, -0.3, 0, -0.82, 0.05, DEEP)
    poly(g, [[0.02, -0.82], [0.38, -0.7], [0.02, -0.56]], "#d8495a", 0.05)
    shape(g, "#a9763f", (p) => {
      p.moveTo(-0.15, 0.88)
      p.ellipse(0, 0.62, 0.15, 0.17, 0, Math.PI, 0)
      p.lineTo(0.15, 0.88)
      p.closePath()
    }, 0.05)
  },
  greenhouse: (g) => {
    const glass = "#d6f0ea"
    poly(g, [[-0.84, 0.88], [-0.84, -0.1], [0, -0.74], [0.84, -0.1], [0.84, 0.88]], glass, M)
    for (const [x, h] of [[-0.54, 0.3], [-0.1, 0.1], [0.44, 0.24]] as const) {
      for (const t of [-2.2, -1.57, -0.9]) leaf(g, x, 0.84, 0.88 - h, 0.12, t, "#5f9e4b", 0.03)
      oval(g, x, h + 0.12, 0.1, 0.1, "#e2585a", 0.035)
    }
    for (const x of [-0.42, 0, 0.42]) seg(g, x, 0.88, x, -0.42 + Math.abs(x) * 0.76, 0.055, "#fffaf0")
    seg(g, -0.84, -0.1, 0.84, -0.1, 0.055, "#fffaf0")
    poly(g, [[-0.84, 0.88], [-0.84, -0.1], [0, -0.74], [0.84, -0.1], [0.84, 0.88]], null, M)
  },
  igloo: (g) => {
    shape(g, "#eef7fd", (p) => {
      p.moveTo(-0.92, 0.88)
      p.bezierCurveTo(-0.92, -0.6, 0.92, -0.6, 0.92, 0.88)
      p.closePath()
    }, M)
    for (const [y, w] of [[0.5, 0.86], [0.14, 0.68]] as const) stroke(g, (p) => {
      p.moveTo(-w, y)
      p.quadraticCurveTo(0, y - 0.12, w, y)
    }, 0.045, "#a9c8de")
    for (const [x, y] of [[-0.5, 0.64], [0.56, 0.64], [-0.3, 0.28], [0.34, 0.28], [0, -0.04]] as const) seg(g, x, y - 0.1, x, y + 0.1, 0.04, "#a9c8de")
    shape(g, "#5a86c9", (p) => {
      p.moveTo(-0.34, 0.88)
      p.ellipse(0, 0.62, 0.34, 0.36, 0, Math.PI, 0)
      p.lineTo(0.34, 0.88)
      p.closePath()
    }, 0.14)
  },
  carousel: (g) => {
    box(g, -0.9, 0.66, 1.8, 0.22, 0.05, "#d8495a", M)
    for (const [x, c] of [[-0.56, "#ffd042"], [0, "#7fdccb"], [0.56, "#cbb0f5"]] as const) {
      seg(g, x, -0.2, x, 0.66, 0.05, "#ffcf3f")
      blob(g, [[x - 0.2, 0.44], [x - 0.16, 0.24], [x + 0.08, 0.24], [x + 0.14, 0.04], [x + 0.28, 0.1], [x + 0.22, 0.3], [x + 0.18, 0.46]], c, 0.05)
    }
    poly(g, [[-0.98, -0.16], [0, -0.86], [0.98, -0.16]], "#fffaf0", M)
    poly(g, [[-0.98, -0.16], [0, -0.86], [-0.5, -0.16]], "#e2585a", 0.04)
    poly(g, [[0.5, -0.16], [0, -0.86], [0, -0.16]], "#e2585a", 0.04)
    oval(g, 0, -0.88, 0.08, 0.08, "#ffcf3f", 0.04)
  },
  rocket: (g) => {
    for (const s of [-1, 1]) poly(g, [[s * 0.26, 0.2], [s * 0.66, 0.6], [s * 0.6, 0.88], [s * 0.24, 0.68]], "#e2585a", M)
    shape(g, "#fffaf0", (p) => {
      p.moveTo(0, -0.98)
      p.bezierCurveTo(0.5, -0.5, 0.4, 0.3, 0.26, 0.74)
      p.lineTo(-0.26, 0.74)
      p.bezierCurveTo(-0.4, 0.3, -0.5, -0.5, 0, -0.98)
      p.closePath()
    }, M)
    shape(g, "#e2585a", (p) => {
      p.moveTo(0, -0.98)
      p.quadraticCurveTo(0.24, -0.72, 0.3, -0.5)
      p.lineTo(-0.3, -0.5)
      p.quadraticCurveTo(-0.24, -0.72, 0, -0.98)
      p.closePath()
    }, 0.05)
    oval(g, 0, -0.16, 0.16, 0.16, "#8fd0ea", M)
    box(g, -0.2, 0.74, 0.4, 0.14, 0.03, "#5a5664", 0.05)
  },
  hatstand: (g) => {
    seg(g, 0, -0.7, 0, 0.8, 0.12, DEEP)
    for (const s of [-1, 1]) seg(g, 0, 0.62, s * 0.4, 0.88, 0.12, DEEP)
    for (const [x, y] of [[-0.5, -0.3], [0.5, -0.12]] as const) seg(g, 0, y + 0.3, x, y, 0.09, DEEP)
    for (const [x, y, k, hat] of [[-0.54, -0.34, 0.62, "straw"], [0.54, -0.18, 0.62, "beanie"], [0, -0.62, 0.66, "top"]] as const) {
      g.save()
      g.translate(x, y)
      g.scale(k, k)
      drawHat(g, hat)
      g.restore()
    }
  },
  bigteapot: (g) => {
    stroke(g, (p) => p.arc(-0.62, 0.16, 0.28, 1.2, 5.1), 0.24)
    stroke(g, (p) => p.arc(-0.62, 0.16, 0.28, 1.2, 5.1), 0.11, "#a873c0")
    poly(g, [[0.5, 0.36], [0.98, -0.3], [0.82, -0.36], [0.46, 0]], "#a873c0", M)
    oval(g, 0, 0.3, 0.72, 0.58, "#cbb0f5", M)
    oval(g, 0, -0.24, 0.4, 0.13, "#a873c0", M)
    oval(g, 0, -0.42, 0.1, 0.1, "#ffcf3f", M)
    for (const [x, y] of [[-0.3, 0.24], [0.06, 0.4], [0.36, 0.2]] as const) heart(g, x, y, 0.12, "#fffaf0")
    shine(g, -0.36, -0.02, 0.1, 0.06)
  },
  moongate: (g) => {
    shape(g, "#b7b2ae", (p) => {
      p.moveTo(-0.92, 0.88)
      p.lineTo(-0.92, -0.2)
      p.quadraticCurveTo(-0.86, -0.96, 0, -0.96)
      p.quadraticCurveTo(0.86, -0.96, 0.92, -0.2)
      p.lineTo(0.92, 0.88)
      p.closePath()
    }, M)
    oval(g, 0, 0.02, 0.62, 0.66, "#3d3468", M)
    oval(g, 0.02, 0, 0.32, 0.32, "#ffe9a6", 0)
    oval(g, 0.16, -0.08, 0.28, 0.28, "#3d3468", 0)
    for (const [x, y] of [[-0.38, -0.24], [0.34, 0.34], [-0.3, 0.4]] as const) oval(g, x, y, 0.035, 0.035, "#fff6e0", 0)
    for (const [x, y] of [[-0.8, 0.5], [-0.76, -0.4], [0.78, -0.4], [0.8, 0.44], [0, -0.82]] as const) seg(g, x - 0.05, y, x + 0.05, y, 0.05, "#8a8480")
  },
  clocktower: (g) => {
    box(g, -0.42, -0.36, 0.84, 1.24, 0.03, "#e9c795", M)
    poly(g, [[-0.58, -0.32], [0, -0.98], [0.58, -0.32]], "#4f9ea8", M)
    oval(g, 0, 0, 0.29, 0.29, "#fffaf0", M)
    seg(g, 0, 0, 0, -0.18, 0.06)
    seg(g, 0, 0, 0.13, 0.05, 0.06)
    box(g, -0.15, 0.5, 0.3, 0.38, 0.1, DEEP, 0.05)
  },
  bigwheel: (g) => {
    for (const s of [-1, 1]) seg(g, 0, -0.14, s * 0.44, 0.88, 0.11, "#5a86c9")
    oval(g, 0, -0.14, 0.66, 0.66, null, 0.1, 0, "#e2585a")
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const x = Math.cos(a) * 0.66
      const y = -0.14 + Math.sin(a) * 0.66
      seg(g, 0, -0.14, x, y, 0.045, "#e2585a")
      box(g, x - 0.12, y - 0.04, 0.24, 0.2, 0.06, (["#ffd042", "#4fae9f", "#cbb0f5", "#ff9ec2"] as const)[i % 4] as string, 0.045)
    }
    oval(g, 0, -0.14, 0.1, 0.1, "#ffcf3f", 0.05)
  },
  fountain: (g) => {
    for (const s of [-1, 1]) stroke(g, (p) => {
      p.moveTo(0, -0.5)
      p.quadraticCurveTo(s * 0.5, -0.8, s * 0.56, 0.4)
    }, 0.08, "#8fd0ea")
    seg(g, 0, -0.3, 0, -0.86, 0.09, "#8fd0ea")
    poly(g, [[-0.13, -0.24], [0.13, -0.24], [0.2, 0.5], [-0.2, 0.5]], "#cfcac6", M)
    oval(g, 0, -0.2, 0.34, 0.12, "#e6e1dc", M)
    shape(g, "#cfcac6", (p) => {
      p.moveTo(-0.92, 0.44)
      p.lineTo(-0.76, 0.88)
      p.lineTo(0.76, 0.88)
      p.lineTo(0.92, 0.44)
      p.closePath()
    }, M)
    oval(g, 0, 0.44, 0.92, 0.18, "#8fd0ea", M)
  },
}

export const drawGardenThing = (g: G, thing: number): void => DRAW[THINGS[thing] as (typeof THINGS)[number]](g)
export const drawProp = (g: G, prop: string): void => drawThing(g, prop)

/** What a family goes home by (core/ways.ts), out of the attic, the pantry or the garden, in the -1..1 box. */
export function drawTrip(g: G, prop: string): void {
  if (prop === "case") {
    stroke(g, (p) => p.arc(0, -0.42, 0.26, Math.PI, 0), 0.12, DEEP)
    box(g, -0.68, -0.42, 1.36, 0.96, 0.16, "#c9743a")
    for (const x of [-0.36, 0.36]) box(g, x - 0.09, -0.42, 0.18, 0.96, 0.02, "#ffd68a", 0.03)
    oval(g, 0, 0.06, 0.1, 0.1, "#fff0c8", 0.04)
    return
  }
  // A book flies flat.
  if (prop === "book") g.rotate(-1.35)
  const thing = (THINGS as readonly string[]).indexOf(prop)
  // The balloon and the boat of the garden are for sitting in; the attic's are toys.
  if (prop === "wheelbarrow" || prop === "rocket") drawGardenThing(g, thing)
  else drawProp(g, prop)
}
