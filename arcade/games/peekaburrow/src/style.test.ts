// A page is never quite still: now and then a picture on it gives a hop
// (`perk`). A sample on the shelf fills its card, so the hop stays inside the
// picture's own box.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("a picture that hops never leaves the box it stands in", () => {
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8")
  const rule = css.slice(css.indexOf(".perk {"), css.indexOf("@keyframes perk"))
  const [ox, oy] = (/transform-origin: ([\d.]+)% ([\d.]+)%/.exec(rule) ?? []).slice(1).map((n) => Number(n) / 100) as [number, number]
  const frames = css.slice(css.indexOf("@keyframes perk")).split("\n}\n")[0] ?? ""
  const steps = [...frames.matchAll(/transform: ([^;]+);/g)].map((m) => m[1] as string)
  assert.ok(steps.length >= 3)
  for (const step of steps) {
    const up = Number(/translateY\((-?[\d.]+)%\)/.exec(step)?.[1] ?? 0) / 100
    const [sx, sy] = (/scale\(([\d.]+), ([\d.]+)\)/.exec(step) ?? ["", "1", "1"]).slice(1).map(Number) as [number, number]
    const a = (Number(/rotate\((-?[\d.]+)deg\)/.exec(step)?.[1] ?? 0) * Math.PI) / 180
    for (const x of [0, 1])
      for (const y of [0, 1]) {
        const [dx, dy] = [x - ox, y - oy]
        const px = ox + sx * (dx * Math.cos(a) - dy * Math.sin(a))
        const py = oy + up + sy * (dx * Math.sin(a) + dy * Math.cos(a))
        assert.ok(px > -0.001 && px < 1.001 && py > -0.001 && py < 1.001, `${step}: a corner at ${px.toFixed(3)}, ${py.toFixed(3)}`)
      }
  }
})
