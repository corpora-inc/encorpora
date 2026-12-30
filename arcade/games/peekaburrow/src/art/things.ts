// The pantry and the attic: thirty-six things, each in the -1..1 box.

import { blob, box, dark, type G, heart, INK, leaf, LINE, light, oval, poly, seg, shape, shine, star, stroke, within } from "./pen.ts"

type Draw = (g: G) => void

const stem = (g: G, x: number, y: number, x2: number, y2: number) => seg(g, x, y, x2, y2, 0.09, "#6b4a2a")

const PANTRY: Record<string, Draw> = {
  carrot: (g) => {
    for (const a of [-1.95, -1.57, -1.2]) leaf(g, 0.05, -0.38, 0.56, 0.17, a, "#5fa845")
    blob(g, [[-0.42, -0.42], [0.05, -0.55], [0.5, -0.42], [0.42, 0.05], [0.1, 0.95], [-0.08, 0.95], [-0.36, 0.05]], "#f58a2e")
    seg(g, -0.3, -0.05, -0.05, -0.02, 0.045, "#c9611a")
    seg(g, 0.12, 0.22, 0.28, 0.2, 0.045, "#c9611a")
    seg(g, -0.18, 0.4, -0.02, 0.43, 0.045, "#c9611a")
    shine(g, -0.18, -0.2, 0.08, 0.2, 0.4, 0.1)
  },
  acorn: (g) => {
    blob(g, [[-0.55, -0.15], [0.55, -0.15], [0.55, 0.45], [0, 1.05], [-0.55, 0.45]], "#d99a4e")
    shine(g, -0.25, 0.25, 0.09, 0.24, 0.4, 0.15)
    shape(g, "#8a5a34", (p) => {
      p.moveTo(-0.68, -0.12)
      p.quadraticCurveTo(-0.6, -0.72, 0, -0.72)
      p.quadraticCurveTo(0.6, -0.72, 0.68, -0.12)
      p.quadraticCurveTo(0, 0.12, -0.68, -0.12)
    })
    for (const x of [-0.35, 0, 0.35]) seg(g, x - 0.1, -0.5, x + 0.08, -0.12, 0.035, "#5f3b1f")
    stem(g, 0, -0.72, 0.1, -0.95)
  },
  cheese: (g) => {
    poly(g, [[-0.85, 0.05], [0.6, -0.6], [0.85, 0.05]], "#ffe07a")
    box(g, -0.85, 0.05, 1.7, 0.6, 0.06, "#ffc93f")
    oval(g, -0.4, 0.36, 0.14, 0.13, "#e09e1d", 0.04)
    oval(g, 0.2, 0.25, 0.1, 0.09, "#e09e1d", 0.04)
    oval(g, 0.52, 0.45, 0.12, 0.11, "#e09e1d", 0.04)
    oval(g, 0.42, -0.2, 0.12, 0.07, "#efb93a", 0.04, -0.4)
  },
  pie: (g) => {
    for (const x of [-0.3, 0.02, 0.34]) stroke(g, (p) => {
      p.moveTo(x, -0.62)
      p.bezierCurveTo(x - 0.14, -0.75, x + 0.14, -0.85, x, -1)
    }, 0.05, "rgba(120,90,80,0.55)")
    poly(g, [[-0.7, 0.12], [0.7, 0.12], [0.52, 0.7], [-0.52, 0.7]], "#7f9fc4")
    shape(g, "#eeb765", (p) => {
      p.moveTo(-0.85, 0.12)
      p.quadraticCurveTo(-0.7, -0.52, 0, -0.52)
      p.quadraticCurveTo(0.7, -0.52, 0.85, 0.12)
      p.closePath()
    })
    for (let i = 0; i < 7; i++) oval(g, -0.75 + i * 0.25, 0.13, 0.14, 0.11, "#f6cf8a", 0.045)
    for (const x of [-0.28, 0, 0.28]) seg(g, x, -0.32, x * 1.25, -0.12, 0.06, "#a63a4a")
  },
  honey: (g) => {
    blob(g, [[-0.62, -0.42], [0.62, -0.42], [0.85, 0.2], [0.6, 0.92], [-0.6, 0.92], [-0.85, 0.2]], "#d8794a")
    shape(g, "#ffc23a", (p) => {
      p.moveTo(-0.6, -0.55)
      p.lineTo(0.6, -0.55)
      p.quadraticCurveTo(0.66, -0.1, 0.46, -0.08)
      p.quadraticCurveTo(0.34, -0.08, 0.32, -0.22)
      p.quadraticCurveTo(0.24, 0.32, 0.04, 0.3)
      p.quadraticCurveTo(-0.12, 0.28, -0.12, -0.12)
      p.quadraticCurveTo(-0.3, 0.12, -0.46, -0.06)
      p.quadraticCurveTo(-0.62, -0.2, -0.6, -0.55)
    })
    box(g, -0.68, -0.78, 1.36, 0.28, 0.12, "#f3dfb8")
    shine(g, -0.5, 0.3, 0.08, 0.2, 0.35, 0.1)
  },
  apple: (g) => {
    blob(g, [[-0.2, -0.45], [-0.75, -0.5], [-0.85, 0.2], [-0.45, 0.9], [0, 0.72], [0.45, 0.9], [0.85, 0.2], [0.75, -0.5], [0.2, -0.45]], "#e2483d")
    stem(g, 0, -0.35, 0.08, -0.78)
    leaf(g, 0.08, -0.62, 0.52, 0.2, -0.35, "#6bb34a")
    shine(g, -0.45, -0.05, 0.12, 0.24, 0.5, 0.3)
  },
  pear: (g) => {
    blob(g, [[-0.22, -0.62], [0.22, -0.62], [0.35, -0.1], [0.75, 0.35], [0.5, 0.95], [-0.5, 0.95], [-0.75, 0.35], [-0.35, -0.1]], "#c8d44a")
    stem(g, 0, -0.56, -0.08, -0.92)
    leaf(g, -0.05, -0.78, 0.46, 0.17, 0.05, "#5fa845")
    for (const [x, y] of [[0.2, 0.3], [0.35, 0.55], [0.05, 0.6]] as const) oval(g, x, y, 0.035, 0.035, "#8e9a24", 0)
    shine(g, -0.32, 0.35, 0.1, 0.22, 0.5, 0.2)
  },
  cherries: (g) => {
    for (const x of [-0.42, 0.42]) stroke(g, (p) => {
      p.moveTo(x, 0.3)
      p.quadraticCurveTo(x * 0.7, -0.4, 0.05, -0.82)
    }, 0.075, "#6d8a34")
    leaf(g, 0.05, -0.8, 0.62, 0.22, 0.25, "#5fa845")
    oval(g, -0.44, 0.45, 0.4, 0.4, "#c9253f")
    oval(g, 0.44, 0.5, 0.4, 0.4, "#dd3450")
    shine(g, -0.57, 0.3, 0.09, 0.13, 0.65)
    shine(g, 0.31, 0.35, 0.09, 0.13, 0.65)
  },
  corn: (g) => {
    blob(g, [[-0.1, -1], [0.1, -1], [0.42, -0.4], [0.36, 0.5], [0, 0.85], [-0.36, 0.5], [-0.42, -0.4]], "#ffd042")
    for (let y = -0.62; y < 0.4; y += 0.2) for (const x of [-0.2, 0, 0.2]) oval(g, x, y, 0.085, 0.08, "#ffe48a", 0.025, 0, "#c98f1a")
    leaf(g, -0.02, 0.95, 1.05, 0.34, -2.2, "#6bb34a")
    leaf(g, 0.02, 0.95, 1.05, 0.34, -0.94, "#7cc257")
  },
  peas: (g) => {
    g.save()
    g.rotate(-0.45)
    shape(g, "#5aa83e", (p) => {
      p.moveTo(-1, 0)
      p.quadraticCurveTo(0, -0.72, 1, 0)
      p.quadraticCurveTo(0, 0.85, -1, 0)
    })
    shape(g, "#3e7f2d", (p) => {
      p.moveTo(-0.8, 0)
      p.quadraticCurveTo(0, -0.42, 0.8, 0)
      p.quadraticCurveTo(0, 0.45, -0.8, 0)
    }, 0.03)
    for (const [x, r] of [[-0.46, 0.16], [-0.16, 0.2], [0.17, 0.2], [0.47, 0.16]] as const) {
      oval(g, x, 0, r, r, "#a5dc62", 0.045)
      shine(g, x - 0.05, -0.06, 0.05, 0.04, 0.7)
    }
    g.restore()
    stem(g, 0.88, -0.42, 0.98, -0.62)
  },
  bread: (g) => {
    shape(g, "#d18a43", (p) => {
      p.moveTo(-0.9, 0.55)
      p.quadraticCurveTo(-1.05, -0.35, -0.4, -0.38)
      p.lineTo(0.4, -0.38)
      p.quadraticCurveTo(1.05, -0.35, 0.9, 0.55)
      p.quadraticCurveTo(0, 0.72, -0.9, 0.55)
    })
    for (const x of [-0.45, 0, 0.45]) stroke(g, (p) => {
      p.moveTo(x - 0.12, -0.26)
      p.quadraticCurveTo(x + 0.14, -0.08, x + 0.04, 0.18)
    }, 0.12, "#f8dca6")
    shine(g, -0.66, 0.05, 0.08, 0.2, 0.3, 0.2)
  },
  radish: (g) => {
    for (const a of [-2.05, -1.57, -1.1]) leaf(g, 0, -0.3, 0.68, 0.2, a, "#6bb34a")
    blob(g, [[-0.35, -0.38], [0.35, -0.38], [0.66, 0.1], [0.3, 0.55], [0.02, 1.05], [-0.02, 1.05], [-0.3, 0.55], [-0.66, 0.1]], "#e0467e")
    within(g, (p) => p.rect(-1, 0.44, 2, 1), () => blob(g, [[-0.35, -0.38], [0.35, -0.38], [0.66, 0.1], [0.3, 0.55], [0.02, 1.05], [-0.02, 1.05], [-0.3, 0.55], [-0.66, 0.1]], "#fff0f0"))
    shine(g, -0.28, -0.02, 0.1, 0.16, 0.5)
  },
  strawberry: (g) => {
    blob(g, [[-0.4, -0.5], [0.4, -0.5], [0.8, -0.15], [0.4, 0.65], [0, 1], [-0.4, 0.65], [-0.8, -0.15]], "#ee3f4e")
    for (const [x, y] of [[-0.35, -0.05], [0, -0.12], [0.35, -0.05], [-0.18, 0.25], [0.18, 0.25], [0, 0.56]] as const) oval(g, x, y, 0.04, 0.06, "#ffe08a", 0)
    star(g, 0, -0.52, 0.5, "#5fa845", 0.05, 0.42, 6)
    stem(g, 0, -0.55, 0.05, -0.9)
  },
  pumpkin: (g) => {
    oval(g, -0.48, 0.18, 0.42, 0.55, "#ee8428")
    oval(g, 0.48, 0.18, 0.42, 0.55, "#ee8428")
    oval(g, 0, 0.2, 0.42, 0.62, "#ff9c3a")
    shine(g, -0.12, -0.08, 0.08, 0.2, 0.45, 0.1)
    shape(g, "#6d8a34", (p) => {
      p.moveTo(-0.13, -0.36)
      p.quadraticCurveTo(-0.08, -0.7, 0.18, -0.85)
      p.lineTo(0.32, -0.7)
      p.quadraticCurveTo(0.12, -0.58, 0.14, -0.36)
      p.closePath()
    })
    stroke(g, (p) => {
      p.moveTo(-0.1, -0.5)
      p.bezierCurveTo(-0.5, -0.9, -0.7, -0.4, -0.52, -0.52)
    }, 0.05, "#4f7a2a")
  },
  egg: (g) => {
    shape(g, "#fff3dc", (p) => {
      p.moveTo(0, -0.85)
      p.bezierCurveTo(0.6, -0.85, 0.72, 0.1, 0.6, 0.4)
      p.lineTo(-0.6, 0.4)
      p.bezierCurveTo(-0.72, 0.1, -0.6, -0.85, 0, -0.85)
    })
    shine(g, -0.25, -0.4, 0.1, 0.18, 0.9, 0.4)
    shape(g, "#4d8fbd", (p) => {
      p.moveTo(-0.66, 0.15)
      p.lineTo(0.66, 0.15)
      p.quadraticCurveTo(0.6, 0.72, 0.2, 0.74)
      p.lineTo(0.38, 0.95)
      p.lineTo(-0.38, 0.95)
      p.lineTo(-0.2, 0.74)
      p.quadraticCurveTo(-0.6, 0.72, -0.66, 0.15)
    })
    for (const x of [-0.36, 0, 0.36]) oval(g, x, 0.4, 0.07, 0.07, "#ffe9b0", 0)
  },
  cupcake: (g) => {
    poly(g, [[-0.6, 0.15], [0.6, 0.15], [0.42, 0.92], [-0.42, 0.92]], "#8d6bb8")
    for (const x of [-0.3, 0, 0.3]) seg(g, x, 0.2, x * 0.72, 0.88, 0.04, "#5f4488")
    blob(g, [[-0.8, 0.22], [-0.7, -0.22], [-0.42, -0.28], [-0.32, -0.68], [0.05, -0.92], [0.35, -0.6], [0.45, -0.28], [0.72, -0.2], [0.8, 0.22], [0, 0.34]], "#ffb7c9")
    stroke(g, (p) => {
      p.moveTo(-0.52, -0.08)
      p.quadraticCurveTo(0, 0.12, 0.5, -0.14)
    }, 0.05, "#e67f9d")
    oval(g, 0.02, -0.78, 0.17, 0.17, "#e0304a")
    for (const [x, y, c] of [[-0.45, 0.08, "#59b7d9"], [0.3, 0.05, "#ffd042"], [-0.05, -0.35, "#59b7d9"], [0.55, 0.05, "#7cc257"]] as const) oval(g, x, y, 0.05, 0.05, c, 0)
  },
  leek: (g) => {
    leaf(g, 0, -0.1, 0.98, 0.26, -2, "#3f8b45")
    leaf(g, 0, -0.1, 0.98, 0.26, -1.14, "#3f8b45")
    leaf(g, 0, 0.05, 1.05, 0.26, -1.57, "#64b05a")
    shape(g, "#fbfae6", (p) => {
      p.moveTo(-0.2, 0)
      p.lineTo(-0.22, 0.72)
      p.quadraticCurveTo(0, 0.95, 0.22, 0.72)
      p.lineTo(0.2, 0)
      p.quadraticCurveTo(0, -0.2, -0.2, 0)
    })
    for (const x of [-0.14, 0, 0.14]) seg(g, x, 0.85, x * 1.7, 1, 0.045, "#a98e5a")
    seg(g, -0.05, 0.15, -0.06, 0.62, 0.04, "#bcd58e")
  },
  walnut: (g) => {
    oval(g, 0, 0.08, 0.72, 0.8, "#c08a52")
    stroke(g, (p) => {
      p.moveTo(0, -0.7)
      p.bezierCurveTo(-0.1, -0.3, 0.1, 0.3, 0, 0.86)
    }, 0.06, "#6d4522")
    for (const s of [-1, 1]) {
      stroke(g, (p) => {
        p.moveTo(s * 0.2, -0.46)
        p.bezierCurveTo(s * 0.62, -0.36, s * 0.2, -0.02, s * 0.5, 0.1)
      }, 0.05, "#80552b")
      stroke(g, (p) => {
        p.moveTo(s * 0.18, 0.12)
        p.bezierCurveTo(s * 0.2, 0.4, s * 0.52, 0.35, s * 0.3, 0.6)
      }, 0.05, "#80552b")
    }
    shine(g, -0.4, -0.3, 0.09, 0.17, 0.4, 0.5)
  },
}

