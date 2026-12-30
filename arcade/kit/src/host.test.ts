// The host's session on its own: the gates, the clock and every check on what
// a game sends. Time is the mocked clock, so a minute takes no time at all.

import assert from "node:assert/strict"
import { mock, test } from "node:test"

import type { ArcadeSession } from "./host.ts"
import { IDLE_MAX_SECONDS, isSettings, withDefaults } from "./contract.ts"
import { createSession, GAME_SANDBOX, gamePolicy } from "./host.ts"
import { flush, recordingPort, recordingServices, SETTINGS, sessionOptions, testManifest } from "./testing.ts"

type Opened = ReturnType<typeof recordingServices> & {
  session: ArcadeSession
  events: () => unknown[]
  names: () => string[]
  ask: (method: string, params?: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown; error?: { code: string; message: string } }>
}

let nextId = 1

type Context = { after: (fn: () => void) => void }

/** Open a session that is disposed when the test ends, pass or fail. */
function open(t: Context, overrides: Partial<Parameters<typeof sessionOptions>[0]> = {}): Opened {
  const recorded = recordingServices()
  const session = createSession(sessionOptions({ services: recorded.services, ...overrides }))
  t.after(() => session.dispose())
  const { port, events } = recordingPort()
  session.open(port)
  return {
    ...recorded,
    session,
    events,
    names: () => events().map((event) => (event as { event: string }).event),
    ask: async (method, params = {}) => {
      const response = await session.handle({ id: nextId++, method, params })
      assert.ok(response, `${method} got no response`)
      return response as never
    },
  }
}

const withClock = (t: Context) => {
  mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 0 })
  t.after(() => mock.timers.reset())
}

const clockOf = (opened: Opened) => opened.session.state().clock

/**
 * Let `ms` of play pass a quarter second at a time, as the session's timer
 * runs. One `mock.timers.tick(ms)` moves the clock to the end before any timer
 * fires, which to the session is a stall.
 */
const advance = (ms: number) => {
  for (let left = ms; left > 0; left -= 250) mock.timers.tick(Math.min(250, left))
}

test("connect carries what the manifest grants, and prices in the host's points", (t) => {
  const recorded = recordingServices()
  const session = createSession(
    sessionOptions({ services: recorded.services, points: (seconds) => seconds * 2, rooms: ["class"] }),
  )
  t.after(() => session.dispose())
  const connect = session.open(recordingPort().port)
  assert.equal(connect.contract, "arcade/1")
  assert.equal(connect.game, "test-game")
  assert.deepEqual([...connect.features].sort(), ["events", "problems", "rooms", "saves", "wallet"])
  assert.deepEqual(connect.wallet, { balance: 100, prices: { magnet: 60 }, owned: [], ownedKnown: false })
  assert.deepEqual(connect.problems, { available: true, remaining: 3 })
  assert.deepEqual(connect.rooms, ["class"])
  assert.deepEqual(connect.clock, { remaining: 300, rate: 1, grace: false })
  assert.equal(JSON.stringify(connect).includes("learner"), false)
})

test("a game that declares nothing gets no wallet, saves or rooms, and is denied their methods", async (t) => {
  const bare = testManifest({ saves: false, multiplayer: "none", problems: [], skus: {}, awards: {}, events: {} })
  const opened = open(t, { manifest: bare })
  for (const method of ["problem.ask", "wallet.spend", "save.load", "event.report", "room.join"]) {
    const reply = await opened.ask(method, {})
    assert.equal(reply.ok, false, method)
    assert.equal(reply.error?.code, "denied", method)
  }
  assert.equal((await opened.ask("round.begin")).ok, true)
})

test("an unknown method and a message with no id are refused without reaching a service", async (t) => {
  const opened = open(t)
  assert.equal((await opened.ask("items.next")).error?.code, "unknown_method")
  assert.equal(await opened.session.handle({ method: "round.begin" }), null)
  assert.equal(opened.calls.length, 0)
})

test("the clock runs only while the game runs, at the burn rate", (t) => {
  withClock(t)
  const opened = open(t, { remaining: 100 })
  advance(10_000)
  assert.equal(clockOf(opened).remaining, 90)

  opened.session.pause()
  advance(10_000)
  assert.equal(clockOf(opened).remaining, 90)
  opened.session.resume()

  opened.session.setRate(0.5)
  advance(10_000)
  assert.equal(clockOf(opened).remaining, 85)

  opened.session.setRate(0)
  advance(30_000)
  assert.equal(clockOf(opened).remaining, 85)

  opened.session.setRemaining(null)
  advance(30_000)
  assert.equal(clockOf(opened).remaining, null)
})

