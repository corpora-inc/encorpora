// Each way of winning, drawn on a tiny trellis: how to fill a jar, and what an
// animal's three blossoms are for, for a child who does not read.
//
//   m  yours        M  yours, in the row        t  theirs      T  theirs, first of all
//   c  a pine cone  W  the dewdrop, in the row  C  yours, in the row and in the corner
//   g  a place where yours would finish it      x  a place where theirs would
//   p  yours, being pulled out

import { drawAnimal, STILL } from "./critters.ts"
import { drawFruit, type FruitSet } from "./fruit.ts"
import type { IconName } from "./icons.ts"
import { blossom, roundRect } from "./shapes.ts"

type Ctx = CanvasRenderingContext2D
/** Four rows of five, from the top; and in the corner a number, or a small picture. */
type Way = { readonly rows: readonly [string, string, string, string]; readonly badge?: string; readonly icon?: IconName; readonly face?: "hoolow" | "nodkin" }

const LEVEL = [".....", ".....", "MMMM.", "ttmtt"] as const
const LOW = [".....", ".....", "....t", "MMMMt"] as const
const TOWER = ["..M..", "t.M..", "t.M..", "t.Mt."] as const

export const WAYS: Readonly<Record<string, Way>> = {
  level: { rows: LEVEL },
  tower: { rows: TOWER },
  slope: { rows: ["...M.", "..Mt.", ".Mtm.", "Mtmt."] },
  floor: { rows: [".....", ".....", "..t.t", "MMMMt"] },
  top: { rows: ["MMMM.", "ttmt.", "mtmtt", "ttmtm"] },
  corner: { rows: ["....M", "....M", "...tM", "..ttC"] },
  quick: { rows: [".....", ".....", "m.m.t", "MMMMt"], badge: "6" },
  slow: { rows: ["tMmtm", "mtMmt", "tmtMt", "mttmM"], badge: "30" },
  second: { rows: ["..M..", "..M..", "..M..", "T.M.."] },
  alone: { rows: LEVEL, icon: "alone" },
  trap: { rows: [".....", ".....", "gMMMg", "ttmtt"] },
  close: { rows: ["....M", "....M", "....M", "tttxM"] },
  twice: { rows: ["..M..", "..M..", "..M..", "MMMM."] },
  long: { rows: [".....", ".....", "t.t.m", "MMMMM"], badge: "+1" },
  shared: { rows: ["mtmtm", "mtmtm", "tmtmt", "tmtmt"] },
  cones: { rows: [".....", ".....", "MMMM.", "cctcm"] },
  pull: { rows: TOWER, icon: "pull" },
  pulled: { rows: [".....", "...M.", "MMM..", "ttmp."] },
  wild: { rows: LEVEL, icon: "wild" },
  dewdrop: { rows: [".....", ".....", "MMWM.", "ttmtt"] },
  wide: { rows: [".....", ".....", "t.t.m", "MMMMM"], icon: "wide" },
  mix: { rows: LEVEL, icon: "mix" },
  friend: { rows: LOW, badge: "10", face: "nodkin" },
  owl: { rows: LOW, face: "hoolow" },
}

/** Draw the way named `id` in a square of side `s`. */
export function drawWay(g: Ctx, id: string, s: number, fruit: FruitSet, paint: (g: Ctx, name: IconName, s: number) => void): void {
  const way = WAYS[id]
  if (!way) return
  const cell = (s * 0.94) / 5
  const x0 = s * 0.03
  const y0 = s * 0.12
  roundRect(g, 0, y0 - s * 0.04, s, cell * 4 + s * 0.08, s * 0.08)
  g.fillStyle = "#5a3a22"
  g.fill()
  for (const [r, row] of way.rows.entries()) {
    for (const [c, what] of [...row].entries()) {
      const x = x0 + (c + 0.5) * cell
      const y = y0 + (r + 0.5) * cell
      g.fillStyle = "rgba(255, 226, 180, 0.2)"
      g.beginPath()
      g.arc(x, y, cell * 0.4, 0, Math.PI * 2)
      g.fill()
      if (what === "C") {
        g.strokeStyle = "#ffcf4a"
        g.lineWidth = s * 0.03
        g.strokeRect(x - cell * 0.5, y - cell * 0.5, cell, cell)
      }
      if ("mMCp".includes(what)) drawFruit(g, fruit, "mine", x, y, cell * 0.96)
      else if ("tT".includes(what)) drawFruit(g, fruit, "theirs", x, y, cell * 0.96)
      else if (what === "c") drawFruit(g, fruit, "cone", x, y, cell * 0.96)
      else if (what === "W") drawFruit(g, fruit, "wild", x, y, cell * 0.96)
      else if (what === "g" || what === "x") {
        g.setLineDash([cell * 0.2, cell * 0.14])
        g.strokeStyle = what === "g" ? "#fff3f8" : "#ffc93c"
        g.lineWidth = s * 0.026
        g.beginPath()
        g.arc(x, y, cell * 0.38, 0, Math.PI * 2)
        g.stroke()
        g.setLineDash([])
      }
      // The row itself is in flower.
      if ("MCW".includes(what)) {
        g.strokeStyle = "#fffbe8"
        g.lineWidth = s * 0.022
        g.beginPath()
        g.arc(x, y, cell * 0.47, 0, Math.PI * 2)
        g.stroke()
        blossom(g, x + cell * 0.32, y - cell * 0.32, cell * 0.24, "#fff3f8", "#ffc845")
      }
      if (what === "T") number(g, "1", x + cell * 0.1, y + cell * 0.1, cell * 0.9)
      if (what === "p") {
        g.fillStyle = "#e8505f"
        g.beginPath()
        g.moveTo(x - cell * 0.42, y + cell * 0.3)
        g.lineTo(x + cell * 0.42, y + cell * 0.3)
        g.lineTo(x, y + cell * 0.95)
        g.fill()
      }
    }
  }
  const at = s * 0.62
  if (way.face) {
    g.save()
    g.translate(s * 0.02, 0)
    drawAnimal(g, way.face, s * 0.26, s * 0.3, s * 0.15, { ...STILL, mood: way.face === "nodkin" ? "sleepy" : "calm" })
    g.restore()
  }
  if (way.icon) {
    g.save()
    g.translate(at, 0)
    g.fillStyle = "#fff8ea"
    g.beginPath()
    g.arc(s * 0.19, s * 0.19, s * 0.2, 0, Math.PI * 2)
    g.fill()
    g.translate(s * 0.04, s * 0.04)
    paint(g, way.icon, s * 0.3)
    g.restore()
  }
  if (way.badge) number(g, way.badge, s * 0.8, s * 0.2, s * 0.4)
}

/** A number on a round paper label. */
function number(g: Ctx, text: string, x: number, y: number, size: number): void {
  g.fillStyle = "#fff8ea"
  g.strokeStyle = "#43264f"
  g.lineWidth = size * 0.07
  g.beginPath()
  g.arc(x, y, size * 0.46, 0, Math.PI * 2)
  g.fill()
  g.stroke()
  g.fillStyle = "#43264f"
  g.font = `900 ${size * (text.length > 1 ? 0.52 : 0.7)}px system-ui, sans-serif`
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.fillText(text, x, y + size * 0.04)
}
