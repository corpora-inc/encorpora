// What the look must not do, found on the first run on GitHub.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { PONDS, pondAt } from "../core/ponds.ts"
import { drawFirefly, drawMark } from "./art.ts"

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