test("any burn rate from 0 to 4 burns at that rate; one outside it is the host's bug and throws", (t) => {
  withClock(t)
  const opened = open(t, { remaining: 100, rate: 2 })
  advance(10_000)
  assert.equal(clockOf(opened).remaining, 80)
  assert.equal(clockOf(opened).rate, 2)

  opened.session.setRate(0.25)
  advance(20_000)
  assert.equal(clockOf(opened).remaining, 75)

  opened.session.setRate(4)
  advance(5_000)
  assert.equal(clockOf(opened).remaining, 55)

  assert.throws(() => opened.session.setRate(4.5), RangeError)
  assert.throws(() => opened.session.setRate(-1), RangeError)
  assert.throws(() => opened.session.setRate(Number.NaN), RangeError)
  assert.equal(clockOf(opened).rate, 4)
  assert.throws(() => open(t, { rate: 9 }), RangeError)
})

test("a stalled timer burns no time: one tick charges at most a second", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 300 })
  advance(10_000)
  assert.equal(clockOf(opened).remaining, 290)

  // The laptop sleeps for ten minutes: the clock jumps, no timer fires.
  mock.timers.setTime(Date.now() + 10 * 60_000)
  mock.timers.tick(250)
  assert.equal(opened.session.state().over, false)
  assert.equal(clockOf(opened).remaining, 289)

  // A stall in a round's grace does not spend the grace either.
  opened.session.setRemaining(1)
  await opened.ask("round.begin")
  advance(1_250)
  assert.equal(clockOf(opened).grace, true)
  mock.timers.setTime(Date.now() + 10 * 60_000)
  mock.timers.tick(250)
  assert.equal(opened.session.state().over, false)
})

test("each warning is sent once at 60 and at 10, and again only after time rises above it", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 65 })
  advance(6_000)
  advance(50_000)
  const warnings = () =>
    opened.events().filter((e) => (e as { event: string }).event === "warning").map((e) => (e as { data: { seconds: number } }).data.seconds)
  assert.deepEqual(warnings(), [60, 10])
  opened.session.setRemaining(70)
  opened.session.setRemaining(50)
  assert.deepEqual(warnings(), [60, 10, 60])
})

test("time running out with no round open ends play at once", (t) => {
  withClock(t)
  const opened = open(t, { remaining: 5 })
  advance(5_000)
  assert.equal(opened.session.state().over, true)
  assert.ok(opened.names().includes("time-up"))
})

test("time running out during a round gives the round its grace, then ends regardless", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 5, graceSeconds: 20 })
  await opened.ask("round.begin")
  advance(5_000)
  assert.equal(opened.session.state().over, false)
  assert.equal(clockOf(opened).grace, true)

  // Paused, the grace does not run either.
  opened.session.pause()
  advance(60_000)
  assert.equal(opened.session.state().over, false)
  opened.session.resume()

  advance(19_000)
  assert.equal(opened.session.state().over, false)
  advance(1_500)
  assert.equal(opened.session.state().over, true)
})

test("a round that ends in its grace ends play then and there", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 2 })
  await opened.ask("round.begin")
  advance(2_500)
  assert.equal(clockOf(opened).grace, true)
  assert.equal((await opened.ask("round.end", { score: 12 })).ok, true)
  assert.equal(opened.session.state().over, true)
  assert.equal(opened.session.state().round.lastScore, 12)
})

test("after time-up nothing new starts and nothing resumes", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 1 })
  advance(1_500)
  assert.equal(opened.session.state().over, true)
  assert.equal((await opened.ask("round.begin")).error?.code, "unavailable")
  assert.deepEqual((await opened.ask("problem.ask", { reason: "revive" })).result, { outcome: "unavailable", secondsAdded: 0 })
  assert.deepEqual((await opened.ask("wallet.spend", { sku: "magnet" })).result, { ok: false, code: "unavailable" })
  opened.session.pause()
  opened.session.resume()
  assert.equal(opened.names().includes("resume"), false)
})

test("game.end is said once: a second call answers ok, the clock stops and no round begins after it", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 100 })
  await opened.ask("round.begin")
  advance(10_000)
  assert.equal(clockOf(opened).remaining, 90)

  assert.equal((await opened.ask("game.end", { reason: "finished" })).ok, true)
  assert.equal((await opened.ask("game.end", { reason: "quit" })).ok, true)
  assert.deepEqual(
    opened.calls.filter((c) => c.method === "ended"),
    [{ method: "ended", input: "finished" }],
  )
  assert.equal(opened.session.state().ended, "finished")

  advance(30_000)
  assert.equal(clockOf(opened).remaining, 90)
  assert.equal((await opened.ask("round.end", { score: 4 })).ok, true)
  assert.equal((await opened.ask("round.begin")).error?.code, "unavailable")
  // A bad reason is still the game's mistake, ended or not.
  assert.equal((await opened.ask("game.end", { reason: "bored" })).error?.code, "invalid_params")
})

