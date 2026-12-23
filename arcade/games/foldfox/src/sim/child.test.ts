// The game playing itself for a watcher: a middling child whose runs always
// end in good time, so that a watch sees several.

import assert from "node:assert/strict"
import { test } from "node:test"

import { CHILDREN, createChild } from "./child.ts"
import { World } from "./world.ts"

test("a child who tires ends every run inside a minute and a half", () => {
  for (let seed = 1; seed <= 150; seed++) {
    const world = new World({ seed, learned: ["jump", "slide", "lane"], forms: ["plane", "boat", "hopper"] })
    const child = createChild(world, { ...CHILDREN.middling, tires: 50 }, seed)
    let t = 0
    for (; world.status === "running" && t < 200; t += 1 / 60) {
      child.step(1 / 60)
      world.update(1 / 60)
      world.drain()
    }
    assert.ok(t < 90, `seed ${seed}: ${t.toFixed(0)} s`)
  }
})
