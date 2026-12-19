// The arenas as places: the floor and its surroundings drawn once into a
// canvas for a zoom, and what moves on the floor (water, belts, wind, the
// spoon, mushrooms and stumps) drawn each frame.

import { type Arena, type ArenaId, edgeDistance } from "../sim/arenas.ts"
import { ellipseAt, type Scenery as Palette } from "./theme.ts"
import { PLACES } from "./theme.ts"
import { project, TILT, toAxes, type View } from "./view.ts"

/** World points round the arena's edge, `pad` metres out (negative: in). */
export function outline(arena: Arena, pad = 0, scale = 1, n = 160): [number, number][] {
  const pts: [number, number][] = []
  if (arena.shape === "oval") {
    const a = (arena.w / 2) * scale + pad
    const b = (arena.d / 2) * scale + pad
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2
      pts.push([Math.cos(t) * a, Math.sin(t) * b])
    }
    return pts
  }
  const hw = (arena.w / 2) * scale + pad
  const hd = (arena.d / 2) * scale + pad
  const c = Math.max(0.05, arena.corner * scale + pad)
  const corners: [number, number, number][] = [
    [hw - c, hd - c, 0],
    [-hw + c, hd - c, Math.PI / 2],
    [-hw + c, -hd + c, Math.PI],
    [hw - c, -hd + c, (3 * Math.PI) / 2],
  ]
  const per = Math.max(4, Math.round(n / 4))
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= per; i++) {
      const t = start + (i / per) * (Math.PI / 2)
      pts.push([cx + Math.cos(t) * c, cy + Math.sin(t) * c])
    }
  }
  return pts
}

function tracePath(g: CanvasRenderingContext2D, pts: readonly [number, number][], map: (x: number, y: number) => [number, number]): void {
  g.beginPath()
  pts.forEach(([x, y], i) => {
    const [px, py] = map(x, y)
    if (i === 0) g.moveTo(px, py)
    else g.lineTo(px, py)
  })
  g.closePath()
}

/** A seeded scatter, the same every time a floor is drawn. */
function scatter(seed: number, n: number, f: (rand: () => number, i: number) => void): void {
  let s = seed
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  for (let i = 0; i < n; i++) f(rand, i)
}

export type Floor = { readonly canvas: HTMLCanvasElement; readonly a0: number; readonly b0: number; readonly scale: number; readonly turned: boolean; readonly ratio: number; readonly id: ArenaId; readonly arena: Arena }

const MARGIN = 8

/** The still floor for a zoom: the arena, its edge and what lies around it. */
/**
 * The still floor, painted once at the closest zoom the camera uses and drawn
 * scaled for any zoom between (the camera moves in and out with the fight).
 */
