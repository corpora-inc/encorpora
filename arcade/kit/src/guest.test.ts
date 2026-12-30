// The game's client against the real host session, over a real
// `MessageChannel`. Only the frame relationship is faked: `window.parent` and
// one `postMessage`. Everything the game talks over is the real transport.

import assert from "node:assert/strict"
import { mock, test } from "node:test"

import type { Arcade } from "./guest.ts"
import { connect, QUESTION_MS } from "./guest.ts"
import type { ArcadeSession, SessionOptions, WireEntry } from "./host.ts"
import { INPUT_EVERY_MS } from "./contract.ts"
import { createSession } from "./host.ts"
import { flush, recordingServices, SETTINGS, sessionOptions, testManifest } from "./testing.ts"

type Listener = (event: { data: unknown; ports: readonly MessagePort[] }) => void
type Context = { after: (fn: () => void) => void }

/** Frame a fake game document and connect it to a real session. */
async function framed(t: Context, overrides: Partial<SessionOptions> = {}, wire: (connect: unknown) => unknown = (c) => c) {
  const recorded = recordingServices()
  const session: ArcadeSession = createSession(sessionOptions({ services: recorded.services, ...overrides }))
  const listeners = new Set<Listener>()
  /** The game's own listeners on its window, by type: input and audio. */
  const others = new Map<string, (() => void)[]>()
  const ready: unknown[] = []
  const parent = {
    postMessage(data: unknown) {
      ready.push(data)
      const channel = new MessageChannel()
      const message = wire(session.open(channel.port1, { input: (data as { input?: unknown }).input === true }))
      queueMicrotask(() => {
        for (const listener of [...listeners]) listener({ data: message, ports: [channel.port2] })
      })
    },
  }
  ;(globalThis as { window?: unknown }).window = {
    parent,
    addEventListener: (type: string, listener: Listener) => {
      if (type === "message") listeners.add(listener)
      else others.set(type, [...(others.get(type) ?? []), listener as unknown as () => void])
    },
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
  }
  t.after(() => {
    session.dispose()
    delete (globalThis as { window?: unknown }).window
  })
  const arcade = await connect(null, { timeoutMs: 1_000 })
  assert.ok(arcade, "the game did not connect")
  /** The child does something inside the frame. */
  const touch = (type: string, event: unknown = {}) => {
    for (const listener of others.get(type) ?? []) (listener as (event?: unknown) => void)(event)
  }
  return { ...recorded, session, arcade: arcade as Arcade, ready, touch }
}

test("connect says ready with the arcade contract and returns a client holding the host's state", async (t) => {
  const { arcade, ready } = await framed(t)
  assert.deepEqual(ready, [{ event: "ready", protocol: 1, contract: "arcade/1", input: true }])
  assert.equal(arcade.game, "test-game")
  assert.deepEqual(arcade.avatar, ["skin-2", "hair-5"])
  assert.equal(arcade.settings.scheme, "dark")
  assert.deepEqual(arcade.clock, { remaining: 300, rate: 1, grace: false })
  assert.equal(arcade.wallet.balance, 100)
  assert.equal(arcade.wallet.price("magnet"), 30)
  assert.equal(arcade.wallet.price("gold"), null)
  assert.equal(arcade.problems.available, true)
  assert.equal(arcade.problems.remaining, 3)
  assert.equal(arcade.saves.available, true)
  assert.deepEqual(arcade.rooms.scopes, ["class", "everyone"])
  assert.equal(arcade.paused, false)
  assert.equal(arcade.over, false)
})

/** A stylesheet's link, as an engine has it when a game's script runs. `rules` is what reading them gives. */
class Link extends EventTarget {
  readonly href = "https://amp.example/api/arcade/test-game/0/assets/index.css"
  readonly crossOrigin: string | null
  sheet: { readonly cssRules: { readonly length: number } } | null = null
  constructor(rules: number | "refused" | "waiting", crossOrigin: string | null = "") {
    super()
    this.crossOrigin = crossOrigin
    if (rules !== "waiting") this.arrive(rules)
  }
  arrive(rules: number | "refused") {
    this.sheet = {
      get cssRules() {
        if (rules === "refused") throw new Error("SecurityError")
        return { length: rules }
      },
    }
  }
}