const ATTIC: Record<string, Draw> = {
  drum: (g) => {
    seg(g, -0.75, -0.95, -0.12, -0.42, 0.1, "#8a5a34")
    seg(g, 0.75, -0.95, 0.12, -0.42, 0.1, "#8a5a34")
    shape(g, "#d9434e", (p) => {
      p.moveTo(-0.75, -0.28)
      p.lineTo(-0.75, 0.55)
      p.quadraticCurveTo(0, 1.02, 0.75, 0.55)
      p.lineTo(0.75, -0.28)
    })
    stroke(g, (p) => {
      p.moveTo(-0.72, -0.1)
      p.lineTo(-0.4, 0.68)
      p.lineTo(0, 0.02)
      p.lineTo(0.4, 0.68)
      p.lineTo(0.72, -0.1)
    }, 0.055, "#ffe3a0")
    oval(g, 0, -0.28, 0.75, 0.27, "#fff3dc")
  },
  bell: (g) => {
    oval(g, 0, 0.68, 0.17, 0.17, "#b87716")
    shape(g, "#ffc93f", (p) => {
      p.moveTo(-0.78, 0.6)
      p.quadraticCurveTo(-0.45, 0.35, -0.46, -0.2)
      p.quadraticCurveTo(-0.42, -0.72, 0, -0.72)
      p.quadraticCurveTo(0.42, -0.72, 0.46, -0.2)
      p.quadraticCurveTo(0.45, 0.35, 0.78, 0.6)
      p.closePath()
    })
    seg(g, -0.52, 0.32, 0.52, 0.32, 0.05, "#c98f1a")
    oval(g, 0, -0.82, 0.13, 0.13, "#ffc93f")
    shine(g, -0.2, -0.2, 0.08, 0.26, 0.6, 0.1)
  },
  kite: (g) => {
    stroke(g, (p) => {
      p.moveTo(0, 0.4)
      p.bezierCurveTo(0.35, 0.6, -0.4, 0.75, 0.15, 1)
    }, 0.055, "#8a5a34")
    poly(g, [[0, -0.98], [0.62, -0.25], [0, 0.45], [-0.62, -0.25]], "#36a7b5")
    poly(g, [[0, -0.98], [0.62, -0.25], [0, -0.25]], "#ffd042", 0.04)
    poly(g, [[0, 0.45], [-0.62, -0.25], [0, -0.25]], "#f0705a", 0.04)
    for (const [x, y] of [[0.03, 0.62], [-0.08, 0.82]] as const) poly(g, [[x - 0.16, y - 0.09], [x + 0.16, y + 0.09], [x + 0.16, y - 0.09], [x - 0.16, y + 0.09]], "#f0705a", 0.035)
  },
  key: (g) => {
    g.save()
    g.rotate(0.6)
    box(g, -0.09, -0.15, 0.18, 1.1, 0.05, "#e8b23a")
    box(g, 0.05, 0.6, 0.3, 0.14, 0.03, "#e8b23a", 0.045)
    box(g, 0.05, 0.34, 0.22, 0.14, 0.03, "#e8b23a", 0.045)
    for (const [x, y] of [[-0.24, -0.45], [0.24, -0.45], [0, -0.75]] as const) oval(g, x, y, 0.25, 0.25, "#ffc93f")
    oval(g, 0, -0.52, 0.17, 0.17, "#a56a1a", 0.04)
    g.restore()
  },
  lamp: (g) => {
    stroke(g, (p) => p.arc(0, -0.62, 0.32, Math.PI, 0), 0.08, "#5c4a44")
    poly(g, [[-0.42, -0.42], [0.42, -0.42], [0.28, -0.68], [-0.28, -0.68]], "#4b7f77")
    box(g, -0.46, -0.42, 0.92, 1.02, 0.14, "#ffe89a")
    shape(g, "#ff9a3a", (p) => {
      p.moveTo(0, -0.22)
      p.quadraticCurveTo(0.34, 0.2, 0, 0.42)
      p.quadraticCurveTo(-0.34, 0.2, 0, -0.22)
    }, 0.045)
    oval(g, 0, 0.24, 0.08, 0.13, "#fff3b8", 0)
    seg(g, -0.46, -0.42, -0.46, 0.6, 0.09, "#3f6b65")
    seg(g, 0.46, -0.42, 0.46, 0.6, 0.09, "#3f6b65")
    box(g, -0.6, 0.58, 1.2, 0.26, 0.1, "#4b7f77")
  },
  umbrella: (g) => {
    stroke(g, (p) => {
      p.moveTo(0, -0.2)
      p.lineTo(0, 0.7)
      p.arc(-0.17, 0.7, 0.17, 0, Math.PI)
    }, 0.09, "#8a5a34")
    shape(g, "#8d5fb5", (p) => {
      p.moveTo(-0.92, 0.08)
      p.quadraticCurveTo(-0.75, -0.8, 0, -0.82)
      p.quadraticCurveTo(0.75, -0.8, 0.92, 0.08)
      p.quadraticCurveTo(0.62, -0.14, 0.32, 0.08)
      p.quadraticCurveTo(0, -0.14, -0.32, 0.08)
      p.quadraticCurveTo(-0.62, -0.14, -0.92, 0.08)
    })
    stroke(g, (p) => {
      p.moveTo(-0.32, 0.06)
      p.quadraticCurveTo(-0.3, -0.5, 0, -0.8)
      p.quadraticCurveTo(0.3, -0.5, 0.32, 0.06)
    }, 0.045, "#5c3a80")
    seg(g, 0, -0.82, 0, -0.98, 0.08)
    shine(g, -0.55, -0.32, 0.07, 0.18, 0.4, 0.6)
  },
  boat: (g) => {
    seg(g, 0, -0.95, 0, 0.3, 0.075, "#8a5a34")
    poly(g, [[0.07, -0.9], [0.72, 0.16], [0.07, 0.16]], "#fff3dc")
    poly(g, [[-0.07, -0.65], [-0.56, 0.16], [-0.07, 0.16]], "#f0705a")
    shape(g, "#3b7fb0", (p) => {
      p.moveTo(-0.9, 0.3)
      p.lineTo(0.9, 0.3)
      p.quadraticCurveTo(0.7, 0.85, 0.35, 0.85)
      p.lineTo(-0.35, 0.85)
      p.quadraticCurveTo(-0.7, 0.85, -0.9, 0.3)
    })
    seg(g, -0.72, 0.5, 0.72, 0.5, 0.06, "#ffe3a0")
  },
  ball: (g) => {
    oval(g, 0, 0.05, 0.8, 0.8, "#fff3dc")
    within(g, (p) => p.arc(0, 0.05, 0.78, 0, Math.PI * 2), () => {
      const colors = ["#f0554e", "#ffc93f", "#36a7b5"]
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 3
        shape(g, colors[i] as string, (p) => {
          p.moveTo(-0.1, -0.12)
          p.quadraticCurveTo(Math.cos(a - 0.1) * 0.6, Math.sin(a - 0.1) * 0.6, Math.cos(a) * 1.2, Math.sin(a) * 1.2)
          p.lineTo(Math.cos(a + 0.95) * 1.2, Math.sin(a + 0.95) * 1.2)
          p.quadraticCurveTo(Math.cos(a + 0.9) * 0.5, Math.sin(a + 0.9) * 0.5, -0.1, -0.12)
        }, 0.045)
      }
    })
    oval(g, 0, 0.05, 0.8, 0.8, null)
    shine(g, -0.4, -0.35, 0.12, 0.2, 0.6, 0.6)
  },
  book: (g) => {
    g.save()
    g.rotate(-0.12)
    box(g, -0.62, -0.78, 1.3, 1.6, 0.1, "#fff3dc")
    for (const y of [-0.62, -0.3, 0.02, 0.34, 0.6]) seg(g, 0.56, y, 0.66, y, 0.03, "#c9b48e")
    box(g, -0.7, -0.85, 1.22, 1.66, 0.1, "#2f8f83")
    seg(g, -0.48, -0.82, -0.48, 0.78, 0.05, "#1f625a")
    star(g, 0.04, -0.1, 0.34, "#ffd042", 0.045)
    g.restore()
  },
  candle: (g) => {
    shape(g, "#ffb03a", (p) => {
      p.moveTo(0, -1.02)
      p.quadraticCurveTo(0.3, -0.62, 0, -0.46)
      p.quadraticCurveTo(-0.3, -0.62, 0, -1.02)
    }, 0.045)
    oval(g, 0, -0.62, 0.065, 0.1, "#fff6cf", 0)
    seg(g, 0, -0.46, 0, -0.34, 0.05)
    box(g, -0.22, -0.34, 0.44, 0.95, 0.08, "#fff3dc")
    shape(g, "#fff9ec", (p) => {
      p.moveTo(-0.22, -0.3)
      p.lineTo(0.22, -0.3)
      p.lineTo(0.22, 0.02)
      p.quadraticCurveTo(0.12, 0.12, 0.08, -0.1)
      p.quadraticCurveTo(-0.08, 0.02, -0.22, -0.12)
    }, 0.04)
    stroke(g, (p) => p.arc(0.72, 0.6, 0.2, 0, Math.PI * 2), 0.1, "#b9862a")
    shape(g, "#e8b23a", (p) => {
      p.moveTo(-0.75, 0.52)
      p.lineTo(0.75, 0.52)
      p.quadraticCurveTo(0.62, 0.9, 0.3, 0.9)
      p.lineTo(-0.3, 0.9)
      p.quadraticCurveTo(-0.62, 0.9, -0.75, 0.52)
    })
  },
  top: (g) => {
    seg(g, 0, -0.95, 0, -0.4, 0.12, "#8a5a34")
    shape(g, "#f0705a", (p) => {
      p.moveTo(-0.8, -0.22)
      p.quadraticCurveTo(0, -0.72, 0.8, -0.22)
      p.quadraticCurveTo(0.7, 0.35, 0.1, 0.88)
      p.lineTo(-0.1, 0.88)
      p.quadraticCurveTo(-0.7, 0.35, -0.8, -0.22)
    })
    shape(g, "#ffd042", (p) => {
      p.moveTo(-0.8, -0.2)
      p.quadraticCurveTo(0, 0.18, 0.8, -0.2)
      p.lineTo(0.68, 0.1)
      p.quadraticCurveTo(0, 0.46, -0.68, 0.1)
      p.closePath()
    }, 0.045)
    shape(g, "#36a7b5", (p) => {
      p.moveTo(-0.47, 0.4)
      p.quadraticCurveTo(0, 0.6, 0.47, 0.4)
      p.lineTo(0.26, 0.68)
      p.quadraticCurveTo(0, 0.78, -0.26, 0.68)
      p.closePath()
    }, 0.045)
    seg(g, 0, 0.88, 0, 1, 0.08)
  },
  horn: (g) => {
    stroke(g, (p) => {
      p.moveTo(-0.82, -0.3)
      p.lineTo(0.1, -0.3)
      p.arc(0.02, 0.05, 0.35, -Math.PI / 2, Math.PI * 1.05)
    }, 0.26, INK)
    stroke(g, (p) => {
      p.moveTo(-0.82, -0.3)
      p.lineTo(0.1, -0.3)
      p.arc(0.02, 0.05, 0.35, -Math.PI / 2, Math.PI * 1.05)
    }, 0.15, "#ffc93f")
    shape(g, "#ffc93f", (p) => {
      p.moveTo(-0.3, 0.02)
      p.quadraticCurveTo(0.3, 0, 0.62, -0.62)
      p.lineTo(0.95, 0.62)
      p.quadraticCurveTo(0.3, 0.26, -0.3, 0.2)
    })
    oval(g, 0.79, 0, 0.18, 0.64, "#c98f1a", LINE, -0.26)
    oval(g, -0.88, -0.3, 0.08, 0.16, "#ffe48a")
  },
  teapot: (g) => {
    stroke(g, (p) => p.arc(-0.62, 0.12, 0.32, Math.PI * 0.4, Math.PI * 1.6), 0.2, INK)
    stroke(g, (p) => p.arc(-0.62, 0.12, 0.32, Math.PI * 0.4, Math.PI * 1.6), 0.1, "#4d8fbd")
    shape(g, "#4d8fbd", (p) => {
      p.moveTo(0.4, 0.42)
      p.quadraticCurveTo(0.7, 0.3, 0.7, -0.22)
      p.lineTo(1, -0.36)
      p.quadraticCurveTo(0.98, 0.46, 0.4, 0.72)
    })
    oval(g, 0, 0.25, 0.66, 0.58, "#5aa3d4")
    shape(g, "#4d8fbd", (p) => {
      p.moveTo(-0.42, -0.2)
      p.quadraticCurveTo(0, -0.6, 0.42, -0.2)
      p.quadraticCurveTo(0, -0.08, -0.42, -0.2)
    })
    oval(g, 0, -0.52, 0.12, 0.12, "#ffd042")
    for (const [x, y] of [[-0.25, 0.3], [0.1, 0.42], [0.28, 0.12]] as const) star(g, x, y, 0.13, "#fff3dc", 0, 0.5, 5)
  },
  boot: (g) => {
    shape(g, "#d9434e", (p) => {
      p.moveTo(-0.5, -0.82)
      p.lineTo(0.2, -0.82)
      p.lineTo(0.2, 0.12)
      p.quadraticCurveTo(0.88, 0.16, 0.9, 0.72)
      p.lineTo(-0.5, 0.72)
      p.closePath()
    })
    box(g, -0.58, -0.92, 0.86, 0.26, 0.1, "#fff3dc")
    box(g, -0.55, 0.68, 1.5, 0.22, 0.08, "#5c3a34")
    shine(g, -0.3, -0.2, 0.07, 0.3, 0.45, 0)
  },
  mitten: (g) => {
    shape(g, "#36a7b5", (p) => {
      p.moveTo(-0.45, 0.5)
      p.lineTo(-0.52, -0.25)
      p.quadraticCurveTo(-0.5, -0.92, 0, -0.92)
      p.quadraticCurveTo(0.42, -0.92, 0.42, -0.25)
      p.quadraticCurveTo(0.62, -0.5, 0.8, -0.32)
      p.quadraticCurveTo(0.92, -0.12, 0.42, 0.34)
      p.lineTo(0.4, 0.5)
      p.closePath()
    })
    stroke(g, (p) => {
      p.moveTo(-0.42, -0.1)
      p.lineTo(-0.2, -0.32)
      p.lineTo(0, -0.1)
      p.lineTo(0.2, -0.32)
      p.lineTo(0.36, -0.14)
    }, 0.075, "#fff3dc")
    box(g, -0.56, 0.45, 1.06, 0.44, 0.12, "#fff3dc")
    for (const x of [-0.32, -0.03, 0.26]) seg(g, x, 0.52, x, 0.82, 0.045, "#cbb28a")
  },
  star: (g) => {
    star(g, 0, 0.05, 0.98, "#ffd042", LINE * 1.2, 0.52)
    for (const x of [-0.2, 0.2]) oval(g, x, 0.02, 0.06, 0.085, INK, 0)
    stroke(g, (p) => p.arc(0, 0.12, 0.15, 0.2, Math.PI - 0.2), 0.05)
    shine(g, -0.1, -0.45, 0.06, 0.16, 0.6, 0.3)
  },
  crown: (g) => {
    poly(g, [[-0.8, 0.6], [-0.9, -0.42], [-0.42, 0.02], [0, -0.72], [0.42, 0.02], [0.9, -0.42], [0.8, 0.6]], "#ffc93f")
    box(g, -0.82, 0.45, 1.64, 0.32, 0.08, "#e8a62a")
    for (const [x, y, c] of [[-0.9, -0.48, "#e0467e"], [0, -0.8, "#36a7b5"], [0.9, -0.48, "#e0467e"]] as const) oval(g, x, y, 0.12, 0.12, c, 0.045)
    for (const [x, c] of [[-0.45, "#36a7b5"], [0, "#e0467e"], [0.45, "#36a7b5"]] as const) oval(g, x, 0.61, 0.09, 0.09, c, 0.035)
  },
  balloon: (g) => {
    stroke(g, (p) => {
      p.moveTo(0, 0.42)
      p.bezierCurveTo(0.25, 0.6, -0.2, 0.8, 0.05, 1.02)
    }, 0.05, "#8a5a34")
    shape(g, "#ff7f9b", (p) => {
      p.moveTo(0, 0.42)
      p.bezierCurveTo(-0.95, 0, -0.75, -0.98, 0, -0.98)
      p.bezierCurveTo(0.75, -0.98, 0.95, 0, 0, 0.42)
    })
    poly(g, [[0, 0.36], [0.13, 0.55], [-0.13, 0.55]], "#e0567a", 0.045)
    shine(g, -0.28, -0.52, 0.11, 0.22, 0.65, 0.4)
  },
}

