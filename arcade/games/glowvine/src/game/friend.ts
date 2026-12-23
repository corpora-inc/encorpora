// The little ones that fly along behind Bobbin, drawn in code: a moth, a
// ladybird, a bee, a dragonfly, each in its own colours.

import type { Friend } from "./theme.ts"

const TAU = Math.PI * 2

/** At (x, y), `r` its body's size, facing right; `beat` runs on with time and moves the wings. */
export function drawFriend(g: CanvasRenderingContext2D, friend: Friend, x: number, y: number, r: number, beat: number, tilt = 0): void {
  if (friend.kind === null) return
  const { light, dark } = friend
  const flap = 0.55 + 0.45 * Math.sin(beat)
  g.save()
  g.translate(x, y)
  g.rotate(tilt)
  const oval = (cx: number, cy: number, rx: number, ry: number, turn = 0) => {
    g.beginPath()
    g.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), turn, 0, TAU)
    g.fill()
  }
  const wing = (cx: number, len: number, wide: number, lean: number) => {
    g.save()
    g.translate(cx, -r * 0.35)
    g.rotate(lean)
    g.scale(1, 0.35 + 0.65 * flap)
    oval(0, -len * 0.55, wide, len * 0.6)
    g.restore()
  }
  switch (friend.kind) {
    case "moth":
      g.fillStyle = dark
      wing(-r * 0.35, r * 1.5, r * 0.75, -0.55)
      g.fillStyle = light
      wing(r * 0.05, r * 1.9, r * 0.9, -0.15)
      g.fillStyle = dark
      g.globalAlpha = 0.7
      oval(-r * 0.12, -r * (0.6 + 0.75 * flap), r * 0.28, r * 0.26 * (0.4 + flap * 0.6))
      g.globalAlpha = 1
      break
    case "bee":
      g.fillStyle = "rgba(255, 255, 255, 0.75)"
      wing(-r * 0.3, r * 1.2, r * 0.45, -0.6)
      wing(r * 0.05, r * 1.4, r * 0.5, -0.1)
      break
    case "dragonfly":
      g.fillStyle = "rgba(255, 255, 255, 0.6)"
      wing(-r * 0.2, r * 2, r * 0.36, -0.75)
      wing(r * 0.1, r * 2.1, r * 0.38, -0.05)
      g.fillStyle = dark
      oval(-r * 1.3, r * 0.08, r * 1.5, r * 0.2, -0.06)
      break
    case "ladybird":
      g.fillStyle = "rgba(255, 255, 255, 0.55)"
      wing(-r * 0.3, r * 1.3, r * 0.5, -0.7)
      break
  }
  // The body, and the head with its eye and feelers.
  g.fillStyle = friend.kind === "ladybird" ? light : friend.kind === "moth" ? "#fff6e6" : light
  oval(0, 0, r, r * (friend.kind === "dragonfly" ? 0.5 : friend.kind === "ladybird" ? 0.78 : 0.62))
  g.fillStyle = dark
  if (friend.kind === "bee") for (const at of [-0.45, 0.1]) oval(at * r, 0, r * 0.15, r * 0.56)
  if (friend.kind === "ladybird") {
    for (const [dx, dy] of [
      [-0.5, -0.15],
      [-0.05, -0.38],
      [-0.1, 0.22],
      [0.35, 0.05],
    ] as const) oval(dx * r, dy * r, r * 0.17, r * 0.17)
  }
  g.fillStyle = friend.kind === "moth" ? light : dark
  oval(r * 0.95, -r * 0.08, r * 0.48, r * 0.46)
  g.strokeStyle = dark
  g.lineWidth = Math.max(1, r * 0.12)
  g.lineCap = "round"
  for (const lean of [0.1, 0.5]) {
    g.beginPath()
    g.moveTo(r * 1.05, -r * 0.45)
    g.quadraticCurveTo(r * (1.1 + lean * 0.5), -r * 1, r * (1.3 + lean), -r * 1.05)
    g.stroke()
  }
  g.fillStyle = "#ffffff"
  oval(r * 1.12, -r * 0.14, r * 0.19, r * 0.21)
  g.fillStyle = "#2a1c3a"
  oval(r * 1.17, -r * 0.13, r * 0.11, r * 0.13)
  g.restore()
}
