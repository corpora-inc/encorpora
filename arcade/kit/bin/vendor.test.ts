import assert from "node:assert/strict"
import { test } from "node:test"

import { HOST_SIDE } from "./imports.ts"
import { present, vendored } from "./vendor.ts"

test("AMP's copy is exactly what npm run vendor writes now", () => {
  const want = vendored()
  const have = present()
  assert.deepEqual([...have.keys()].sort(), [...want.keys()].sort(), "run npm run vendor in arcade/kit")
  for (const [name, text] of want) assert.equal(have.get(name), text, `amp/src/arcade-kit/${name} differs: run npm run vendor in arcade/kit`)
})

test("the copy is the host side and nothing a game or a test uses", () => {
  const names = [...vendored().keys()].filter((name) => name !== "README.md").sort()
  assert.ok(names.every((name) => !name.endsWith(".test.ts") && name !== "guest.ts" && name !== "index.ts"))
  assert.deepEqual(names, [...HOST_SIDE].sort())
})

test("every copied file says it is generated", () => {
  for (const [name, text] of vendored()) {
    if (name.endsWith(".ts")) assert.match(text.split("\n")[0] ?? "", /^\/\/ Generated from arcade\/kit\/src\/.+ Do not edit\.$/)
  }
})
