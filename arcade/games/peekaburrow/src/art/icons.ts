// The small signs on buttons and badges, in the same hand as the pictures.

import { drawHat } from "./folk.ts"
import { blob, box, type G, heart, INK, leaf, oval, poly, seg, shape, star, stroke } from "./pen.ts"

export type IconName = "play" | "again" | "menu" | "close" | "home" | "next" | "lock" | "daisy" | "daisy-off" | "daisy-gold" | "lantern" | "lantern-off" | "flower" | "hills" | "friends" | "walk" | "today" | "village" | "looks" | "book" | "clock" | "parcel" | "check" | "moon" | "sun" | "door" | "pair" | "streak" | "nap" | "star" | "heart" | "ajar"

/** A "#rrggbb" ink, thinned: what is not lit, or not won yet, is drawn in the page's own ink. */
const tint = (ink: string, a: number) => `${ink}${Math.round(a * 255).toString(16).padStart(2, "0")}`

/** A daisy in the -1..1 box with `keep` of its nine petals; `loose`: how far the next one has fallen, 0 to 1; `slack`: how far the last one kept has slipped out, and holds. */
export function drawDaisy(g: G, keep: number, ink: string, loose: number | null = null, slack = 0): void {
  for (let i = 0; i < 9; i++) {
    g.save()
    g.rotate((i * Math.PI * 2) / 9)
    if (slack > 0 && i === keep - 1) {
      g.translate(slack * 0.16, -slack * 0.34)
      g.rotate(slack * 0.5)
    }
    if (i < keep) oval(g, 0, -0.62, 0.23, 0.38, "#ffffff", 0.075)
    else oval(g, 0, -0.62, 0.23, 0.38, tint(ink, 0.12), 0.05, 0, tint(ink, 0.25))
    g.restore()
  }
  oval(g, 0, 0, 0.38, 0.38, keep > 0 ? "#ffc23a" : tint(ink, 0.14), 0.08, 0, keep > 0 ? INK : tint(ink, 0.3))
  if (loose === null || loose >= 1) return
  // The petal let go: it swings as it comes down.
  const a = (keep * Math.PI * 2) / 9
  g.save()
  g.globalAlpha *= Math.min(1, (1 - loose) * 3)
  g.translate(Math.sin(a) * 0.62 + Math.sin(loose * 9) * 0.5, -Math.cos(a) * 0.62 + loose * loose * 4.6)
  g.rotate(a + Math.sin(loose * 9 + 1) * 1.1)
  oval(g, 0, 0, 0.23, 0.38, "#ffffff", 0.075)
  g.restore()
}