test("a round reports a whole-number score, and only one round is open at a time", async (t) => {
  const opened = open(t)
  assert.equal((await opened.ask("round.end")).error?.code, "invalid_params")
  await opened.ask("round.begin")
  assert.equal((await opened.ask("round.begin")).error?.code, "invalid_params")
  assert.equal((await opened.ask("round.end", { score: 2.5 })).error?.code, "invalid_params")
  assert.equal((await opened.ask("round.end", { score: -1 })).error?.code, "invalid_params")
  assert.equal((await opened.ask("round.end", { score: 7 })).ok, true)
  assert.deepEqual(opened.session.state().round, { open: false, begun: 1, ended: 1, lastScore: 7 })
})

test("on the wire the game holds a problem's or a spend's answer before it is resumed", async (t) => {
  const recorded = recordingServices()
  const session = createSession(sessionOptions({ services: recorded.services, manifest: testManifest({ skus: { magnet: { price: 30 } } }) }))
  t.after(() => session.dispose())
  const { port, posted } = recordingPort()
  session.open(port)
  const order = () =>
    posted.map((m) => {
      const message = m as { event?: string; id?: number }
      return message.event ?? `answer ${message.id}`
    })
  const send = async (id: number, method: string, params: Record<string, unknown>) => {
    posted.length = 0
    port.onmessage?.({ data: { id, method, params } } as MessageEvent)
    await flush()
    await flush()
    return order()
  }
  for (const [id, method, params] of [
    [901, "problem.ask", { reason: "revive" }],
    [902, "wallet.spend", { sku: "magnet" }],
  ] as const) {
    const seen = await send(id, method, params)
    assert.ok(seen.includes(`answer ${id}`), `${method}: no answer on the wire (${seen.join(", ")})`)
    assert.ok(seen.indexOf(`answer ${id}`) < seen.indexOf("resume"), `${method}: resumed before its answer (${seen.join(", ")})`)
  }
})

test("a problem pauses the game, adds the host's seconds, and counts against the cap", async (t) => {
  const opened = open(t, { remaining: 100, problems: { enabled: true, cap: 1 } })
  const reply = await opened.ask("problem.ask", { reason: "revive" })
  assert.deepEqual(reply.result, { outcome: "correct", secondsAdded: 60 })
  assert.equal(clockOf(opened).remaining, 160)
  const names = opened.names()
  assert.ok(names.indexOf("pause") < names.indexOf("resume"))
  assert.deepEqual(opened.calls.map((c) => c.method), ["askProblem"])
  assert.deepEqual(opened.session.state().problems, { available: false, remaining: 0, asked: 1 })
  assert.ok(names.includes("problems"))

  // The cap is spent: no problem shown, no pause.
  const before = opened.events().length
  assert.deepEqual((await opened.ask("problem.ask", { reason: "revive" })).result, { outcome: "unavailable", secondsAdded: 0 })
  assert.equal(opened.events().length, before)
})

test("a problem declined or never shown does not count toward the cap", async (t) => {
  const opened = open(t, { remaining: 100, problems: { enabled: true, cap: 1 } })
  for (const outcome of ["declined", "unavailable"] as const) {
    opened.answers.problem = { outcome, secondsAdded: 0 }
    assert.deepEqual((await opened.ask("problem.ask", { reason: "revive" })).result, { outcome, secondsAdded: 0 })
    assert.deepEqual(opened.session.state().problems, { available: true, remaining: 1, asked: 0 })
  }
  opened.answers.problem = { outcome: "incorrect", secondsAdded: 0 }
  await opened.ask("problem.ask", { reason: "revive" })
  assert.deepEqual(opened.session.state().problems, { available: false, remaining: 0, asked: 1 })
})

test("a host with no problem to show after all says unavailable, and adds nothing", async (t) => {
  const opened = open(t, { remaining: 100, problems: { enabled: true, cap: 3 } })
  opened.answers.problem = { outcome: "unavailable", secondsAdded: 60 }
  const reply = await opened.ask("problem.ask", { reason: "revive" })
  assert.deepEqual(reply.result, { outcome: "unavailable", secondsAdded: 0 })
  assert.equal(clockOf(opened).remaining, 100)
  // The game was paused while the host looked, and runs again.
  assert.deepEqual(opened.session.state().paused, [])
})

test("a problem for a reason the manifest does not declare is refused", async (t) => {
  const opened = open(t)
  assert.equal((await opened.ask("problem.ask", { reason: "chest" })).error?.code, "invalid_params")
  assert.equal(opened.calls.length, 0)
})

test("problems turned off answer unavailable without pausing", async (t) => {
  const opened = open(t, { problems: { enabled: false, cap: null } })
  assert.deepEqual((await opened.ask("problem.ask", { reason: "revive" })).result, { outcome: "unavailable", secondsAdded: 0 })
  assert.equal(opened.names().includes("pause"), false)
})

