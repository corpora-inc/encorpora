import assert from "node:assert/strict"
import { test } from "node:test"

import { ANIMALS, type Animal, DROWSY, EASIEST, eased, type Mind, Thinker } from "./animals.ts"
import { CLASSIC, Position } from "./board.ts"
import { CHILDREN, type ChildId } from "./players.ts"

/** Games of `count` a child wins against an animal it has lost to so often. */
function won(child: ChildId, animal: Animal, losses: number, count: number): number {
  let wins = 0
  for (let g = 0; g < count; g++) {
    const p = new Position(CLASSIC)
    const side = g % 2
    while (p.result === -1) p.play((p.turn === side ? new Thinker(p, CHILDREN[child], g * 71 + 3) : new Thinker(p, animal, g * 53 + 9, losses)).finish())
    if (p.result === side) wins += 1
  }
  return wins
}

test("every animal grows sleepier for a child who keeps losing to it, and none for one who does not", () => {
  for (const a of ANIMALS) {
    assert.deepEqual(eased(a.mind, 0), a.mind, a.name)
    const end = eased(a.mind, EASIEST)
    for (const key of ["win", "stop", "care"] as const satisfies readonly (keyof Mind)[]) assert.ok(end[key] <= a.mind[key], `${a.name} ${key}`)
    assert.ok(end.stop < a.mind.stop, a.name)
    assert.deepEqual(eased(a.mind, 99), end)
    const drowsy = eased(a.mind, DROWSY)
    for (const key of ["win", "stop", "slant"] as const) assert.ok(drowsy[key] <= end[key] && drowsy[key] >= 0, `${a.name} ${key}`)
    assert.equal(drowsy.tower, a.mind.tower, "and a tower is seen even so")
  }
})

test("no animal is a wall: a careless child beats any of them in the end, and a careful one the owl", () => {
  for (const a of ANIMALS) {
    const n = won("careless", a, EASIEST, 40)
    console.log(`careless v ${a.name} after ${EASIEST} losses: ${n} of 40`)
    assert.ok(n >= 8, `${a.name}: ${n} of 40`)
  }
  assert.ok(won("careful", ANIMALS.at(-1) as Animal, EASIEST, 20) >= 12)
})