/** Draw a sign in a box of s by s. `ink` colors the plain ones. */
export function paintIcon(g: G, name: IconName, s: number, ink = "#fff6e0"): void {
  g.save()
  g.translate(s / 2, s / 2)
  g.scale(s / 2.2, s / 2.2)
  const L = 0.09
  switch (name) {
    case "play":
      shape(g, ink, (p) => {
        p.moveTo(-0.5, -0.72)
        p.lineTo(0.75, 0)
        p.lineTo(-0.5, 0.72)
        p.closePath()
      }, 0.24, ink)
      break
    case "next":
      stroke(g, (p) => {
        p.moveTo(-0.3, -0.62)
        p.lineTo(0.36, 0)
        p.lineTo(-0.3, 0.62)
      }, 0.28, ink)
      break
    case "again":
      stroke(g, (p) => p.arc(0, 0.05, 0.62, -0.5, 4.3), 0.24, ink)
      poly(g, [[0.32, -0.62], [0.92, -0.56], [0.6, -0.02]], ink, 0.06, ink)
      break
    case "menu":
      for (const y of [-0.5, 0, 0.5]) seg(g, -0.6, y, 0.6, y, 0.24, ink)
      break
    case "close":
      seg(g, -0.5, -0.5, 0.5, 0.5, 0.26, ink)
      seg(g, 0.5, -0.5, -0.5, 0.5, 0.26, ink)
      break
    case "home":
      poly(g, [[-0.88, 0.02], [0, -0.78], [0.88, 0.02]], ink, 0.14, ink)
      box(g, -0.56, -0.02, 1.12, 0.78, 0.1, ink, 0.06, ink)
      box(g, -0.17, 0.28, 0.34, 0.52, 0.08, "rgba(0,0,0,0.45)", 0)
      break
    case "check":
      stroke(g, (p) => {
        p.moveTo(-0.6, 0.02)
        p.lineTo(-0.14, 0.5)
        p.lineTo(0.64, -0.5)
      }, 0.28, ink)
      break
    case "lock":
      stroke(g, (p) => p.arc(0, -0.2, 0.36, Math.PI, 0), 0.2, ink)
      box(g, -0.6, -0.16, 1.2, 0.92, 0.18, ink, 0)
      oval(g, 0, 0.24, 0.13, 0.17, "rgba(0,0,0,0.45)", 0)
      break
    case "daisy-gold": {
      // Double-petaled, so it is another flower without its color.
      for (let i = 0; i < 9; i++) {
        g.save()
        g.rotate((i * Math.PI * 2) / 9)
        oval(g, 0, -0.64, 0.24, 0.38, "#ffc62e", 0.075)
        g.restore()
      }
      for (let i = 0; i < 6; i++) {
        g.save()
        g.rotate(((i + 0.5) * Math.PI) / 3)
        oval(g, 0, -0.36, 0.17, 0.25, "#fff0a8", 0.06)
        g.restore()
      }
      oval(g, 0, 0, 0.26, 0.26, "#d9702b", 0.07)
      break
    }
    case "daisy":
    case "daisy-off": {
      const on = name === "daisy"
      for (let i = 0; i < 9; i++) {
        g.save()
        g.rotate((i * Math.PI * 2) / 9)
        oval(g, 0, -0.62, 0.23, 0.38, on ? "#ffffff" : tint(ink, 0.1), on ? 0.075 : 0.07, 0, on ? INK : tint(ink, 0.42))
        g.restore()
      }
      oval(g, 0, 0, 0.38, 0.38, on ? "#ffc23a" : tint(ink, 0.1), on ? 0.08 : 0.07, 0, on ? INK : tint(ink, 0.42))
      break
    }
    case "lantern":
    case "lantern-off": {
      const on = name === "lantern"
      const line = on ? INK : tint(ink, 0.42)
      stroke(g, (p) => p.arc(0, -0.62, 0.3, Math.PI, 0), L, line)
      box(g, -0.48, -0.5, 0.96, 1.08, 0.18, on ? "#ffe08a" : tint(ink, 0.08), L, line)
      if (on) shape(g, "#ff8a2e", (p) => {
        p.moveTo(0, -0.34)
        p.quadraticCurveTo(0.42, 0.12, 0, 0.4)
        p.quadraticCurveTo(-0.42, 0.12, 0, -0.34)
      }, 0)
      box(g, -0.6, 0.54, 1.2, 0.26, 0.1, on ? "#4b7f77" : tint(ink, 0.16), L, line)
      box(g, -0.5, -0.66, 1, 0.22, 0.08, on ? "#4b7f77" : tint(ink, 0.16), L, line)
      break
    }
    case "flower":
      stroke(g, (p) => {
        p.moveTo(0, 0.95)
        p.lineTo(0, 0)
      }, 0.13, "#4f9145")
      leaf(g, 0, 0.75, 0.55, 0.2, -0.6, "#6bb34a", 0.06)
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2
        oval(g, Math.cos(a) * 0.38, -0.32 + Math.sin(a) * 0.38, 0.3, 0.3, "#ff8fae", 0.075)
      }
      oval(g, 0, -0.32, 0.24, 0.24, "#ffd042", 0.07)
      break
    case "heart":
      heart(g, 0, 0.05, 0.78, "#ff6f8e", 0.12)
      break
    case "ajar":
      shape(g, "#fbe0a4", (p) => {
        p.moveTo(-0.5, 0.8)
        p.lineTo(-0.5, -0.1)
        p.ellipse(0.1, -0.1, 0.6, 0.66, 0, Math.PI, 0)
        p.lineTo(0.7, 0.8)
        p.closePath()
      }, L * 1.3)
      poly(g, [[-0.5, 0.8], [-0.5, -0.14], [-0.86, -0.5], [-0.86, 0.98]], "#d8495a", L * 1.2)
      for (const x of [-0.04, 0.3]) oval(g, x, 0.02, 0.08, 0.1, INK, 0)
      break
    case "door":
    case "hills":
      if (name === "hills") {
        shape(g, "#6fb257", (p) => {
          p.moveTo(-1.05, 0.85)
          p.quadraticCurveTo(-0.8, -0.95, 0.1, -0.9)
          p.quadraticCurveTo(0.95, -0.8, 1.05, 0.85)
          p.closePath()
        }, L)
      }
      for (const [x, y, k, c] of name === "hills" ? ([[-0.42, 0.4, 0.62, "#d8495a"], [0.45, 0.4, 0.62, "#f0ad35"], [0.02, -0.38, 0.5, "#2f9c98"]] as const) : ([[0, 0, 1.2, "#d8495a"]] as const)) {
        shape(g, c, (p) => {
          p.moveTo(x - 0.4 * k, y + 0.65 * k)
          p.lineTo(x - 0.4 * k, y - 0.15 * k)
          p.arc(x, y - 0.15 * k, 0.4 * k, Math.PI, 0)
          p.lineTo(x + 0.4 * k, y + 0.65 * k)
          p.closePath()
        }, L)
        oval(g, x + 0.2 * k, y + 0.2 * k, 0.07, 0.07, "#ffe08a", 0)
      }
      break
    case "friends":
      for (const [x, c, e] of [[-0.42, "#ffd84a", 0], [0.44, "#ea7a35", 1]] as const) {
        if (e) for (const s of [-1, 1]) poly(g, [[x + s * 0.42, -0.1], [x + s * 0.4, -0.72], [x + s * 0.06, -0.36]], c, L)
        else leaf(g, x, -0.42, 0.4, 0.16, -1.5, c, L)
        oval(g, x, 0.12, 0.5, 0.52, c, L)
        for (const s of [-1, 1]) oval(g, x + s * 0.18, 0.02, 0.07, 0.09, INK, 0)
        if (e) oval(g, x, 0.24, 0.09, 0.07, INK, 0)
        else oval(g, x, 0.26, 0.2, 0.11, "#f58a2e", 0.05)
      }
      break
    case "walk":
      seg(g, -0.62, 1, -0.62, -0.75, 0.13, "#8a5a34")
      seg(g, -0.62, -0.72, 0.18, -0.72, 0.13, "#8a5a34")
      oval(g, 0.2, 0.08, 0.78, 0.78, "rgba(255,214,120,0.35)", 0)
      box(g, -0.18, -0.42, 0.76, 0.92, 0.14, "#ffe08a", L)
      shape(g, "#ff8a2e", (p) => {
        p.moveTo(0.2, -0.24)
        p.quadraticCurveTo(0.5, 0.12, 0.2, 0.32)
        p.quadraticCurveTo(-0.1, 0.12, 0.2, -0.24)
      }, 0)
      box(g, -0.28, -0.56, 0.96, 0.2, 0.06, "#4b7f77", L)
      box(g, -0.28, 0.44, 0.96, 0.2, 0.06, "#4b7f77", L)
      break
    case "today":
      box(g, -0.82, -0.7, 1.64, 1.56, 0.2, "#fff6e0", L)
      box(g, -0.82, -0.7, 1.64, 0.46, 0.18, "#d8495a", L)
      for (const x of [-0.4, 0.4]) seg(g, x, -0.92, x, -0.56, 0.14)
      heart(g, 0, 0.3, 0.4, "#ff8fae", 0.07)
      break
    case "village":
      for (const [x, w, y, c] of [[-0.48, 0.42, -0.1, "#5aa3d4"], [0.42, 0.52, -0.3, "#d8495a"]] as const) {
        box(g, x - w * 0.8, y + 0.1, w * 1.6, 0.8 - y, 0.06, "#fff1d6", L)
        poly(g, [[x - w * 1.12, y + 0.18], [x, y - 0.56], [x + w * 1.12, y + 0.18]], c, L)
        box(g, x - 0.13, 0.36, 0.26, 0.44, 0.1, "#8a5a34", 0.05)
      }
      break
    case "looks":
      g.translate(0, 0.42)
      g.scale(1.25, 1.25)
      drawHat(g, "party")
      break
    case "book":
      for (const s of [-1, 1]) shape(g, "#fff6e0", (p) => {
        p.moveTo(0, -0.46)
        p.quadraticCurveTo(s * 0.5, -0.75, s * 0.98, -0.52)
        p.lineTo(s * 0.98, 0.58)
        p.quadraticCurveTo(s * 0.5, 0.36, 0, 0.66)
        p.closePath()
      }, L)
      heart(g, -0.5, 0, 0.2, "#d8495a")
      star(g, 0.5, 0, 0.26, "#f0ad35", 0)
      break
    case "clock":
      oval(g, 0, 0, 0.82, 0.82, "#fff6e0", L)
      seg(g, 0, 0, 0, -0.46, 0.13)
      seg(g, 0, 0, 0.34, 0.12, 0.13)
      break
    case "parcel":
      box(g, -0.8, -0.3, 1.6, 1.1, 0.12, "#c98a4e", L)
      box(g, -0.9, -0.52, 1.8, 0.4, 0.1, "#dba468", L)
      box(g, -0.13, -0.52, 0.26, 1.32, 0, "#d8495a", 0.04)
      for (const s of [-1, 1]) blob(g, [[0, -0.55], [s * 0.3, -0.98], [s * 0.66, -0.86], [s * 0.5, -0.55]], "#d8495a", 0.07)
      break
    case "moon":
      shape(g, "#ffe9b0", (p) => {
        p.arc(0, 0, 0.8, 0.7, 5.2)
        p.quadraticCurveTo(-0.3, -0.05, 0.61, 0.52)
      }, L)
      break
    case "sun":
      star(g, 0, 0, 1, "#ffc93f", L, 0.7, 10)
      oval(g, 0, 0, 0.42, 0.42, "#fff0a8", 0)
      break
    case "pair":
      for (const x of [-0.42, 0.42]) {
        shape(g, "#f7d798", (p) => {
          p.moveTo(x - 0.36, 0.7)
          p.lineTo(x - 0.36, -0.25)
          p.arc(x, -0.25, 0.36, Math.PI, 0)
          p.lineTo(x + 0.36, 0.7)
          p.closePath()
        }, L)
        heart(g, x, 0.12, 0.2, "#d8495a")
      }
      break
    case "streak":
      star(g, 0, 0.04, 1, "#ffd042", L)
      break
    case "nap":
      for (const [x, y, k] of [[-0.45, 0.45, 0.32], [0.32, -0.3, 0.48]] as const) stroke(g, (p) => {
        p.moveTo(x - k, y - k)
        p.lineTo(x + k, y - k)
        p.lineTo(x - k, y + k)
        p.lineTo(x + k, y + k)
      }, 0.17, ink)
      break
    case "star":
      star(g, 0, 0.04, 0.9, ink, 0)
      break
  }
  g.restore()
}