test("unmetered play adds no seconds for a right answer", async (t) => {
  const opened = open(t, { remaining: null })
  assert.deepEqual((await opened.ask("problem.ask", { reason: "revive" })).result, { outcome: "correct", secondsAdded: 0 })
})

test("time added in the grace takes the round out of it", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 1 })
  await opened.ask("round.begin")
  advance(1_500)
  assert.equal(clockOf(opened).grace, true)
  await opened.ask("problem.ask", { reason: "extend-time" })
  assert.deepEqual(clockOf(opened), { remaining: 60, rate: 1, grace: false })
})

test("a spend asks the child, then the server, and the balance follows", async (t) => {
  const opened = open(t, { balance: 100 })
  assert.deepEqual((await opened.ask("wallet.spend", { sku: "magnet" })).result, { ok: true, balance: 70 })
  assert.deepEqual(opened.calls.map((c) => c.method), ["confirmSpend", "spend"])
  assert.deepEqual(opened.calls[0]?.input, { sku: "magnet", points: 30 })
  assert.equal(opened.session.state().balance, 70)
  assert.ok(
    opened.events().some((e) => JSON.stringify(e) === JSON.stringify({ event: "wallet", data: { balance: 70, owned: [], ownedKnown: false } })),
  )

  opened.answers.confirm = false
  assert.deepEqual((await opened.ask("wallet.spend", { sku: "magnet" })).result, { ok: false, code: "declined" })
})

test("a spend the child cannot afford is refused before anyone is asked", async (t) => {
  const opened = open(t, { balance: 10 })
  assert.deepEqual((await opened.ask("wallet.spend", { sku: "magnet" })).result, { ok: false, code: "insufficient" })
  assert.equal(opened.calls.length, 0)
})

test("a game cannot name a price or spend an undeclared sku", async (t) => {
  const opened = open(t)
  assert.equal((await opened.ask("wallet.spend", { sku: "gold" })).error?.code, "invalid_params")
  const priced = await opened.ask("wallet.spend", { sku: "magnet", price: 1 })
  assert.deepEqual(opened.calls[0]?.input, { sku: "magnet", points: 30 })
  assert.equal(priced.ok, true)
})

test("with no child's wallet, spends and awards are unavailable", async (t) => {
  const opened = open(t, { balance: null })
  assert.deepEqual((await opened.ask("wallet.spend", { sku: "magnet" })).result, { ok: false, code: "unavailable" })
  assert.deepEqual((await opened.ask("wallet.award", { name: "first-clear" })).result, { ok: false, code: "unavailable" })
})

test("an award pays the manifest's amount, and the server's repeat rule stands", async (t) => {
  const opened = open(t, { balance: 100 })
  assert.deepEqual((await opened.ask("wallet.award", { name: "first-clear", amount: 9999 })).result, { ok: true, amount: 20, balance: 120 })
  assert.deepEqual(opened.calls[0]?.input, { name: "first-clear", seconds: 20, repeat: "once" })
  opened.answers.award = { ok: false, code: "repeat" }
  assert.deepEqual((await opened.ask("wallet.award", { name: "first-clear" })).result, { ok: false, code: "repeat" })
  assert.equal((await opened.ask("wallet.award", { name: "made-up" })).error?.code, "invalid_params")
})

test("an award the server's daily cap refuses reaches the game as capped, and the balance stays", async (t) => {
  const opened = open(t, { balance: 100 })
  opened.answers.award = { ok: false, code: "capped" }
  assert.deepEqual((await opened.ask("wallet.award", { name: "first-clear" })).result, { ok: false, code: "capped" })
  assert.equal(opened.session.state().balance, 100)
})

test("an award answer outside the contract is logged and reaches the game as unavailable", async (t) => {
  const opened = open(t, { balance: 100 })
  const logged: unknown[] = []
  t.mock.method(console, "error", (...args: unknown[]) => logged.push(args))
  opened.answers.award = { ok: false, code: "bogus" } as never
  assert.deepEqual((await opened.ask("wallet.award", { name: "first-clear" })).result, { ok: false, code: "unavailable" })
  assert.equal(logged.length, 1)
})

test("a save is plain JSON within 32 KB, and a stale revision gets the newer save back", async (t) => {
  const opened = open(t)
  assert.deepEqual((await opened.ask("save.load")).result, { ok: true, save: null })
  assert.deepEqual((await opened.ask("save.store", { data: { best: 3 }, revision: 0 })).result, { ok: true, revision: 1 })
  assert.deepEqual((await opened.ask("save.store", { data: { best: 4 }, revision: 0 })).result, {
    ok: false,
    code: "stale",
    save: { data: { best: 3 }, revision: 1 },
  })
  assert.deepEqual((await opened.ask("save.store", { data: "x".repeat(40_000), revision: 1 })).result, { ok: false, code: "too-large" })
  assert.equal((await opened.ask("save.store", { data: { n: Number.NaN }, revision: 1 })).error?.code, "invalid_params")
  assert.equal((await opened.ask("save.store", { data: {}, revision: -1 })).error?.code, "invalid_params")
})

