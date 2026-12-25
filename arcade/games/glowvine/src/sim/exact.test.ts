import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { atan2, cos, hypot, sin } from "./exact.ts"

test("the sums are right to twelve places, all the way round and far out", () => {
  for (let i = -4000; i <= 4000; i++) {
    const x = i * 0.0713
    assert.ok(Math.abs(sin(x) - Math.sin(x)) < 1e-12, `sin ${x}`)
    assert.ok(Math.abs(cos(x) - Math.cos(x)) < 1e-12, `cos ${x}`)
    const [a, b] = [Math.sin(x) * 7, Math.cos(x) * 3]
    assert.ok(Math.abs(atan2(a, b) - Math.atan2(a, b)) < 1e-12, `atan2 ${a} ${b}`)
    assert.ok(Math.abs(hypot(a, b) - Math.hypot(a, b)) < 1e-12)
  }
  for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0], [1, 1], [-1, -1]] as const) assert.ok(Math.abs(atan2(y, x) - Math.atan2(y, x)) < 1e-12, `${y} ${x}`)
})

test("nothing a flight is made of asks the machine for a sine: it would not be the same on every one", () => {
  const files = [...readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).map((f) => new URL(f, import.meta.url)), new URL("../../tools/plain.ts", import.meta.url)]
  for (const file of files) {
    const code = readFileSync(file, "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")
    assert.equal(/Math\.(sin|cos|tan|atan2?|asin|acos|exp|pow|log\w*|hypot|cbrt)\b/.exec(code)?.[0], undefined, file.pathname.split("/").pop())
  }
})
