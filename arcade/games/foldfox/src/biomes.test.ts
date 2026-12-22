// What is dangerous stands off the road without colour: in every land, by day and at dusk.

import assert from "node:assert/strict"
import { test } from "node:test"

import { BIOME_NAMES, BIOMES, paletteOf } from "./biomes.ts"
import { HAY_BED, LANDS, SNOW_EDGE } from "./game/scenery.ts"

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

test("every land has its palette, its road and its name", () => {
  assert.equal(BIOMES.length, BIOME_NAMES.length)
  assert.equal(LANDS.length, BIOMES.length)
})

test("hedges, arches, walls and rolling things stand off the road in greyscale", () => {
  const low: string[] = []
  for (let land = 0; land < BIOMES.length; land++) {
    for (const scheme of ["light", "dark"] as const) {
      const p = paletteOf(land, scheme)
      for (const [name, color] of [
        ["hedge", p.hedge[0]],
        ["arch", p.arch[1]],
        ["wall", p.wall[0]],
        // A snowball is white with a dark line round it; a hay wagon is pale on a dark bed.
        ["cart", LANDS[land]?.cart === "snowball" ? SNOW_EDGE : LANDS[land]?.cart === "hay" ? HAY_BED : p.cart[0]],
      ] as const) {
        const c = Math.min(...p.ground.map((g) => contrast(color, g)))
        if (c < 2) low.push(`${BIOME_NAMES[land]} ${scheme} ${name} ${c.toFixed(2)}`)
      }
    }
  }
  assert.deepEqual(low, [])
})

test("each land has a wall and a rolling thing of its own", () => {
  assert.equal(new Set(BIOMES.map((b) => b.wallSkin)).size, BIOMES.length)
  assert.equal(new Set(LANDS.map((l) => l.cart)).size, LANDS.length)
})
