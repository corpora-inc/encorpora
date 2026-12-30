// The hill's folk: twenty of them, head and shoulders at a doorway, in the
// -1..1 box. Each is known by its outline first, so it reads at 40 px, and
// each has a face that can be open, shut, glad, worried, or asleep.

import type { Folk } from "../core/pictures.ts"
import { blob, box, dark, type G, INK, leaf, light, LINE, oval, type P, poly, seg, shape, shine, star, stroke, within } from "./pen.ts"

export type Mood = "open" | "blink" | "happy" | "wide" | "oops" | "think" | "sleep"

type Look = {
  readonly fur: string
  readonly pale: string
  /** Head: center and radii. */
  readonly head: readonly [number, number, number, number]
  /** Eyes: how far apart, how high, how big. */
  readonly eyes: readonly [number, number, number]
  readonly mouth: number
  readonly ink?: string
  readonly behind?: (g: G, c: Look) => void
  readonly marks?: (g: G, c: Look) => void
  readonly front?: (g: G, c: Look) => void
  /** Where a hat sits. */
  readonly crown?: number
  readonly cheeks?: string
  readonly body?: string
}

const both = (g: G, draw: (g: G) => void) => {
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    draw(g)
    g.restore()
  }
}
const ear = (g: G, x: number, y: number, r: number, fur: string, inner: string) =>
  both(g, () => {
    oval(g, x, y, r, r, fur)
    oval(g, x, y, r * 0.55, r * 0.55, inner, 0)
  })
const point = (g: G, x: number, y: number, w: number, h: number, fur: string, inner: string) =>
  both(g, () => {
    poly(g, [[x - w, y], [x + w * 0.25, y - h], [x + w, y + h * 0.2]], fur)
    poly(g, [[x - w * 0.45, y - h * 0.1], [x + w * 0.18, y - h * 0.66], [x + w * 0.6, y + h * 0.08]], inner, 0)
  })
const nose = (g: G, y: number, w = 0.12, h = 0.09, c = INK) => {
  oval(g, 0, y, w, h, c, 0)
  shine(g, -w * 0.35, y - h * 0.35, w * 0.3, h * 0.25, 0.6, 0)
}
const beak = (g: G, y: number, w: number, h: number, c: string) =>
  shape(g, c, (p) => {
    p.moveTo(-w, y)
    p.quadraticCurveTo(0, y - h * 0.75, w, y)
    p.quadraticCurveTo(w * 0.4, y + h * 0.6, 0, y + h)
    p.quadraticCurveTo(-w * 0.4, y + h * 0.6, -w, y)
  })

