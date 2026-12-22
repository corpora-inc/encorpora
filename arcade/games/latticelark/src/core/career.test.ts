import assert from "node:assert/strict"
import { test } from "node:test"

import { ITEMS } from "../catalog.ts"
import { career, CHILDREN } from "./career.ts"

for (const child of CHILDREN) {
  test(`a hundred sessions, aged ${child.name}: there is always something new not far ahead`, () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { log } = career(child, 120, seed)
      const news = (from: number, to: number) => log.slice(from - 1, to).reduce((n, s) => n + s.items.length + s.sprouts + s.blooms + s.grand + s.golden, 0)
      const items = (from: number, to: number) => log.slice(from - 1, to).reduce((n, s) => n + s.items.length, 0)
      const at = `${child.name}, seed ${seed}`
      for (let s = 1; s <= 5; s++) assert.ok(news(s, s) > 0 || news(s, s + 1) > 0, `${at}: something at session ${s}`)
      assert.ok(items(1, 5) >= 3, `${at}: things in the first five sessions: ${items(1, 5)}`)
      assert.ok(items(1, 5) <= 9, `${at}: not all at once: ${items(1, 5)}`)
      for (let s = 61; s <= 101; s += 10) assert.ok(news(s, s + 19) >= 1, `${at}: nothing new in twenty sessions from ${s}`)
      for (let s = 1; s <= 51; s += 10) assert.ok(news(s, s + 9) >= 1, `${at}: nothing new in sessions ${s} to ${s + 9}`)
      assert.ok(items(31, 120) >= 2, `${at}: birds and gardens still to come after session 30: ${items(31, 120)}`)
      assert.ok(items(1, 30) < ITEMS.filter((i) => i.earn).length, `${at}: the shelves are not full by session 30`)
    }
  })
}