/** Connects a game whose document has these stylesheets, to a host that never answers: what matters is whether it said ready. */
function styled(t: Context, links: readonly Link[]) {
  const said: unknown[] = []
  const window = Object.assign(new EventTarget(), { parent: { postMessage: (data: unknown) => said.push(data) } })
  const root = { ownerDocument: null as unknown, replaceChildren: (..._drawn: unknown[]) => {} }
  const node = () => ({ style: {}, setAttribute() {}, append() {} })
  root.ownerDocument = { createElement: node }
  Object.assign(globalThis, { window, document: { readyState: "interactive", querySelectorAll: () => links } })
  t.after(() => {
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { document?: unknown }).document
  })
  return { said, window, connecting: connect(root as unknown as HTMLElement, { timeoutMs: 50 }) }
}

test("a game whose stylesheet did not load never says ready, and says why", async (t) => {
  const errors = t.mock.method(console, "error", () => {})
  // A 404 leaves an empty sheet; a dropped connection leaves one that refuses to be read.
  for (const rules of [0, "refused"] as const) {
    const { said, connecting } = styled(t, [new Link(12), new Link(rules)])
    assert.equal(await connecting, null)
    assert.deepEqual(said, [], `${rules}`)
    assert.match(String(errors.mock.calls.at(-1)?.arguments[0]), /assets\/index\.css did not load; the game cannot start/)
  }
})

test("a stylesheet still on its way is waited for: then ready, or not", async (t) => {
  t.mock.method(console, "error", () => {})
  for (const [event, rules, ready] of [["load", 12, 1], ["error", 0, 0]] as const) {
    const link = new Link("waiting")
    const { said, connecting } = styled(t, [link])
    await settled()
    assert.deepEqual(said, [], "ready was said before the stylesheet came")
    link.arrive(rules)
    link.dispatchEvent(new Event(event))
    await settled()
    assert.equal(said.length, ready, event)
    await connecting
  }
  // An engine that keeps no sheet for a failed one, its error already past: the document's own load ends the wait.
  const { said, window, connecting } = styled(t, [new Link("waiting")])
  await settled()
  window.dispatchEvent(new Event("load"))
  assert.equal(await connecting, null)
  assert.deepEqual(said, [])
})

test("a game that is styled, has no stylesheet, or has one it may not read, says ready", async (t) => {
  t.mock.method(console, "error", () => {})
  for (const links of [[new Link(12)], [], [new Link("refused", null)]]) {
    const { said, connecting } = styled(t, links)
    await connecting
    assert.equal(said.length, 1)
  }
})

test("a frame that throws is logged and the loop goes on; one that always throws does not flood the console", async (t) => {
  const { arcade } = await framed(t)
  const errors = t.mock.method(console, "error", () => {})
  const queue: ((at: number) => void)[] = []
  const real = globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame = (callback) => queue.push(callback)
  t.after(() => {
    globalThis.requestAnimationFrame = real
  })
  let at = 0
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      at += 16
      queue.shift()?.(at)
    }
  }
  let steps = 0
  let bad = false
  const stop = arcade.loop(() => {
    steps++
    if (steps === 3 || bad) throw new Error("a bad frame")
  })
  run(10)
  assert.equal(steps, 10, "one bad frame stopped the game")
  assert.equal(errors.mock.callCount(), 1)
  assert.match(String(errors.mock.calls[0]?.arguments[0]), /threw \(the first time\); the loop goes on/)
  bad = true
  run(1_000)
  assert.equal(steps, 1_010)
  assert.ok(errors.mock.callCount() <= 11, `${errors.mock.callCount()} lines`)
  stop()
  run(5)
  assert.equal(steps, 1_010, "a stopped loop ran on")
  // Words that never repeat are no way round it.
  arcade.loop(() => {
    throw new Error(`no tile ${at}`)
  })
  const before = errors.mock.callCount()
  run(2_000)
  assert.ok(errors.mock.callCount() - before <= 30, `${errors.mock.callCount() - before} lines more`)
})

test("outside a host, connect resolves null and says why in the console", async (t) => {
  const self: Record<string, unknown> = { addEventListener() {}, removeEventListener() {} }
  self["parent"] = self
  ;(globalThis as { window?: unknown }).window = self
  t.after(() => {
    delete (globalThis as { window?: unknown }).window
  })
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  assert.equal(await connect(null, { timeoutMs: 100 }), null)
  assert.equal(logged.length, 1)
  assert.match(text(logged), /^\[arcade\] this game is not framed by an arcade host/)
})

