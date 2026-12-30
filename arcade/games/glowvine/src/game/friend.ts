// The little ones that fly along with Bobbin, each with a drawing and a manner
// of its own. Drawn in code, facing right, `r` the size of the body.

import type { Friend, Manner } from "./theme.ts"

const TAU = Math.PI * 2
type G = CanvasRenderingContext2D
type Draw = (g: G, r: number, beat: number, light: string, dark: string) => void

const oval = (g: G, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.beginPath()
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), turn, 0, TAU)
  g.fill()
}
const eye = (g: G, x: number, y: number, r: number) => {
  g.fillStyle = "#ffffff"
  oval(g, x, y, r, r * 1.1)
  g.fillStyle = "#2a1c3a"
  oval(g, x + r * 0.22, y, r * 0.6, r * 0.7)
}
/** A shape through points, smoothly closed or with corners. */
const shape = (g: G, points: readonly (readonly [number, number])[]) => {
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.closePath()
  g.fill()
}
const line = (g: G, width: number, ...points: readonly (readonly [number, number])[]) => {
  g.lineWidth = Math.max(1, width)
  g.lineCap = "round"
  g.lineJoin = "round"
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.stroke()
}
/** A wing from (x, y), beating. */
const wing = (g: G, x: number, y: number, long: number, wide: number, lean: number, flap: number) => {
  g.save()
  g.translate(x, y)
  g.rotate(lean)
  g.scale(1, 0.3 + 0.7 * flap)
  oval(g, 0, -long * 0.55, wide, long * 0.6)
  g.restore()
}
const flapOf = (beat: number) => 0.5 + 0.5 * Math.sin(beat)

