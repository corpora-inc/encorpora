// The sky and three parallax layers per world, drawn once into canvases for a
// screen size and scheme, then blitted each frame. Silhouettes are sums of
// sines with whole-number cycles, so every strip tiles seamlessly.

import { type Look, type Palette, paletteOf, type Scheme } from "./theme.ts"

export type Backdrop = {
  readonly key: string
  readonly sky: HTMLCanvasElement
  readonly clouds: HTMLCanvasElement | null
  /** Far to near: strip, its height, and how much it moves with the camera. */
  readonly layers: readonly { readonly canvas: HTMLCanvasElement; readonly factor: number; readonly lift: number }[]
  readonly palette: Palette
}

const canvasOf = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("flip canyon needs a 2D canvas")
  return [canvas, ctx]
}

/** A seeded periodic wave on [0, 1): whole cycles only. */
function wave(seed: number, terms: readonly (readonly [number, number])[]): (u: number) => number {
  const phases = terms.map((_, i) => ((Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1) * Math.PI * 2)
  return (u) => {
    let sum = 0
    terms.forEach(([cycles, amp], i) => {
      sum += Math.sin(u * Math.PI * 2 * cycles + (phases[i] as number)) * amp
    })
    return sum
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function makeBackdrop(look: Look, scheme: Scheme, width: number, height: number, place?: string): Backdrop {
  const p = paletteOf(look, scheme, place)
  const W = Math.max(64, Math.round(width))
  const H = Math.max(64, Math.round(height))
  const unit = Math.min(W, H)

  // ─── Sky ───
  const [sky, s] = canvasOf(W, H)
  const grad = s.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, p.sky[0])
  grad.addColorStop(0.55, p.sky[1])
  grad.addColorStop(1, p.sky[2])
  s.fillStyle = grad
  s.fillRect(0, 0, W, H)
  if (p.stars) {
    const rnd = rng(look.length * 31 + (scheme === "dark" ? 7 : 3))
    for (let i = 0; i < Math.round((W * H) / 2600); i++) {
      const x = rnd() * W
      const y = rnd() * H * 0.7
      const r = rnd() < 0.08 ? 1.8 : rnd() * 1.1 + 0.4
      s.globalAlpha = 0.35 + rnd() * 0.6
      s.fillStyle = "#ffffff"
      s.beginPath()
      s.arc(x, y, r * (unit / 500), 0, Math.PI * 2)
      s.fill()
    }
    s.globalAlpha = 1
  }
  if (look === "frost" && scheme === "dark") {
    // Aurora ribbons.
    for (const [hue, y0, amp] of [
      ["rgba(90, 255, 190, 0.20)", 0.2, 0.05],
      ["rgba(120, 200, 255, 0.16)", 0.28, 0.04],
    ] as const) {
      s.fillStyle = hue
      s.beginPath()
      for (let x = 0; x <= W; x += 8) {
        const y = H * (y0 + Math.sin(x / W * 5 + y0 * 10) * amp)
        if (x === 0) s.moveTo(x, y)
        else s.lineTo(x, y)
      }
      for (let x = W; x >= 0; x -= 8) s.lineTo(x, H * (y0 + 0.09 + Math.sin(x / W * 4 + 1) * amp))
      s.closePath()
      s.fill()
    }
  }
  // Sun, moon or planet.
  const orbR = unit * (look === "moon" ? 0.17 : 0.1)
  const ox = W * 0.74
  const oy = H * (look === "moon" ? 0.2 : 0.17)
  const glow = s.createRadialGradient(ox, oy, orbR * 0.5, ox, oy, orbR * 3.2)
  glow.addColorStop(0, p.orbGlow)
  glow.addColorStop(1, "rgba(255,255,255,0)")
  s.fillStyle = glow
  s.fillRect(ox - orbR * 3.2, oy - orbR * 3.2, orbR * 6.4, orbR * 6.4)
  if (scheme === "dark" && look !== "moon") {
    // A crescent: the disc with a bite cut clean out, so the sky shows through.
    const [disc, d] = canvasOf(orbR * 2 + 4, orbR * 2 + 4)
    const m = disc.width / 2
    d.fillStyle = p.orb
    d.beginPath()
    d.arc(m, m, orbR, 0, Math.PI * 2)
    d.fill()
    d.globalCompositeOperation = "destination-out"
    d.beginPath()
    d.arc(m + orbR * 0.45, m - orbR * 0.2, orbR * 0.9, 0, Math.PI * 2)
    d.fill()
    s.drawImage(disc, ox - m, oy - m)
  } else {
    s.fillStyle = p.orb
    s.beginPath()
    s.arc(ox, oy, orbR, 0, Math.PI * 2)
    s.fill()
  }
  if (look === "moon") {
    // Bands and a ring.
    s.save()
    s.beginPath()
    s.arc(ox, oy, orbR, 0, Math.PI * 2)
    s.clip()
    s.fillStyle = "rgba(220, 120, 90, 0.35)"
    s.fillRect(ox - orbR, oy - orbR * 0.3, orbR * 2, orbR * 0.22)
    s.fillRect(ox - orbR, oy + orbR * 0.25, orbR * 2, orbR * 0.14)
    s.restore()
    s.strokeStyle = "rgba(255, 230, 200, 0.75)"
    s.lineWidth = orbR * 0.09
    s.beginPath()
    s.ellipse(ox, oy, orbR * 1.7, orbR * 0.38, -0.32, 0, Math.PI * 2)
    s.stroke()
  }

  // ─── Clouds (a strip that drifts slowly) ───
  let clouds: HTMLCanvasElement | null = null
  if (!p.stars || look === "canyon") {
    const [c, cx] = canvasOf(W * 1.5, H * 0.4)
    const rnd = rng(look.length * 97)
    cx.fillStyle = scheme === "dark" ? "rgba(255, 220, 230, 0.12)" : "rgba(255, 255, 255, 0.85)"
    const n = 5
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.3 + rnd() * 0.4) / n) * c.width
      const y = c.height * (0.25 + rnd() * 0.5)
      const r = unit * (0.05 + rnd() * 0.04)
      // Drawn a strip apart on either side too, so a cloud over an edge goes on over the other.
      for (const at of [x - c.width, x, x + c.width]) {
        cx.beginPath()
        for (const [dx, dy, k] of [
          [-1.4, 0.3, 0.7],
          [-0.6, -0.1, 1],
          [0.4, -0.25, 1.15],
          [1.3, 0.2, 0.8],
        ] as const) {
          cx.moveTo(at + dx * r + r * k, y + dy * r)
          cx.arc(at + dx * r, y + dy * r, r * k, 0, Math.PI * 2)
        }
        cx.rect(at - 1.4 * r, y + 0.1 * r, 2.7 * r, r * 0.75)
        cx.fill()
      }
    }
    clouds = c
  }

  // ─── Layers ───
  const layers: { canvas: HTMLCanvasElement; factor: number; lift: number }[] = []
  const strip = Math.max(W, 900)
  const factors = [0.1, 0.22, 0.4]
  for (let i = 0; i < 3; i++) {
    const lh = Math.round(H * (0.32 + i * 0.07))
    const [layer, l] = canvasOf(strip, lh)
    const color = p.layers[i] as string
    const rim = p.layerRim[i] as string
    const seed = i * 17 + look.length
    let height: (u: number) => number
    if (look === "canyon") {
      const n = wave(seed, [
        [2 + i, 1],
        [5 + i, 0.5],
        [11, 0.22],
      ])
      // Terraced: flat-topped mesas with steep sides.
      height = (u) => {
        const v = n(u)
        const mesa = smooth(0.15, 0.35, v) * 0.55 + smooth(0.75, 0.95, v) * 0.3
        return 0.22 + mesa + n(u * 3) * 0.015
      }
    } else if (look === "frost") {
      const n = wave(seed, [
        [3 + i, 1],
        [7 + i * 2, 0.45],
        [17, 0.12],
      ])
      height = (u) => {
        const v = Math.abs(n(u))
        return 0.25 + v * (0.55 - i * 0.08)
      }
    } else {
      const n = wave(seed, [
        [2 + i, 0.6],
        [6, 0.3],
        [13, 0.1],
      ])
      height = (u) => 0.3 + n(u) * 0.16 + (i === 0 ? smooth(0.7, 0.9, Math.sin(u * Math.PI * 2 * 3) * 0.5 + 0.5) * 0.18 : 0)
    }
    const top = (x: number) => lh - height(x / strip) * lh * 0.95
    l.fillStyle = color
    l.beginPath()
    l.moveTo(0, lh)
    for (let x = 0; x <= strip; x += 3) l.lineTo(x, top(x))
    l.lineTo(strip, lh)
    l.closePath()
    l.fill()
    // Rim light along the top.
    l.strokeStyle = rim
    l.lineWidth = Math.max(2, unit * 0.006)
    l.beginPath()
    for (let x = 0; x <= strip; x += 3) {
      const y = top(x) + l.lineWidth * 0.6
      if (x === 0) l.moveTo(x, y)
      else l.lineTo(x, y)
    }
    l.stroke()
    if (look === "canyon") {
      // Strata bands across the mesas.
      l.save()
      l.beginPath()
      l.moveTo(0, lh)
      for (let x = 0; x <= strip; x += 3) l.lineTo(x, top(x))
      l.lineTo(strip, lh)
      l.closePath()
      l.clip()
      l.fillStyle = rim
      l.globalAlpha = 0.35
      for (let b = 0; b < 4; b++) l.fillRect(0, lh * (0.35 + b * 0.14), strip, lh * 0.025)
      l.restore()
    } else if (look === "frost" && i < 2) {
      // Snow caps above a line.
      l.save()
      l.beginPath()
      l.moveTo(0, lh)
      for (let x = 0; x <= strip; x += 3) l.lineTo(x, top(x))
      l.lineTo(strip, lh)
      l.closePath()
      l.clip()
      l.fillStyle = scheme === "dark" ? "#c9dcf5" : "#ffffff"
      l.beginPath()
      for (let x = 0; x <= strip; x += 3) {
        const y = top(x)
        const cap = Math.max(0, lh * 0.5 - y) * 0.45 + lh * 0.03
        if (x === 0) l.moveTo(x, y + cap)
        else l.lineTo(x, y + cap + Math.sin(x * 0.07) * lh * 0.01)
      }
      l.lineTo(strip, 0)
      l.lineTo(0, 0)
      l.closePath()
      l.fill()
      l.restore()
    } else if (look === "frost" && i === 2) {
      // A row of pines.
      l.fillStyle = scheme === "dark" ? "#18324f" : "#3f6f8f"
      const rnd = rng(seed)
      for (let x = 0; x < strip; x += unit * 0.04 + rnd() * unit * 0.05) {
        const base = top(x) + 2
        const h = unit * (0.06 + rnd() * 0.05)
        l.beginPath()
        l.moveTo(x - h * 0.3, base)
        l.lineTo(x, base - h)
        l.lineTo(x + h * 0.3, base)
        l.closePath()
        l.fill()
      }
    } else if (look === "moon" && i === 1) {
      // Domes of a little moon base.
      const rnd = rng(seed)
      for (let k = 0; k < 3; k++) {
        const x = strip * (0.15 + k * 0.3 + rnd() * 0.1)
        const r = unit * (0.035 + rnd() * 0.02)
        const base = top(x) + r * 0.3
        l.fillStyle = rim
        l.beginPath()
        l.arc(x, base, r, Math.PI, 0)
        l.fill()
        l.fillStyle = p.accent
        l.globalAlpha = 0.8
        l.fillRect(x - r * 0.15, base - r * 0.5, r * 0.3, r * 0.2)
        l.globalAlpha = 1
      }
    }
    layers.push({ canvas: layer, factor: factors[i] as number, lift: 0.04 + i * 0.05 })
  }
  return { key: `${look}:${scheme}:${W}x${H}`, sky, clouds, layers, palette: p }
}

function rng(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