test("with no child to keep a save for, saves are unavailable", async (t) => {
  const opened = open(t, { saves: false })
  assert.deepEqual((await opened.ask("save.load")).result, { ok: false, code: "unavailable" })
  assert.deepEqual((await opened.ask("save.store", { data: 1, revision: 0 })).result, { ok: false, code: "unavailable" })
})

test("an event carries exactly its declared fields, in range", async (t) => {
  const opened = open(t)
  const report = (fields: Record<string, unknown>, name = "round-over") => opened.ask("event.report", { name, fields })
  assert.equal((await report({ stars: 4, ending: "time" })).ok, true)
  assert.deepEqual(opened.calls.at(-1), { method: "report", input: { name: "round-over", fields: { stars: 4, ending: "time" } } })
  assert.equal((await report({ stars: 4, ending: "time" }, "said-hi")).error?.code, "invalid_params")
  assert.equal((await report({ stars: 4, ending: "time", note: "hi" })).error?.code, "invalid_params")
  assert.equal((await report({ stars: 4, ending: "bored" })).error?.code, "invalid_params")
  assert.equal((await report({ stars: 101, ending: "time" })).error?.code, "invalid_params")
  assert.equal((await report({ stars: 1.5, ending: "time" })).error?.code, "invalid_params")
  assert.equal((await report({ ending: "time" })).error?.code, "invalid_params")
  assert.equal(opened.calls.filter((c) => c.method === "report").length, 1)
})

test("a room is joined only in a scope the adults allow, one at a time", async (t) => {
  const opened = open(t, { rooms: ["class"] })
  assert.deepEqual((await opened.ask("room.join", { scope: "everyone" })).result, { ok: false, code: "not-allowed" })
  const joined = (await opened.ask("room.join", { scope: "class" })).result as { ok: boolean; self: string }
  assert.equal(joined.ok, true)
  assert.deepEqual((await opened.ask("room.join", { scope: "class" })).result, { ok: false, code: "busy" })
})

test("room messages are numbers only, rate-limited, and others' arrive while the game's own do not echo", async (t) => {
  const opened = open(t)
  await opened.ask("room.join", { scope: "class" })
  const other = opened.hub.join("class", { avatar: null, label: "Bot 1" })
  const heard: unknown[] = []
  other.onState((from, state) => heard.push({ from, state }))
  await flush()

  assert.equal((await opened.ask("room.send", { state: ["hello"] })).error?.code, "invalid_params")
  assert.equal((await opened.ask("room.send", { state: new Array(65).fill(0) })).error?.code, "invalid_params")
  for (let i = 0; i < 10; i++) assert.equal((await opened.ask("room.send", { state: [i] })).ok, true)
  assert.equal((await opened.ask("room.send", { state: [10] })).error?.code, "rate_limited")
  assert.equal(heard.length, 10)

  other.send([1, 2, 3])
  const states = opened.events().filter((e) => JSON.stringify(e).includes('"type":"state"'))
  assert.equal(states.length, 1)
  assert.deepEqual((states[0] as { data: { state: number[] } }).data.state, [1, 2, 3])
  const members = opened.events().filter((e) => JSON.stringify(e).includes('"type":"members"'))
  assert.ok(members.length >= 1)
})

test("time-up closes the room", async (t) => {
  withClock(t)
  const opened = open(t, { remaining: 1 })
  await opened.ask("room.join", { scope: "class" })
  advance(1_500)
  assert.ok(opened.events().some((e) => JSON.stringify(e).includes('"type":"closed"')))
  assert.equal(opened.session.state().room, null)
})

test("a game that floods the host is rate-limited", async (t) => {
  const opened = open(t)
  let limited = 0
  for (let i = 0; i < 130; i++) {
    const reply = await opened.ask("event.report", { name: "round-over", fields: { stars: 1, ending: "time" } })
    if (reply.error?.code === "rate_limited") limited += 1
  }
  assert.equal(limited, 10)
})

test("the game's policy names only its own directory", () => {
  const policy = gamePolicy("http://127.0.0.1:4310/game/")
  assert.match(policy, /default-src 'none'/)
  assert.match(policy, /connect-src http:\/\/127\.0\.0\.1:4310\/game\/ data: blob:/)
  assert.doesNotMatch(policy, /'self'|\*/)
  // Opened on its own, a game's document is sandboxed as its frame is.
  assert.ok(policy.split("; ").includes(`sandbox ${GAME_SANDBOX}`))
  assert.equal(GAME_SANDBOX, "allow-scripts")
  assert.throws(() => gamePolicy("http://127.0.0.1:4310/game"))
  assert.throws(() => gamePolicy("http://a.test/x/; script-src *"))
})