const LOOKS: Record<Folk, Look> = {
  mole: {
    fur: "#6b5b73",
    pale: "#f4a9a8",
    head: [0, 0, 0.7, 0.66],
    eyes: [0.27, -0.18, 0.085],
    mouth: 0.42,
    crown: -0.6,
    behind: (g, c) => both(g, () => oval(g, 0.6, -0.36, 0.13, 0.13, dark(c.fur, 0.2))),
    front: (g, c) => {
      oval(g, 0, 0.2, 0.36, 0.27, light(c.fur, 0.28), 0)
      oval(g, 0, 0.06, 0.2, 0.15, c.pale)
      shine(g, -0.06, 0.01, 0.05, 0.035, 0.8, 0)
      for (const s of [-1, 1]) for (const k of [0, 0.1]) seg(g, s * 0.36, 0.2 + k, s * 0.62, 0.14 + k * 2, 0.03, "rgba(59,36,32,0.6)")
    },
  },
  rabbit: {
    fur: "#e9d3b4",
    pale: "#fff7ea",
    head: [0, 0.16, 0.6, 0.55],
    eyes: [0.25, 0.04, 0.095],
    mouth: 0.42,
    crown: -0.3,
    behind: (g, c) =>
      both(g, () => {
        oval(g, 0.27, -0.6, 0.17, 0.46, c.fur, LINE, 0.16)
        oval(g, 0.28, -0.58, 0.085, 0.33, "#f3a9a4", 0, 0.16)
      }),
    front: (g, c) => {
      both(g, () => oval(g, 0.13, 0.34, 0.17, 0.13, c.pale, 0))
      nose(g, 0.24, 0.085, 0.065, "#e07a80")
      box(g, -0.08, 0.44, 0.16, 0.14, 0.03, "#ffffff", 0.035)
    },
  },
  hedgehog: {
    fur: "#f0cfa0",
    pale: "#fff0d6",
    head: [0, 0.18, 0.55, 0.48],
    eyes: [0.24, 0.08, 0.09],
    mouth: 0.42,
    crown: -0.62,
    body: "#8a5f42",
    behind: (g) => {
      const list: P[] = []
      for (let i = 0; i <= 26; i++) {
        const a = Math.PI * 0.86 + (i / 26) * Math.PI * 1.28
        const r = i % 2 === 0 ? 0.78 : 1
        list.push([Math.cos(a) * r * 0.95, 0.1 + Math.sin(a) * r * 0.92])
      }
      poly(g, list, "#7d5338")
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 1.08 + (i / 8) * Math.PI * 0.84
        seg(g, Math.cos(a) * 0.6, 0.1 + Math.sin(a) * 0.58, Math.cos(a) * 0.74, 0.1 + Math.sin(a) * 0.72, 0.05, "#c9986a")
      }
    },
    front: (g, c) => {
      oval(g, 0, 0.32, 0.26, 0.18, c.pale, 0)
      nose(g, 0.2, 0.12, 0.1)
    },
  },
  fox: {
    fur: "#ea7a35",
    pale: "#fff4e2",
    head: [0, 0.08, 0.66, 0.56],
    eyes: [0.27, -0.04, 0.09],
    mouth: 0.4,
    crown: -0.46,
    behind: (g, c) => point(g, 0.42, -0.3, 0.26, 0.62, c.fur, INK),
    marks: (g, c) =>
      both(g, () =>
        shape(g, c.pale, (p) => {
          p.moveTo(0, 0.72)
          p.lineTo(0, 0.12)
          p.quadraticCurveTo(0.2, 0.28, 0.72, 0.06)
          p.quadraticCurveTo(0.6, 0.6, 0, 0.72)
        }, 0),
      ),
    front: (g) => nose(g, 0.24, 0.11, 0.085),
  },
  badger: {
    fur: "#f3ede2",
    pale: "#ffffff",
    head: [0, 0.06, 0.62, 0.62],
    eyes: [0.27, -0.06, 0.08],
    mouth: 0.46,
    ink: "#fffaf0",
    crown: -0.52,
    body: "#6d6a75",
    behind: (g) => ear(g, 0.47, -0.45, 0.17, "#3f3b47", "#f3ede2"),
    marks: (g) =>
      both(g, () =>
        shape(g, "#3f3b47", (p) => {
          p.moveTo(0.14, -0.72)
          p.quadraticCurveTo(0.1, -0.1, 0.16, 0.36)
          p.quadraticCurveTo(0.42, 0.24, 0.5, -0.05)
          p.quadraticCurveTo(0.52, -0.42, 0.42, -0.7)
        }, 0),
      ),
    front: (g) => nose(g, 0.28, 0.14, 0.1),
  },
  mouse: {
    fur: "#b9b4c4",
    pale: "#f7bcc0",
    head: [0, 0.2, 0.52, 0.46],
    eyes: [0.21, 0.1, 0.095],
    mouth: 0.42,
    crown: -0.2,
    behind: (g, c) => ear(g, 0.54, -0.36, 0.38, c.fur, c.pale),
    front: (g) => {
      nose(g, 0.29, 0.08, 0.065, "#e07a80")
      for (const s of [-1, 1]) for (const k of [0, 0.1]) seg(g, s * 0.22, 0.32 + k, s * 0.6, 0.26 + k * 2, 0.03, "rgba(59,36,32,0.55)")
    },
  },
  frog: {
    fur: "#7cc24f",
    pale: "#d9f0a0",
    head: [0, 0.2, 0.74, 0.5],
    eyes: [0.36, -0.36, 0.12],
    mouth: 0.26,
    crown: -0.24,
    behind: (g, c) => both(g, () => oval(g, 0.36, -0.34, 0.27, 0.27, c.fur)),
    marks: (g, c) => {
      oval(g, 0, 0.62, 0.62, 0.26, c.pale, 0)
      both(g, () => {
        oval(g, 0.36, -0.36, 0.19, 0.19, "#fffbe8", 0)
        oval(g, 0.07, 0.08, 0.025, 0.02, INK, 0)
      })
    },
  },
  owl: {
    fur: "#a5774f",
    pale: "#f6dfb6",
    head: [0, 0.02, 0.7, 0.72],
    eyes: [0.28, -0.08, 0.12],
    mouth: 9,
    crown: -0.6,
    behind: (g, c) => both(g, () => poly(g, [[0.2, -0.55], [0.62, -0.95], [0.66, -0.3]], c.fur)),
    marks: (g, c) => {
      both(g, () => {
        oval(g, 0.28, -0.08, 0.34, 0.36, c.pale, 0.045)
        oval(g, 0.28, -0.08, 0.21, 0.21, "#ffc93f", 0.04)
      })
      for (const [x, y] of [[-0.2, 0.52], [0, 0.6], [0.2, 0.52]] as const) stroke(g, (p) => p.arc(x, y, 0.09, 0, Math.PI), 0.045, "#7a5334")
    },
    front: (g) => beak(g, 0.08, 0.11, 0.24, "#f29a2e"),
  },
  squirrel: {
    fur: "#c96f3b",
    pale: "#ffe9cc",
    head: [-0.1, 0.14, 0.56, 0.52],
    eyes: [0.22, 0.02, 0.095],
    mouth: 0.4,
    crown: -0.32,
    behind: (g, c) => {
      shape(g, light(c.fur, 0.12), (p) => {
        p.moveTo(0.3, 1.05)
        p.bezierCurveTo(1.15, 0.7, 1.12, -0.4, 0.74, -0.86)
        p.bezierCurveTo(0.42, -1.1, 0.12, -0.72, 0.42, -0.42)
        p.bezierCurveTo(0.66, -0.2, 0.5, 0.2, 0.2, 0.5)
        p.closePath()
      })
      stroke(g, (p) => {
        p.moveTo(0.62, 0.6)
        p.bezierCurveTo(0.9, 0.2, 0.86, -0.4, 0.62, -0.7)
      }, 0.09, "#efaa72")
      g.save()
      g.translate(-0.1, 0)
      both(g, () => {
        poly(g, [[0.2, -0.3], [0.42, -0.82], [0.54, -0.12]], c.fur)
      })
      g.restore()
    },
    marks: (g, c) => both(g, () => oval(g, 0.14, 0.36, 0.2, 0.17, c.pale, 0)),
    front: (g) => {
      nose(g, 0.24, 0.085, 0.065)
      box(g, -0.07, 0.45, 0.14, 0.12, 0.03, "#ffffff", 0.035)
    },
  },
  bear: {
    fur: "#9a6540",
    pale: "#e9c79a",
    head: [0, 0.06, 0.72, 0.64],
    eyes: [0.29, -0.08, 0.08],
    mouth: 0.42,
    crown: -0.52,
    behind: (g, c) => ear(g, 0.52, -0.48, 0.24, c.fur, c.pale),
    front: (g, c) => {
      oval(g, 0, 0.28, 0.33, 0.26, c.pale, 0)
      nose(g, 0.16, 0.14, 0.1)
      seg(g, 0, 0.22, 0, 0.36, 0.045)
    },
  },
  duckling: {
    fur: "#ffd84a",
    pale: "#fff0a8",
    head: [0, 0.02, 0.62, 0.6],
    eyes: [0.28, -0.12, 0.085],
    mouth: 9,
    crown: -0.52,
    behind: (g, c) => {
      for (const [a, l] of [[-1.95, 0.34], [-1.57, 0.44], [-1.15, 0.34]] as const) leaf(g, 0, -0.52, l, 0.13, a, c.fur)
    },
    front: (g) => {
      shape(g, "#f58a2e", (p) => {
        p.moveTo(-0.4, 0.2)
        p.quadraticCurveTo(-0.2, 0, 0, 0.02)
        p.quadraticCurveTo(0.2, 0, 0.4, 0.2)
        p.quadraticCurveTo(0.24, 0.44, 0, 0.44)
        p.quadraticCurveTo(-0.24, 0.44, -0.4, 0.2)
      })
      stroke(g, (p) => {
        p.moveTo(-0.33, 0.21)
        p.quadraticCurveTo(0, 0.32, 0.33, 0.21)
      }, 0.045, "#a8521a")
    },
  },
  skunk: {
    fur: "#3f3a4a",
    pale: "#fffaf0",
    head: [0, 0.12, 0.6, 0.54],
    eyes: [0.25, 0.02, 0.09],
    mouth: 0.44,
    ink: "#fffaf0",
    crown: -0.38,
    behind: (g, c) => {
      shape(g, c.fur, (p) => {
        p.moveTo(0.3, 1)
        p.bezierCurveTo(1.3, 0.5, 1, -1.1, 0.1, -0.98)
        p.bezierCurveTo(0.7, -0.6, 0.6, 0.1, 0.2, 0.5)
        p.closePath()
      })
      stroke(g, (p) => {
        p.moveTo(0.7, 0.45)
        p.bezierCurveTo(0.98, 0, 0.8, -0.7, 0.42, -0.86)
      }, 0.15, c.pale)
      ear(g, 0.44, -0.32, 0.16, c.fur, "#8b7f96")
    },
    marks: (g, c) => {
      shape(g, c.pale, (p) => {
        p.moveTo(-0.22, -0.6)
        p.quadraticCurveTo(-0.02, -0.2, 0, 0.12)
        p.quadraticCurveTo(0.02, -0.2, 0.22, -0.6)
        p.closePath()
      }, 0)
      oval(g, 0, 0.42, 0.26, 0.17, "#6b6478", 0)
    },
    front: (g) => nose(g, 0.3, 0.1, 0.08, "#f3a9b4"),
  },
  raccoon: {
    fur: "#a9adb8",
    pale: "#fbf6ea",
    head: [0, 0.1, 0.7, 0.56],
    eyes: [0.28, 0, 0.085],
    mouth: 0.44,
    ink: "#fffaf0",
    crown: -0.42,
    behind: (g, c) => point(g, 0.46, -0.3, 0.22, 0.46, c.fur, "#4a4752"),
    marks: (g, c) => {
      both(g, () => {
        oval(g, 0.32, -0.16, 0.34, 0.2, c.pale, 0, 0.3)
        shape(g, "#4a4752", (p) => {
          p.moveTo(0.04, 0)
          p.bezierCurveTo(0.2, -0.26, 0.6, -0.12, 0.74, 0.22)
          p.quadraticCurveTo(0.4, 0.3, 0.04, 0)
        }, 0)
      })
      oval(g, 0, 0.36, 0.27, 0.2, c.pale, 0)
    },
    front: (g) => nose(g, 0.25, 0.11, 0.085),
  },
  turtle: {
    fur: "#9ccf74",
    pale: "#d8efa8",
    head: [0, -0.1, 0.5, 0.52],
    eyes: [0.23, -0.2, 0.095],
    mouth: 0.12,
    crown: -0.55,
    body: "#4f8f5a",
    behind: (g) => {
      shape(g, "#4f8f5a", (p) => {
        p.moveTo(-1, 1.05)
        p.bezierCurveTo(-1, -0.15, 1, -0.15, 1, 1.05)
        p.closePath()
      })
      for (const x of [-0.62, 0.62]) oval(g, x, 0.55, 0.19, 0.17, "#a9d36c", 0.045)
      shape(g, "#9ccf74", (p) => {
        p.moveTo(-0.24, 0.2)
        p.lineTo(-0.28, 1.05)
        p.lineTo(0.28, 1.05)
        p.lineTo(0.24, 0.2)
      })
    },
    front: (g) => both(g, () => oval(g, 0.06, -0.02, 0.022, 0.02, INK, 0)),
  },
  bat: {
    fur: "#7a5f9e",
    pale: "#f0b9cf",
    head: [0, 0.06, 0.5, 0.48],
    eyes: [0.21, -0.02, 0.1],
    mouth: 0.26,
    crown: -0.32,
    behind: (g, c) => {
      both(g, () => {
        shape(g, dark(c.fur, 0.18), (p) => {
          p.moveTo(0.2, 0.9)
          p.quadraticCurveTo(0.6, 0.2, 1, 0.02)
          p.quadraticCurveTo(1.02, 0.4, 0.94, 0.72)
          p.quadraticCurveTo(0.78, 0.6, 0.66, 0.84)
          p.quadraticCurveTo(0.5, 0.74, 0.4, 1)
          p.closePath()
        })
        poly(g, [[0.06, -0.3], [0.44, -0.98], [0.52, -0.1]], c.fur)
        poly(g, [[0.2, -0.34], [0.4, -0.76], [0.44, -0.2]], c.pale, 0)
      })
    },
    front: (g) => {
      nose(g, 0.14, 0.07, 0.055, "#4a3560")
      both(g, () => poly(g, [[0.05, 0.31], [0.13, 0.3], [0.09, 0.42]], "#ffffff", 0.03))
    },
  },
  beaver: {
    fur: "#8a5a3a",
    pale: "#d9ab7c",
    head: [0, 0.04, 0.66, 0.6],
    eyes: [0.29, -0.14, 0.08],
    mouth: 9,
    crown: -0.52,
    behind: (g, c) => ear(g, 0.52, -0.42, 0.15, c.fur, c.pale),
    front: (g, c) => {
      both(g, () => oval(g, 0.17, 0.24, 0.22, 0.18, c.pale, 0.045))
      box(g, -0.15, 0.36, 0.15, 0.28, 0.03, "#fffdf2", 0.045)
      box(g, 0, 0.36, 0.15, 0.28, 0.03, "#fffdf2", 0.045)
      nose(g, 0.08, 0.16, 0.11)
    },
  },
  robin: {
    fur: "#9a7a60",
    pale: "#ee5a2e",
    head: [0, 0, 0.64, 0.62],
    eyes: [0.29, -0.16, 0.1],
    mouth: 9,
    crown: -0.52,
    body: "#9a7a60",
    behind: (g, c) => leaf(g, 0.02, -0.5, 0.36, 0.12, -1.2, c.fur),
    marks: (g, c) => {
      shape(g, c.pale, (p) => {
        p.moveTo(0, -0.02)
        p.bezierCurveTo(0.5, 0, 0.66, 0.2, 0.62, 0.72)
        p.lineTo(-0.62, 0.72)
        p.bezierCurveTo(-0.66, 0.2, -0.5, 0, 0, -0.02)
      }, 0)
      both(g, () => oval(g, 0.29, -0.16, 0.2, 0.2, "#f6e2c4", 0))
    },
    front: (g) => beak(g, 0.06, 0.13, 0.2, "#4a3a34"),
  },
  newt: {
    fur: "#f08a4b",
    pale: "#ffd59a",
    head: [0, 0.14, 0.7, 0.46],
    eyes: [0.42, -0.12, 0.11],
    mouth: 0.26,
    crown: -0.3,
    behind: (g) => {
      both(g, () => {
        for (const [y, a] of [[-0.02, -0.5], [0.2, -0.05], [0.4, 0.4]] as const) leaf(g, 0.55, y, 0.46, 0.12, a, "#d9466a")
      })
      for (const [x, h] of [[-0.24, 0.3], [0, 0.42], [0.24, 0.3]] as const) poly(g, [[x - 0.14, -0.2], [x, -0.24 - h], [x + 0.14, -0.2]], "#d9466a")
    },
    marks: (g, c) => {
      oval(g, 0, 0.5, 0.5, 0.2, c.pale, 0)
      for (const [x, y] of [[-0.12, -0.12], [0.14, -0.16], [0, 0.02]] as const) oval(g, x, y, 0.05, 0.045, "#b9522a", 0)
      both(g, () => oval(g, 0.42, -0.12, 0.17, 0.17, "#fffbe8", 0.045))
    },
  },
  ladybird: {
    fur: "#4a3a44",
    pale: "#fff4e2",
    head: [0, 0.2, 0.5, 0.42],
    eyes: [0.21, 0.14, 0.095],
    mouth: 0.36,
    ink: "#fffaf0",
    crown: -0.1,
    body: "#4a3a44",
    behind: (g) => {
      both(g, () => {
        stroke(g, (p) => {
          p.moveTo(0.16, -0.3)
          p.quadraticCurveTo(0.2, -0.86, 0.46, -0.86)
        }, 0.06)
        oval(g, 0.47, -0.84, 0.1, 0.1, "#4a3a44", 0)
      })
      shape(g, "#e5383b", (p) => {
        p.moveTo(-0.98, 1.05)
        p.bezierCurveTo(-1.02, -0.75, 1.02, -0.75, 0.98, 1.05)
        p.closePath()
      })
      seg(g, 0, -0.3, 0, 0, 0.06)
      both(g, () => {
        oval(g, 0.45, -0.02, 0.13, 0.12, INK, 0)
        oval(g, 0.74, 0.4, 0.13, 0.15, INK, 0)
        oval(g, 0.62, 0.82, 0.1, 0.1, INK, 0)
      })
    },
    marks: (g) => both(g, () => oval(g, 0.21, 0.14, 0.17, 0.17, "#fffbe8", 0)),
  },
  lamb: {
    fur: "#5a4a50",
    pale: "#fffaf0",
    head: [0, 0.2, 0.42, 0.48],
    eyes: [0.18, 0.12, 0.085],
    mouth: 0.46,
    ink: "#fffaf0",
    crown: -0.6,
    body: "#fff6e6",
    behind: (g, c) => {
      const puffs: readonly (readonly [number, number, number])[] = [[-0.6, 0.62, 0.32], [0.6, 0.62, 0.32], [-0.68, 0.16, 0.32], [0.68, 0.16, 0.32], [-0.54, -0.3, 0.32], [0.54, -0.3, 0.32], [0, -0.52, 0.36], [-0.3, -0.48, 0.3], [0.3, -0.48, 0.3]]
      for (const [x, y, r] of puffs) oval(g, x, y, r, r, c.pale)
      for (const [x, y, r] of puffs) oval(g, x, y, r - 0.03, r - 0.03, c.pale, 0)
      oval(g, 0, 0.1, 0.68, 0.68, c.pale, 0)
      both(g, () => oval(g, 0.56, 0.06, 0.25, 0.12, c.fur, LINE, 0.35))
    },
    marks: (g, c) => {
      for (const x of [-0.2, 0.02, 0.22]) oval(g, x, -0.24, 0.17, 0.15, c.pale, 0)
    },
    front: (g) => nose(g, 0.36, 0.08, 0.055, "#f3a9b4"),
  },
}

