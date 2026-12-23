// The fruit. Every pair is one dark and round, one light and another shape,
// with its own mark on the skin, so they are told apart without color. One
// unit is a cell; a fruit is about 0.9 across, middle at (0, 0).

type Ctx = CanvasRenderingContext2D
const TAU = Math.PI * 2

/** What is drawn: yours, theirs, the dewdrop, a pine cone. */
export type Kind = "mine" | "theirs" | "wild" | "cone"

function shaded(g: Ctx, light: string, mid: string, dark: string, r = 0.46): CanvasGradient {
  const grad = g.createRadialGradient(-0.14, -0.18, 0.03, -0.04, -0.04, r * 1.32)
  grad.addColorStop(0, light)
  grad.addColorStop(0.42, mid)
  grad.addColorStop(1, dark)
  return grad
}

function round(g: Ctx, rx: number, ry: number, fill: string | CanvasGradient, x = 0, y = 0): void {
  g.fillStyle = fill
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, TAU)
  g.fill()
}

const shine = (g: Ctx, x = -0.17, y = -0.2, s = 1, alpha = 0.75) => {
  g.fillStyle = `rgba(255,255,255,${alpha})`
  g.beginPath()
  g.ellipse(x, y, 0.105 * s, 0.06 * s, -0.7, 0, TAU)
  g.fill()
  g.beginPath()
  g.arc(x - 0.07 * s, y + 0.13 * s, 0.024 * s, 0, TAU)
  g.fill()
}

function stroke(g: Ctx, color: string, width: number, draw: () => void): void {
  g.strokeStyle = color
  g.lineWidth = width
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  draw()
  g.stroke()
}

function leaf(g: Ctx, x: number, y: number, size: number, turn: number, color: string, vein: string): void {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  g.fillStyle = color
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(size * 0.5, -size * 0.5, size, 0)
  g.quadraticCurveTo(size * 0.5, size * 0.42, 0, 0)
  g.fill()
  stroke(g, vein, 0.016, () => {
    g.moveTo(size * 0.08, 0)
    g.lineTo(size * 0.8, 0)
  })
  g.restore()
}

const stem = (g: Ctx, y: number, l = 0.13, color = "#6b4526") =>
  stroke(g, color, 0.05, () => {
    g.moveTo(0, y)
    g.quadraticCurveTo(0.01, y - l * 0.6, 0.05, y - l)
  })

type Paint = (g: Ctx) => void
export type FruitSet = { readonly id: string; readonly mine: Paint; readonly theirs: Paint; /** The color of each side's petals and glow. */ readonly hue: readonly [string, string] }

/** The mark on yours: a small five-petalled blossom. */
const blossomMark = (g: Ctx, color: string, size = 0.13, x = 0.02, y = 0.06) => {
  g.fillStyle = color
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU - Math.PI / 2
    g.beginPath()
    g.ellipse(x + Math.cos(a) * size * 0.72, y + Math.sin(a) * size * 0.72, size * 0.5, size * 0.38, a, 0, TAU)
    g.fill()
  }
}
/** And on theirs: a ring. */
const ringMark = (g: Ctx, color: string, size = 0.13, x = 0.01, y = 0.08) =>
  stroke(g, color, 0.045, () => {
    g.arc(x, y, size, 0, TAU)
  })

const pearPath = (g: Ctx, waist = 0.24, top = -0.44) => {
  g.beginPath()
  g.moveTo(0, top)
  g.bezierCurveTo(waist * 1.1, top, waist * 0.95, -0.16, 0.36, 0.02)
  g.bezierCurveTo(0.52, 0.24, 0.32, 0.46, 0, 0.46)
  g.bezierCurveTo(-0.32, 0.46, -0.52, 0.24, -0.36, 0.02)
  g.bezierCurveTo(-waist * 0.95, -0.16, -waist * 1.1, top, 0, top)
  g.closePath()
}