export function drawThing(g: G, name: string): void {
  const draw = PANTRY[name] ?? ATTIC[name]
  if (!draw) throw new Error(`no picture of ${name}`)
  draw(g)
}

// ─── Things of two features ──────────────────────────────────────────────────

/** Main, deep, and mark: five colors of different lightness too. */
export const TONES: readonly (readonly [string, string, string])[] = [
  ["#e2585a", "#b03345", "#ffe9b8"],
  ["#f6b83c", "#cc8420", "#fff6dc"],
  ["#4fae9f", "#2c7c77", "#fff0c4"],
  ["#5a86c9", "#365a9c", "#ffe9a8"],
  ["#a873c0", "#774a94", "#ffe4ee"],
]
type Tone = readonly [string, string, string]

/** A mark repeated over a patch, drawn inside a clip. */
function pattern(g: G, mark: string, tone: Tone, x: number, y: number, r: number): void {
  const c = tone[2]
  if (mark === "stripes" || mark === "bands") for (let i = -3; i <= 3; i++) seg(g, x - r * 1.4, y + i * r * 0.5, x + r * 1.4, y + i * r * 0.5, r * 0.22, c)
  else if (mark === "dots" || mark === "spots") {
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) oval(g, x + (i + (j % 2) * 0.5) * r * 0.62, y + j * r * 0.55, r * 0.16, r * 0.16, c, 0)
  } else if (mark === "zigzag") {
    for (const k of [-0.55, 0.15, 0.85]) stroke(g, (p) => {
      for (let i = -4; i <= 4; i++) {
        const px = x + i * r * 0.34
        const py = y + k * r + (i % 2 === 0 ? -r * 0.18 : r * 0.18)
        if (i === -4) p.moveTo(px, py)
        else p.lineTo(px, py)
      }
    }, r * 0.17, c)
  } else if (mark === "checks") {
    g.fillStyle = c
    const s = r * 0.42
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if ((i + j) % 2 === 0) g.fillRect(x + i * s, y + j * s, s, s)
  } else if (mark === "star") star(g, x, y, r * 0.72, c, 0)
  else if (mark === "heart" || mark === "hearts") heart(g, x, y, r * 0.55, c)
}