/** Which way a face looks, and how it feels. */
function eyes(g: G, [dx, y, r]: readonly [number, number, number], mood: Mood, cx: number, ink: string): void {
  for (const s of [-1, 1]) {
    const x = cx + s * dx
    if (mood === "blink" || mood === "sleep") stroke(g, (p) => p.arc(x, y - r * 0.3, r * 1.05, 0.25, Math.PI - 0.25), 0.065, ink)
    else if (mood === "happy") stroke(g, (p) => p.arc(x, y + r * 0.55, r * 1.1, Math.PI + 0.2, -0.2), 0.07, ink)
    else {
      const big = mood === "wide" ? 1.28 : 1
      const up = mood === "think" ? -r * 0.25 : 0
      oval(g, x, y, r * big, r * 1.12 * big, ink, 0)
      const hi = ink === INK ? "#ffffff" : INK
      g.fillStyle = hi
      g.beginPath()
      g.arc(x + (mood === "think" ? r * 0.35 : -r * 0.3), y - r * 0.4 + up, r * 0.38, 0, Math.PI * 2)
      g.fill()
      if (mood === "oops") seg(g, x + s * r * 1.3, y - r * 1.5, x - s * r * 0.7, y - r * 2.1, 0.05, ink)
    }
  }
}
function mouth(g: G, cx: number, y: number, mood: Mood, ink: string): void {
  if (mood === "happy" || mood === "wide")
    shape(g, "#a63a4a", (p) => {
      p.moveTo(cx - 0.14, y - 0.02)
      p.quadraticCurveTo(cx, y + 0.02, cx + 0.14, y - 0.02)
      p.quadraticCurveTo(cx + 0.1, y + 0.17, cx, y + 0.17)
      p.quadraticCurveTo(cx - 0.1, y + 0.17, cx - 0.14, y - 0.02)
    }, 0.04, ink)
  else if (mood === "oops") stroke(g, (p) => p.arc(cx, y + 0.12, 0.09, Math.PI + 0.3, -0.3), 0.045, ink)
  else if (mood === "sleep") oval(g, cx, y + 0.03, 0.04, 0.035, ink, 0)
  else stroke(g, (p) => {
    p.moveTo(cx - 0.12, y - 0.02)
    p.quadraticCurveTo(cx - 0.05, y + 0.08, cx, y)
    p.quadraticCurveTo(cx + 0.05, y + 0.08, cx + 0.12, y - 0.02)
  }, 0.045, ink)
}

