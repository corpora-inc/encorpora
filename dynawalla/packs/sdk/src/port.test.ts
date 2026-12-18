// The transport on its own: the handshake and the call book, over a real
// `MessageChannel`, with no Dynawalla method table anywhere in sight. The
// arcade kit (`arcade/kit`) speaks a different method surface over exactly
// this, so these tests hold the parts both surfaces share.

import { test } from "node:test"
import assert from "node:assert/strict"

import { PackError, awaitPort, createCaller, parseRequestWith } from "./index.ts"

type Listener = (event: { data: unknown; ports: readonly MessagePort[] }) => void

const open: MessagePort[] = []
const cleanup = () => {
  delete (globalThis as { window?: unknown }).window
  for (const port of open.splice(0)) port.close()
}

/** A fake frame whose parent answers `ready` by sending `reply` with a port. */
function fakeFrame(reply: unknown): { posted: unknown[]; channel: MessageChannel } {
  const listeners = new Set<Listener>()
  const posted: unknown[] = []
  const channel = new MessageChannel()
  open.push(channel.port1, channel.port2)
  const postMessage = (data: unknown) => {
    posted.push(data)
    queueMicrotask(() => {
      for (const listener of [...listeners]) listener({ data: reply, ports: [channel.port2] })
    })
  }
  const fakeWindow: Record<string, unknown> = {
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
    postMessage,
  }
  fakeWindow["parent"] = { postMessage }
  ;(globalThis as { window?: unknown }).window = fakeWindow
  return { posted, channel }
}

const isHello = (value: unknown): value is { event: "hello"; n: number } =>
  typeof value === "object" && value !== null && (value as { event?: unknown }).event === "hello"

test("awaitPort posts the caller's ready message and resolves with the accepted message and port", async (t) => {
  t.after(cleanup)
  const { posted } = fakeFrame({ event: "hello", n: 7 })
  const { message, port } = await awaitPort({
    accept: isHello,
    ready: { event: "ready", protocol: 1, contract: "test/1" },
    timeoutMs: 500,
    noHost: "not framed by a test host",
  })
  open.push(port)
  assert.deepEqual(posted, [{ event: "ready", protocol: 1, contract: "test/1" }])
  assert.equal(message.n, 7)
})

test("awaitPort ignores a message its guard refuses and times out with a reason", async (t) => {
  t.after(cleanup)
  fakeFrame({ event: "connect" })
  await assert.rejects(
    awaitPort({ accept: isHello, ready: { event: "ready" }, timeoutMs: 50, noHost: "x" }),
    (error: unknown) => error instanceof PackError && error.code === "timeout",
  )
})

test("awaitPort refuses at once in a document that is not framed", async (t) => {
  t.after(cleanup)
  const self: Record<string, unknown> = { addEventListener() {}, removeEventListener() {} }
  self["parent"] = self
  ;(globalThis as { window?: unknown }).window = self
  await assert.rejects(
    awaitPort({ accept: isHello, ready: { event: "ready" }, timeoutMs: 500, noHost: "not framed here" }),
    (error: unknown) => error instanceof PackError && error.code === "no_host" && error.message === "not framed here",
  )
})

test("a call round-trips through the caller, and an error response carries the host's code", async (t) => {
  t.after(cleanup)
  const channel = new MessageChannel()
  open.push(channel.port1, channel.port2)
  channel.port1.onmessage = (event: MessageEvent) => {
    const { id, method } = event.data as { id: number; method: string }
    channel.port1.postMessage(
      method === "good"
        ? { id, ok: true, result: { echoed: method } }
        : { id, ok: false, error: { code: "denied", message: "no" } },
    )
  }
  const caller = createCaller(channel.port2)
  channel.port2.onmessage = (event: MessageEvent) => {
    caller.settle(event.data)
  }
  assert.deepEqual(await caller.call("good", {}, 500), { echoed: "good" })
  await assert.rejects(caller.call("bad", {}, 500), (error: unknown) => error instanceof PackError && error.code === "denied")
  caller.close()
})

test("a call the host never answers times out at its budget and leaves nothing pending", async (t) => {
  t.after(cleanup)
  const channel = new MessageChannel()
  open.push(channel.port1, channel.port2)
  const caller = createCaller(channel.port2)
  const started = Date.now()
  await assert.rejects(
    caller.call("silent", {}, 40),
    (error: unknown) => error instanceof PackError && error.code === "timeout" && /silent did not answer within 40ms/.test(error.message),
  )
  assert.ok(Date.now() - started >= 35)
  // A late answer for a call that already timed out is not a response this book owns.
  assert.equal(caller.settle({ id: 1, ok: true, result: null }), false)
  caller.close()
})

test("closing rejects every pending call, and every later call fails closed", async (t) => {
  t.after(cleanup)
  const channel = new MessageChannel()
  open.push(channel.port1, channel.port2)
  const caller = createCaller(channel.port2)
  const pending = caller.call("never", {}, 5_000)
  caller.close()
  await assert.rejects(pending, (error: unknown) => error instanceof PackError && error.code === "closed")
  await assert.rejects(caller.call("after", {}, 5_000), (error: unknown) => error instanceof PackError && error.code === "closed")
  assert.equal(caller.closed, true)
})

test("parseRequestWith checks the envelope against the method table it is given", () => {
  const isOurs = (value: unknown): value is "a.one" => value === "a.one"
  const good = parseRequestWith({ id: 3, method: "a.one", params: { x: 1 } }, isOurs)
  assert.equal(good.ok, true)
  if (good.ok) assert.deepEqual(good.request, { id: 3, method: "a.one", params: { x: 1 } })

  const unknown = parseRequestWith({ id: 3, method: "items.next" }, isOurs)
  assert.equal(unknown.ok, false)
  if (!unknown.ok) assert.equal(unknown.code, "unknown_method")

  const badId = parseRequestWith({ id: -1, method: "a.one" }, isOurs)
  assert.equal(badId.ok, false)
  if (!badId.ok) assert.equal(badId.code, "invalid_params")

  const badParams = parseRequestWith({ id: 1, method: "a.one", params: [1] }, isOurs)
  assert.equal(badParams.ok, false)
})