export function drawSnail(g: G, shell: string, mark: string, tone: Tone): void {
  // The snail itself, looking right.
  shape(g, "#f2cf98", (p) => {
    p.moveTo(-0.95, 0.85)
    p.quadraticCurveTo(-0.6, 0.5, 0.2, 0.55)
    p.quadraticCurveTo(0.45, 0.5, 0.42, 0)
    p.quadraticCurveTo(0.46, -0.32, 0.7, -0.3)
    p.quadraticCurveTo(0.98, -0.26, 0.94, 0.1)
    p.quadraticCurveTo(0.9, 0.82, 0.5, 0.88)
    p.closePath()
  })
  for (const [x, y] of [[0.6, -0.68], [0.9, -0.62]] as const) {
    seg(g, x + (0.74 - x) * 0.6, -0.26, x, y, 0.07, INK)
    oval(g, x, y, 0.1, 0.1, "#fffaf0", 0.045)
    oval(g, x + 0.03, y, 0.045, 0.05, INK, 0)
  }
  stroke(g, (p) => p.arc(0.76, 0, 0.12, 0.3, 1.9), 0.05)
  oval(g, 0.62, 0.12, 0.07, 0.05, "rgba(240,110,100,0.5)", 0)
  const outline = (p: G) => {
    if (shell === "round") p.ellipse(-0.24, 0.02, 0.64, 0.62, 0, 0, Math.PI * 2)
    else if (shell === "tall") {
      p.moveTo(-0.82, 0.55)
      p.quadraticCurveTo(-0.95, 0.1, -0.62, -0.2)
      p.quadraticCurveTo(-0.62, -0.6, -0.36, -0.7)
      p.quadraticCurveTo(-0.28, -1.05, -0.12, -0.7)
      p.quadraticCurveTo(0.14, -0.55, 0.12, -0.2)
      p.quadraticCurveTo(0.45, 0.1, 0.3, 0.55)
      p.quadraticCurveTo(-0.25, 0.78, -0.82, 0.55)
    } else {
      p.moveTo(-0.98, 0.5)
      p.quadraticCurveTo(-0.95, -0.22, -0.25, -0.24)
      p.quadraticCurveTo(0.45, -0.22, 0.46, 0.5)
      p.quadraticCurveTo(-0.25, 0.75, -0.98, 0.5)
    }
  }
  const cy = shell === "flat" ? 0.2 : shell === "tall" ? 0.08 : 0.02
  const r = shell === "flat" ? 0.42 : 0.56
  shape(g, tone[0], outline)
  within(g, outline, () => {
    if (mark === "spiral") {
      stroke(g, (p) => {
        for (let i = 0; i <= 60; i++) {
          const a = i * 0.24
          const k = (i / 60) * r * 1.05
          const px = -0.24 + Math.cos(a) * k
          const py = cy + Math.sin(a) * k * (shell === "flat" ? 0.8 : 1)
          if (i === 0) p.moveTo(px, py)
          else p.lineTo(px, py)
        }
      }, 0.1, tone[2])
    } else pattern(g, mark, tone, -0.24, cy, r)
    g.fillStyle = "rgba(60,20,50,0.14)"
    g.beginPath()
    g.ellipse(-0.1, cy + 0.55, 0.9, 0.35, 0, 0, Math.PI * 2)
    g.fill()
  })
  shape(g, null, outline)
  shine(g, -0.55, cy - 0.3, 0.07, 0.14, 0.5, 0.7)
}