export const FRUIT: readonly FruitSet[] = [
  {
    id: "plum",
    hue: ["#a46be0", "#ffc845"],
    mine: (g) => {
      round(g, 0.45, 0.44, shaded(g, "#a874e6", "#6c37ae", "#3a1868"), 0, 0.02)
      stroke(g, "rgba(40, 12, 80, 0.5)", 0.035, () => {
        g.moveTo(0.02, -0.38)
        g.bezierCurveTo(0.3, -0.2, 0.32, 0.2, 0.08, 0.43)
      })
      blossomMark(g, "rgba(226, 200, 255, 0.85)", 0.13, -0.06, 0.08)
      stem(g, -0.36)
      leaf(g, 0.02, -0.4, 0.27, -0.35, "#8cc152", "#5d8f2c")
      shine(g)
    },
    theirs: (g) => {
      // A mirabelle: taller than wide, with a point below and two leaves.
      g.fillStyle = shaded(g, "#fff3a8", "#ffc93c", "#d98a14")
      g.beginPath()
      g.moveTo(0, -0.38)
      g.bezierCurveTo(0.34, -0.42, 0.46, -0.08, 0.36, 0.16)
      g.bezierCurveTo(0.28, 0.36, 0.1, 0.42, 0, 0.49)
      g.bezierCurveTo(-0.1, 0.42, -0.28, 0.36, -0.36, 0.16)
      g.bezierCurveTo(-0.46, -0.08, -0.34, -0.42, 0, -0.38)
      g.fill()
      g.fillStyle = "rgba(210, 90, 30, 0.4)"
      for (const [x, y] of [[0.22, -0.18], [0.27, -0.04], [0.16, -0.27], [-0.25, 0.14], [-0.19, 0.24]] as const) {
        g.beginPath()
        g.arc(x, y, 0.02, 0, TAU)
        g.fill()
      }
      ringMark(g, "rgba(176, 92, 10, 0.75)", 0.12, 0, 0.05)
      stem(g, -0.35, 0.12)
      leaf(g, 0, -0.38, 0.22, -0.3, "#5f9c3a", "#3f7222")
      leaf(g, 0, -0.38, 0.22, Math.PI + 0.3, "#77b34a", "#3f7222")
      shine(g, -0.15, -0.18, 0.9)
    },
  },
  {
    id: "apple",
    hue: ["#ff7d86", "#cfe36a"],
    mine: (g) => {
      g.fillStyle = shaded(g, "#ff8f8a", "#cf2438", "#7a0d25")
      g.beginPath()
      g.moveTo(0, -0.3)
      g.bezierCurveTo(0.14, -0.46, 0.5, -0.38, 0.46, 0.02)
      g.bezierCurveTo(0.42, 0.36, 0.2, 0.5, 0, 0.42)
      g.bezierCurveTo(-0.2, 0.5, -0.42, 0.36, -0.46, 0.02)
      g.bezierCurveTo(-0.5, -0.38, -0.14, -0.46, 0, -0.3)
      g.fill()
      blossomMark(g, "rgba(255, 214, 205, 0.85)", 0.13, 0, 0.08)
      stem(g, -0.28, 0.18)
      leaf(g, 0.03, -0.36, 0.26, -0.25, "#7fbf4d", "#4f8a28")
      shine(g, -0.24, -0.14)
    },
    theirs: (g) => {
      pearPath(g)
      g.fillStyle = shaded(g, "#f7fbb0", "#cfdc4e", "#8a9c1e")
      g.fill()
      ringMark(g, "rgba(94, 112, 14, 0.7)", 0.12, 0, 0.18)
      stem(g, -0.42, 0.08)
      leaf(g, 0, -0.42, 0.24, Math.PI + 0.35, "#5f9c3a", "#3f7222")
      shine(g, -0.19, 0.04, 0.9)
    },
  },
  {
    id: "berry",
    hue: ["#8d7bf0", "#ffb25e"],
    mine: (g) => {
      const drupes = [[0, -0.27], [-0.2, -0.22], [0.2, -0.22], [-0.33, -0.04], [0.33, -0.04], [-0.11, -0.07], [0.12, -0.07], [-0.25, 0.14], [0.25, 0.14], [0, 0.12], [-0.13, 0.3], [0.13, 0.3]] as const
      round(g, 0.4, 0.4, "#1d1340", 0, 0.03)
      for (const [x, y] of drupes) {
        const d = g.createRadialGradient(x - 0.04, y - 0.05, 0.01, x, y, 0.15)
        d.addColorStop(0, "#8f7ae8")
        d.addColorStop(0.5, "#47329c")
        d.addColorStop(1, "#22155a")
        round(g, 0.14, 0.14, d, x, y)
        round(g, 0.03, 0.022, "rgba(255,255,255,0.8)", x - 0.045, y - 0.055)
      }
      blossomMark(g, "rgba(236, 226, 255, 0.95)", 0.17, 0, 0.06)
      for (const a of [-2.5, -1.95, -1.2, -0.65]) leaf(g, 0, -0.34, 0.2, a + 0.1, "#79b648", "#4b8427")
    },
    theirs: (g) => {
      // A cloudberry: few, fat, golden, sitting in a star of leaf.
      for (let k = 0; k < 5; k++) leaf(g, 0, 0.12, 0.44, (k / 5) * TAU + 0.3, "#6aa53d", "#437521")
      for (const [x, y] of [[0, -0.2], [-0.22, -0.06], [0.22, -0.06], [-0.13, 0.17], [0.13, 0.17], [0, 0]] as const) {
        const d = g.createRadialGradient(x - 0.06, y - 0.07, 0.01, x, y, 0.21)
        d.addColorStop(0, "#fff0c2")
        d.addColorStop(0.5, "#ffae45")
        d.addColorStop(1, "#d86c14")
        round(g, 0.19, 0.19, d, x, y)
        round(g, 0.045, 0.03, "rgba(255,255,255,0.85)", x - 0.07, y - 0.08)
      }
      ringMark(g, "rgba(140, 60, 6, 0.8)", 0.15, 0, 0.02)
    },
  },
  {
    id: "citrus",
    hue: ["#ff7a4c", "#fff07a"],
    mine: (g) => {
      round(g, 0.45, 0.45, shaded(g, "#ff9b5e", "#d8432a", "#8a1c1c"))
      round(g, 0.36, 0.36, "#ffe3cf")
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU
        g.fillStyle = k % 2 ? "#c22a35" : "#d63c3c"
        g.beginPath()
        g.moveTo(Math.cos(a) * 0.05, Math.sin(a) * 0.05)
        g.arc(0, 0, 0.32, a - 0.33, a + 0.33)
        g.closePath()
        g.fill()
      }
      round(g, 0.21, 0.21, "#9c1626")
      blossomMark(g, "#fff3e6", 0.145, 0, 0.005)
      shine(g, -0.2, -0.24, 0.8)
    },
    theirs: (g) => {
      g.save()
      g.rotate(-0.42)
      g.fillStyle = shaded(g, "#fffbd0", "#ffe23f", "#d3a40c")
      g.beginPath()
      g.moveTo(-0.5, 0)
      g.bezierCurveTo(-0.4, -0.1, -0.34, -0.33, 0, -0.33)
      g.bezierCurveTo(0.34, -0.33, 0.4, -0.1, 0.5, 0)
      g.bezierCurveTo(0.4, 0.1, 0.34, 0.33, 0, 0.33)
      g.bezierCurveTo(-0.34, 0.33, -0.4, 0.1, -0.5, 0)
      g.fill()
      ringMark(g, "rgba(168, 122, 0, 0.6)", 0.11, 0.02, 0.03)
      leaf(g, 0.42, 0, 0.18, -1.3, "#6aa53d", "#437521")
      shine(g, -0.14, -0.14, 0.9)
      g.restore()
    },
  },
  {
    id: "nut",
    hue: ["#c9763f", "#e8d49a"],
    mine: (g) => {
      g.fillStyle = shaded(g, "#c97a4a", "#7d3517", "#421505")
      g.beginPath()
      g.moveTo(0, -0.47)
      g.bezierCurveTo(0.12, -0.34, 0.47, -0.3, 0.45, 0.06)
      g.bezierCurveTo(0.44, 0.36, 0.2, 0.42, 0, 0.42)
      g.bezierCurveTo(-0.2, 0.42, -0.44, 0.36, -0.45, 0.06)
      g.bezierCurveTo(-0.47, -0.3, -0.12, -0.34, 0, -0.47)
      g.fill()
      g.fillStyle = "#e2b98a"
      g.beginPath()
      g.moveTo(-0.42, 0.18)
      g.quadraticCurveTo(0, 0.06, 0.42, 0.18)
      g.bezierCurveTo(0.36, 0.38, 0.18, 0.42, 0, 0.42)
      g.bezierCurveTo(-0.18, 0.42, -0.36, 0.38, -0.42, 0.18)
      g.fill()
      blossomMark(g, "rgba(255, 224, 190, 0.92)", 0.13, 0, -0.08)
      shine(g, -0.24, -0.14)
    },
    theirs: (g) => {
      g.fillStyle = shaded(g, "#fff6cf", "#e6cf8a", "#a98a3a")
      g.beginPath()
      g.moveTo(-0.32, -0.12)
      g.bezierCurveTo(-0.36, 0.22, -0.16, 0.38, 0, 0.49)
      g.bezierCurveTo(0.16, 0.38, 0.36, 0.22, 0.32, -0.12)
      g.closePath()
      g.fill()
      ringMark(g, "rgba(138, 104, 30, 0.6)", 0.1, 0, 0.13)
      g.fillStyle = "#8a9a4a"
      g.beginPath()
      g.moveTo(-0.4, -0.08)
      g.bezierCurveTo(-0.42, -0.36, -0.2, -0.42, 0, -0.42)
      g.bezierCurveTo(0.2, -0.42, 0.42, -0.36, 0.4, -0.08)
      g.quadraticCurveTo(0, 0.04, -0.4, -0.08)
      g.fill()
      g.fillStyle = "rgba(70, 84, 26, 0.55)"
      for (let r = 0; r < 3; r++) for (let k = -3; k <= 3; k++) {
        const x = (k + (r % 2) * 0.5) * 0.11
        if (Math.abs(x) > 0.34 - r * 0.05) continue
        g.beginPath()
        g.arc(x, -0.1 - r * 0.1, 0.03, 0, TAU)
        g.fill()
      }
      stem(g, -0.4, 0.09, "#5c6630")
      shine(g, -0.14, 0.1, 0.8)
    },
  },
  {
    id: "lantern",
    hue: ["#8fb0ff", "#ffe071"],
    mine: (g) => {
      round(g, 0.45, 0.45, shaded(g, "#5e78cf", "#2a3a86", "#121a4a"))
      g.fillStyle = "#e9f0ff"
      g.beginPath()
      g.arc(-0.02, 0.02, 0.27, 0.5, TAU - 0.9)
      g.arc(0.1, -0.05, 0.22, TAU - 0.75, 0.75, true)
      g.fill()
      for (const [x, y, r] of [[0.2, -0.14, 0.035], [0.27, 0.1, 0.026], [0.13, 0.25, 0.02]] as const) round(g, r, r, "#fff3b8", x, y)
      blossomMark(g, "#8fa9e8", 0.1, -0.17, 0.03)
      stroke(g, "rgba(190, 210, 255, 0.55)", 0.03, () => g.arc(0, 0, 0.435, 0, TAU))
      shine(g, -0.2, -0.26, 0.7, 0.6)
    },
    theirs: (g) => {
      g.fillStyle = "#ffb52e"
      g.beginPath()
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * TAU
        const r = k % 2 ? 0.37 : 0.49
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      g.closePath()
      g.fill()
      round(g, 0.36, 0.36, shaded(g, "#fffbe0", "#ffe25e", "#ffb52e", 0.36))
      ringMark(g, "rgba(224, 126, 10, 0.75)", 0.15, 0, 0)
      shine(g, -0.15, -0.17, 0.8)
    },
  },
]

