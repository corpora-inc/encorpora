// What the look must not do, found on the first run on GitHub.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { SIZES } from "../../../../parts/layout-tool/index.ts"
import { playRooms, titleRooms } from "../../../../parts/shell/index.ts"
import { cluesOf, linesOf } from "../core/logic.ts"
import { kindsOf, type Picture, PICTURES } from "../core/pictures.ts"
import { PONDS, pondAt } from "../core/ponds.ts"
import { pictureFor } from "../core/round.ts"
import { fullSave } from "../full.ts"
import { nextId, SAVE, type SaveData } from "../save.ts"
import { bendOf, drawCreature, drawFirefly, drawMark, drawShore } from "./art.ts"
import { LEAST } from "./app.ts"
import { ENTRANCES, EXITS, LINES, SINKS } from "./manners.ts"
import { clueAt, layTable, readRoom } from "./table.ts"
import { inLane, laneHolds, PICTURE, titlePlan } from "./title.ts"

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8")

test("no rule for a part of a page is named as a screen is: it would lay out the whole screen, and the title's tile", () => {
  // The shell gives a screen its name as a class, and `tile` its id.
  const names = ["home", "book", "strangers", "looks", "swim", "together", "result", "end", "moment"]
  const selectors = css.replace(/\/\*[\s\S]*?\*\//g, "").split(/[{}]/).flatMap((part) => part.split(",")).map((s) => s.trim())
  for (const name of names) assert.deepEqual(selectors.filter((s) => new RegExp(`^\\.${name}(\\.n\\d+)?$`).test(s)), [], name)
  assert.ok(selectors.includes(".leaves"))
})

test("a firefly's light ends inside its icon: the canvas does not cut it square", () => {
  const size = 34
  const draw = (paint: (g: CanvasRenderingContext2D) => void) => {
    let [x, y, s] = [0, 0, 1]
    let most = 0
    const pen = new Proxy({} as Record<string, unknown>, {
      get: (_, k) => {
        if (k === "translate") return (dx: number, dy: number) => ([x, y] = [x + dx * s, y + dy * s])
        if (k === "scale") return (by: number) => (s *= by)
        if (k === "arc") return (ax: number, ay: number, r: number) => (most = Math.max(most, Math.abs(x + ax * s - size / 2) + r * s, Math.abs(y + ay * s - size / 2) + r * s))
        return () => ({ addColorStop: () => {} })
      },
      set: () => true,
    })
    paint(pen as unknown as CanvasRenderingContext2D)
    return most
  }
  for (const reach of [draw((g) => drawMark(g, "hint", size, "#ffffff")), draw((g) => {
    g.translate(size / 2, size / 2)
    drawFirefly(g, size * 0.42, 1, 0.6, 0.98)
  })]) assert.ok(reach > size * 0.3 && reach <= size / 2 + 0.01, `${reach} of ${size / 2}`)
})

test("the layout walk's child meets the pond with the longest name on the title", () => {
  const longest = [...PONDS].sort((a, b) => b.name.length - a.name.length)[0]
  assert.equal(pondAt(47, 99).id, longest?.id)
})

/** A pen that knows where on the screen every point it is given lies. */
function plotter() {
  let m = [1, 0, 0, 1, 0, 0]
  const kept: number[][] = []
  const points: { x: number; y: number }[] = []
  const at = (x: number, y: number) => points.push({ x: (m[0] as number) * x + (m[2] as number) * y + (m[4] as number), y: (m[1] as number) * x + (m[3] as number) * y + (m[5] as number) })
  const by = (b: number[]) => {
    const [a0, a1, a2, a3, a4, a5] = m as [number, number, number, number, number, number]
    const [b0, b1, b2, b3, b4, b5] = b as [number, number, number, number, number, number]
    m = [a0 * b0 + a2 * b1, a1 * b0 + a3 * b1, a0 * b2 + a2 * b3, a1 * b2 + a3 * b3, a0 * b4 + a2 * b5 + a4, a1 * b4 + a3 * b5 + a5]
  }
  const box = (x: number, y: number, w: number, h: number) => {
    for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]] as const) at(px, py)
  }
  const known: Record<string, unknown> = {
    save: () => kept.push([...m]),
    restore: () => (m = kept.pop() ?? m),
    translate: (x: number, y: number) => by([1, 0, 0, 1, x, y]),
    scale: (x: number, y: number) => by([x, 0, 0, y, 0, 0]),
    rotate: (a: number) => by([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]),
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (a: number, b: number, x: number, y: number) => {
      at(a, b)
      at(x, y)
    },
    bezierCurveTo: (a: number, b: number, c: number, d: number, x: number, y: number) => {
      at(a, b)
      at(c, d)
      at(x, y)
    },
    arc: (x: number, y: number, r: number) => box(x - r, y - r, r * 2, r * 2),
    ellipse: (x: number, y: number, rx: number, ry: number) => box(x - rx, y - ry, rx * 2, ry * 2),
    roundRect: box,
    fillRect: box,
  }
  const pen = new Proxy(known, { get: (_, k) => known[k as string] ?? (() => ({ addColorStop: () => {} })), set: () => true })
  return { pen: pen as unknown as CanvasRenderingContext2D, points }
}

