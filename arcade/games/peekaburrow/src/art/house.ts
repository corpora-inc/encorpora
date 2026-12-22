// A family's house in the village, in the -1..1 box, its doorstep at y 0.9:
// a cheese for the mice, a boat for the ducklings, a hollow tree for the
// owls. It grows as the family is helped: a chimney, a garden of their own, an
// upstairs, bunting, lanterns, a flag with their face, a golden weathervane.

import { type Folk, FOLK } from "../core/pictures.ts"
import { drawFolk } from "./folk.ts"
import { blob, box, type G, heart, leaf, light, LINE, oval, poly, seg, shape, shine, star, stroke, within } from "./pen.ts"

const L = 0.045

function windowAt(g: G, x: number, y: number, r: number): void {
  oval(g, x, y, r, r, "#ffe08a", L)
  seg(g, x - r, y, x + r, y, 0.035)
  seg(g, x, y - r, x, y + r, 0.035)
}
/** A round-topped mass on the ground: half its width, how high, how square its shoulders. */
const dome = (g: G, fill: string, w: number, top: number, shoulder = 0.75) =>
  shape(g, fill, (p) => {
    p.moveTo(-w, 0.88)
    p.bezierCurveTo(-w, 0.88 + (top - 0.88) * shoulder * 1.33, -w * 0.55, top, 0, top)
    p.bezierCurveTo(w * 0.55, top, w, 0.88 + (top - 0.88) * shoulder * 1.33, w, 0.88)
    p.closePath()
  }, L)
const inDome = (g: G, w: number, top: number, draw: () => void) =>
  within(g, (p) => {
    p.moveTo(-w, 0.88)
    p.bezierCurveTo(-w, 0.88 + (top - 0.88), -w * 0.55, top, 0, top)
    p.bezierCurveTo(w * 0.55, top, w, 0.88 + (top - 0.88), w, 0.88)
    p.closePath()
  }, draw)
const wall = (g: G, fill: string, w = 0.76, top = 0.08) => box(g, -w, top, w * 2, 0.88 - top, 0.06, fill, L)

type Home = {
  /** Roof and wall of the room upstairs. */
  readonly roof: string
  readonly wall: string
  readonly body: (g: G) => void
  /** How high the upstairs sits: the top of the body. */
  readonly top: number
  /** What grows by the fence. */
  readonly bloom: "rose" | "carrot" | "tulip" | "sun" | "reed" | "berry" | "fern" | "cap"
  /** No windows downstairs, where the body has no room for them. */
  readonly blind?: boolean
}

