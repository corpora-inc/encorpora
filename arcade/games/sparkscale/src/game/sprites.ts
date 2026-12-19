// Small pictures drawn once and reused every frame: soft glows, steam puffs,
// bubbles, sparkles. Drawing a cached bitmap is far cheaper than a gradient.

const cache = new Map<string, HTMLCanvasElement>()

function make(key: string, size: number, paint: (g: CanvasRenderingContext2D, s: number) => void): HTMLCanvasElement {
  let c = cache.get(key)
  if (c) return c
  c = document.createElement("canvas")
  c.width = size
  c.height = size
  const g = c.getContext("2d")
  if (g) paint(g, size)
  cache.set(key, c)
  return c
}

/** A soft round glow in a colour: bright middle, fading out. */
export function glow(color: string): HTMLCanvasElement {
  return make(`glow:${color}`, 64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    r.addColorStop(0, color)
    r.addColorStop(0.35, withAlpha(color, 0.45))
    r.addColorStop(1, withAlpha(color, 0))
    g.fillStyle = r
    g.fillRect(0, 0, s, s)
  })
}

/** A puff of steam. */
export function steam(): HTMLCanvasElement {
  return make("steam", 64, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    r.addColorStop(0, "rgba(255,255,255,0.55)")
    r.addColorStop(0.6, "rgba(255,255,255,0.18)")
    r.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = r
    g.fillRect(0, 0, s, s)
  })
}

/** A puff of soot: grey, a little lumpy. */
export function soot(): HTMLCanvasElement {
  return make("soot", 64, (g, s) => {
    for (const [x, y, rr] of [
      [0.5, 0.55, 0.32],
      [0.35, 0.45, 0.22],
      [0.65, 0.42, 0.2],
    ] as const) {
      const r = g.createRadialGradient(s * x, s * y, 0, s * x, s * y, s * rr)
      r.addColorStop(0, "rgba(70,62,78,0.8)")
      r.addColorStop(1, "rgba(70,62,78,0)")
      g.fillStyle = r
      g.fillRect(0, 0, s, s)
    }
  })
}

/** A soap bubble: clear, with a rim and a shine. */
export function bubble(): HTMLCanvasElement {
  return make("bubble", 48, (g, s) => {
    const c = s / 2
    const r = g.createRadialGradient(c, c, s * 0.25, c, c, s * 0.46)
    r.addColorStop(0, "rgba(255,255,255,0.05)")
    r.addColorStop(0.8, "rgba(200,240,255,0.35)")
    r.addColorStop(1, "rgba(255,255,255,0.9)")
    g.fillStyle = r
    g.beginPath()
    g.arc(c, c, s * 0.46, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.9)"
    g.beginPath()
    g.ellipse(c - s * 0.15, c - s * 0.16, s * 0.1, s * 0.06, -0.7, 0, Math.PI * 2)
    g.fill()
  })
}

/** A four-pointed sparkle. */
export function sparkle(color: string): HTMLCanvasElement {
  return make(`sparkle:${color}`, 48, (g, s) => {
    const c = s / 2
    g.drawImage(glow(color), s * 0.15, s * 0.15, s * 0.7, s * 0.7)
    g.fillStyle = "#ffffff"
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const r = i % 2 === 0 ? s * 0.48 : s * 0.09
      g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r)
    }
    g.closePath()
    g.fill()
  })
}

/** A pearl: our play money. White with a pink and blue sheen, never gold. */
export function pearl(): HTMLCanvasElement {
  return make("pearl", 48, (g, s) => {
    const c = s / 2
    const r = g.createRadialGradient(c - s * 0.12, c - s * 0.14, s * 0.02, c, c, s * 0.42)
    r.addColorStop(0, "#ffffff")
    r.addColorStop(0.45, "#fbeef6")
    r.addColorStop(0.8, "#d9c8ee")
    r.addColorStop(1, "#b6a3d8")
    g.fillStyle = r
    g.beginPath()
    g.arc(c, c, s * 0.42, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(255,190,220,0.45)"
    g.beginPath()
    g.ellipse(c + s * 0.1, c + s * 0.14, s * 0.2, s * 0.1, 0.5, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.95)"
    g.beginPath()
    g.ellipse(c - s * 0.13, c - s * 0.15, s * 0.1, s * 0.07, -0.6, 0, Math.PI * 2)
    g.fill()
  })
}

/** A heart. */
export function heart(color: string): HTMLCanvasElement {
  return make(`heart:${color}`, 40, (g, s) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(s / 2, s * 0.85)
    g.bezierCurveTo(s * 0.05, s * 0.55, s * 0.12, s * 0.12, s / 2, s * 0.32)
    g.bezierCurveTo(s * 0.88, s * 0.12, s * 0.95, s * 0.55, s / 2, s * 0.85)
    g.fill()
    g.fillStyle = "rgba(255,255,255,0.6)"
    g.beginPath()
    g.ellipse(s * 0.33, s * 0.35, s * 0.07, s * 0.05, -0.6, 0, Math.PI * 2)
    g.fill()
  })
}

/** "#rrggbb" with an alpha, as rgba(). */
export function withAlpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** Mix two "#rrggbb" colours. */
export function mix(a: string, b: string, t: number): string {
  const x = Number.parseInt(a.slice(1), 16)
  const y = Number.parseInt(b.slice(1), 16)
  const c = (sh: number) => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t)
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`
}