test("a creature is never torn: wherever two of its squares meet they are lifted alike, at every moment of its bend", () => {
  for (const p of [...PICTURES, ...["v3x10", "v5x8", "w34x8", "u4x10"].map((id) => pictureFor(id) as Picture)]) {
    const size = 300
    for (let t = 0; t < 1.3; t += 0.09) {
      const lift = bendOf(p, t)
      // A pixel to the side is never more than a pixel up or down.
      for (let x = 0; x <= p.rows.length; x += p.rows.length / size) assert.ok(Math.abs(lift(x + p.rows.length / size) - lift(x)) * (size / p.rows.length) < 1, p.id)
      // And the outline is drawn by that curve alone: each point is where it was at rest, lifted.
      const [rest, bent] = [0, 1].map((bend) => {
        const { pen, points } = plotter()
        drawCreature(pen, p, size, t, { bend, shade: "#000000" })
        return points
      }) as [{ x: number; y: number }[], { x: number; y: number }[]]
      assert.equal(rest.length, bent.length)
      rest.forEach((a, i) => {
        const b = bent[i] as { x: number; y: number }
        const s = size / p.rows.length
        assert.ok(Math.abs(b.y - a.y - lift(a.x / s + p.rows.length / 2) * s) < 0.01 && Math.abs(a.x - b.x) < 0.01, p.id)
      })
      const eyes = p.rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === "e" ? [{ x: x + 0.5, y }] : [])))
      const mid = eyes.reduce((a, e) => a + e.x, 0) / eyes.length
      if (eyes.every((e) => e.y === eyes[0]?.y) && Math.abs(mid - p.rows.length / 2) < 0.01) assert.ok(Math.max(...eyes.map((e) => lift(e.x))) - Math.min(...eyes.map((e) => lift(e.x))) < 0.12, `${p.id}: its eyes come apart`)
    }
  }
})

test("a dozen ways home and more, each out of sight at its end and none with a jump in it", () => {
  assert.ok(Object.keys(EXITS).length >= 14 && Object.keys(ENTRANCES).length >= 5 && SINKS.length >= 6 && LINES.length >= 5)
  const room = { way: 1, off: 300, up: 500, down: 400, size: 250 } as const
  for (const [name, go] of Object.entries(EXITS)) {
    const [first, last] = [go(0, room), go(1, room)]
    assert.ok(Math.hypot(first.x, first.y) < 12 && first.alpha === 1, name)
    assert.ok(Math.abs(last.x) >= 285 || last.y <= -480 || last.y >= 390 || last.alpha < 0.01, `${name} is still there`)
    for (let k = 0; k < 1; k += 0.01) {
      const [a, b] = [go(k, room), go(k + 0.01, room)]
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 45, `${name} jumps at ${k.toFixed(2)}`)
    }
  }
  for (const [name, come] of Object.entries(ENTRANCES)) {
    const end = come(1, room)
    assert.ok(Math.abs(end.x) < 1 && Math.abs(end.y) < 1 && Math.abs(end.turn) < 0.01 && Math.abs(end.wide - 1) < 0.01 && Math.abs(end.tall - 1) < 0.01 && end.alpha === 1, name)
  }
})

test("nothing on any shore stands, floats or falls where the bar is read, at ten sizes", () => {
  for (const { w, h, inset } of SIZES) {
    const { bar, wide } = playRooms(w, h, inset)
    const clear = wide ? { top: 0, left: bar.x + bar.w } : { top: bar.y + bar.h, left: 0 }
    for (const { id } of PONDS)
      for (let t = 0; t < 40; t += 3.7) {
        const { pen, points } = plotter()
        drawShore(pen, w, h, id, t, clear)
        // The first light is a glow on the sky and not a thing: its two points are the corners of the frame.
        // Nor among the numbers: what drifts there is not drawn.
        const solid = points.filter((p) => !(id === "dawn" && (p.y === 0 || Math.abs(p.y - h * 0.4) < 0.01)))
        const meter = wide ? { x: bar.x + bar.w, y: bar.y + 150 } : { x: w, y: bar.y + bar.h }
        assert.ok(solid.every((p) => (wide ? p.x > meter.x || p.y > Math.min(h * 0.45, meter.y) : p.y > meter.y - 1)), `${id} at ${w}x${h}`)
      }
  }
})