export function drawMoth(g: G, wing: string, mark: string, tone: Tone): void {
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    const low = (p: G) => {
      if (wing === "tailed") {
        p.moveTo(0.08, 0.1)
        p.quadraticCurveTo(0.8, 0.1, 0.62, 0.55)
        p.quadraticCurveTo(0.72, 0.85, 0.5, 1)
        p.quadraticCurveTo(0.38, 0.85, 0.38, 0.62)
        p.quadraticCurveTo(0.14, 0.55, 0.08, 0.1)
      } else if (wing === "pointed") {
        p.moveTo(0.08, 0.05)
        p.lineTo(0.78, 0.3)
        p.lineTo(0.42, 0.82)
        p.closePath()
      } else p.ellipse(0.4, 0.42, 0.36, 0.38, 0.5, 0, Math.PI * 2)
    }
    const high = (p: G) => {
      if (wing === "pointed") {
        p.moveTo(0.06, 0.12)
        p.lineTo(0.35, -0.55)
        p.lineTo(1, -0.85)
        p.lineTo(0.92, 0.12)
        p.closePath()
      } else if (wing === "scalloped") {
        p.moveTo(0.06, 0.12)
        p.quadraticCurveTo(0.1, -0.7, 0.45, -0.75)
        for (const [x, y] of [[0.78, -0.72], [0.98, -0.42], [0.98, -0.08], [0.78, 0.2]] as const) p.arc(x - 0.08, y + 0.08, 0.2, -2.2, 0.9)
        p.quadraticCurveTo(0.4, 0.35, 0.06, 0.12)
      } else {
        p.moveTo(0.06, 0.12)
        p.bezierCurveTo(0.15, -0.95, 1, -0.95, 0.98, -0.3)
        p.bezierCurveTo(0.96, 0.25, 0.4, 0.3, 0.06, 0.12)
      }
    }
    shape(g, tone[1], low)
    shape(g, tone[0], high)
    within(g, high, () => {
      if (mark === "eyes") {
        oval(g, 0.58, -0.28, 0.25, 0.25, tone[2], 0)
        oval(g, 0.58, -0.28, 0.13, 0.13, INK, 0)
      } else if (mark === "hearts") heart(g, 0.58, -0.28, 0.27, tone[2])
      else if (mark === "bands") for (const k of [0.42, 0.68, 0.94]) stroke(g, (p) => p.arc(0.05, 0.05, k, -1.6, 0.5), 0.1, tone[2])
      else if (mark !== "plain") pattern(g, mark, tone, 0.55, -0.28, 0.5)
    })
    shape(g, null, high)
    stroke(g, (p) => {
      p.moveTo(0.05, -0.42)
      p.quadraticCurveTo(0.1, -0.8, 0.34, -0.92)
    }, 0.05)
    g.restore()
  }
  blob(g, [[-0.13, -0.38], [0.13, -0.38], [0.17, 0.1], [0.08, 0.66], [-0.08, 0.66], [-0.17, 0.1]], "#fff1d6")
  for (const y of [0.12, 0.28, 0.44]) seg(g, -0.1, y, 0.1, y, 0.04, "#cfa878")
  oval(g, 0, -0.42, 0.2, 0.18, "#fff1d6")
  for (const x of [-0.08, 0.08]) oval(g, x, -0.42, 0.045, 0.055, INK, 0)
}