export const fruitSet = (id: string): FruitSet => FRUIT.find((f) => f.id === id) ?? (FRUIT[0] as FruitSet)

function dewdrop(g: Ctx): void {
  g.fillStyle = shaded(g, "#ffffff", "#a9ecf2", "#4fb3c9")
  g.beginPath()
  g.moveTo(0, -0.49)
  g.bezierCurveTo(0.1, -0.26, 0.42, -0.06, 0.42, 0.13)
  g.bezierCurveTo(0.42, 0.34, 0.22, 0.46, 0, 0.46)
  g.bezierCurveTo(-0.22, 0.46, -0.42, 0.34, -0.42, 0.13)
  g.bezierCurveTo(-0.42, -0.06, -0.1, -0.26, 0, -0.49)
  g.fill()
  stroke(g, "rgba(20, 100, 125, 0.75)", 0.03, () => {
    g.arc(0, 0.12, 0.31, 0.3, 2.6)
  })
  // Both marks in one: it is everybody's.
  blossomMark(g, "rgba(20, 105, 130, 0.65)", 0.11, 0, 0.1)
  stroke(g, "rgba(20, 105, 130, 0.65)", 0.034, () => g.arc(0, 0.1, 0.18, 0, TAU))
  shine(g, -0.17, -0.04, 1.05, 0.95)
}