const HOMES: Record<Folk, Home> = {
  // A molehill with its earth thrown up beside it.
  mole: {
    roof: "#8a6a96", wall: "#f1e0f0", top: -0.2, bloom: "fern",
    body: (g) => {
      for (const s of [-1, 1]) blob(g, [[s * 0.66, 0.9], [s * 0.74, 0.52], [s * 0.9, 0.5], [s * 1.02, 0.9]], "#8b5e42", L)
      dome(g, "#a9764f", 0.84, -0.16)
      inDome(g, 0.84, -0.16, () => {
        shape(g, "#7db657", (p) => {
          p.moveTo(-1, -0.4)
          p.lineTo(1, -0.4)
          p.lineTo(1, 0.16)
          for (let i = 0; i <= 8; i++) p.lineTo(1 - i * 0.25, i % 2 ? 0.02 : 0.2)
          p.closePath()
        }, 0)
      })
      dome(g, "rgba(0,0,0,0)", 0.84, -0.16)
    },
  },
  // Under a carrot.
  rabbit: {
    roof: "#5f9e4b", wall: "#fff1d6", top: -0.42, bloom: "carrot",
    body: (g) => {
      for (const [x, t] of [[-0.12, -2], [0, -1.57], [0.12, -1.14]] as const) leaf(g, x, -0.5, 0.42, 0.12, t, "#6bb34a", 0.035)
      wall(g, "#fff1d6", 0.7, 0.2)
      shape(g, "#f08a3c", (p) => {
        p.moveTo(-0.94, 0.3)
        p.quadraticCurveTo(-0.8, -0.5, 0, -0.54)
        p.quadraticCurveTo(0.8, -0.5, 0.94, 0.3)
        p.closePath()
      }, L)
      for (const [x, y] of [[-0.55, 0], [0.2, -0.3], [0.5, 0.02], [-0.25, -0.24]] as const) seg(g, x, y, x + 0.2, y, 0.035, "#c9632a")
    },
  },
  // A heap of leaves, prickly at the edges.
  hedgehog: {
    roof: "#b06a35", wall: "#f6dfc0", top: -0.24, bloom: "berry",
    body: (g) => {
      const list: [number, number][] = [[-0.98, 0.88]]
      for (let i = 0; i <= 18; i++) {
        const a = Math.PI + (i / 18) * Math.PI
        const r = i % 2 ? 0.84 : 1.02
        list.push([Math.cos(a) * r * 0.96, 0.82 + Math.sin(a) * r * 1.08])
      }
      list.push([0.98, 0.88])
      poly(g, list, "#c9763a", L)
      for (const [x, y, c, t] of [[-0.6, 0.3, "#e2a03c", 0.4], [0.5, 0.2, "#d8622f", 2.4], [-0.2, 0, "#e2c24a", 1], [0.3, -0.02, "#e2a03c", -0.4], [-0.62, 0.62, "#d8622f", 0.1], [0.66, 0.6, "#e2c24a", 2.9]] as const) leaf(g, x, y, 0.27, 0.1, t, c, 0.028)
    },
  },
  // One steep roof to the ground.
  fox: {
    roof: "#d8622f", wall: "#fff1d6", top: -0.5, bloom: "tulip", blind: true,
    body: (g) => {
      poly(g, [[-0.86, 0.88], [0, -0.66], [0.86, 0.88]], "#fff1d6", L)
      for (const s of [-1, 1]) poly(g, [[0, -0.86], [s * 1.04, 0.86], [s * 0.82, 0.9], [0, -0.52]], "#ea7a35", L)
      windowAt(g, 0, -0.14, 0.13)
    },
  },
  // Timbered in black and white, everything square.
  badger: {
    roof: "#4a4652", wall: "#fffaf0", top: -0.14, bloom: "tulip",
    body: (g) => {
      wall(g, "#fffaf0")
      for (const x of [-0.7, -0.42, 0.42, 0.7]) seg(g, x, 0.14, x, 0.84, 0.07, "#4a4652")
      for (const s of [-1, 1]) seg(g, s * 0.7, 0.2, s * 0.42, 0.32, 0.05, "#4a4652")
      poly(g, [[-0.94, 0.16], [-0.76, -0.18], [0.76, -0.18], [0.94, 0.16]], "#5a5664", L)
      seg(g, -0.8, 0, 0.8, 0, 0.03, "#3f3b47")
    },
  },
  // A wedge of cheese.
  mouse: {
    roof: "#d8495a", wall: "#fff1d6", top: -0.3, bloom: "berry",
    body: (g) => {
      poly(g, [[-0.94, 0.12], [0.62, -0.44], [0.94, 0.12]], "#ffe08a", L)
      box(g, -0.94, 0.1, 1.88, 0.78, 0.05, "#ffc93f", L)
      for (const [x, y, r] of [[-0.74, 0.3, 0.07], [0.8, 0.26, 0.09], [-0.44, 0.22, 0.05], [0.46, 0.2, 0.05], [-0.78, 0.74, 0.08], [0.46, -0.1, 0.06]] as const) oval(g, x, y, r, r * 0.9, "#dd9f22", 0.03)
    },
  },
  // Under a lily pad.
  frog: {
    roof: "#4f9145", wall: "#eef0dc", top: -0.22, bloom: "reed",
    body: (g) => {
      wall(g, "#cfe6b4", 0.72, 0.1)
      oval(g, 0, 0.06, 0.98, 0.27, "#5fae4c", L)
      poly(g, [[0.3, 0.04], [0.86, -0.18], [0.98, 0.02]], "#8fce6a", 0)
      for (const a of [-2.7, -2.1, -1.2, 0.5]) seg(g, 0.2, 0.05, 0.2 + Math.cos(a) * 0.62, 0.05 + Math.sin(a) * 0.16, 0.025, "#3f7f3f")
      oval(g, -0.42, -0.14, 0.17, 0.11, "#ffd0de", 0.035)
      oval(g, -0.42, -0.17, 0.07, 0.07, "#ffd042", 0.02)
    },
  },
  // A hollow tree.
  owl: {
    roof: "#6a5a86", wall: "#e9d9c0", top: -0.62, bloom: "fern",
    body: (g) => {
      shape(g, "#a9764f", (p) => {
        p.moveTo(-0.92, 0.9)
        p.quadraticCurveTo(-0.6, 0.7, -0.6, 0.2)
        p.quadraticCurveTo(-0.62, -0.3, -0.44, -0.62)
        p.lineTo(0.44, -0.62)
        p.quadraticCurveTo(0.62, -0.3, 0.6, 0.2)
        p.quadraticCurveTo(0.6, 0.7, 0.92, 0.9)
        p.closePath()
      }, L)
      for (const [x, y] of [[-0.44, -0.1], [0.42, -0.3], [-0.4, -0.42]] as const) seg(g, x, y, x, y + 0.24, 0.035, "#7d5338")
      oval(g, 0, -0.62, 0.45, 0.13, "#e9c795", L)
      oval(g, 0, -0.62, 0.24, 0.065, null, 0.025, 0, "#b98a5a")
      windowAt(g, 0, -0.22, 0.13)
    },
    blind: true,
  },
  // An acorn.
  squirrel: {
    roof: "#7d5338", wall: "#f6dfc0", top: -0.34, bloom: "sun",
    body: (g) => {
      shape(g, "#d99a55", (p) => {
        p.moveTo(-0.76, 0)
        p.bezierCurveTo(-0.92, 0.5, -0.8, 0.88, -0.5, 0.88)
        p.lineTo(0.5, 0.88)
        p.bezierCurveTo(0.8, 0.88, 0.92, 0.5, 0.76, 0)
        p.closePath()
      }, L)
      shine(g, -0.56, 0.24, 0.08, 0.16, 0.4)
      shape(g, "#8a5f42", (p) => {
        p.moveTo(-0.94, 0.12)
        p.bezierCurveTo(-0.94, -0.42, 0.94, -0.42, 0.94, 0.12)
        p.closePath()
      }, L)
      for (let i = -4; i <= 4; i++) for (const y of [-0.12, 0.02]) seg(g, i * 0.19 - 0.05, y, i * 0.19 + 0.05, y - 0.08, 0.03, "#6b4a2a")
    },
  },
  // A straw hive.
  bear: {
    roof: "#c98a2e", wall: "#fff1d6", top: -0.36, bloom: "sun",
    body: (g) => {
      dome(g, "#f0b848", 0.86, -0.38, 0.9)
      inDome(g, 0.86, -0.38, () => {
        for (let i = 0; i < 6; i++) stroke(g, (p) => {
          p.moveTo(-1, 0.72 - i * 0.2)
          p.quadraticCurveTo(0, 0.86 - i * 0.2, 1, 0.72 - i * 0.2)
        }, 0.04, "#c98a2e")
      })
      dome(g, "rgba(0,0,0,0)", 0.86, -0.38, 0.9)
    },
  },
  // A boat that came ashore, its cabin and a striped sail.
  duckling: {
    roof: "#5a86c9", wall: "#fffaf0", top: -0.2, bloom: "reed",
    body: (g) => {
      box(g, -0.6, -0.16, 1.2, 0.6, 0.06, "#fffaf0", L)
      box(g, -0.7, -0.24, 1.4, 0.14, 0.05, "#d8495a", L)
      shape(g, "#5a86c9", (p) => {
        p.moveTo(-1.02, 0.22)
        p.lineTo(1.02, 0.22)
        p.quadraticCurveTo(0.94, 0.88, 0.62, 0.88)
        p.lineTo(-0.62, 0.88)
        p.quadraticCurveTo(-0.94, 0.88, -1.02, 0.22)
        p.closePath()
      }, L)
      seg(g, -0.93, 0.42, 0.93, 0.42, 0.06, "#fffaf0")
    },
  },
  // A flowerpot, roses and all.
  skunk: {
    roof: "#d86a8a", wall: "#ffe6dc", top: -0.24, bloom: "rose",
    body: (g) => {
      for (const [x, y] of [[-0.6, -0.1], [-0.3, -0.24], [0.02, -0.3], [0.34, -0.24], [0.62, -0.1]] as const) {
        oval(g, x, y, 0.21, 0.19, "#5f9e4b", L)
        oval(g, x, y - 0.03, 0.1, 0.09, "#ff7f9b", 0.03)
      }
      poly(g, [[-0.84, 0.16], [0.84, 0.16], [0.66, 0.88], [-0.66, 0.88]], "#d9805a", L)
      box(g, -0.94, -0.02, 1.88, 0.24, 0.07, "#e8956c", L)
    },
  },
  // A bakery, brick by brick.
  raccoon: {
    roof: "#6d6a75", wall: "#f0c9a8", top: -0.16, bloom: "tulip",
    body: (g) => {
      wall(g, "#cf7a5a", 0.8, 0.06)
      for (let j = 0; j < 5; j++) for (let i = -4; i <= 4; i++) {
        const x = i * 0.2 + (j % 2) * 0.1
        if (Math.abs(x) < 0.74) seg(g, x - 0.05, 0.2 + j * 0.15, x + 0.05, 0.2 + j * 0.15, 0.03, "#a9543c")
      }
      for (let i = 0; i < 6; i++) box(g, -0.96 + i * 0.32, -0.16, 0.32, 0.34, 0.08, i % 2 ? "#fffaf0" : "#d8495a", 0.035)
    },
  },
  // The house they brought along.
  turtle: {
    roof: "#3f8878", wall: "#eef0dc", top: -0.3, bloom: "fern",
    body: (g) => {
      box(g, -0.98, 0.68, 1.96, 0.2, 0.1, "#cfe08a", L)
      dome(g, "#5fa86a", 0.88, -0.34)
      for (const [x, y, r] of [[0, -0.1, 0.17], [-0.42, 0.12, 0.15], [0.42, 0.12, 0.15], [-0.68, 0.5, 0.11], [0.68, 0.5, 0.11]] as const) {
        poly(g, Array.from({ length: 6 }, (_, i) => [x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r * 0.9] as const), "#8fce8a", 0.035)
      }
    },
    blind: true,
  },
  // Tall, thin and pointed; the washing comes later.
  bat: {
    roof: "#4a3a6e", wall: "#d9cfe6", top: -0.6, bloom: "rose",
    body: (g) => {
      wall(g, "#a78fc4", 0.6, -0.1)
      for (const s of [-1, 1]) {
        box(g, s < 0 ? -0.92 : 0.6, 0.2, 0.32, 0.68, 0.03, "#8f78b0", L)
        poly(g, [[s * 0.52, 0.24], [s * 0.76, -0.24], [s * 1, 0.24]], "#4a3a6e", L)
      }
      poly(g, [[-0.74, -0.04], [0, -0.86], [0.74, -0.04]], "#5a4680", L)
      oval(g, 0, -0.3, 0.12, 0.12, "#ffe08a", L)
    },
  },
  // Sticks, laid well.
  beaver: {
    roof: "#7d5338", wall: "#e9c795", top: -0.18, bloom: "reed",
    body: (g) => {
      for (let j = 0; j < 5; j++) {
        const w = 0.94 - j * 0.13
        const y = 0.76 - j * 0.21
        box(g, -w, y - 0.1, w * 2, 0.22, 0.11, j % 2 ? "#a9764f" : "#b98a5a", L)
        for (const s of [-1, 1]) oval(g, s * (w - 0.09), y + 0.01, 0.065, 0.075, "#e9c795", 0.025)
      }
    },
  },
  // A nesting box with a perch.
  robin: {
    roof: "#4f9ea8", wall: "#fff1d6", top: -0.46, bloom: "berry",
    body: (g) => {
      poly(g, [[-0.66, 0.88], [-0.66, 0], [0, -0.56], [0.66, 0], [0.66, 0.88]], "#e2585a", L)
      for (const x of [-0.44, 0.44]) seg(g, x, 0.02, x, 0.84, 0.025, "#b03345")
      for (const s of [-1, 1]) poly(g, [[0, -0.74], [s * 0.94, 0.06], [s * 0.82, 0.2], [0, -0.48]], "#4f9ea8", L)
      heart(g, 0, -0.14, 0.12, "#fff1d6", 0.03)
      for (const s of [-1, 1]) seg(g, s * 0.7, 0.86, s * 0.96, 0.86, 0.07, "#8a5a34")
    },
    blind: true,
  },
  // A rain barrel on its side of the hill.
  newt: {
    roof: "#4f8fb0", wall: "#d6ecf2", top: -0.2, bloom: "reed",
    body: (g) => {
      shape(g, "#c08a5a", (p) => {
        p.moveTo(-0.7, -0.16)
        p.quadraticCurveTo(-0.98, 0.36, -0.7, 0.88)
        p.lineTo(0.7, 0.88)
        p.quadraticCurveTo(0.98, 0.36, 0.7, -0.16)
        p.closePath()
      }, L)
      for (const x of [-0.46, 0, 0.46]) seg(g, x, -0.1, x * 1.12, 0.84, 0.025, "#8a5a34")
      for (const y of [0.08, 0.7]) stroke(g, (p) => {
        p.moveTo(-0.8, y)
        p.quadraticCurveTo(0, y + 0.08, 0.8, y)
      }, 0.09, "#5a6a80")
      oval(g, 0, -0.16, 0.7, 0.15, "#8fd0ea", L)
      shine(g, -0.24, -0.18, 0.2, 0.035, 0.8, 0)
    },
  },
  // A red cap with spots.
  ladybird: {
    roof: "#3f3b47", wall: "#fffaf0", top: -0.5, bloom: "cap",
    body: (g) => {
      shape(g, "#fff1d6", (p) => {
        p.moveTo(-0.6, 0.1)
        p.quadraticCurveTo(-0.6, 0.6, -0.78, 0.88)
        p.lineTo(0.78, 0.88)
        p.quadraticCurveTo(0.6, 0.6, 0.6, 0.1)
        p.closePath()
      }, L)
      shape(g, "#e0403a", (p) => {
        p.moveTo(-1.02, 0.18)
        p.bezierCurveTo(-0.96, -0.76, 0.96, -0.76, 1.02, 0.18)
        p.quadraticCurveTo(0, 0.34, -1.02, 0.18)
        p.closePath()
      }, L)
      for (const [x, y, r] of [[-0.52, -0.06, 0.12], [0.06, -0.3, 0.14], [0.56, -0.04, 0.12], [-0.16, 0.08, 0.08]] as const) oval(g, x, y, r, r * 0.9, "#3f3b47", 0)
    },
    blind: true,
  },
  // Wool, mostly.
  lamb: {
    roof: "#8a78b8", wall: "#fffaf0", top: -0.3, bloom: "sun",
    body: (g) => {
      const list: [number, number, number][] = []
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI
        list.push([Math.cos(a) * 0.74, 0.5 + Math.sin(a) * 0.62, 0.24])
      }
      for (const [x, y, r] of [...list, [-0.78, 0.7, 0.2], [0.78, 0.7, 0.2]] as [number, number, number][]) oval(g, x, y, r, r, "#fff6ea", L)
      shape(g, "#fff6ea", (p) => p.ellipse(0, 0.44, 0.8, 0.44, 0, 0, Math.PI * 2), 0)
      box(g, -0.8, 0.44, 1.6, 0.44, 0.1, "#fff6ea", 0)
      for (const [x, y] of [[-0.5, 0.2], [0.46, 0.1], [0, -0.02], [-0.66, 0.6], [0.66, 0.56]] as const) stroke(g, (p) => p.arc(x, y, 0.09, 0.3, 4.4), 0.03, "#d9c6b4")
    },
  },
}