export function makeFloor(arena: Arena, scale: number, turned: boolean, ratio: number): Floor {
  const pal = PLACES[arena.id]
  const across = (turned ? arena.d : arena.w) + MARGIN * 2
  const down = (turned ? arena.w : arena.d) + MARGIN * 2
  const canvas = document.createElement("canvas")
  // Soft grass and ice lose nothing at a lower resolution; a phone's memory is spared.
  const r = Math.min(ratio, 1.6, 4096 / (across * scale), 4096 / (down * scale * TILT))
  canvas.width = Math.ceil(across * scale * r)
  canvas.height = Math.ceil(down * scale * TILT * r)
  const g = canvas.getContext("2d") as CanvasRenderingContext2D
  g.scale(r, r)
  const a0 = -across / 2
  const b0 = -down / 2
  const map = (x: number, y: number): [number, number] => {
    const [a, b] = toAxes(turned, x, y)
    return [(a - a0) * scale, (b - b0) * scale * TILT]
  }
  const W = across * scale
  const H = down * scale * TILT
  paintSurround(g, arena, pal, W, H, scale, map)
  // The edge: a raised wall, an icy lip, or a cloud bank.
  const lip = arena.edge === "wall" ? 0.75 : 0.35
  const rise = arena.edge === "wall" ? scale * 0.42 : scale * 0.16
  g.save()
  g.translate(0, rise)
  tracePath(g, outline(arena, lip), map)
  g.fillStyle = pal.edgeSide
  g.fill()
  g.restore()
  tracePath(g, outline(arena, lip), map)
  g.fillStyle = pal.edgeTop
  g.fill()
  if (arena.edge === "wall") {
    // Bumps along the top: hedge leaves, bricks.
    const pts = outline(arena, lip * 0.5, 1, 90)
    for (const [x, y] of pts) {
      const [px, py] = map(x, y)
      g.fillStyle = pal.edgeDetail
      ellipseAt(g, px, py - scale * 0.06, scale * 0.34, scale * 0.22)
      g.fill()
    }
  }
  // The floor.
  g.save()
  tracePath(g, outline(arena, 0), map)
  g.clip()
  g.fillStyle = pal.floor
  g.fillRect(0, 0, W, H)
  paintFloor(g, arena, pal, scale, map)
  // A soft shade along the edge, inside.
  g.lineWidth = scale * 0.7
  g.strokeStyle = pal.floorShade
  tracePath(g, outline(arena, 0.05), map)
  g.stroke()
  g.restore()
  // Belts.
  for (const belt of arena.belts) {
    const corners: [number, number][] = [
      [belt.x - belt.w / 2, belt.y - belt.d / 2],
      [belt.x + belt.w / 2, belt.y - belt.d / 2],
      [belt.x + belt.w / 2, belt.y + belt.d / 2],
      [belt.x - belt.w / 2, belt.y + belt.d / 2],
    ]
    tracePath(g, corners, map)
    g.fillStyle = "#3b3f4a"
    g.fill()
    g.lineWidth = scale * 0.12
    g.strokeStyle = "#a9b0bd"
    g.stroke()
    for (const end of [-1, 1]) {
      const [p, q] = [map(belt.x + (end * belt.w) / 2, belt.y - belt.d / 2), map(belt.x + (end * belt.w) / 2, belt.y + belt.d / 2)]
      g.strokeStyle = "#ffcf3a"
      g.lineWidth = scale * 0.22
      g.beginPath()
      g.moveTo(p[0], p[1])
      g.lineTo(q[0], q[1])
      g.stroke()
    }
  }
  return { canvas, a0, b0, scale, turned, ratio: r, id: arena.id, arena }
}