export const DRAWINGS: Readonly<Record<string, Draw>> = {
  moth(g, r, beat, light, dark) {
    const f = flapOf(beat)
    g.fillStyle = dark
    wing(g, -r * 0.35, -r * 0.3, r * 1.5, r * 0.8, -0.6, f)
    g.fillStyle = light
    wing(g, r * 0.05, -r * 0.3, r * 1.9, r * 0.95, -0.15, f)
    g.fillStyle = dark
    oval(g, -r * 0.1, -r * (0.5 + 0.85 * f), r * 0.3, r * 0.26 * (0.4 + f * 0.6))
    g.fillStyle = "#fff6e6"
    oval(g, 0, 0, r, r * 0.6)
    g.strokeStyle = dark
    line(g, r * 0.12, [r * 0.9, -r * 0.3], [r * 1.25, -r * 1])
    line(g, r * 0.12, [r * 1, -r * 0.3], [r * 1.6, -r * 0.8])
    eye(g, r * 0.85, -r * 0.1, r * 0.24)
  },
  ladybird(g, r, beat, light, dark) {
    g.fillStyle = "rgba(255, 255, 255, 0.6)"
    wing(g, -r * 0.4, -r * 0.5, r * 1.3, r * 0.5, -0.9, flapOf(beat))
    g.fillStyle = dark
    oval(g, r * 0.95, 0, r * 0.5, r * 0.5)
    g.fillStyle = light
    g.beginPath()
    g.arc(0, r * 0.35, r * 1.05, Math.PI, TAU)
    g.closePath()
    g.fill()
    g.fillStyle = dark
    for (const [x, y, s] of [[-0.55, 0, 0.18], [-0.1, -0.4, 0.2], [0.05, 0.1, 0.17], [0.5, -0.15, 0.17]] as const) oval(g, x * r, y * r, s * r, s * r)
    eye(g, r * 1.12, -r * 0.1, r * 0.2)
  },
  bee(g, r, beat, light, dark) {
    g.fillStyle = "rgba(255, 255, 255, 0.8)"
    wing(g, -r * 0.3, -r * 0.4, r * 1.2, r * 0.45, -0.7, flapOf(beat))
    wing(g, r * 0.1, -r * 0.4, r * 1.4, r * 0.5, -0.1, flapOf(beat))
    g.fillStyle = dark
    shape(g, [[-r * 1.35, 0], [-r * 0.9, -r * 0.16], [-r * 0.9, r * 0.16]])
    g.fillStyle = light
    oval(g, 0, 0, r * 1.1, r * 0.72)
    g.fillStyle = dark
    for (const x of [-0.5, 0.02]) oval(g, x * r, 0, r * 0.16, r * 0.66)
    eye(g, r * 0.72, -r * 0.12, r * 0.24)
  },
  dragonfly(g, r, beat, light, dark) {
    g.fillStyle = "rgba(255, 255, 255, 0.65)"
    for (const [x, lean] of [[-0.25, -0.9], [0.05, -0.35], [0.3, 0.15]] as const) wing(g, x * r, -r * 0.2, r * 2, r * 0.34, lean, flapOf(beat))
    g.strokeStyle = dark
    line(g, r * 0.36, [-r * 2.4, r * 0.25], [0, 0])
    g.fillStyle = light
    oval(g, 0, 0, r * 0.75, r * 0.45)
    g.fillStyle = dark
    oval(g, r * 0.8, -r * 0.05, r * 0.42, r * 0.42)
    eye(g, r * 0.95, -r * 0.12, r * 0.24)
  },
  /** A paper lantern with a face. */
  lamp(g, r, beat, light, dark) {
    g.strokeStyle = dark
    line(g, r * 0.12, [0, -r * 1.1], [r * 0.2, -r * 1.7])
    g.fillStyle = light
    oval(g, 0, 0, r * 0.95, r * 1.05)
    g.strokeStyle = dark
    for (const k of [0.35, 0.7]) {
      g.lineWidth = Math.max(1, r * 0.06)
      g.beginPath()
      g.ellipse(0, 0, r * k, r * 1.05, 0, 0, TAU)
      g.stroke()
    }
    g.fillStyle = dark
    g.fillRect(-r * 0.45, -r * 1.15, r * 0.9, r * 0.2)
    g.fillRect(-r * 0.45, r * 0.95, r * 0.9, r * 0.2)
    line(g, r * 0.1, [0, r * 1.1], [Math.sin(beat * 0.2) * r * 0.2, r * 1.7])
    eye(g, r * 0.1, -r * 0.1, r * 0.2)
    eye(g, r * 0.6, -r * 0.1, r * 0.18)
  },
  bat(g, r, beat, light, dark) {
    const f = flapOf(beat * 0.6)
    g.fillStyle = dark
    for (const s of [-1, 1]) {
      const y = -r * (0.9 * f - 0.2)
      shape(g, [[s * r * 0.4, -r * 0.2], [s * r * 1.5, y - r * 0.4], [s * r * 2.1, y + r * 0.3], [s * r * 1.5, y + r * 0.25], [s * r * 1.2, r * 0.35], [s * r * 0.8, r * 0.15], [s * r * 0.4, r * 0.5]])
      shape(g, [[s * r * 0.15, -r * 0.6], [s * r * 0.65, -r * 1.35], [s * r * 0.75, -r * 0.4]])
    }
    g.fillStyle = light
    oval(g, 0, 0, r * 0.8, r * 0.8)
    eye(g, -r * 0.25, -r * 0.1, r * 0.2)
    eye(g, r * 0.32, -r * 0.1, r * 0.2)
  },
  /** An owl chick, all eyes. */
  owl(g, r, beat, light, dark) {
    g.fillStyle = dark
    for (const s of [-1, 1]) {
      wing(g, s * r * 0.75, r * 0.1, r * 1.1, r * 0.42, s * 1.1, flapOf(beat * 0.7))
      shape(g, [[s * r * 0.25, -r * 0.8], [s * r * 0.75, -r * 1.35], [s * r * 0.85, -r * 0.5]])
    }
    g.fillStyle = light
    oval(g, 0, 0, r * 0.95, r * 1.05)
    eye(g, -r * 0.35, -r * 0.25, r * 0.36)
    eye(g, r * 0.4, -r * 0.25, r * 0.36)
    g.fillStyle = "#ffb03a"
    shape(g, [[-r * 0.12, r * 0.02], [r * 0.2, r * 0.02], [r * 0.04, r * 0.34]])
  },
  jellyfish(g, r, beat, light, dark) {
    g.strokeStyle = dark
    for (const k of [-0.6, -0.2, 0.2, 0.6]) {
      const w = Math.sin(beat * 0.3 + k * 5) * r * 0.22
      line(g, r * 0.13, [k * r, r * 0.2], [k * r + w, r * 0.9], [k * r - w, r * 1.6])
    }
    g.fillStyle = light
    g.beginPath()
    g.arc(0, r * 0.2, r * 1.1, Math.PI, TAU)
    g.quadraticCurveTo(r * 0.8, r * 0.5, r * 0.5, r * 0.25)
    g.quadraticCurveTo(0, r * 0.55, -r * 0.5, r * 0.25)
    g.quadraticCurveTo(-r * 0.8, r * 0.5, -r * 1.1, r * 0.2)
    g.fill()
    eye(g, r * 0.05, -r * 0.2, r * 0.2)
    eye(g, r * 0.6, -r * 0.2, r * 0.2)
  },
  /** A snail on a balloon. */
  snail(g, r, beat, light, dark) {
    const sway = Math.sin(beat * 0.15) * r * 0.2
    g.fillStyle = "#ff7f9c"
    oval(g, sway, -r * 2.3, r * 0.75, r * 0.9)
    g.strokeStyle = "#ffffff"
    line(g, r * 0.07, [sway, -r * 1.4], [-r * 0.1, -r * 0.7])
    g.fillStyle = dark
    oval(g, r * 0.1, r * 0.55, r * 1.25, r * 0.3)
    oval(g, r * 1.05, r * 0.2, r * 0.32, r * 0.5)
    g.fillStyle = light
    oval(g, -r * 0.2, -r * 0.05, r * 0.8, r * 0.75)
    g.strokeStyle = dark
    g.lineWidth = Math.max(1, r * 0.13)
    g.beginPath()
    for (let i = 0; i <= 20; i++) g.lineTo(-r * 0.2 + Math.cos(i * 0.55) * r * 0.03 * i, -r * 0.05 + Math.sin(i * 0.55) * r * 0.03 * i)
    g.stroke()
    eye(g, r * 1.2, -r * 0.3, r * 0.2)
  },
  /** A mouse under a leaf. */
  mouse(g, r, beat, light, dark) {
    g.save()
    g.translate(0, -r * 1.7)
    g.rotate(Math.sin(beat * 0.2) * 0.16)
    g.fillStyle = "#6fc46a"
    shape(g, [[-r * 1.4, r * 0.2], [-r * 0.6, -r * 0.4], [r * 0.5, -r * 0.4], [r * 1.4, r * 0.15], [r * 0.4, r * 0.25]])
    g.restore()
    g.strokeStyle = "#3f8f4a"
    line(g, r * 0.1, [0, -r * 1.6], [r * 0.1, -r * 0.3])
    g.strokeStyle = dark
    line(g, r * 0.12, [-r * 0.8, r * 0.3], [-r * 1.4, r * 0.1], [-r * 1.7, r * 0.6])
    g.fillStyle = light
    oval(g, 0, r * 0.1, r * 0.95, r * 0.7)
    g.fillStyle = dark
    oval(g, r * 0.35, -r * 0.55, r * 0.36, r * 0.36)
    g.fillStyle = light
    shape(g, [[r * 0.3, -r * 0.4], [r * 1.4, r * 0.15], [r * 0.4, r * 0.6]])
    g.fillStyle = "#ff8fb0"
    oval(g, r * 1.36, r * 0.13, r * 0.13, r * 0.13)
    eye(g, r * 0.75, -r * 0.05, r * 0.17)
  },
  /** A folded paper crane. */
  crane(g, r, beat, light, dark) {
    const f = flapOf(beat * 0.5)
    g.fillStyle = dark
    shape(g, [[-r * 0.3, r * 0.1], [-r * 0.9, -r * 1.7 * f - r * 0.2], [r * 0.4, 0]])
    shape(g, [[-r * 0.4, r * 0.1], [-r * 1.9, -r * 0.7], [-r * 0.5, r * 0.45]])
    g.fillStyle = light
    shape(g, [[-r * 0.7, 0], [0, r * 0.75], [r * 0.7, 0]])
    shape(g, [[r * 0.35, r * 0.25], [r * 1.2, -r * 1.2], [r * 0.75, 0]])
    shape(g, [[r * 1.2, -r * 1.2], [r * 1.85, -r * 0.8], [r * 1.05, -r * 0.8]])
    shape(g, [[-r * 0.2, r * 0.15], [r * 0.4, -r * 1.9 * f], [r * 0.6, r * 0.1]])
    g.fillStyle = "#2a1c3a"
    oval(g, r * 1.3, -r * 0.95, r * 0.09, r * 0.09)
  },
  cloud(g, r, beat, light, dark) {
    g.strokeStyle = dark
    for (const [i, x] of [-0.6, 0, 0.6].entries()) {
      const fall = ((beat * 0.03 + i / 3) % 1) * r * 0.9
      line(g, r * 0.13, [x * r, r * 0.7 + fall], [x * r - r * 0.08, r * 0.95 + fall])
    }
    g.fillStyle = light
    for (const [x, y, s] of [[-0.75, 0.15, 0.55], [0, -0.25, 0.8], [0.75, 0.1, 0.6], [0.1, 0.3, 0.75]] as const) oval(g, x * r, y * r, s * r, s * r * 0.85)
    eye(g, -r * 0.05, 0, r * 0.18)
    eye(g, r * 0.55, 0, r * 0.18)
    g.fillStyle = "rgba(255, 120, 160, 0.5)"
    oval(g, r * 0.25, r * 0.32, r * 0.2, r * 0.1)
  },
  hummingbird(g, r, beat, light, dark) {
    g.fillStyle = "rgba(255, 255, 255, 0.7)"
    wing(g, -r * 0.1, -r * 0.3, r * 1.8, r * 0.4, -0.5, flapOf(beat * 1.7))
    g.fillStyle = dark
    shape(g, [[-r * 0.6, 0], [-r * 1.8, r * 0.5], [-r * 1.5, r * 0.9], [-r * 0.4, r * 0.5]])
    g.strokeStyle = "#2a1c3a"
    line(g, r * 0.12, [r * 0.9, -r * 0.4], [r * 2.1, -r * 0.55])
    g.fillStyle = light
    oval(g, 0, r * 0.05, r * 0.85, r * 0.6, 0.35)
    g.fillStyle = dark
    oval(g, r * 0.7, -r * 0.4, r * 0.48, r * 0.45)
    g.fillStyle = "#ff5f7e"
    oval(g, r * 0.62, r * 0.02, r * 0.34, r * 0.2, 0.3)
    eye(g, r * 0.82, -r * 0.46, r * 0.17)
  },
  /** A seahorse that swims in the air. */
  seahorse(g, r, beat, light, dark) {
    g.fillStyle = dark
    wing(g, -r * 0.45, r * 0.1, r * 0.8, r * 0.3, -1.4, flapOf(beat * 1.2))
    g.strokeStyle = light
    g.lineCap = "round"
    g.lineWidth = r * 0.75
    g.beginPath()
    g.moveTo(r * 0.1, -r * 0.7)
    g.quadraticCurveTo(-r * 0.45, r * 0.1, r * 0.1, r * 0.7)
    g.stroke()
    g.lineWidth = r * 0.34
    g.beginPath()
    g.moveTo(r * 0.1, r * 0.7)
    g.bezierCurveTo(r * 0.5, r * 1.5, -r * 0.5, r * 1.7, -r * 0.3, r * 1.15)
    g.stroke()
    line(g, r * 0.32, [r * 0.3, -r * 0.8], [r * 1.05, -r * 0.62])
    g.fillStyle = dark
    for (const k of [-0.2, 0.1, 0.4]) shape(g, [[k * r, -r * 1], [k * r + r * 0.14, -r * 1.5], [k * r + r * 0.28, -r * 1]])
    eye(g, r * 0.3, -r * 0.85, r * 0.19)
  },
  hedgehog(g, r, beat, light, dark) {
    // On two small wings, to its own surprise.
    g.fillStyle = "#ffffff"
    wing(g, -r * 0.35, -r * 0.7, r * 0.9, r * 0.3, -0.5, flapOf(beat))
    g.fillStyle = dark
    g.beginPath()
    for (let i = 0; i <= 18; i++) {
      const a = Math.PI * 0.75 + (i / 18) * Math.PI * 1.15
      const d = i % 2 === 0 ? r * 1.05 : r * 1.4
      g.lineTo(Math.cos(a) * d - r * 0.1, Math.sin(a) * d)
    }
    g.closePath()
    g.fill()
    g.fillStyle = light
    oval(g, r * 0.2, r * 0.25, r * 0.95, r * 0.62)
    shape(g, [[r * 0.7, -r * 0.2], [r * 1.55, r * 0.25], [r * 0.7, r * 0.6]])
    g.fillStyle = "#2a1c3a"
    oval(g, r * 1.5, r * 0.22, r * 0.14, r * 0.14)
    eye(g, r * 0.72, r * 0.02, r * 0.18)
  },
  star(g, r, beat, light, dark) {
    g.save()
    g.rotate(Math.sin(beat * 0.12) * 0.3)
    for (const [k, c] of [[1.45, dark], [1.15, light]] as const) {
      g.fillStyle = c
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * TAU
        const d = i % 2 === 0 ? r * k : r * k * 0.55
        g.lineTo(Math.cos(a) * d, Math.sin(a) * d)
      }
      g.closePath()
      g.fill()
    }
    g.restore()
    eye(g, -r * 0.22, -r * 0.05, r * 0.17)
    eye(g, r * 0.26, -r * 0.05, r * 0.17)
    g.strokeStyle = "#2a1c3a"
    g.lineWidth = Math.max(1, r * 0.08)
    g.beginPath()
    g.arc(r * 0.02, r * 0.16, r * 0.17, 0.15 * Math.PI, 0.85 * Math.PI)
    g.stroke()
  },
}