function bloom(g: G, kind: Home["bloom"], x: number, y: number): void {
  if (kind === "carrot") {
    poly(g, [[x - 0.05, y], [x + 0.05, y], [x, y + 0.16]], "#f08a3c", 0.022)
    for (const t of [-2, -1.57, -1.1]) leaf(g, x, y, 0.13, 0.03, t, "#6bb34a", 0.015)
  } else if (kind === "reed") {
    seg(g, x, y + 0.2, x + 0.02, y - 0.12, 0.03, "#4f9145")
    oval(g, x + 0.02, y - 0.12, 0.035, 0.09, "#8a5a34", 0.02)
  } else if (kind === "fern") for (const t of [-2.4, -1.9, -1.3, -0.8]) leaf(g, x, y + 0.14, 0.24, 0.05, t, "#5f9e4b", 0.018)
  else if (kind === "berry") {
    oval(g, x, y + 0.05, 0.13, 0.12, "#5f9e4b", 0.025)
    for (const [a, b] of [[-0.05, 0], [0.05, 0.03], [0, 0.1]] as const) oval(g, x + a, y + b, 0.032, 0.032, "#d8495a", 0)
  } else if (kind === "cap") {
    box(g, x - 0.03, y, 0.06, 0.16, 0.02, "#fff1d6", 0.02)
    shape(g, "#e0403a", (p) => p.arc(x, y + 0.02, 0.1, Math.PI, 0), 0.025)
  } else {
    seg(g, x, y + 0.2, x, y, 0.028, "#4f9145")
    if (kind === "tulip") poly(g, [[x - 0.07, y - 0.08], [x - 0.03, y - 0.03], [x, y - 0.09], [x + 0.03, y - 0.03], [x + 0.07, y - 0.08], [x + 0.04, y + 0.05], [x - 0.04, y + 0.05]], "#e2585a", 0.022)
    else if (kind === "sun") {
      star(g, x, y - 0.04, 0.12, "#ffd042", 0.02, 0.62, 9)
      oval(g, x, y - 0.04, 0.05, 0.05, "#8a5a34", 0)
    } else {
      oval(g, x, y, 0.075, 0.075, "#ff7f9b", 0.022)
      oval(g, x, y, 0.028, 0.028, "#ffe0ea", 0)
    }
  }
}