/** Everything logged, as one line of text. */
const text = (logged: unknown[]) => logged.flat().map(String).join(" ")

test("a host that never answers: the console names an arcade host and the wait, never a pack's host", async (t) => {
  ;(globalThis as { window?: unknown }).window = {
    parent: { postMessage() {} },
    addEventListener() {},
    removeEventListener() {},
  }
  t.after(() => {
    delete (globalThis as { window?: unknown }).window
  })
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  assert.equal(await connect(null, { timeoutMs: 20 }), null)
  assert.equal(logged.length, 1)
  assert.match(text(logged), /^\[arcade\] no arcade host connected within 20 ms/)
  assert.doesNotMatch(text(logged), /Dynawalla|pack/i)
})

test("host events update what the game reads and reach its listeners", async (t) => {
  const { arcade, session } = await framed(t)
  const heard: string[] = []
  arcade.on("pause", () => heard.push("pause"))
  arcade.on("resume", () => heard.push("resume"))
  arcade.on("settings", (settings) => heard.push(`settings:${settings.sound}`))
  arcade.on("wallet", (balance) => heard.push(`wallet:${balance}`))
  arcade.on("warning", (seconds) => heard.push(`warning:${seconds}`))
  arcade.on("clock", (clock) => heard.push(`clock:${clock.remaining}`))
  arcade.on("time-up", () => heard.push("time-up"))

  session.pause()
  await flush()
  assert.equal(arcade.paused, true)
  session.resume()
  session.setSettings({ sound: false })
  session.setBalance(42)
  session.setRemaining(55)
  await flush()
  assert.equal(arcade.settings.sound, false)
  assert.equal(arcade.wallet.balance, 42)
  assert.equal(arcade.clock.remaining, 55)
  session.timeUp()
  await flush()
  assert.equal(arcade.over, true)
  // Nothing resumes after time-up.
  session.pause()
  session.resume()
  await flush()
  assert.deepEqual(heard, ["pause", "resume", "settings:false", "wallet:42", "clock:55", "warning:60", "time-up"])
})

test("a burn rate other than the three presets reaches the game", async (t) => {
  const { arcade, session } = await framed(t, { rate: 1.5 })
  assert.equal(arcade.clock.rate, 1.5)
  const heard: number[] = []
  arcade.on("clock", (clock) => heard.push(clock.rate))
  session.setRate(3)
  await flush()
  assert.deepEqual(heard, [3])
  assert.equal(arcade.clock.rate, 3)
})

test("a listener that throws is logged and the others still hear the event", async (t) => {
  const { arcade, session } = await framed(t)
  t.mock.method(console, "error", () => {})
  let heard = false
  arcade.on("pause", () => {
    throw new Error("boom")
  })
  arcade.on("pause", () => {
    heard = true
  })
  session.pause()
  await flush()
  assert.equal(heard, true)
})

test("a problem round-trips, and the game learns the outcome and the seconds added", async (t) => {
  const { arcade, session } = await framed(t)
  const events: string[] = []
  arcade.on("pause", () => events.push("pause"))
  arcade.on("resume", () => events.push("resume"))
  assert.deepEqual(await arcade.problems.ask("revive"), { outcome: "correct", secondsAdded: 60 })
  await flush()
  assert.deepEqual(events, ["pause", "resume"])
  assert.equal(arcade.clock.remaining, 360)
  assert.equal(arcade.problems.remaining, 2)
  assert.equal(session.state().problems.asked, 1)
})

test("a problem for an undeclared reason resolves unavailable and is logged", async (t) => {
  const { arcade } = await framed(t)
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  assert.deepEqual(await arcade.problems.ask("chest"), { outcome: "unavailable", secondsAdded: 0 })
  assert.equal(logged.length, 1)
})

test("a method the game's manifest does not open is refused locally, without a round trip", async (t) => {
  const { arcade, calls } = await framed(t, { manifest: testManifest({ problems: [], skus: {}, awards: {} }) })
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  assert.equal(arcade.problems.available, false)
  assert.deepEqual(await arcade.problems.ask("revive"), { outcome: "unavailable", secondsAdded: 0 })
  assert.deepEqual(await arcade.wallet.spend("magnet"), { ok: false, code: "unavailable" })
  assert.equal(arcade.wallet.balance, null)
  assert.equal(calls.length, 0)
  assert.equal(logged.length, 2)
})