/** At (x, y); `beat` runs on with time and moves whatever moves. */
export function drawFriend(g: G, friend: Friend, x: number, y: number, r: number, beat: number, tilt = 0): void {
  if (friend.kind === null) return
  g.save()
  g.translate(x, y)
  g.rotate(tilt)
  DRAWINGS[friend.kind]?.(g, r, beat, friend.light, friend.dark)
  g.restore()
}

/** Where a friend wants to be, in metres from Bobbin, at `t` seconds: each manner its own dance. */
export function placeOf(manner: Manner, t: number, speed: number): readonly [number, number] {
  switch (manner) {
    case "follow":
      return [-1.7, 0.9 + Math.sin(t * 3.1) * 0.25]
    case "circle":
      return [Math.cos(t * 2.4) * 1.9, Math.sin(t * 2.4) * 1.5 + 0.3]
    case "ride":
      return [0, 1.25]
    case "dash":
      // Waits, then darts to the other side.
      return [Math.tanh(Math.sin(t * 1.3) * 6) * 1.9, 1 + Math.sin(t * 7) * 0.12]
    case "lead":
      return [2.1 + Math.min(1.4, speed * 0.08), 1 + Math.sin(t * 2.2) * 0.5]
    case "bob":
      return [-1.5, 1.4 + Math.abs(Math.sin(t * 1.6)) * 1.1]
  }
}