test("petals, snow, bubbles and small lights keep off the board and its numbers, at ten sizes", () => {
  for (const { w, h, inset } of SIZES) {
    const { bar, wide, area } = playRooms(w, h, inset)
    for (const name of ["grebe", "otter", "dragonkoi"]) {
      const p = pictureFor(name) as Picture
      const clues = cluesOf(p.rows.length, kindsOf(p))
      const table = layTable(clues, area)
      const board = readRoom(table, clues)
      // Every number is in that room.
      for (const line of linesOf(clues.n)) {
        const count = (line.axis === "row" ? clues.rows : clues.cols)[line.at]?.length ?? 0
        for (let k = 0; k < count; k++) {
          const at = clueAt(table, line, k, count)
          assert.ok(at.x > board.x && at.y > board.y && at.x < board.x + board.w && at.y < board.y + board.h, `${name} at ${w}x${h}`)
        }
      }
      const clear = { ...(wide ? { top: 0, left: bar.x + bar.w } : { top: bar.y + bar.h, left: 0 }), board }
      for (const id of ["plum", "ice", "deep"] as const)
        for (let t = 0; t < 40; t += 2.3) {
          // Small round things only: a stem or a plate of ice under the board is behind it, and hidden.
          const small: { x: number; y: number }[] = []
          const pen = new Proxy({} as Record<string, unknown>, { get: (_, k) => (k === "ellipse" || k === "arc" ? (x: number, y: number) => small.push({ x, y }) : () => ({ addColorStop: () => {} })), set: () => true })
          // The branch is drawn from its own corner: its flowers are at small numbers, near 0, 0.
          drawShore(pen as unknown as CanvasRenderingContext2D, w, h, id, t, clear)
          const inside = small.filter((s) => (id !== "plum" || (Math.abs(s.x) > 16 && s.y > 16)) && s.x > board.x - 5 && s.x < board.x + board.w + 5 && s.y > board.y - 5 && s.y < board.y + board.h + 5)
          assert.ok(id === "deep" ? inside.every((s) => s.x < w * 0.2 || s.x > w * 0.8) : inside.length === 0, `${id} at ${w}x${h}: ${JSON.stringify(inside[0])}`)
        }
    }
  }
})

test("every drawn creature has squares large enough to play at all ten sizes, so everyone can be met on any screen", () => {
  for (const { w, h, inset } of SIZES)
    for (const p of PICTURES) {
      const { cw } = layTable(cluesOf(p.rows.length, kindsOf(p)), playRooms(w, h, inset).area).grid
      assert.ok(cw >= LEAST, `${p.id} at ${w}x${h}: ${cw.toFixed(1)}`)
    }
})

test("Play never leads to squares too small to read or touch, at any of the ten sizes, and never runs out of ponds", () => {
  for (const { w, h, inset } of SIZES) {
    const { area } = playRooms(w, h, inset)
    const squares = (id: string) => {
      const p = pictureFor(id) as Picture
      return layTable(cluesOf(p.rows.length, kindsOf(p)), area).grid.cw
    }
    const s: SaveData = SAVE.empty()
    for (let i = 0; i < 150; i++) {
      const id = nextId(s, (x) => squares(x) >= LEAST)
      assert.ok(squares(id) >= LEAST, `${id} at ${w}x${h}: ${squares(id).toFixed(1)}`)
      if (/^[a-z]\d+x/.test(id)) s[id.startsWith("u") ? "twos" : "wilds"] += 1
      else s.met[id] = 3
    }
  }
})

test("on the title friends swim over the picture and under it, never behind it, at ten sizes", () => {
  assert.ok(Object.keys(fullSave().met).length > 40)
  for (const { w, h, inset } of SIZES) {
    const { area } = titleRooms(w, h, inset)
    const plan = titlePlan(area, true)
    assert.ok(plan.lanes.length >= 1 && plan.s >= 24, `${w}x${h}: ${plan.s.toFixed(0)}`)
    assert.ok(plan.s * PICTURE.side * 2 <= area.w + 1)
    for (const lane of plan.lanes) {
      const [top, bottom] = [lane.y - lane.size / 2 - 4, lane.y + lane.size / 2 + 4]
      assert.ok(bottom <= plan.y - plan.s * PICTURE.up + 1 || top >= plan.y + plan.s * PICTURE.down - 1, `${w}x${h}`)
      assert.ok(top >= area.y - 1 && bottom <= area.y + area.h + 1, `${w}x${h}: a lane leaves its room`)
      const count = laneHolds(area, lane)
      for (let t = 0; t < 30; t += 0.7) {
        const xs = Array.from({ length: count }, (_, i) => inLane(area, lane, i, count, t).x).sort((a, b) => a - b)
        for (const [i, x] of xs.entries()) assert.ok(i === 0 || x - (xs[i - 1] as number) >= lane.size, `${w}x${h}: two friends touch`)
      }
    }
  }
})