export function drawSock(g: G, cuff: string, mark: string, tone: Tone): void {
  const leg = (p: G) => {
    p.moveTo(-0.52, -0.6)
    p.lineTo(0.16, -0.6)
    p.lineTo(0.16, 0.05)
    p.quadraticCurveTo(0.2, 0.2, 0.55, 0.22)
    p.quadraticCurveTo(0.98, 0.28, 0.95, 0.62)
    p.quadraticCurveTo(0.9, 0.95, 0.4, 0.94)
    p.lineTo(-0.18, 0.94)
    p.quadraticCurveTo(-0.6, 0.9, -0.55, 0.4)
    p.closePath()
  }
  shape(g, tone[0], leg)
  within(g, leg, () => {
    if (mark === "star") star(g, -0.18, -0.02, 0.32, tone[2], 0)
    else if (mark !== "plain") pattern(g, mark, tone, 0, 0.1, 0.62)
    oval(g, 0.86, 0.6, 0.34, 0.42, tone[1], 0)
    oval(g, -0.42, 0.8, 0.3, 0.3, tone[1], 0)
  })
  shape(g, null, leg)
  if (cuff === "ribbed") {
    box(g, -0.6, -0.92, 0.84, 0.36, 0.08, tone[1])
    for (const x of [-0.42, -0.24, -0.06, 0.1]) seg(g, x, -0.86, x, -0.62, 0.05, tone[2])
  } else if (cuff === "frilly") {
    for (let i = 0; i < 4; i++) oval(g, -0.54 + i * 0.24, -0.62, 0.17, 0.2, "#fff6e6", 0.045)
    box(g, -0.56, -0.9, 0.76, 0.24, 0.06, "#fff6e6")
  } else {
    shape(g, light(tone[0], 0.45), (p) => {
      p.moveTo(-0.62, -0.92)
      p.lineTo(0.26, -0.92)
      p.lineTo(0.32, -0.32)
      p.lineTo(-0.68, -0.32)
      p.closePath()
    })
    seg(g, -0.6, -0.46, 0.26, -0.46, 0.045, tone[1])
  }
}