test("a host at several origins: the policy names the game's directory at each, and nothing more", () => {
  const one = "https://amp.example.test/api/arcade/g/abc/"
  const two = "http://127.0.0.1:4860/api/arcade/g/abc/"
  const policy = gamePolicy([one, two])
  for (const name of ["script-src", "style-src", "img-src", "media-src", "font-src", "connect-src", "worker-src"]) {
    const directive = policy.split("; ").find((d) => d.startsWith(`${name} `)) ?? ""
    const named = directive.split(" ").filter((source) => /^https?:/.test(source))
    assert.deepEqual(named, [one, two], name)
  }
  assert.doesNotMatch(policy, /'self'|\*/)
  assert.ok(policy.split("; ").includes(`sandbox ${GAME_SANDBOX}`))
  // One base given in a list is the policy of that base; a repeat is named once.
  assert.equal(gamePolicy([one]), gamePolicy(one))
  assert.equal(gamePolicy([one, one]), gamePolicy(one))
  assert.throws(() => gamePolicy([]))
  assert.throws(() => gamePolicy([one, "http://a.test/x/; script-src *"]))
  assert.throws(() => gamePolicy([one, "http://a.test/x"]))
})

test("stress reaches a game only when it declares it and the host names the check", (t) => {
  const stressOf = (manifest: Record<string, unknown>, extra: Record<string, unknown>) => {
    const session = createSession(
      sessionOptions({ services: recordingServices().services, manifest: testManifest(manifest), ...extra } as never),
    )
    t.after(() => session.dispose())
    return session.open(recordingPort().port).settings.stress
  }
  const declared = { stress: true }
  assert.equal(stressOf({}, {}), false)
  assert.equal(stressOf(declared, {}), false, "a game turned stress on by itself")
  assert.equal(stressOf({}, { checkOnly: { stress: true } }), false, "stress reached a game that never declared it")
  assert.equal(stressOf({ stress: false }, { checkOnly: { stress: true } }), false)
  // A host that writes it into settings (a production host's mistake) is not obeyed.
  assert.equal(stressOf(declared, { settings: { ...SETTINGS, stress: true } }), false)
  assert.equal(stressOf(declared, { checkOnly: { stress: true } }), true)
})

test("pilot reaches a game only when it declares it and the host names the check, and a guest hears false from an older host", (t) => {
  const pilotOf = (manifest: Record<string, unknown>, extra: Record<string, unknown>) => {
    const session = createSession(
      sessionOptions({ services: recordingServices().services, manifest: testManifest(manifest), ...extra } as never),
    )
    t.after(() => session.dispose())
    return session.open(recordingPort().port).settings.pilot
  }
  assert.equal(pilotOf({ pilot: true }, {}), false)
  assert.equal(pilotOf({}, { checkOnly: { pilot: true } }), false)
  assert.equal(pilotOf({ pilot: true }, { settings: { ...SETTINGS, pilot: true } }), false, "a host turned pilot on through settings")
  assert.equal(pilotOf({ pilot: true, stress: true }, { checkOnly: { stress: true } }), false)
  assert.equal(pilotOf({ pilot: true }, { checkOnly: { pilot: true } }), true)
  const { pilot: _, ...older } = SETTINGS
  assert.equal(isSettings(older), true)
  assert.equal(withDefaults(older).pilot, false)
  assert.equal(isSettings({ ...SETTINGS, pilot: "yes" }), false)
})

test("hostClock is false unless the host says it shows the time, and a host that predates it still connects", (t) => {
  const clockOf = (settings: Record<string, unknown>) => {
    const session = createSession(sessionOptions({ services: recordingServices().services, settings } as never))
    t.after(() => session.dispose())
    return session.open(recordingPort().port).settings.hostClock
  }
  const { hostClock: _, ...older } = SETTINGS
  assert.equal(clockOf(older), false)
  assert.equal(clockOf({ ...SETTINGS, hostClock: true }), true)
  assert.equal(isSettings(older), true, "settings without hostClock are refused")
  assert.equal(isSettings({ ...SETTINGS, hostClock: "yes" }), false)
})

test("a host cannot switch stress with setSettings", (t) => {
  const opened = open(t, { manifest: testManifest({ stress: true }) })
  opened.session.setSettings({ stress: true } as never)
  assert.equal(opened.session.state().settings.stress, false)
})

