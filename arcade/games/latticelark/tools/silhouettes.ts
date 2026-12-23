// The birds and the visitors as black shapes, and how alike two of them are.

import { BIRDS, type BirdLook, drawBird } from "../src/game/bird.ts"
import { drawVisitor, VISITOR_ART } from "../src/game/visitor-art.ts"
import { CARD } from "../src/game/item-art.ts"
import { FakePath2D, Raster } from "./raster.ts"

export type Cast = { readonly kind: "bird" | "visitor"; readonly id: string; readonly draw: (g: CanvasRenderingContext2D, s: number) => void }
/** Each standing as it does on its card. */
export const CAST: readonly Cast[] = [
  ...Object.entries(BIRDS).map(([id, look]): Cast => ({ kind: "bird", id, draw: (g, s) => drawBird(g, look as BirdLook, s * CARD.bird[0], s * CARD.bird[1], s * CARD.bird[2], { t: 0 }) })),
  ...VISITOR_ART.map((id): Cast => ({ kind: "visitor", id, draw: (g, s) => drawVisitor(g, id, s * CARD.visitor[0], s * CARD.visitor[1], s * CARD.visitor[2], { t: 0 }) })),
]

/** One byte a pixel: 1 where it is more there than not. */
export function mask(who: Cast, s: number): Uint8Array {
  Object.assign(globalThis, { Path2D: FakePath2D })
  const r = new Raster(s, s)
  who.draw(r as unknown as CanvasRenderingContext2D, s)
  return Uint8Array.from({ length: s * s }, (_, i) => ((r.px[i * 4 + 3] as number) > 150 ? 1 : 0))
}

/** Every pair of a kind, the most alike first: what they share of all that either covers, 1 for the same shape. */
export function alike(kind: Cast["kind"], s = 48): (readonly [string, string, number])[] {
  const all = CAST.filter((c) => c.kind === kind).map((c) => ({ id: c.id, m: mask(c, s) }))
  return all
    .flatMap((a, i) =>
      all.slice(i + 1).map((b) => {
        let both = 0
        let either = 0
        for (let p = 0; p < a.m.length; p++) {
          both += a.m[p] && b.m[p] ? 1 : 0
          either += a.m[p] || b.m[p] ? 1 : 0
        }
        return [a.id, b.id, both / either] as const
      }),
    )
    .sort((x, y) => y[2] - x[2])
}