export function drawCap(g: G, cap: string, mark: string, tone: Tone): void {
  shape(g, "#fff1d6", (p) => {
    p.moveTo(-0.22, 0)
    p.quadraticCurveTo(-0.16, 0.5, -0.34, 0.86)
    p.quadraticCurveTo(0, 1.04, 0.34, 0.86)
    p.quadraticCurveTo(0.16, 0.5, 0.22, 0)
  })
  const top = (p: G) => {
    if (cap === "dome") {
      p.moveTo(-0.85, 0.18)
      p.bezierCurveTo(-0.85, -1.1, 0.85, -1.1, 0.85, 0.18)
      p.quadraticCurveTo(0, 0.42, -0.85, 0.18)
    } else if (cap === "cone") {
      p.moveTo(-0.72, 0.24)
      p.quadraticCurveTo(-0.25, -0.3, 0, -1.02)
      p.quadraticCurveTo(0.25, -0.3, 0.72, 0.24)
      p.quadraticCurveTo(0, 0.44, -0.72, 0.24)
    } else if (cap === "flat") {
      p.moveTo(-0.98, -0.08)
      p.quadraticCurveTo(-0.85, -0.5, 0, -0.5)
      p.quadraticCurveTo(0.85, -0.5, 0.98, -0.08)
      p.quadraticCurveTo(0, 0.34, -0.98, -0.08)
    } else if (cap === "bell") {
      p.moveTo(-0.78, 0.4)
      p.quadraticCurveTo(-0.5, 0.15, -0.5, -0.3)
      p.bezierCurveTo(-0.45, -1.1, 0.45, -1.1, 0.5, -0.3)
      p.quadraticCurveTo(0.5, 0.15, 0.78, 0.4)
      p.quadraticCurveTo(0, 0.55, -0.78, 0.4)
    } else {
      p.moveTo(-0.85, 0)
      p.bezierCurveTo(-0.8, -1, 0.8, -1, 0.85, 0)
      for (const x of [0.64, 0.21, -0.21, -0.64]) p.arc(x, 0.1, 0.215, 0, Math.PI)
      p.closePath()
    }
  }
  shape(g, tone[0], top)
  within(g, top, () => {
    if (mark === "spots") for (const [x, y, r] of [[-0.42, -0.25, 0.15], [0.02, -0.4, 0.17], [0.42, -0.18, 0.14], [-0.12, -0.02, 0.12], [0.12, -0.75, 0.09], [0.66, 0.05, 0.1], [-0.7, 0.05, 0.1]] as const) oval(g, x, y, r, r * 0.85, tone[2], 0)
    else if (mark === "rings") for (const y of [-0.55, -0.2, 0.15]) stroke(g, (p) => p.ellipse(0, y - 0.18, 0.95, 0.3, 0, 0, Math.PI), 0.12, tone[2])
    else if (mark === "stripes") for (const x of [-0.62, -0.31, 0, 0.31, 0.62]) stroke(g, (p) => {
      p.moveTo(x * 0.15, -1.05)
      p.quadraticCurveTo(x * 1.1, -0.5, x * 1.25, 0.6)
    }, 0.11, tone[2])
  })
  shape(g, null, top)
  shine(g, -0.38, cap === "flat" ? -0.3 : -0.48, 0.07, 0.13, 0.45, 0.8)
  for (const x of [-0.09, 0.09]) oval(g, x, 0.6, 0.04, 0.055, INK, 0)
  stroke(g, (p) => p.arc(0, 0.67, 0.06, 0.3, Math.PI - 0.3), 0.04)
}