function pineCone(g: Ctx): void {
  g.fillStyle = "#6e4526"
  g.beginPath()
  g.ellipse(0, 0.02, 0.37, 0.46, 0, 0, TAU)
  g.fill()
  for (let row = 0; row < 6; row++) {
    const y = -0.32 + row * 0.13
    const half = Math.sqrt(Math.max(0, 1 - ((y - 0.02) / 0.46) ** 2)) * 0.35
    const n = 2 + Math.round(half * 8)
    for (let k = 0; k < n; k++) {
      const x = n === 1 ? 0 : -half + ((k + (row % 2) * 0.5) / (n - 0.5)) * half * 2
      g.fillStyle = row % 2 ? "#dcae74" : "#c08a50"
      g.beginPath()
      g.moveTo(x - 0.08, y - 0.02)
      g.quadraticCurveTo(x, y - 0.09, x + 0.08, y - 0.02)
      g.quadraticCurveTo(x, y + 0.12, x - 0.08, y - 0.02)
      g.fill()
      round(g, 0.02, 0.014, "#fbe3b4", x, y + 0.03)
    }
  }
}

/** Draw a fruit in a cell of `size` pixels, its middle at (x, y). */
export function drawFruit(g: Ctx, set: FruitSet, kind: Kind, x: number, y: number, size: number): void {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  if (kind === "mine") set.mine(g)
  else if (kind === "theirs") set.theirs(g)
  else if (kind === "wild") dewdrop(g)
  else pineCone(g)
  g.restore()
}
