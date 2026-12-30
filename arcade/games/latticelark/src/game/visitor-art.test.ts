import assert from "node:assert/strict"
import { test } from "node:test"

import { PLANTS } from "../core/plants.ts"
import { bedOf, VISITORS } from "../core/visitors.ts"
import { alike, CAST, mask } from "../../tools/silhouettes.ts"
import { FakePath2D, Raster } from "../../tools/raster.ts"
import { drawHead } from "./plant-art.ts"
import { contrast, edgeOn, GARDEN_IDS, mix, theme } from "./themes.ts"
import { drawVisitor, VISITOR_ART } from "./visitor-art.ts"

test("everyone who comes to the garden is drawn, and has a bed of their own", () => {
  assert.deepEqual([...VISITOR_ART].sort(), VISITORS.map((v) => v.id).sort())
  assert.equal(new Set(VISITORS.map((_, i) => bedOf(i, PLANTS.length))).size, VISITORS.length)
  assert.equal(new Set(VISITORS.map((v) => v.name)).size, VISITORS.length)
})

test("no two birds and no two visitors are one drawing in another colour: as black shapes at 48 px they can be told apart", () => {
  for (const kind of ["bird", "visitor"] as const) {
    const [a, b, share] = alike(kind)[0] as readonly [string, string, number]
    assert.ok(share < 0.8, `${a} and ${b} share ${Math.round(share * 100)}% of their shape`)
  }
})

test("each is drawn whole inside its picture", () => {
  for (const who of CAST) {
    const s = 96
    const m = mask(who, s)
    let edge = 0
    for (let i = 0; i < s; i++) edge += (m[i] as number) + (m[i * s] as number) + (m[i * s + s - 1] as number)
    assert.equal(edge, 0, `${who.id} runs out of its picture`)
  }
})

/** Of the pixels along the outline of what is drawn, the share that stands out from what is behind. */
function outline(on: string, draw: (g: CanvasRenderingContext2D, s: number) => void, s = 72): number {
  Object.assign(globalThis, { Path2D: FakePath2D })
  const r = new Raster(s, s)
  draw(r as unknown as CanvasRenderingContext2D, s)
  const there = (x: number, y: number) => (r.px[(y * s + x) * 4 + 3] as number) > 200
  let all = 0
  let clear = 0
  for (let y = 1; y < s - 1; y++)
    for (let x = 1; x < s - 1; x++) {
      if (!there(x, y) || (there(x - 1, y) && there(x + 1, y) && there(x, y - 1) && there(x, y + 1))) continue
      const at = (y * s + x) * 4
      all++
      if (contrast(`#${[0, 1, 2].map((k) => (r.px[at + k] as number).toString(16).padStart(2, "0")).join("")}`, on) >= 1.5) clear++
    }
  return clear / all
}

test("every flower and everyone who comes stands out from the bed, in every garden, by day and by night", () => {
  const lost: string[] = []
  for (const id of GARDEN_IDS) for (const scheme of ["light", "dark"] as const) {
    const { ui } = theme(id, scheme)
    for (const on of [ui, mix("#ffe27a", ui, 0.28)]) {
      const look = (name: string, draw: (g: CanvasRenderingContext2D, s: number) => void) => {
        const seen = outline(on, draw)
        if (seen < 0.7) lost.push(`${name}, ${id} by ${scheme} on ${on}: ${Math.round(seen * 100)}%`)
      }
      for (const p of PLANTS)
        look(p.name, (g, s) => {
          g.translate(s / 2, s / 2)
          drawHead(g, p.head, s * 0.3, p.petal, p.heart, edgeOn(on, p.petal, p.heart))
        })
      for (const v of VISITORS) look(v.name, (g, s) => drawVisitor(g, v.id, s / 2, s * 0.8, s * 0.55, { t: 0 }, false, on))
    }
  }
  assert.deepEqual(lost, [])
})