for (const kind of ["stress", "pilot"] as const) test(`under ${kind} nothing counts: no score, save, award, spend or report reaches the host`, async (t) => {
  const opened = open(t, { manifest: testManifest({ [kind]: true }), checkOnly: { [kind]: true } } as never)
  assert.equal(opened.session.state().settings[kind], true)
  assert.equal((await opened.ask("round.begin")).ok, true)
  assert.equal((await opened.ask("round.end", { score: 900 })).ok, true)
  assert.equal(opened.session.state().round.lastScore, null)
  assert.deepEqual((await opened.ask("save.store", { data: { best: 1 }, revision: 0 })).result, { ok: false, code: "unavailable" })
  assert.deepEqual((await opened.ask("save.load")).result, { ok: false, code: "unavailable" })
  assert.deepEqual((await opened.ask("wallet.spend", { sku: "magnet" })).result, { ok: false, code: "unavailable" })
  assert.deepEqual((await opened.ask("wallet.award", { name: "first-clear" })).result, { ok: false, code: "unavailable" })
  assert.equal((await opened.ask("event.report", { name: "round-over", fields: { stars: 1, ending: "time" } })).ok, true)
  assert.deepEqual(opened.calls, [])
})

test("a stress session tells the game it has no wallet and no saves", (t) => {
  const session = createSession(
    sessionOptions({ services: recordingServices().services, manifest: testManifest({ stress: true }), checkOnly: { stress: true } } as never),
  )
  t.after(() => session.dispose())
  const connect = session.open(recordingPort().port)
  assert.equal(connect.wallet, null)
  assert.equal(connect.saves, false)
})

test("after time-up, the last round's own reports are taken until it ends; later ones are dropped quietly", async (t) => {
  const opened = open(t)
  const report = () => opened.ask("event.report", { name: "round-over", fields: { stars: 1, ending: "time" } })
  await opened.ask("round.begin")
  opened.session.timeUp()
  assert.equal((await report()).ok, true)
  assert.equal(opened.calls.filter((c) => c.method === "report").length, 1)
  await opened.ask("round.end", { score: 3 })
  const late = await report()
  assert.equal(late.ok, true, "a late report is refused quietly, not as an error the game must log")
  assert.equal(opened.calls.filter((c) => c.method === "report").length, 1)
})

// ─── What the child owns ─────────────────────────────────────────────────────

const SHOP = { skus: { magnet: { price: 30 }, shield: { price: 20 } } }

const wallets = (opened: Opened) =>
  opened.events().filter((e) => (e as { event: string }).event === "wallet").map((e) => (e as { data: unknown }).data)

test("what the host has on record as bought reaches the game at connect, only skus the manifest declares", (t) => {
  const error = mock.method(console, "error", () => {})
  t.after(() => error.mock.restore())
  const session = createSession(
    sessionOptions({ services: recordingServices().services, manifest: testManifest(SHOP), owned: ["shield", "gold", "shield"] }),
  )
  t.after(() => session.dispose())
  const connect = session.open(recordingPort().port)
  assert.deepEqual(connect.wallet, { balance: 100, prices: { magnet: 30, shield: 20 }, owned: ["shield"], ownedKnown: true })
  assert.deepEqual(session.state().owned, ["shield"])
  assert.equal(error.mock.callCount(), 1)
  assert.match(String(error.mock.calls[0]?.arguments[0]), /gold, shield/)
})

test("a host that cannot say what was bought tells the game so, with an empty list", (t) => {
  const opened = open(t, { manifest: testManifest(SHOP) })
  assert.equal(opened.session.state().owned, null)
  opened.session.setBalance(90)
  assert.deepEqual(wallets(opened), [{ balance: 90, owned: [], ownedKnown: false }])
})

test("a spend adds its sku to what is owned, and the game hears both before the answer", async (t) => {
  const opened = open(t, { manifest: testManifest(SHOP), owned: [] })
  const asked = opened.ask("wallet.spend", { sku: "shield" })
  const result = (await asked).result
  assert.deepEqual(result, { ok: true, balance: 80 })
  assert.deepEqual(wallets(opened), [{ balance: 80, owned: ["shield"], ownedKnown: true }])
  assert.deepEqual(opened.session.state().owned, ["shield"])
})

test("after a spend the server's own list wins, checked against the manifest", async (t) => {
  const error = mock.method(console, "error", () => {})
  t.after(() => error.mock.restore())
  const opened = open(t, { manifest: testManifest(SHOP), owned: [] })
  opened.answers.owned = ["magnet", "shield", "retired"]
  await opened.ask("wallet.spend", { sku: "shield" })
  assert.deepEqual(opened.session.state().owned, ["magnet", "shield"])
  assert.equal(error.mock.callCount(), 1)
})

test("a spend while ownership is unknown leaves it unknown", async (t) => {
  const opened = open(t, { manifest: testManifest(SHOP) })
  await opened.ask("wallet.spend", { sku: "shield" })
  assert.equal(opened.session.state().owned, null)
  assert.deepEqual(wallets(opened), [{ balance: 80, owned: [], ownedKnown: false }])
})

