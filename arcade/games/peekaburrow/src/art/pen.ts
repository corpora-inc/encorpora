// The pen: everything here is drawn like a picture book, flat color with a
// soft light from the upper left and a warm brown line. Pictures are drawn
// in a box from -1 to 1, whatever size they end up.

export type G = CanvasRenderingContext2D
export type P = readonly [number, number]

export const INK = "#3b2420"
export const LINE = 0.055

/** Fill and outline whatever `path` traces. */
export function shape(g: G, fill: string | CanvasGradient | null, path: (g: G) => void, line = LINE, ink = INK): void {
  g.beginPath()
  path(g)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (line > 0) {
    g.lineWidth = line
    g.strokeStyle = ink
    g.lineJoin = "round"
    g.lineCap = "round"
    g.stroke()
  }
}
export const oval = (g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient | null, line = LINE, turn = 0, ink = INK) => shape(g, fill, (p) => p.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2), line, ink)

/** A smooth closed shape through points. */
export function blob(g: G, points: readonly P[], fill: string | CanvasGradient | null, line = LINE, ink = INK): void {
  shape(
    g,
    fill,
    (p) => {
      const n = points.length
      const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const start = mid(points[n - 1] as P, points[0] as P)
      p.moveTo(start[0], start[1])
      for (let i = 0; i < n; i++) {
        const a = points[i] as P
        const m = mid(a, points[(i + 1) % n] as P)
        p.quadraticCurveTo(a[0], a[1], m[0], m[1])
      }
      p.closePath()
    },
    line,
    ink,
  )
}
export const poly = (g: G, points: readonly P[], fill: string | null, line = LINE, ink = INK) =>
  shape(
    g,
    fill,
    (p) => {
      points.forEach(([x, y], i) => {
        if (i === 0) p.moveTo(x, y)
        else p.lineTo(x, y)
      })
      p.closePath()
    },
    line,
    ink,
  )
/** An open line. */
export const stroke = (g: G, path: (g: G) => void, line = LINE, ink = INK) => shape(g, null, path, line, ink)
export const seg = (g: G, x1: number, y1: number, x2: number, y2: number, line = LINE, ink = INK) =>
  stroke(
    g,
    (p) => {
      p.moveTo(x1, y1)
      p.lineTo(x2, y2)
    },
    line,
    ink,
  )
export const box = (g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient | null, line = LINE, ink = INK) => shape(g, fill, (p) => p.roundRect(x, y, w, h, r), line, ink)

/** Draw inside a shape only. */
export function within(g: G, path: (g: G) => void, draw: () => void): void {
  g.save()
  g.beginPath()
  path(g)
  g.clip()
  draw()
  g.restore()
}
/** A light patch, upper left. */
export function shine(g: G, x: number, y: number, rx: number, ry: number, a = 0.35, turn = -0.5): void {
  g.fillStyle = `rgba(255,255,255,${a})`
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
  g.fill()
}
export function star(g: G, x: number, y: number, r: number, fill: string, line = LINE, inner = 0.5, points = 5, ink = INK): void {
  const list: P[] = []
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points
    const k = i % 2 === 0 ? r : r * inner
    list.push([x + Math.cos(a) * k, y + Math.sin(a) * k])
  }
  poly(g, list, fill, line, ink)
}
export function heart(g: G, x: number, y: number, r: number, fill: string, line = 0, ink = INK): void {
  shape(
    g,
    fill,
    (p) => {
      p.moveTo(x, y + r * 0.9)
      p.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.8, y - r * 1.1, x, y - r * 0.35)
      p.bezierCurveTo(x + r * 0.8, y - r * 1.1, x + r * 1.5, y - r * 0.1, x, y + r * 0.9)
      p.closePath()
    },
    line,
    ink,
  )
}
export function leaf(g: G, x: number, y: number, length: number, width: number, turn: number, fill: string, line = LINE): void {
  g.save()
  g.translate(x, y)
  g.rotate(turn)
  shape(
    g,
    fill,
    (p) => {
      p.moveTo(0, 0)
      p.quadraticCurveTo(length * 0.5, -width, length, 0)
      p.quadraticCurveTo(length * 0.5, width, 0, 0)
    },
    line,
  )
  g.restore()
}

/** Mix two #rrggbb colors. */
export function mix(a: string, b: string, t: number): string {
  const n = (s: string, i: number) => Number.parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t).toString(16).padStart(2, "0")).join("")}`
}
export const dark = (c: string, t = 0.25) => mix(c, "#2a1430", t)
export const light = (c: string, t = 0.3) => mix(c, "#fff6e0", t)