/** Nod, a dormouse, on his cushion. `mood`: asleep, stirring (ready to be woken), or yawning. Drawn 2 wide by 1.4 tall. */
export function drawNod(g: G, mood: "asleep" | "ready" | "yawn"): void {
  const fur = "#d99a5e"
  const pale = "#ffe6c2"
  // The cushion.
  blob(g, [[-1.02, 0.42], [-0.9, 0.24], [0, 0.32], [0.9, 0.24], [1.02, 0.42], [0.9, 0.68], [0, 0.72], [-0.9, 0.68]], "#8d5fb5", 0.045)
  for (const x of [-0.98, 0.98]) oval(g, x, 0.44, 0.07, 0.07, "#ffd042", 0.03)
  // The tail, curled round.
  stroke(g, (p) => {
    p.moveTo(0.62, 0.3)
    p.bezierCurveTo(1.05, 0.12, 0.92, -0.44, 0.5, -0.36)
  }, 0.27)
  stroke(g, (p) => {
    p.moveTo(0.62, 0.3)
    p.bezierCurveTo(1.05, 0.12, 0.92, -0.44, 0.5, -0.36)
  }, 0.18, "#e8b57c")
  oval(g, 0.2, 0.06, 0.58, 0.38, fur, 0.045)
  oval(g, 0.16, 0.24, 0.4, 0.2, pale, 0)
  // The head.
  for (const x of [-0.62, -0.14]) {
    oval(g, x, -0.3, 0.17, 0.17, fur, 0.045)
    oval(g, x, -0.3, 0.09, 0.09, "#f3a9a4", 0)
  }
  oval(g, -0.38, 0.02, 0.42, 0.36, fur, 0.045)
  oval(g, -0.4, 0.17, 0.24, 0.17, pale, 0)
  oval(g, -0.42, 0.06, 0.06, 0.045, INK, 0)
  for (const s of [-1, 1]) {
    const x = -0.4 + s * 0.19
    if (mood === "asleep") stroke(g, (p) => p.arc(x, -0.05, 0.075, 0.2, Math.PI - 0.2), 0.045)
    else if (mood === "yawn") stroke(g, (p) => p.arc(x, 0, 0.075, Math.PI + 0.2, -0.2), 0.045)
    else if (s < 0) {
      oval(g, x, -0.05, 0.075, 0.09, INK, 0)
      oval(g, x - 0.02, -0.08, 0.025, 0.03, "#ffffff", 0)
    } else {
      // One eye open first.
      oval(g, x, -0.04, 0.075, 0.09, INK, 0)
      oval(g, x - 0.02, -0.07, 0.025, 0.03, "#ffffff", 0)
      shape(g, fur, (p) => {
        p.ellipse(x, -0.06, 0.1, 0.11, 0, Math.PI, 0)
        p.closePath()
      }, 0.02)
    }
    oval(g, -0.4 + s * 0.3, 0.12, 0.07, 0.05, "rgba(240,100,90,0.4)", 0)
  }
  if (mood === "yawn") oval(g, -0.42, 0.21, 0.1, 0.12, "#a63a4a", 0.04)
  else stroke(g, (p) => p.arc(-0.42, 0.13, 0.06, 0.4, Math.PI - 0.4), 0.035)
  for (const x of [-0.62, -0.3]) oval(g, x, 0.4, 0.11, 0.075, pale, 0.04)
}