export function drawFolk(g: G, name: Folk, mood: Mood = "open", hat: string | null = null): void {
  const c = LOOKS[name]
  g.save()
  if (hat) {
    // Lower and smaller, so a hat has room.
    g.translate(0, 0.26)
    g.scale(0.84, 0.84)
  }
  c.behind?.(g, c)
  const [hx, hy, hw, hh] = c.head
  if (name !== "turtle" && name !== "ladybird") {
    shape(g, c.body ?? c.fur, (p) => {
      p.moveTo(hx - 0.62, 1.12)
      p.bezierCurveTo(hx - 0.6, 0.5, hx + 0.6, 0.5, hx + 0.62, 1.12)
      p.closePath()
    })
    if (!["owl", "robin", "lamb", "hedgehog", "badger"].includes(name)) shape(g, light(c.fur, 0.35), (p) => {
      p.moveTo(hx - 0.3, 1.09)
      p.bezierCurveTo(hx - 0.32, 0.64, hx + 0.32, 0.64, hx + 0.3, 1.09)
      p.closePath()
    }, 0)
  }
  oval(g, hx, hy, hw, hh, c.fur)
  within(g, (p) => p.ellipse(hx, hy, hw - LINE / 2, hh - LINE / 2, 0, 0, Math.PI * 2), () => {
    c.marks?.(g, c)
    g.fillStyle = "rgba(60,20,50,0.09)"
    g.beginPath()
    g.ellipse(hx + 0.1, hy + hh * 1.05, hw * 1.1, hh * 0.5, 0, 0, Math.PI * 2)
    g.fill()
  })
  shine(g, hx - hw * 0.5, hy - hh * 0.55, hw * 0.17, hh * 0.1, 0.4, -0.6)
  for (const s of [-1, 1]) oval(g, hx + s * (c.eyes[0] + 0.17), c.eyes[1] + 0.24, 0.11, 0.075, "rgba(240,100,90,0.38)", 0)
  g.save()
  if (hx !== 0) g.translate(hx, 0)
  c.front?.(g, c)
  g.restore()
  const ink = c.ink ?? INK
  eyes(g, c.eyes, mood, hx, name === "badger" || name === "raccoon" || name === "skunk" ? "#fffaf0" : name === "ladybird" ? INK : ink)
  if (c.mouth < 9) mouth(g, hx, c.mouth, mood, name === "badger" || name === "raccoon" || name === "frog" ? INK : ink)
  if (hat) {
    g.translate(hx, (c.crown ?? -0.5) + 0.06)
    drawHat(g, hat)
  }
  g.restore()
}