export function drawCup(g: G, cup: string, mark: string, tone: Tone): void {
  for (const x of [-0.24, 0.1]) stroke(g, (p) => {
    p.moveTo(x, -0.62)
    p.bezierCurveTo(x - 0.16, -0.75, x + 0.16, -0.86, x, -1)
  }, 0.06, "rgba(120,90,80,0.5)")
  oval(g, -0.02, 0.84, 0.85, 0.16, light(tone[0], 0.5))
  const handle = (line: number, ink: string) => stroke(g, (p) => p.ellipse(cup === "bowl" ? 0.76 : 0.56, 0.05, 0.27, cup === "tall" ? 0.4 : 0.28, 0, -1.7, 1.7), line, ink)
  handle(0.21, INK)
  handle(0.1, tone[0])
  const top = cup === "tall" ? -0.55 : cup === "bowl" ? -0.2 : -0.4
  const w = cup === "bowl" ? 0.82 : cup === "tall" ? 0.5 : 0.62
  const body = (p: G) => {
    p.moveTo(-w, top)
    if (cup === "round") p.bezierCurveTo(-0.72, 0.65, -0.4, 0.78, 0, 0.78)
    else if (cup === "tall") p.quadraticCurveTo(-0.5, 0.78, -0.3, 0.78)
    else if (cup === "bowl") p.bezierCurveTo(-0.8, 0.5, -0.45, 0.78, 0, 0.78)
    else p.bezierCurveTo(-0.2, 0.2, -0.62, 0.4, -0.36, 0.78)
    if (cup === "tall") p.lineTo(0.3, 0.78)
    else if (cup === "fluted") p.lineTo(0.36, 0.78)
    if (cup === "round") p.bezierCurveTo(0.4, 0.78, 0.72, 0.65, w, top)
    else if (cup === "tall") p.quadraticCurveTo(0.5, 0.78, w, top)
    else if (cup === "bowl") p.bezierCurveTo(0.45, 0.78, 0.8, 0.5, w, top)
    else p.bezierCurveTo(0.62, 0.4, 0.2, 0.2, w, top)
    p.closePath()
  }
  shape(g, tone[0], body)
  within(g, body, () => {
    if (mark === "leaf") {
      leaf(g, -0.02, 0.5, 0.62, 0.24, -1.1, tone[2], 0)
      leaf(g, -0.02, 0.5, 0.56, 0.22, -2.2, tone[2], 0)
    } else if (mark === "heart") heart(g, 0, 0.18, 0.28, tone[2])
    else if (mark !== "plain") pattern(g, mark, tone, 0, 0.18, 0.5)
  })
  shape(g, null, body)
  oval(g, 0, top, w, cup === "bowl" ? 0.17 : 0.14, "#fff6e6")
  oval(g, 0, top + 0.02, w * 0.8, 0.08, "#a8623a", 0)
}
/** A kite, by its outline first: five shapes, five marks. */
export function drawKite(g: G, kite: string, mark: string, tone: Tone): void {
  const [main, deepTone] = tone
  const outline: Record<string, (p: G) => void> = {
    diamond: (p) => {
      p.moveTo(0, -0.94)
      p.lineTo(0.6, -0.24)
      p.lineTo(0, 0.56)
      p.lineTo(-0.6, -0.24)
      p.closePath()
    },
    fish: (p) => {
      p.moveTo(0, -0.92)
      p.bezierCurveTo(0.66, -0.7, 0.58, 0, 0.16, 0.24)
      p.lineTo(0.5, 0.6)
      p.lineTo(0, 0.44)
      p.lineTo(-0.5, 0.6)
      p.lineTo(-0.16, 0.24)
      p.bezierCurveTo(-0.58, 0, -0.66, -0.7, 0, -0.92)
      p.closePath()
    },
    bird: (p) => {
      p.moveTo(0, -0.7)
      p.quadraticCurveTo(0.5, -0.9, 0.96, -0.3)
      p.quadraticCurveTo(0.56, -0.36, 0.28, 0)
      p.lineTo(0.22, 0.52)
      p.lineTo(0, 0.34)
      p.lineTo(-0.22, 0.52)
      p.lineTo(-0.28, 0)
      p.quadraticCurveTo(-0.56, -0.36, -0.96, -0.3)
      p.quadraticCurveTo(-0.5, -0.9, 0, -0.7)
      p.closePath()
    },
    box: (p) => {
      p.moveTo(-0.52, -0.84)
      p.lineTo(0.52, -0.84)
      p.lineTo(0.52, 0.5)
      p.lineTo(-0.52, 0.5)
      p.closePath()
    },
    round: (p) => p.ellipse(0, -0.2, 0.64, 0.64, 0, 0, Math.PI * 2),
  }
  const path = outline[kite] as (p: G) => void
  // The tail, with its bows.
  stroke(g, (p) => {
    p.moveTo(0, 0.44)
    p.bezierCurveTo(0.3, 0.66, -0.3, 0.76, 0.1, 0.98)
  }, 0.045)
  for (const [x, y] of [[0.08, 0.64], [-0.04, 0.84]] as const) for (const s of [-1, 1]) poly(g, [[x, y], [x + s * 0.17, y - 0.08], [x + s * 0.17, y + 0.08]], tone[2], 0.03)
  shape(g, main, path)
  within(g, path, () => {
    g.fillStyle = deepTone
    g.fillRect(0, -1, 1, 2)
    if (kite === "box") {
      g.fillStyle = main
      g.fillRect(-1, -1, 2, 0.6)
      g.fillStyle = deepTone
      g.fillRect(-1, -0.4, 2, 0.36)
      g.fillStyle = main
      g.fillRect(-1, -0.04, 2, 1)
    }
    pattern(g, mark, tone, 0, kite === "box" ? -0.17 : -0.26, 0.5)
  })
  shape(g, null, path)
}

export const deep = dark
