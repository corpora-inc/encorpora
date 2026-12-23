// What can be told of the look without a browser: the name on the title, and the
// picture for every way of winning.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { JARS } from "../core/jars.ts"
import { ORCHARDS } from "./scenery.ts"
import { WAYS } from "./way.ts"

const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
function light(color: string): number {
  const [r, g, b] = color.startsWith("#") ? [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) : (color.match(/[\d.]+/g) ?? []).map(Number)
  return 0.2126 * channel(r as number) + 0.7152 * channel(g as number) + 0.0722 * channel(b as number)
}
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

test("the name is read against its own edge, over any sky: white letters, plum all round", () => {
  const css = readFileSync(new URL("../style.css", import.meta.url), "utf8")
  const letters = /\.logo-word \{[^}]*?\n {2}color: (#[0-9a-f]{6})/.exec(css)?.[1] as string
  const edges = [...(/\.logo-part \{([^}]*)\}/.exec(css)?.[1] ?? "").matchAll(/(-?[\d.]+)(?:px)? (-?[\d.]+)(?:px)? 0 (#[0-9a-f]{6})/g)]
  assert.ok(edges.length >= 8, "an edge on every side")
  for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) assert.ok(edges.some((e) => Math.sign(Number(e[1])) === sx && Math.sign(Number(e[2])) === sy))
  for (const e of edges) {
    assert.ok(contrast(letters, e[3] as string) >= 7)
    // And the edge stands out from the clouds and the pale of the day.
    for (const o of ORCHARDS) for (const back of [...o.light.sky, "#ffffff"]) assert.ok(contrast(e[3] as string, back) >= 4.5, `${o.id} ${back}`)
  }
})

test("every jar's way of winning has a picture, and in it a row of four, or what makes it otherwise", () => {
  assert.deepEqual(Object.keys(WAYS).sort(), JARS.map((j) => j.id).sort())
  const told = new Set<string>()
  for (const [id, way] of Object.entries(WAYS)) {
    assert.equal(way.rows.length, 4, id)
    for (const row of way.rows) assert.match(row, /^[.mMtTcWCgxp]{5}$/, id)
    const row = [...way.rows.join("")].filter((c) => "MWCg".includes(c)).length
    assert.ok(id === "shared" ? row === 0 : row >= 4 || (id === "pulled" && way.rows.join("").includes("p")), id)
    // No two jars show the same picture.
    told.add(JSON.stringify(way))
  }
  assert.equal(told.size, JARS.length)
})
