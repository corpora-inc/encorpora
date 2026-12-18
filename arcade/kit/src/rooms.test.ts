import assert from "node:assert/strict"
import { test } from "node:test"

import { createRoomHub } from "./rooms.ts"

const flush = () => new Promise((done) => setImmediate(done))

test("a link's members are who is in the room now, not who was there when it joined", async () => {
  const hub = createRoomHub()
  const first = hub.join("class", { avatar: null, label: "A" })
  hub.join("class", { avatar: null, label: "B" })
  await flush()
  assert.deepEqual(first.members.map((member) => member.label), ["A", "B"])
})

test("state goes to everyone else, never back to the sender", async () => {
  const hub = createRoomHub()
  const a = hub.join("school", { avatar: null, label: null })
  const b = hub.join("school", { avatar: null, label: null })
  const heardA: number[][] = []
  const heardB: number[][] = []
  a.onState((_, state) => heardA.push([...state]))
  b.onState((from, state) => {
    assert.equal(from, a.self)
    heardB.push([...state])
  })
  a.send([1, 2])
  assert.deepEqual(heardA, [])
  assert.deepEqual(heardB, [[1, 2]])
})

test("members are told when someone leaves; an emptied room is gone", async () => {
  const hub = createRoomHub()
  const a = hub.join("everyone", { avatar: null, label: null })
  const b = hub.join("everyone", { avatar: null, label: null })
  const seen: number[] = []
  a.onMembers((members) => seen.push(members.length))
  b.leave()
  assert.deepEqual(seen.at(-1), 1)
  a.leave()
  const c = hub.join("everyone", { avatar: null, label: null })
  assert.notEqual(c.room, a.room)
})