test("spend, award and saves round-trip with the host's results", async (t) => {
  const { arcade, answers } = await framed(t)
  assert.deepEqual(await arcade.wallet.spend("magnet"), { ok: true, balance: 70 })
  await flush()
  assert.equal(arcade.wallet.balance, 70)
  answers.confirm = false
  assert.deepEqual(await arcade.wallet.spend("magnet"), { ok: false, code: "declined" })
  assert.deepEqual(await arcade.wallet.award("first-clear"), { ok: true, amount: 20, balance: 90 })

  assert.deepEqual(await arcade.saves.load(), { ok: true, save: null })
  assert.deepEqual(await arcade.saves.store({ best: 9 }, 0), { ok: true, revision: 1 })
  assert.deepEqual(await arcade.saves.store({ best: 10 }, 0), { ok: false, code: "stale", save: { data: { best: 9 }, revision: 1 } })
})

test("an award at the server's daily cap reaches the game as capped", async (t) => {
  const { arcade, answers } = await framed(t)
  answers.award = { ok: false, code: "capped" }
  assert.deepEqual(await arcade.wallet.award("first-clear"), { ok: false, code: "capped" })
  assert.equal(arcade.wallet.balance, 100)
})

test("rounds and events reach the host's record", async (t) => {
  const { arcade, session, calls } = await framed(t)
  arcade.round.begin()
  arcade.report("round-over", { stars: 3, ending: "missed" })
  arcade.round.end(3)
  await flush()
  await flush()
  assert.deepEqual(session.state().round, { open: false, begun: 1, ended: 1, lastScore: 3 })
  assert.deepEqual(calls.find((c) => c.method === "report")?.input, { name: "round-over", fields: { stars: 3, ending: "missed" } })
})

test("a room carries members and state both ways, and closes at time-up", async (t) => {
  const { arcade, session, hub } = await framed(t)
  const room = await arcade.rooms.join("class")
  assert.ok(room)
  const bot = hub.join("class", { avatar: ["skin-1"], label: "Bot 1" })
  const botHeard: number[][] = []
  bot.onState((_from, state) => botHeard.push([...state]))
  const gameHeard: number[][] = []
  const memberCounts: number[] = []
  room.onState((_from, state) => gameHeard.push([...state]))
  room.onMembers((members) => memberCounts.push(members.length))
  await flush()
  await flush()

  room.send([1, 2])
  bot.send([7])
  await flush()
  await flush()
  assert.deepEqual(botHeard, [[1, 2]])
  assert.deepEqual(gameHeard, [[7]])
  assert.equal(memberCounts.at(-1), 2)
  assert.ok(room.members.some((member) => member.label === "Bot 1"))
  assert.equal(await arcade.rooms.join("class"), null)

  let closed = false
  room.onClosed(() => {
    closed = true
  })
  session.timeUp()
  await flush()
  assert.equal(closed, true)
  assert.equal(room.closed, true)
})

test("dispose from the host closes the client: every later call fails closed", async (t) => {
  const { arcade, session } = await framed(t)
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  session.dispose()
  await flush()
  assert.equal(arcade.over, true)
  assert.deepEqual(await arcade.problems.ask("revive"), { outcome: "unavailable", secondsAdded: 0 })
  assert.match(text(logged), /problem\.ask failed: the host closed this game/)
  assert.doesNotMatch(text(logged), /pack/i)
})

test("a game always reads stress as a boolean: false unless the session is the check's, true when it is", async (t) => {
  const { arcade } = await framed(t)
  assert.equal(arcade.settings.stress, false)
  const checked = await framed(t, { manifest: testManifest({ stress: true }), checkOnly: { stress: true } })
  assert.equal(checked.arcade.settings.stress, true)
  checked.session.setSettings({ sound: false })
  await flush()
  assert.equal(checked.arcade.settings.stress, true)
})