test("setOwned tells the game of a purchase made elsewhere, once, and null makes it unknown", (t) => {
  const opened = open(t, { manifest: testManifest(SHOP), owned: [] })
  opened.session.setOwned(["magnet"])
  opened.session.setOwned(["magnet"])
  opened.session.setOwned(null)
  assert.deepEqual(wallets(opened), [
    { balance: 100, owned: ["magnet"], ownedKnown: true },
    { balance: 100, owned: [], ownedKnown: false },
  ])
})

test("with no wallet, or under stress, nothing about what is owned is sent", (t) => {
  for (const extra of [{ balance: null }, { manifest: testManifest({ ...SHOP, stress: true }), checkOnly: { stress: true } }]) {
    const opened = open(t, { manifest: testManifest(SHOP), owned: ["magnet"], ...extra } as never)
    opened.session.setOwned(["shield"])
    assert.deepEqual(wallets(opened), [])
  }
})

// ─── Idle: nobody touching the screen ────────────────────────────────────────

/** A session whose game said, as it got ready, that it reports input. */
function openReporting(t: Context, overrides: Partial<Parameters<typeof sessionOptions>[0]> = {}, input = true): Opened {
  const recorded = recordingServices()
  const session = createSession(sessionOptions({ services: recorded.services, ...overrides }))
  t.after(() => session.dispose())
  const { port, events } = recordingPort()
  session.open(port, { input })
  return {
    ...recorded,
    session,
    events,
    names: () => events().map((event) => (event as { event: string }).event),
    ask: async (method, params = {}) => {
      const response = await session.handle({ id: nextId++, method, params })
      assert.ok(response, `${method} got no response`)
      return response as never
    },
  }
}

test("idle: with no input for the host's idle seconds the game is paused for the host; input and a resume start the count again", async (t) => {
  withClock(t)
  const opened = openReporting(t, { idleSeconds: 120, remaining: 3_600 })
  assert.equal(opened.session.state().input, true)
  advance(100_000)
  assert.deepEqual((await opened.ask("input.activity")).ok, true)
  advance(119_000)
  assert.deepEqual(opened.session.state().paused, [], "input 119 s ago: playing")
  advance(2_000)
  assert.deepEqual(opened.session.state().paused, ["idle"])
  assert.equal(opened.names().filter((name) => name === "pause").length, 1)
  // The clock stops with it.
  const held = clockOf(opened).remaining
  advance(30_000)
  assert.equal(clockOf(opened).remaining, held)
  // The host's cover was touched: play again, the count from now.
  opened.session.resume("idle")
  assert.deepEqual(opened.session.state().paused, [])
  advance(119_000)
  assert.deepEqual(opened.session.state().paused, [])
  advance(2_000)
  assert.deepEqual(opened.session.state().paused, ["idle"])
})

test("idle: time paused for anything else is not idle time", (t) => {
  withClock(t)
  const opened = openReporting(t, { idleSeconds: 120, remaining: 3_600 })
  advance(100_000)
  opened.session.pause("hidden")
  advance(600_000)
  opened.session.resume("hidden")
  advance(100_000)
  assert.deepEqual(opened.session.state().paused, [], "100 s since the page came back")
})

test("idle: a game that never said it reports input is never paused for it, and a host that names no idle seconds never idles", (t) => {
  withClock(t)
  const silent = openReporting(t, { idleSeconds: 120 }, false)
  assert.equal(silent.session.state().input, false)
  advance(600_000)
  assert.deepEqual(silent.session.state().paused, [])
  const unmetered = openReporting(t, {})
  advance(600_000)
  assert.deepEqual(unmetered.session.state().paused, [])
})

test("idle: the connect says whether the host listens, so a game sends input only to a host that counts it", () => {
  const recorded = recordingServices()
  const listening = createSession(sessionOptions({ services: recorded.services, idleSeconds: 120 }))
  const { port } = recordingPort()
  assert.equal(listening.open(port, { input: true }).idle, true)
  listening.dispose()
  const deaf = createSession(sessionOptions({ services: recorded.services }))
  const other = recordingPort()
  assert.equal(deaf.open(other.port).idle, false)
  deaf.dispose()
})

test("idle: a game where watching is play asks for longer in game.json, up to the kit's limit", (t) => {
  withClock(t)
  const tycoon = openReporting(t, { idleSeconds: 120, remaining: 3_600, manifest: testManifest({ idleSeconds: 600 }) })
  advance(590_000)
  assert.deepEqual(tycoon.session.state().paused, [])
  advance(20_000)
  assert.deepEqual(tycoon.session.state().paused, ["idle"])
  // A host asking for longer than the game wins too.
  const patient = openReporting(t, { idleSeconds: 300, remaining: 3_600, manifest: testManifest({ idleSeconds: 200 }) })
  advance(290_000)
  assert.deepEqual(patient.session.state().paused, [])
  // Past the kit's limit, a game.json is refused.
  assert.throws(() => testManifest({ idleSeconds: IDLE_MAX_SECONDS + 1 }), /idleSeconds/)
})