// ─── Hats ────────────────────────────────────────────────────────────────────

/** A hat whose brim is at 0,0. */
export function drawHat(g: G, hat: string): void {
  switch (hat) {
    case "top":
      box(g, -0.32, -0.72, 0.64, 0.7, 0.06, "#4a3f63")
      box(g, -0.32, -0.24, 0.64, 0.17, 0.02, "#e2585a", 0.04)
      box(g, -0.56, -0.1, 1.12, 0.17, 0.08, "#4a3f63")
      break
    case "straw":
      oval(g, 0, -0.02, 0.76, 0.19, "#f2d27a")
      shape(g, "#f7dd92", (p) => {
        p.moveTo(-0.38, -0.05)
        p.bezierCurveTo(-0.38, -0.6, 0.38, -0.6, 0.38, -0.05)
        p.closePath()
      })
      box(g, -0.39, -0.21, 0.78, 0.15, 0.03, "#4fae9f", 0.04)
      break
    case "party":
      poly(g, [[-0.4, 0.04], [0, -0.84], [0.4, 0.04]], "#ff7f9b")
      within(g, (p) => {
        p.moveTo(-0.4, 0.04)
        p.lineTo(0, -0.84)
        p.lineTo(0.4, 0.04)
      }, () => {
        for (const y of [-0.1, -0.38, -0.64]) seg(g, -0.5, y + 0.14, 0.5, y - 0.14, 0.09, "#fff3b8")
      })
      poly(g, [[-0.4, 0.04], [0, -0.84], [0.4, 0.04]], null)
      star(g, 0, -0.84, 0.19, "#ffd042", 0.045, 0.5, 6)
      break
    case "beanie":
      shape(g, "#5a86c9", (p) => {
        p.moveTo(-0.48, 0)
        p.bezierCurveTo(-0.5, -0.66, 0.5, -0.66, 0.48, 0)
        p.closePath()
      })
      box(g, -0.55, -0.16, 1.1, 0.25, 0.1, "#fff3dc")
      for (const x of [-0.34, -0.11, 0.11, 0.34]) seg(g, x, -0.1, x, 0.03, 0.045, "#c9b48e")
      oval(g, 0, -0.55, 0.17, 0.17, "#fff3dc")
      break
    case "crown":
      poly(g, [[-0.48, 0.06], [-0.54, -0.5], [-0.24, -0.24], [0, -0.62], [0.24, -0.24], [0.54, -0.5], [0.48, 0.06]], "#ffc93f")
      for (const [x, c] of [[-0.25, "#4fae9f"], [0, "#e2585a"], [0.25, "#4fae9f"]] as const) oval(g, x, -0.07, 0.075, 0.075, c, 0.035)
      break
    case "flower":
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        oval(g, Math.cos(a) * 0.24, -0.26 + Math.sin(a) * 0.24, 0.17, 0.17, "#ffffff", 0.045)
      }
      oval(g, 0, -0.26, 0.17, 0.17, "#ffc93f", 0.045)
      leaf(g, 0.22, -0.02, 0.36, 0.13, -0.1, "#5fa845", 0.045)
      leaf(g, -0.22, -0.02, 0.36, 0.13, Math.PI + 0.1, "#5fa845", 0.045)
      break
    case "chef":
      for (const [x, y, r] of [[-0.32, -0.46, 0.27], [0.32, -0.46, 0.27], [0, -0.58, 0.32]] as const) oval(g, x, y, r, r, "#ffffff")
      for (const [x, y, r] of [[-0.3, -0.42, 0.22], [0.3, -0.42, 0.22], [0, -0.52, 0.28]] as const) oval(g, x, y, r, r, "#ffffff", 0)
      box(g, -0.42, -0.34, 0.84, 0.4, 0.05, "#ffffff")
      for (const x of [-0.2, 0, 0.2]) seg(g, x, -0.26, x, -0.04, 0.035, "#c9bfae")
      break
    case "bow":
      for (const s of [-1, 1]) blob(g, [[0, -0.16], [s * 0.42, -0.52], [s * 0.72, -0.34], [s * 0.72, 0.02], [s * 0.42, 0.14]], "#e2585a")
      oval(g, 0, -0.17, 0.15, 0.17, "#ff8a86")
      break
    default:
      // Sailor.
      shape(g, "#ffffff", (p) => {
        p.moveTo(-0.62, -0.42)
        p.quadraticCurveTo(0, -0.62, 0.62, -0.42)
        p.lineTo(0.44, -0.12)
        p.lineTo(-0.44, -0.12)
        p.closePath()
      })
      box(g, -0.46, -0.18, 0.92, 0.23, 0.05, "#365a9c")
      star(g, 0, -0.32, 0.13, "#e2585a", 0)
      for (const y of [0.06, 0.2]) seg(g, 0.42, y - 0.06, 0.62, y + 0.1, 0.07, "#365a9c")
  }
}