test("a game reads whether the host shows the clock: false when the host says nothing, and hears it change", async (t) => {
  const { arcade, session } = await framed(t)
  assert.equal(arcade.settings.hostClock, false)
  const shown = await framed(t, { settings: { ...SETTINGS, hostClock: true } })
  assert.equal(shown.arcade.settings.hostClock, true)
  const heard: boolean[] = []
  arcade.on("settings", (s) => heard.push(s.hostClock))
  session.setSettings({ hostClock: true })
  await flush()
  assert.equal(arcade.settings.hostClock, true)
  assert.deepEqual(heard, [true])
})

// ─── What the child owns ─────────────────────────────────────────────────────

const SHOP = testManifest({ skus: { magnet: { price: 30 }, shield: { price: 20 } } })

test("a game reads what the host has on record as bought, and hears it change", async (t) => {
  const { arcade, session } = await framed(t, { manifest: SHOP, owned: ["magnet"] })
  assert.deepEqual(arcade.wallet.owned, ["magnet"])
  assert.equal(arcade.wallet.ownedKnown, true)
  const heard: unknown[] = []
  arcade.on("owned", (owned) => heard.push(owned))
  // A spend's answer comes after its wallet event: what is owned is current when it resolves.
  assert.deepEqual(await arcade.wallet.spend("shield"), { ok: true, balance: 80 })
  assert.deepEqual(arcade.wallet.owned, ["magnet", "shield"])
  // A purchase on another device, and then a host that can no longer say.
  session.setOwned(["shield"])
  session.setOwned(null)
  await flush()
  assert.deepEqual(heard, [
    { skus: ["magnet", "shield"], known: true },
    { skus: ["shield"], known: true },
    { skus: [], known: false },
  ])
  assert.deepEqual(arcade.wallet.owned, [])
  assert.equal(arcade.wallet.ownedKnown, false)
})

test("a host that cannot say what was bought leaves the game to its save", async (t) => {
  const { arcade } = await framed(t, { manifest: SHOP })
  assert.deepEqual(arcade.wallet.owned, [])
  assert.equal(arcade.wallet.ownedKnown, false)
})

test("a host from before ownership: unknown, and its balance-only events still count", async (t) => {
  const old = (connect: unknown) => {
    const { owned: _owned, ownedKnown: _known, ...wallet } = (connect as { wallet: Record<string, unknown> }).wallet
    return { ...(connect as object), wallet }
  }
  const { arcade, session } = await framed(t, { manifest: SHOP }, old)
  assert.equal(arcade.wallet.ownedKnown, false)
  const heard: string[] = []
  arcade.on("owned", () => heard.push("owned"))
  arcade.on("wallet", (balance) => heard.push(`wallet:${balance}`))
  session.setBalance(55)
  await flush()
  assert.deepEqual(heard, ["wallet:55"])
})

test("the game believes only skus it sells, and says so once", async (t) => {
  const error = mock.method(console, "error", () => {})
  t.after(() => error.mock.restore())
  const forged = (connect: unknown) => {
    const c = connect as { wallet: Record<string, unknown> }
    return { ...c, wallet: { ...c.wallet, owned: ["magnet", "gold"], ownedKnown: true } }
  }
  const { arcade } = await framed(t, { manifest: SHOP }, forged)
  assert.deepEqual(arcade.wallet.owned, ["magnet"])
  assert.equal(arcade.wallet.ownedKnown, true)
  assert.equal(error.mock.calls.filter((call) => String(call.arguments[0]).includes("gold")).length, 1)
})

test("owned skus outside the contract make ownership unknown, never a guess", async (t) => {
  const error = mock.method(console, "error", () => {})
  t.after(() => error.mock.restore())
  const forged = (connect: unknown) => {
    const c = connect as { wallet: Record<string, unknown> }
    return { ...c, wallet: { ...c.wallet, owned: "magnet", ownedKnown: true } }
  }
  const { arcade } = await framed(t, { manifest: SHOP }, forged)
  assert.equal(arcade.wallet.ownedKnown, false)
  assert.deepEqual(arcade.wallet.owned, [])
})