function paintSurround(g: CanvasRenderingContext2D, arena: Arena, pal: Palette, W: number, H: number, scale: number, map: (x: number, y: number) => [number, number]): void {
  const grad = g.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, pal.outsideTop)
  grad.addColorStop(1, pal.outsideBottom)
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  const rx = arena.w / 2 + MARGIN
  const ry = arena.d / 2 + MARGIN
  if (arena.id === "green" || arena.id === "bloom") {
    // Grass tufts and flowers, never on the floor itself.
    scatter(arena.id === "green" ? 11 : 23, 260, (rand) => {
      const x = (rand() * 2 - 1) * rx
      const y = (rand() * 2 - 1) * ry
      if (edgeDistance(arena, x, y) < 1.2) return
      const [px, py] = map(x, y)
      const kind = rand()
      if (kind < 0.55) {
        g.strokeStyle = pal.outsideDetail
        g.lineWidth = Math.max(1, scale * 0.05)
        g.beginPath()
        g.moveTo(px - scale * 0.1, py)
        g.lineTo(px - scale * 0.16, py - scale * 0.22)
        g.moveTo(px, py)
        g.lineTo(px, py - scale * 0.28)
        g.moveTo(px + scale * 0.1, py)
        g.lineTo(px + scale * 0.17, py - scale * 0.2)
        g.stroke()
      } else {
        const cols = arena.id === "bloom" ? ["#ff8fc0", "#ffffff", "#ffd24a", "#c49bff"] : ["#ffffff", "#ffe066", "#ff9ab8"]
        g.fillStyle = cols[Math.floor(rand() * cols.length)] as string
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2
          ellipseAt(g, px + Math.cos(a) * scale * 0.09, py + Math.sin(a) * scale * 0.06, scale * 0.07, scale * 0.05)
          g.fill()
        }
        g.fillStyle = "#ffcf3a"
        ellipseAt(g, px, py, scale * 0.05, scale * 0.04)
        g.fill()
      }
    })
    if (arena.id === "bloom") {
      // Big hedges and trees round the garden.
      scatter(5, 40, (rand) => {
        const x = (rand() * 2 - 1) * rx
        const y = (rand() * 2 - 1) * ry
        if (edgeDistance(arena, x, y) < 2.5) return
        const [px, py] = map(x, y)
        const s = scale * (0.8 + rand() * 0.8)
        g.fillStyle = "rgba(10,40,20,0.25)"
        ellipseAt(g, px, py + s * 0.2, s, s * 0.4)
        g.fill()
        g.fillStyle = "#3e9a4c"
        ellipseAt(g, px, py - s * 0.3, s, s * 0.75)
        g.fill()
        g.fillStyle = "#5cbf61"
        ellipseAt(g, px - s * 0.25, py - s * 0.5, s * 0.5, s * 0.4)
        g.fill()
      })
    }
  } else if (arena.id === "pond") {
    // Snowy banks far off, water close in.
    const water = g.createRadialGradient(W / 2, H / 2, scale * 4, W / 2, H / 2, Math.max(W, H) * 0.6)
    water.addColorStop(0, "#58b4ef")
    water.addColorStop(0.55, "#2f86cf")
    water.addColorStop(1, "#1f5fa6")
    g.fillStyle = water
    g.fillRect(0, 0, W, H)
    scatter(31, 70, (rand) => {
      const x = (rand() * 2 - 1) * rx
      const y = (rand() * 2 - 1) * ry
      if (edgeDistance(arena, x, y) < 3) return
      const [px, py] = map(x, y)
      g.fillStyle = "rgba(255,255,255,0.18)"
      ellipseAt(g, px, py, scale * (0.3 + rand() * 0.6), scale * 0.08)
      g.fill()
    })
  } else if (arena.id === "clouds") {
    scatter(41, 46, (rand) => {
      const x = (rand() * 2 - 1) * rx
      const y = (rand() * 2 - 1) * ry
      if (edgeDistance(arena, x, y) < 2) return
      const [px, py] = map(x, y)
      const s = scale * (0.6 + rand() * 1.4)
      g.fillStyle = "rgba(255,255,255,0.55)"
      for (const [dx, dy, rr] of [
        [-0.6, 0, 0.5],
        [0, -0.2, 0.7],
        [0.6, 0, 0.5],
      ] as const) {
        ellipseAt(g, px + dx * s, py + dy * s, rr * s, rr * s * 0.6)
        g.fill()
      }
    })
  } else if (arena.id === "factory") {
    // Tiles beyond the walls, and jam jars on shelves.
    g.fillStyle = "rgba(0,0,0,0.08)"
    for (let i = 0; i < 40; i++) {
      for (let j = 0; j < 30; j++) if ((i + j) % 2 === 0) g.fillRect(i * scale * 1.2, j * scale * 1.2 * TILT, scale * 1.2, scale * 1.2 * TILT)
    }
    scatter(53, 34, (rand) => {
      const x = (rand() * 2 - 1) * rx
      const y = (rand() * 2 - 1) * ry
      if (edgeDistance(arena, x, y) < 2) return
      const [px, py] = map(x, y)
      const s = scale * 0.45
      const cols = ["#ff4f7b", "#ff9a2e", "#a874ff", "#45a8ff"]
      g.fillStyle = "rgba(0,0,0,0.2)"
      ellipseAt(g, px, py, s * 0.8, s * 0.3)
      g.fill()
      g.fillStyle = cols[Math.floor(rand() * cols.length)] as string
      g.beginPath()
      g.roundRect(px - s * 0.6, py - s * 1.5, s * 1.2, s * 1.5, s * 0.3)
      g.fill()
      g.fillStyle = "#f4f0e8"
      g.fillRect(px - s * 0.66, py - s * 1.75, s * 1.32, s * 0.35)
      g.fillStyle = "rgba(255,255,255,0.4)"
      g.fillRect(px - s * 0.4, py - s * 1.3, s * 0.2, s * 0.9)
    })
  }
}

