// Time runs out just as Play is pressed: the game's seam against the kit's own
// client and host, over a real MessageChannel.

import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { connect } from "../../../../kit/src/guest.ts"
import { createSession } from "../../../../kit/src/host.ts"
import { recordingServices, sessionOptions } from "../../../../kit/src/testing.ts"
import { quietly } from "../../../../parts/seam/fake.ts"
import { Seam } from "./seam.ts"

const rest = () => new Promise<void>((resolve) => setTimeout(resolve, 30))

async function joined(t: TestContext) {
  const session = createSession(sessionOptions({ services: recordingServices().services }))
  const listeners = new Set<(event: unknown) => void>()
  const parent = {
    postMessage: () => {
      const channel = new MessageChannel()
      const data = session.open(channel.port1)
      queueMicrotask(() => {
        for (const listener of [...listeners]) listener({ data, ports: [channel.port2] })
      })
    },
  }
  const place = globalThis as { window?: unknown }
  place.window = {
    parent,
    addEventListener: (type: string, listener: (event: unknown) => void) => type === "message" && listeners.add(listener),
    removeEventListener: (_: string, listener: (event: unknown) => void) => listeners.delete(listener),
  }
  t.after(() => {
    session.dispose()
    delete place.window
  })
  const arcade = await connect(null, { timeoutMs: 1000 })
  assert.ok(arcade)
  const seam = new Seam(arcade)
  await seam.load()
  arcade.on("time-up", () => seam.timeUp())
  return { session, arcade, seam, round: () => session.state().round }
}

test("told that time is up, the game begins no round and ends none: the host has nothing to refuse", async (t) => {
  const { session, arcade, seam, round } = await joined(t)
  session.timeUp()
  await rest()
  assert.equal(arcade.over, true)
  const { logged } = await quietly(async () => {
    seam.beginRound()
    seam.endRound(3)
    seam.timeUp()
    await rest()
  })
  assert.equal(logged, 0)
  assert.deepEqual([round().begun, round().ended], [0, 0])
})

test("a round open when time runs out is ended once, and nothing is refused", async (t) => {
  const { session, seam, round } = await joined(t)
  const { logged } = await quietly(async () => {
    seam.beginRound()
    await rest()
    session.timeUp()
    await rest()
    seam.endRound(3)
    await rest()
  })
  assert.equal(logged, 0)
  assert.deepEqual([round().open, round().begun, round().ended], [false, 1, 1])
})

test("Play pressed in the moment time runs out: the round never was, and the game rests", async (t) => {
  // The game's `begin` and the host's time-up pass each other on the way. The
  // game cannot know: `over` is still false. The kit logs the begin the host
  // refuses, and the end of a round the game had every reason to think open.
  const { session, arcade, seam, round } = await joined(t)
  const crossing = await quietly(async () => {
    assert.equal(arcade.over, false)
    seam.beginRound()
    session.timeUp()
    assert.equal(arcade.over, false, "not told yet")
    await rest()
  })
  assert.equal(crossing.logged, 2)
  assert.deepEqual([round().open, round().begun, round().ended], [false, 0, 0])
  // From here on nothing more is asked of the host.
  const after = await quietly(async () => {
    seam.beginRound()
    seam.endRound(3)
    seam.timeUp()
    await rest()
  })
  assert.equal(after.logged, 0)
})