test("input: a host that pauses idle games hears that there was input, at most every few seconds, and nothing more", async (t) => {
  const wire: WireEntry[] = []
  const { session, touch } = await framed(t, { idleSeconds: 120, observe: (entry) => wire.push(entry) })
  assert.equal(session.state().input, true, "ready said the game reports input")
  const inputs = () => wire.filter((entry) => entry.from === "game" && (entry.data as { method?: unknown }).method === "input.activity")
  const realNow = Date.now
  let clock = realNow()
  Date.now = () => clock
  t.after(() => {
    Date.now = realNow
  })
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  for (const type of ["pointerdown", "keydown", "touchstart", "pointermove", "wheel"]) touch(type)
  await flush()
  assert.equal(inputs().length, 1, "five kinds of input at once: one message")
  const [first] = inputs()
  assert.ok(first)
  assert.deepEqual((first.data as { params?: unknown }).params, {}, "no content: only that there was input")
  clock += INPUT_EVERY_MS
  touch("keydown")
  await flush()
  assert.equal(inputs().length, 2, "the next, a few seconds on")
  assert.deepEqual(logged, [])
})

test("input: a host that does not pause idle games is sent nothing", async (t) => {
  const wire: WireEntry[] = []
  const { touch } = await framed(t, { observe: (entry) => wire.push(entry) })
  touch("pointerdown")
  touch("keydown")
  await flush()
  assert.deepEqual(
    wire.filter((entry) => entry.from === "game"),
    [],
  )
})

test("a browser that refuses an audio context: the game goes on in silence, and it is said once", async (t) => {
  let made = 0
  const errors = t.mock.method(console, "error", () => {})
  const globals = globalThis as { AudioContext?: unknown }
  globals.AudioContext = class {
    constructor() {
      made++
      throw new Error("the number of audio contexts is at its limit")
    }
  }
  t.after(() => delete globals.AudioContext)
  const { arcade, touch } = await framed(t)
  assert.equal(arcade.audio(), null)
  touch("pointerdown")
  assert.equal(arcade.audio(), null)
  assert.equal(made, 1, "it is not asked again at every tick of the music")
  assert.equal(errors.mock.callCount(), 1)
})

/** Long enough for a message, its answer and what the answer brings. */
const settled = async () => {
  for (let i = 0; i < 6; i++) await flush()
}

test("the last round ends in its grace and the game deals the next at once: play is over, and nothing is an error", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] })
  const errors = t.mock.method(console, "error", () => {})
  const { arcade, session } = await framed(t, { remaining: 2, graceSeconds: 20 })
  let ups = 0
  arcade.on("time-up", () => {
    ups++
    arcade.round.end(0)
  })
  arcade.round.begin()
  await settled()
  // A quarter second at a time: one jump would be a stall to the session.
  for (let i = 0; i < 12; i++) t.mock.timers.tick(250)
  await settled()
  assert.equal(arcade.clock.grace, true)
  // In one breath, before the host can say that time is up.
  arcade.round.end(5)
  arcade.round.begin()
  await settled()
  assert.equal(ups, 1)
  assert.equal(session.state().round.ended, 1)
  assert.equal(session.state().round.lastScore, 5)
  assert.deepEqual(errors.mock.calls.map((call) => String(call.arguments[0])).filter((said) => said.startsWith("[arcade]")), [])
})

test("time given just as the last round ends: the next round, already dealt, is a round", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] })
  const errors = t.mock.method(console, "error", () => {})
  const { arcade, session } = await framed(t, { remaining: 2, graceSeconds: 20 })
  arcade.round.begin()
  await settled()
  // A quarter second at a time: one jump would be a stall to the session.
  for (let i = 0; i < 12; i++) t.mock.timers.tick(250)
  await settled()
  assert.equal(arcade.clock.grace, true)
  session.setRemaining(60)
  arcade.round.end(5)
  arcade.round.begin()
  await settled()
  assert.equal(session.state().round.open, true)
  assert.equal(session.state().round.begun, 2)
  assert.deepEqual(errors.mock.calls.map((call) => String(call.arguments[0])).filter((said) => said.startsWith("[arcade]")), [])
})

test("time given as the last round ends: a whole round played before the word of it arrives keeps its score", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval", "Date"] })
  for (const time of [60, null]) {
    const { arcade, session } = await framed(t, { remaining: 2, graceSeconds: 20 })
    arcade.round.begin()
    await settled()
    for (let i = 0; i < 12; i++) t.mock.timers.tick(250)
    await settled()
    assert.equal(arcade.clock.grace, true)
    session.setRemaining(time)
    arcade.round.end(5)
    arcade.round.begin()
    arcade.round.end(9)
    arcade.round.begin()
    await settled()
    const { round } = session.state()
    assert.deepEqual([round.begun, round.ended, round.lastScore, round.open], [3, 2, 9, true])
  }
})