// ─── The mole's moods ────────────────────────────────────────────────────────

/** One mole, close up, with its own eyes and mouth. */
export function drawMoleMood(g: G, eye: string, lips: string): void {
  g.save()
  g.translate(0, 0.02)
  g.scale(1.22, 1.22)
  const fur = "#6b5b73"
  both(g, () => oval(g, 0.62, -0.42, 0.14, 0.14, dark(fur, 0.2)))
  oval(g, 0, 0, 0.76, 0.74, fur)
  oval(g, 0, 0.34, 0.5, 0.34, light(fur, 0.3), 0)
  for (const s of [-1, 1]) {
    const x = s * 0.31
    const y = -0.24
    const white = () => oval(g, x, y, 0.2, 0.22, "#fffaf0", 0.045)
    if (eye === "wide") {
      white()
      oval(g, x, y, 0.1, 0.12, INK, 0)
      shine(g, x - 0.04, y - 0.05, 0.035, 0.035, 1, 0)
    } else if (eye === "happy") stroke(g, (p) => p.arc(x, y + 0.1, 0.18, Math.PI + 0.15, -0.15), 0.09, "#fffaf0")
    else if (eye === "sleepy") {
      white()
      oval(g, x, y + 0.08, 0.09, 0.1, INK, 0)
      shape(g, dark(fur, 0.12), (p) => {
        p.ellipse(x, y, 0.22, 0.24, 0, Math.PI, 0)
        p.closePath()
      }, 0.045)
    } else if (eye === "wink") {
      if (s < 0) {
        white()
        oval(g, x, y, 0.1, 0.12, INK, 0)
        shine(g, x - 0.04, y - 0.05, 0.035, 0.035, 1, 0)
      } else {
        seg(g, x + 0.17, y - 0.12, x - 0.15, y, 0.085, "#fffaf0")
        seg(g, x + 0.17, y + 0.12, x - 0.15, y, 0.085, "#fffaf0")
      }
    } else {
      white()
      oval(g, x, y + 0.03, 0.09, 0.1, INK, 0)
      seg(g, x + s * 0.24, y - 0.34, x - s * 0.18, y - 0.14, 0.11, INK)
    }
  }
  oval(g, 0, 0.06, 0.2, 0.14, "#f4a9a8")
  shine(g, -0.06, 0.02, 0.05, 0.03, 0.8, 0)
  const y = 0.38
  if (lips === "smile") stroke(g, (p) => p.arc(0, y - 0.12, 0.24, 0.35, Math.PI - 0.35), 0.08)
  else if (lips === "open") oval(g, 0, y + 0.04, 0.16, 0.17, "#a63a4a")
  else if (lips === "flat") seg(g, -0.2, y + 0.02, 0.2, y + 0.02, 0.085)
  else if (lips === "tongue") {
    oval(g, 0.06, y + 0.13, 0.12, 0.16, "#ff7f8e")
    seg(g, 0.06, y + 0.06, 0.06, y + 0.16, 0.035, "#c94a5e")
    stroke(g, (p) => p.arc(0, y - 0.16, 0.24, 0.35, Math.PI - 0.35), 0.08)
  } else stroke(g, (p) => {
    p.moveTo(-0.26, y + 0.06)
    p.quadraticCurveTo(-0.17, y - 0.12, -0.08, y + 0.03)
    p.quadraticCurveTo(0, y + 0.18, 0.09, y + 0.03)
    p.quadraticCurveTo(0.18, y - 0.12, 0.26, y + 0.06)
  }, 0.08)
  g.restore()
}

/** Paws, for holding a thing up at the door. */
export function drawPaws(g: G, who: Folk): void {
  const c = LOOKS[who]
  const fur = who === "lamb" ? c.fur : (c.body ?? c.fur)
  both(g, () => {
    shape(g, fur, (p) => {
      p.moveTo(0.98, 1.2)
      p.quadraticCurveTo(0.98, 0.72, 0.72, 0.64)
      p.quadraticCurveTo(0.44, 0.66, 0.5, 0.88)
      p.quadraticCurveTo(0.6, 1, 0.58, 1.2)
    })
    for (const x of [0.58, 0.68]) seg(g, x, 0.72, x + 0.01, 0.82, 0.035, "rgba(40,20,30,0.6)")
  })
}
export const furOf = (who: Folk) => LOOKS[who].fur