function paintFloor(g: CanvasRenderingContext2D, arena: Arena, pal: Palette, scale: number, map: (x: number, y: number) => [number, number]): void {
  const hw = arena.w / 2 + 1
  const hd = arena.d / 2 + 1
  const quad = (x0: number, y0: number, x1: number, y1: number, color: string) => {
    tracePath(
      g,
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      map,
    )
    g.fillStyle = color
    g.fill()
  }
  if (arena.id === "green") {
    // Mowing stripes, then a picnic blanket or two.
    for (let x = -hw; x < hw; x += 2) quad(x, -hd, x + 1, hd, pal.floorDetail)
    for (const [bx, by, bw, bd] of [
      [-8.2, 3.2, 3.6, 2.6],
      [7.4, -3.6, 3.2, 2.4],
    ] as const) {
      const n = 6
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) quad(bx + (i * bw) / n - bw / 2, by + (j * bd) / n - bd / 2, bx + ((i + 1) * bw) / n - bw / 2, by + ((j + 1) * bd) / n - bd / 2, (i + j) % 2 === 0 ? "#ff6b6b" : "#fff3e8")
    }
  } else if (arena.id === "bloom") {
    // A ring of path round the middle mushroom and petals everywhere.
    tracePath(g, outline({ ...arena, shape: "oval", w: 9, d: 6.5 } as Arena, 0, 1, 80), map)
    g.fillStyle = "#f3e3c1"
    g.fill()
    tracePath(g, outline({ ...arena, shape: "oval", w: 7, d: 4.5 } as Arena, 0, 1, 80), map)
    g.fillStyle = pal.floor
    g.fill()
    scatter(7, 160, (rand) => {
      const x = (rand() * 2 - 1) * hw
      const y = (rand() * 2 - 1) * hd
      const [px, py] = map(x, y)
      g.fillStyle = rand() < 0.5 ? "rgba(255,150,190,0.55)" : "rgba(255,255,255,0.5)"
      ellipseAt(g, px, py, scale * 0.09, scale * 0.05, rand() * 3)
      g.fill()
    })
  } else if (arena.id === "pond") {
    // Ice: cracks and glints.
    g.strokeStyle = "rgba(255,255,255,0.8)"
    g.lineWidth = Math.max(1, scale * 0.04)
    scatter(13, 18, (rand) => {
      let x = (rand() * 2 - 1) * hw * 0.8
      let y = (rand() * 2 - 1) * hd * 0.8
      g.beginPath()
      const [px, py] = map(x, y)
      g.moveTo(px, py)
      for (let s = 0; s < 4; s++) {
        x += (rand() * 2 - 1) * 1.4
        y += (rand() * 2 - 1) * 1
        const [qx, qy] = map(x, y)
        g.lineTo(qx, qy)
      }
      g.stroke()
    })
    scatter(17, 60, (rand) => {
      const [px, py] = map((rand() * 2 - 1) * hw, (rand() * 2 - 1) * hd)
      g.fillStyle = "rgba(255,255,255,0.55)"
      ellipseAt(g, px, py, scale * (0.2 + rand() * 0.5), scale * 0.05)
      g.fill()
    })
  } else if (arena.id === "clouds") {
    scatter(19, 70, (rand) => {
      const [px, py] = map((rand() * 2 - 1) * hw, (rand() * 2 - 1) * hd)
      g.fillStyle = rand() < 0.5 ? "rgba(200,220,255,0.45)" : "rgba(255,255,255,0.9)"
      ellipseAt(g, px, py, scale * (0.5 + rand() * 0.9), scale * (0.3 + rand() * 0.4) * TILT)
      g.fill()
    })
  } else if (arena.id === "factory") {
    for (let i = Math.floor(-hw); i < hw; i++) for (let j = Math.floor(-hd); j < hd; j++) if ((i + j) % 2 === 0) quad(i, j, i + 1, j + 1, pal.floorDetail)
    // The jam pot in the middle, under the spoon.
    const [cx, cy] = map(0, 0)
    g.fillStyle = "#b8324a"
    ellipseAt(g, cx, cy, scale * 1.1, scale * 1.1 * TILT)
    g.fill()
    g.fillStyle = "#e2475f"
    ellipseAt(g, cx, cy - scale * 0.05, scale * 0.85, scale * 0.85 * TILT)
    g.fill()
  }
}

/** Draw the cached floor where the view puts it. */
export function drawFloor(g: CanvasRenderingContext2D, floor: Floor, view: View): void {
  const [ox, oy] = project(view, 0, 0)
  const [a0px, b0px] = [ox + floor.a0 * view.scale, oy + floor.b0 * view.scale * TILT]
  const k = view.scale / floor.scale
  g.drawImage(floor.canvas, a0px, b0px, (floor.canvas.width / floor.ratio) * k, (floor.canvas.height / floor.ratio) * k)
}
