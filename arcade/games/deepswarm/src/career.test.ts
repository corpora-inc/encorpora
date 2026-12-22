import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { careerFaults, careerTable } from "../../../parts/career/index.ts"
import { career, type Child, like } from "./career.ts"
import measured from "./measured.json" with { type: "json" }

test("something new in each of the first ten sessions, and never ten without before the fiftieth, for every child", async () => {
  for (const child of ["careless", "middling", "careful"] as const) assert.deepEqual(careerFaults(await career(child)), [], child)
})

test("the README's table is the career", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8")
  assert.ok(readme.includes(careerTable(await career("middling"))), "run `npm run --silent career -- --table` and paste it into README.md")
})

test("the youngest lasts long enough to learn it, and can clear the first depth; nobody clears everything", () => {
  const first = (child: Child) => like(child, 0, 1)
  assert.ok(first("careless").seconds >= 75, `a careless child's first dives last ${first("careless").seconds} s`)
  assert.ok(first("careless").cleared >= 0.2)
  assert.ok(first("careful").seconds > first("careless").seconds)
  assert.ok(measured.some((c) => c.child === "careful" && c.cleared < 1))
  assert.ok(like("careful", 5, 14).cleared < 0.6, "the deep is still hard for the careful")
})