/** `away`: whoever answers the door is out in the garden. */
export function drawHouse(g: G, family: number, tier: number, away = false): void {
  const who = FOLK[family] as Folk
  const home = HOMES[who]
  if (tier === 0) {
    // An empty plot, and who it waits for.
    oval(g, 0, 0.86, 0.62, 0.1, "rgba(60,30,40,0.18)", 0)
    seg(g, 0, 0.88, 0, 0.1, 0.11, "#8a5a34")
    box(g, -0.52, -0.5, 1.04, 0.78, 0.12, "#e9c795", L)
    g.save()
    within(g, (p) => p.roundRect(-0.49, -0.47, 0.98, 0.72, 0.1), () => {
      g.translate(0, -0.06)
      g.scale(0.36, 0.36)
      silhouette(g, who)
    })
    g.restore()
    return
  }
  const up = tier >= 4
  // The roof of the upstairs, from the top of the body.
  const eave = home.top - 0.3
  const peak = eave - 0.46
  if (tier >= 7) {
    // Their flag, with their own face on it.
    seg(g, 0.82, 0.5, 0.82, -1.28, 0.05, "#8a5a34")
    oval(g, 0.82, -1.3, 0.05, 0.05, "#ffcf3f", 0.025)
    shape(g, light(home.roof, 0.45), (p) => {
      p.moveTo(0.84, -1.24)
      p.lineTo(1.4, -1.18)
      p.lineTo(1.28, -0.98)
      p.lineTo(1.4, -0.76)
      p.lineTo(0.84, -0.72)
      p.closePath()
    }, 0.035)
    g.save()
    g.translate(1.06, -0.96)
    g.scale(0.19, 0.19)
    drawFolk(g, who, "open")
    g.restore()
  }
  if (tier >= 2) {
    const y = up ? eave - 0.36 : home.top - 0.2
    const x = up ? -0.42 : -0.5
    box(g, x - 0.1, y, 0.2, up ? 0.6 : 0.95, 0.03, "#c07a5a", L)
    for (const [dx, dy, r] of [[0, -0.1, 0.07], [-0.07, -0.23, 0.095], [0.02, -0.38, 0.12]] as const) oval(g, x + dx, y + dy, r, r * 0.85, "rgba(255,255,255,0.8)", 0)
  }
  if (up) {
    box(g, -0.42, eave - 0.08, 0.84, 0.72, 0.06, home.wall, L)
    poly(g, [[-0.6, eave], [0, peak], [0.6, eave]], home.roof, L)
    windowAt(g, 0, eave + 0.17, 0.12)
  }
  home.body(g)
  // The doorway, and who lives there.
  const door = (p: G) => {
    p.moveTo(-0.33, 0.88)
    p.lineTo(-0.33, 0.43)
    p.ellipse(0, 0.43, 0.33, 0.34, 0, Math.PI, 0)
    p.lineTo(0.33, 0.88)
    p.closePath()
  }
  shape(g, "#fbe0a4", door, 0.07)
  within(g, door, () => {
    if (away) {
      g.fillStyle = "rgba(150,90,40,0.35)"
      g.fillRect(-0.4, 0.7, 0.8, 0.2)
      return
    }
    g.save()
    g.translate(0, 0.6)
    g.scale(0.34, 0.34)
    drawFolk(g, who, "happy")
    g.restore()
  })
  shape(g, null, door, L)
  if (!home.blind) for (const x of [-0.56, 0.56]) windowAt(g, x, 0.48, 0.1)
  if (tier >= 3)
    for (const s of [-1, 1]) {
      for (const k of [0.62, 0.86]) bloom(g, home.bloom, s * k, 0.6)
      for (const k of [0.5, 0.68, 0.86]) box(g, s * k - 0.035, 0.7, 0.07, 0.22, 0.02, "#fff6e6", 0.03)
      seg(g, s * 0.46, 0.8, s * 0.92, 0.8, 0.045, "#fff6e6")
    }
  if (tier >= 5)
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.5) / 7
      const x = -0.72 + t * 1.44
      const y = 0.02 + 0.34 * t * (1 - t)
      poly(g, [[x - 0.07, y], [x + 0.07, y], [x, y + 0.13]], (["#d8495a", "#ffd042", "#4fae9f"] as const)[i % 3] as string, 0.022)
    }
  if (tier >= 6)
    for (const s of [-1, 1]) {
      seg(g, s * 0.96, 0.9, s * 0.96, 0.34, 0.05, "#6b4a2a")
      oval(g, s * 0.96, 0.28, 0.17, 0.17, "rgba(255,214,120,0.45)", 0)
      oval(g, s * 0.96, 0.28, 0.08, 0.1, "#ffd86a", 0.035)
    }
  if (tier >= 8) {
    seg(g, 0, peak, 0, peak - 0.3, 0.045, "#b8862a")
    seg(g, -0.2, peak - 0.14, 0.2, peak - 0.14, 0.035, "#b8862a")
    for (const s of [-1, 1]) oval(g, s * 0.21, peak - 0.14, 0.035, 0.035, "#ffcf3f", 0.02)
    g.save()
    g.translate(0, peak - 0.42)
    g.scale(0.24, 0.24)
    silhouette(g, who, "#8a5a10")
    g.scale(0.86, 0.86)
    silhouette(g, who, "#ffcf3f")
    g.restore()
  }
  oval(g, 0, 0.92, 0.36, 0.045, "#d9c3a0", LINE * 0.5)
}
/** How far up from the doorstep a house reaches, for fitting it. */
export const houseTop = (family: number, tier: number): number => {
  if (tier < 2) return tier === 0 ? -0.55 : (HOMES[FOLK[family] as Folk].top - 0.3)
  const top = HOMES[FOLK[family] as Folk].top
  if (tier < 4) return top - 0.7
  return top - (tier >= 8 ? 1.45 : 1.06)
}

const shades = new Map<string, HTMLCanvasElement>()
/** Someone's outline, all one brown. */
export function silhouette(g: G, who: Folk, color = "rgba(96,58,44,0.62)"): void {
  const key = `${who} ${color}`
  let c = shades.get(key)
  if (!c) {
    c = document.createElement("canvas")
    c.width = 200
    c.height = 200
    const q = c.getContext("2d")
    if (q) {
      q.save()
      q.translate(100, 100)
      q.scale(80, 80)
      drawFolk(q, who)
      q.restore()
      q.globalCompositeOperation = "source-in"
      q.fillStyle = color
      q.fillRect(0, 0, 200, 200)
    }
    shades.set(key, c)
  }
  g.drawImage(c, -1.25, -1.25, 2.5, 2.5)
}