/** A press inside the frame: whether the game would hear of it. The kit's listeners are the only ones on this window. */
function pressed(touch: (type: string, event?: unknown) => void): boolean {
  let stopped = false
  touch("click", { cancelable: true, preventDefault() {}, stopImmediatePropagation: () => (stopped = true) })
  return !stopped
}

test("nothing in the game answers from the ask until the answer is in, for a problem and for a spend", async (t) => {
  const { arcade, services, touch } = await framed(t)
  for (const [ask, name] of [[() => arcade.problems.ask("revive"), "askProblem"], [() => arcade.wallet.spend("magnet"), "confirmSpend"]] as const) {
    let answer: (value: never) => void = () => {}
    ;(services as Record<string, unknown>)[name] = () => new Promise((done) => (answer = done))
    assert.equal(pressed(touch), true)
    const asked = ask()
    assert.equal(pressed(touch), false, `${name}: before the host has heard`)
    await flush()
    assert.equal(arcade.paused, true)
    assert.equal(pressed(touch), false, `${name}: while it is up`)
    answer((name === "askProblem" ? { outcome: "incorrect", secondsAdded: 0 } : false) as never)
    await asked
    assert.equal(pressed(touch), true, `${name}: answered`)
    await flush()
  }
})

test("a problem that cannot be asked, or time running out under one, leaves the game answering", async (t) => {
  t.mock.method(console, "error", () => {})
  const { arcade, services, session, touch } = await framed(t)
  await arcade.problems.ask("chest")
  assert.equal(pressed(touch), true, "refused")
  ;(services as Record<string, unknown>)["askProblem"] = () => new Promise(() => {})
  void arcade.problems.ask("revive")
  await flush()
  assert.equal(pressed(touch), false)
  session.dispose()
  await flush()
  assert.equal(pressed(touch), true, "the host is gone")
})

test("a host that never puts its question up does not keep the game", async (t) => {
  const { arcade, touch } = await framed(t, {}, (message) => message)
  t.mock.timers.enable({ apis: ["setTimeout"] })
  // The port is there and nobody reads it: no pause, no answer.
  const asked = arcade.problems.ask("revive")
  assert.equal(pressed(touch), false)
  t.mock.timers.tick(QUESTION_MS)
  assert.equal(pressed(touch), true)
  t.mock.timers.reset()
  await asked
})

test("while a question is up nothing answers, however long; one lost under a pause lets go once play has gone on", async (t) => {
  // A host of our own, that hears the ask and says nothing of it.
  let host: MessagePort | null = null
  let opened: unknown = null
  const first = await framed(t, {}, (message) => (opened = message))
  first.session.dispose()
  const heard = new Map<string, ((event: unknown) => void)[]>()
  const add = (type: string, listener: (event: unknown) => void) => void heard.set(type, [...(heard.get(type) ?? []), listener])
  const tell = (type: string, event: unknown) => {
    for (const listener of heard.get(type) ?? []) listener(event)
  }
  const parent = {
    postMessage() {
      const channel = new MessageChannel()
      host = channel.port1
      queueMicrotask(() => tell("message", { data: opened, ports: [channel.port2] }))
    },
  }
  ;(globalThis as { window?: unknown }).window = { parent, addEventListener: add, removeEventListener: () => {} }
  const arcade = (await connect(null, { timeoutMs: 1_000 })) as Arcade
  t.after(() => host?.close())
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const say = async (event: string) => {
    host?.postMessage({ event })
    for (let i = 0; i < 50 && arcade.paused !== (event === "pause"); i++) await new Promise((done) => setImmediate(done))
  }
  void arcade.problems.ask("revive")
  await say("pause")
  assert.equal(arcade.paused, true)
  t.mock.timers.tick(QUESTION_MS * 10)
  assert.equal(pressed(tell), false)
  await say("resume")
  t.mock.timers.tick(QUESTION_MS - 1)
  assert.equal(pressed(tell), false)
  t.mock.timers.tick(1)
  assert.equal(pressed(tell), true)
  t.mock.timers.reset()
})
