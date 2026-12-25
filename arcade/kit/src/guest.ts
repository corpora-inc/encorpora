// The game's side: `connect()` and the client it returns.
//
// A game calls `connect(root)` once. It gets the client, or a "cannot start
// here" card in `root` and `null`. Everything after that is synchronous to read
// (settings, clock, balance, whether problems are on) and asynchronous only
// where a person or a server has to answer (a problem, a spend, a save).
//
// Nothing here throws at a game for an expected outcome. A problem that cannot
// be shown resolves `unavailable`; a spend the child declines resolves with a
// code. A mistake by the game's author (a method its game.json does not
// declare, a field it never named) is written to the console, loudly, once.

import { PROTOCOL_VERSION, awaitPort, createCaller } from "../../../dynawalla/packs/sdk/src/index.ts"
import { renderCannotStart } from "./card.ts"
import { createHold } from "./hold.ts"
import type {
  AwardResult,
  Clock,
  Connect,
  EndReason,
  Feature,
  Json,
  LoadResult,
  Member,
  Method,
  ProblemReason,
  ProblemResult,
  ProblemsState,
  RoomEvent,
  RoomScope,
  Settings,
  SpendResult,
  StoreResult,
  WarningSeconds,
} from "./contract.ts"
import { CONTRACT, INPUT_EVERY_MS, METHODS, isAwardResult, isConnect, isSkuList, ownedAmong, parseHostEvent, permits, withDefaults } from "./contract.ts"

/** What a game can listen for. */
export type ArcadeEvents = {
  readonly settings: Settings
  /** Stop all motion and all sound until `resume`. */
  readonly pause: undefined
  readonly resume: undefined
  readonly clock: Clock
  readonly warning: WarningSeconds
  /** Play is over. End any open round with its score; nothing will resume. */
  readonly "time-up": undefined
  /** The balance changed, in display points. */
  readonly wallet: number
  /** What the host has on record as bought changed: after a spend, or a purchase on another device. */
  readonly owned: { readonly skus: readonly string[]; readonly known: boolean }
  readonly problems: ProblemsState
}

export type Room = {
  readonly scope: RoomScope
  /** This player's member id in the room. */
  readonly self: string
  /** Everyone in the room, this player included. */
  readonly members: readonly Member[]
  readonly closed: boolean
  /** A small state message to everyone else: at most 64 numbers, at most 10 a second. */
  send(state: readonly number[]): void
  onMembers(listener: (members: readonly Member[]) => void): () => void
  onState(listener: (from: string, state: readonly number[]) => void): () => void
  onClosed(listener: () => void): () => void
  leave(): void
}

export type Arcade = {
  /** The id in game.json, as the host started it. */
  readonly game: string
  readonly settings: Settings
  /** The child's avatar as catalog item ids, opaque to the game, or `null`. */
  readonly avatar: readonly string[] | null
  readonly clock: Clock
  readonly paused: boolean
  /** Time is up. Nothing will resume. */
  readonly over: boolean

  on<K extends keyof ArcadeEvents>(event: K, listener: (data: ArcadeEvents[K]) => void): () => void

  /**
   * Mark when play starts and stops. The host uses it to end play kindly: if
   * time runs out during a round, the round gets a short grace to finish.
   */
  readonly round: {
    begin(): void
    /** `score` is a whole number, 0 to a billion, if the game has one. */
    end(score?: number): void
  }

  readonly problems: {
    readonly available: boolean
    /** How many more this session, or `null` for no cap. */
    readonly remaining: number | null
    /**
     * Ask the host for a problem. The host pauses the game, shows its own
     * problem, and resolves. On `correct` the game grants its own thing.
     * Retrying a failed level must never need one.
     */
    ask(reason: ProblemReason): Promise<ProblemResult>
  }

  readonly wallet: {
    /** Display points, or `null` when there is no child's wallet here. */
    readonly balance: number | null
    /** What an sku costs in display points, or `null` when it cannot be bought here. */
    price(sku: string): number | null
    /**
     * The skus of this game the host has on record as bought, each once. When
     * `ownedKnown` is false the host cannot say (it is empty then): use the
     * game's own save.
     */
    readonly owned: readonly string[]
    readonly ownedKnown: boolean
    /** Spend on an sku game.json declares. The host asks the child first. On `ok`, `owned` is already current. */
    spend(sku: string): Promise<SpendResult>
    /** Claim an award game.json declares. The host applies its amount and repeat rule. */
    award(name: string): Promise<AwardResult>
  }

  readonly saves: {
    /** False with no child to keep a save for. */
    readonly available: boolean
    load(): Promise<LoadResult>
    /**
     * Store over the revision the game last loaded or stored (0 for none). A
     * stale revision is refused with the newer save, never overwritten.
     */
    store(data: Json, revision: number): Promise<StoreResult>
  }

  /** Report an event game.json declares. Numbers and declared names only. */
  report(name: string, fields: Readonly<Record<string, number | string>>): void

  readonly rooms: {
    /** The scopes the adults allow right now. Empty when there are none. */
    readonly scopes: readonly RoomScope[]
    /** Join a room, or `null` when the host would not. One room at a time. */
    join(scope: RoomScope): Promise<Room | null>
  }

  /** The game is finished, or the child quit from inside it. */
  end(reason: EndReason): void

  /**
   * Run `step` once a frame while play runs: never while paused or after time
   * is up. `dt` is in seconds, at most 0.1, and 0 on the first frame after a
   * pause. Returns a stop function. A frame that throws is logged and the next
   * one still runs: one bad moment is not the end of a child's game.
   */
  loop(step: (dt: number) => void): () => void

  /**
   * The game's audio context, made on first use. The kit suspends it while
   * paused, after time is up and while sound is off, and starts it on the first
   * touch, click or key. `null` where there is no Web Audio.
   */
  audio(): AudioContext | null
}

/** A host puts its question up, and pauses the game under it, at once. One that has not in this long will not: the game answers again. */
export const QUESTION_MS = 3_000

/** How long to wait for a host before drawing the card. */
const CONNECT_TIMEOUT_MS = 15_000

/**
 * Why a call failed, in the arcade's words. The transport is the pack SDK's
 * (`dynawalla/packs/sdk`), and the words it closes a port with speak of packs.
 */
function failure(error: unknown): string {
  if ((error as { code?: unknown } | null)?.code === "closed") return "the host closed this game"
  return error instanceof Error ? error.message : String(error)
}

/** Whether a stylesheet is on the page; `null` while it is on its way. */
function isStyled(link: HTMLLinkElement): boolean | null {
  if (!link.sheet) return null
  try {
    // A 404 leaves a sheet with no rules in it.
    return link.sheet.cssRules.length > 0
  } catch (error) {
    // Asked for with `crossorigin`, as a build's are, it never came. Asked for without, it can't be told.
    console.warn(`[arcade] ${link.href} can't be read`, error)
    return link.crossOrigin === null
  }
}

/**
 * The address of a stylesheet that did not load, or `null`. A game without
 * one runs, connects and cannot be seen: while a host's release rolls out, a
 * game's page and script can come from one server and its stylesheet be asked
 * of another that does not have it.
 */
async function unstyled(): Promise<string | null> {
  if (typeof document === "undefined") return null
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
    // WebKit runs a module before the stylesheets are in.
    if (isStyled(link) === null && document.readyState !== "complete")
      await new Promise((done) => {
        link.addEventListener("load", done, { once: true })
        link.addEventListener("error", done, { once: true })
        window.addEventListener("load", done, { once: true })
      })
    if (!isStyled(link)) return link.href
  }
  return null
}

/**
 * Connect to the host. On failure, draw the "cannot start here" card in `root`
 * and resolve `null`. A game whose stylesheet did not load never says it is
 * ready: to the host it has not started, so the host may frame it again.
 */
export async function connect(root: HTMLElement | null, options: { timeoutMs?: number } = {}): Promise<Arcade | null> {
  const timeoutMs = options.timeoutMs ?? CONNECT_TIMEOUT_MS
  try {
    const missing = await unstyled()
    if (missing !== null) throw new Error(`${missing} did not load; the game cannot start`)
    const { message, port } = await awaitPort({
      accept: isConnect,
      // `input`: this side says when there was input, for a host that
      // pauses a game no one is touching (`input.activity`).
      ready: { event: "ready", protocol: PROTOCOL_VERSION, contract: CONTRACT, input: true },
      timeoutMs,
      noHost: "this game is not framed by an arcade host",
      // The second tap of a double tap does not press what the first brought up.
      refuseTapThrough: true,
    })
    return makeClient(message, port)
  } catch (error) {
    const timedOut = (error as { code?: unknown } | null)?.code === "timeout"
    console.error(`[arcade] ${timedOut ? `no arcade host connected within ${timeoutMs} ms; the game cannot start` : failure(error)}`)
    if (root) renderCannotStart(root)
    return null
  }
}

function makeClient(connect: Connect, port: MessagePort): Arcade {
  const caller = createCaller(port)
  const listeners = new Map<keyof ArcadeEvents, Set<(data: never) => void>>()
  const said = new Set<string>()
  const say = (key: string, message: string) => {
    if (said.has(key)) return
    said.add(key)
    console.error(`[arcade] ${message}`)
  }

  let settings = withDefaults(connect.settings)
  let clock = connect.clock
  let paused = connect.paused
  let over = connect.over
  let balance = connect.wallet?.balance ?? null
  const prices = connect.wallet?.prices ?? {}
  /** `null` is unknown. Only skus the connect priced, each once; a host that predates ownership sends none. */
  const believe = (skus: unknown, known: unknown): readonly string[] | null => {
    if (skus === undefined && known === undefined) return null
    if (!isSkuList(skus) || typeof known !== "boolean") {
      say("owned-shape", "the host sent owned skus outside the contract; ownership is unknown, use the game's save.")
      return null
    }
    if (!known) return null
    const { owned: kept, dropped } = ownedAmong(skus, prices)
    if (dropped.length > 0) say("owned-sku", `the host said skus this game does not sell are owned (${dropped.map(String).join(", ")}); they are ignored.`)
    return kept
  }
  const given = connect.wallet as (Partial<Record<"owned" | "ownedKnown", unknown>> | null)
  let owned = given ? believe(given.owned, given.ownedKnown) : null
  let problems = connect.problems
  let room: RoomImpl | null = null

  const fire = <K extends keyof ArcadeEvents>(event: K, data: ArcadeEvents[K]) => {
    for (const listener of [...(listeners.get(event) ?? [])]) {
      try {
        ;(listener as (data: ArcadeEvents[K]) => void)(data)
      } catch (error) {
        console.error(`[arcade] a ${event} listener threw`, error)
      }
    }
  }

  /** A call the game's manifest allows, or a loud local refusal. */
  const call = async (method: Method, params: Record<string, unknown>): Promise<{ ok: true; result: unknown } | { ok: false }> => {
    if (!permits(connect.features, method)) {
      say(`denied:${method}`, `${method} is not open to this game: declare it in game.json (feature ${String(METHODS[method].feature)}).`)
      return { ok: false }
    }
    try {
      return { ok: true, result: await caller.call(method, params, METHODS[method].budgetMs) }
    } catch (error) {
      console.error(`[arcade] ${method} failed: ${failure(error)}`)
      return { ok: false }
    }
  }
  /** Fire and forget, with any refusal logged. */
  const send = (method: Method, params: Record<string, unknown>) => {
    void call(method, params)
  }

  // ─── Document ──────────────────────────────────────────────────────────────

  const apply = () => {
    if (typeof document === "undefined") return
    const root = document.documentElement
    const { top, right, bottom, left } = settings.safeArea
    root.style.setProperty("--arcade-safe-top", `${top}px`)
    root.style.setProperty("--arcade-safe-right", `${right}px`)
    root.style.setProperty("--arcade-safe-bottom", `${bottom}px`)
    root.style.setProperty("--arcade-safe-left", `${left}px`)
    root.style.colorScheme = settings.scheme
    root.dataset["arcadeScheme"] = settings.scheme
    root.dataset["arcadeMotion"] = settings.reducedMotion ? "reduce" : "full"
    root.lang = settings.locale
  }

  // ─── The last round ────────────────────────────────────────────────────────

  /**
   * A round that ends in its grace ends play, and the host says so a moment
   * later. A game that deals the next round in that moment is not at fault:
   * what it says of rounds is held here, in order, and goes to the host only if
   * time was added after all. `null`: no round has ended in a grace.
   */
  let held: { readonly method: "round.begin" | "round.end"; readonly params: Record<string, unknown> }[] | null = null

  // ─── Audio ─────────────────────────────────────────────────────────────────

  let context: AudioContext | null = null
  /** The browser would not make one. It is not asked again: a game asks at every tick of its music. */
  let refused = false
  let unlocked = false
  const syncAudio = () => {
    if (!context) return
    const want = unlocked && settings.sound && !paused && !over
    const action = want ? context.resume() : context.suspend()
    action.catch((error: unknown) => console.error("[arcade] the audio context would not change state", error))
  }
  const unlock = () => {
    unlocked = true
    syncAudio()
  }

  // ─── Port ──────────────────────────────────────────────────────────────────

  port.onmessage = (event: MessageEvent) => {
    if (caller.settle(event.data)) return
    const message = parseHostEvent(event.data)
    if (!message) {
      say(`bad:${String((event.data as { event?: unknown } | null)?.event)}`, "the host sent a message that is not the contract; it was dropped.")
      return
    }
    switch (message.event) {
      case "settings":
        settings = message.data
        apply()
        syncAudio()
        fire("settings", settings)
        return
      case "pause":
        if (paused || over) return
        paused = true
        syncAudio()
        fire("pause", undefined)
        return
      case "resume":
        if (!paused || over) return
        paused = false
        for (const wait of waits) wait()
        syncAudio()
        fire("resume", undefined)
        return
      case "clock":
        clock = message.data
        // Time was added after all: the round dealt meanwhile is a round. (With
        // none left, the grace is over because play is.)
        if (!clock.grace && clock.remaining !== 0 && held !== null) {
          const said = held
          held = null
          for (const { method, params } of said) send(method, params)
        }
        fire("clock", clock)
        return
      case "warning":
        fire("warning", message.data.seconds)
        return
      case "time-up":
        if (over) return
        over = true
        hold.end()
        syncAudio()
        fire("time-up", undefined)
        return
      case "wallet": {
        const before = balance
        balance = message.data.balance
        if (balance !== before) fire("wallet", balance)
        if (message.data.owned === undefined) return
        const next = believe(message.data.owned, message.data.ownedKnown)
        const same = next === owned || (next !== null && owned !== null && next.length === owned.length && next.every((sku) => owned?.includes(sku)))
        if (same) return
        owned = next
        fire("owned", { skus: owned ?? [], known: owned !== null })
        return
      }
      case "problems":
        problems = message.data
        fire("problems", problems)
        return
      case "room":
        room?.receive(message.data)
        return
      case "dispose":
        over = true
        hold.end()
        stopInput()
        syncAudio()
        caller.close()
        port.onmessage = null
        port.close()
        return
    }
  }
  port.start()
  apply()
  // Browsers start audio only after a gesture. Watched from the start, so a
  // tap before the game first asks for its context still counts.
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    for (const type of ["pointerdown", "keydown", "touchend"]) window.addEventListener(type, unlock, { capture: true })
  }

  // ─── Input ─────────────────────────────────────────────────────────────────
  //
  // A host that pauses a game no one is touching (the connect's `idle`) is
  // told that there was input: a touch, click, key, wheel or gamepad press
  // inside the frame. No content, only that. At most every `INPUT_EVERY_MS`,
  // and once more at the end of a window that had input, so the host's
  // count starts from the last of it.

  let inputSent = Number.NEGATIVE_INFINITY
  let inputLater: ReturnType<typeof setTimeout> | null = null
  let padWatch: ReturnType<typeof setInterval> | null = null
  const sayInput = () => {
    inputSent = Date.now()
    send("input.activity", {})
  }
  const noteInput = () => {
    if (over) return
    const wait = inputSent + INPUT_EVERY_MS - Date.now()
    if (wait <= 0) {
      if (inputLater !== null) clearTimeout(inputLater)
      inputLater = null
      sayInput()
    } else
      inputLater ??= setTimeout(() => {
        inputLater = null
        sayInput()
      }, wait)
  }
  const stopInput = () => {
    if (inputLater !== null) clearTimeout(inputLater)
    inputLater = null
    if (padWatch !== null) clearInterval(padWatch)
    padWatch = null
  }
  if (connect.idle === true && typeof window !== "undefined" && typeof window.addEventListener === "function") {
    for (const type of ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"]) {
      window.addEventListener(type, noteInput, { capture: true, passive: true })
    }
    // A gamepad fires no event for a press: its timestamp moves.
    const pads = typeof navigator === "undefined" ? undefined : navigator.getGamepads?.bind(navigator)
    if (pads) {
      let padAt = 0
      padWatch = setInterval(() => {
        try {
          for (const pad of pads()) {
            if (pad && pad.timestamp > padAt) {
              if (padAt > 0) noteInput()
              padAt = pad.timestamp
            }
          }
        } catch (error) {
          console.error("[arcade] gamepads cannot be read here; their presses do not count as input", error)
          stopInput()
        }
      }, INPUT_EVERY_MS)
    }
  }

  // ─── A question of the host's ──────────────────────────────────────────────

  // After the kit's own listeners: a touch under a question is still input.
  const hold = createHold(typeof window !== "undefined" && typeof window.addEventListener === "function" ? window : null)
  /** For each question out: begin again to wait for the host to put it up. */
  const waits = new Set<() => void>()
  /** A call the host answers by asking the child. Nothing in the game answers a press until its reply is in. */
  const question = async (method: Method, params: Record<string, unknown>) => {
    if (over) return await call(method, params)
    const release = hold.begin()
    let unasked: ReturnType<typeof setTimeout> | undefined
    // Play going on and no question up: the host has let it drop, or never took it up. Counted again after each pause.
    const wait = () => {
      clearTimeout(unasked)
      unasked = setTimeout(() => {
        if (!paused) release()
      }, QUESTION_MS)
    }
    waits.add(wait)
    wait()
    try {
      return await call(method, params)
    } finally {
      waits.delete(wait)
      clearTimeout(unasked)
      release()
    }
  }

  // ─── Rooms ─────────────────────────────────────────────────────────────────

  type RoomImpl = Room & { receive(event: RoomEvent): void }

  const makeRoom = (scope: RoomScope, id: string, self: string, initial: readonly Member[]): RoomImpl => {
    let members = initial
    let closed = false
    const onMembers = new Set<(members: readonly Member[]) => void>()
    const onState = new Set<(from: string, state: readonly number[]) => void>()
    const onClosed = new Set<() => void>()
    const add = <T>(set: Set<T>, listener: T) => {
      set.add(listener)
      return () => {
        set.delete(listener)
      }
    }
    const guard = (what: string, run: () => void) => {
      try {
        run()
      } catch (error) {
        console.error(`[arcade] a room ${what} listener threw`, error)
      }
    }
    const close = () => {
      if (closed) return
      closed = true
      if (room === impl) room = null
      for (const listener of [...onClosed]) guard("closed", listener)
    }
    const impl: RoomImpl = {
      scope,
      self,
      get members() {
        return members
      },
      get closed() {
        return closed
      },
      send(state) {
        if (closed) return
        send("room.send", { state: [...state] })
      },
      onMembers: (listener) => add(onMembers, listener),
      onState: (listener) => add(onState, listener),
      onClosed: (listener) => add(onClosed, listener),
      leave() {
        if (closed) return
        send("room.leave", {})
        close()
      },
      receive(event) {
        if (event.room !== id || closed) return
        if (event.type === "members") {
          members = event.members
          for (const listener of [...onMembers]) guard("members", () => listener(members))
        } else if (event.type === "state") {
          for (const listener of [...onState]) guard("state", () => listener(event.from, event.state))
        } else {
          close()
        }
      },
    }
    return impl
  }

  // ─── The client ────────────────────────────────────────────────────────────

  const has = (feature: Feature) => connect.features.includes(feature)

  return {
    game: connect.game,
    avatar: connect.avatar,
    get settings() {
      return settings
    },
    get clock() {
      return clock
    },
    get paused() {
      return paused
    },
    get over() {
      return over
    },

    on(event, listener) {
      const set = listeners.get(event) ?? new Set()
      set.add(listener as (data: never) => void)
      listeners.set(event, set)
      return () => {
        set.delete(listener as (data: never) => void)
      }
    },

    round: {
      begin() {
        if (held !== null && !over) held.push({ method: "round.begin", params: {} })
        else send("round.begin", {})
      },
      end(score) {
        const params = score === undefined ? {} : { score }
        // After time-up, only the end of a deal the host never heard of is held.
        if (held !== null && (!over || held.at(-1)?.method === "round.begin")) {
          held.push({ method: "round.end", params })
          return
        }
        if (clock.grace) held = []
        send("round.end", params)
      },
    },

    problems: {
      get available() {
        return has("problems") && problems.available
      },
      get remaining() {
        return problems.remaining
      },
      async ask(reason) {
        const reply = await question("problem.ask", { reason })
        return reply.ok ? (reply.result as ProblemResult) : { outcome: "unavailable", secondsAdded: 0 }
      },
    },

    wallet: {
      get balance() {
        return balance
      },
      price: (sku) => (Object.hasOwn(prices, sku) ? (prices[sku] ?? null) : null),
      get owned() {
        return owned ?? []
      },
      get ownedKnown() {
        return owned !== null
      },
      async spend(sku) {
        const reply = await question("wallet.spend", { sku })
        return reply.ok ? (reply.result as SpendResult) : { ok: false, code: "unavailable" }
      },
      async award(name) {
        const reply = await call("wallet.award", { name })
        if (!reply.ok) return { ok: false, code: "unavailable" }
        if (isAwardResult(reply.result)) return reply.result
        say("award-shape", "the host answered wallet.award outside the contract; the game is told unavailable.")
        return { ok: false, code: "unavailable" }
      },
    },

    saves: {
      available: connect.saves,
      async load() {
        const reply = await call("save.load", {})
        return reply.ok ? (reply.result as LoadResult) : { ok: false, code: "unavailable" }
      },
      async store(data, revision) {
        const reply = await call("save.store", { data, revision })
        return reply.ok ? (reply.result as StoreResult) : { ok: false, code: "unavailable" }
      },
    },

    report: (name, fields) => send("event.report", { name, fields: { ...fields } }),

    rooms: {
      scopes: connect.rooms,
      async join(scope) {
        if (room) {
          say("room-busy", "join was called while already in a room: leave it first.")
          return null
        }
        const reply = await call("room.join", { scope })
        if (!reply.ok) return null
        const result = reply.result as { ok: true; room: string; self: string; members: readonly Member[] } | { ok: false; code: string }
        if (!result.ok) return null
        room = makeRoom(scope, result.room, result.self, result.members)
        return room
      },
    },

    end: (reason) => send("game.end", { reason }),

    loop(step) {
      let stopped = false
      let last: number | null = null
      let thrown = 0
      /** The errors already said, by their words: a few, since words can hold a number that never repeats. */
      const said = new Set<string>()
      const frame = (at: number) => {
        if (stopped || over) return
        if (paused) last = null
        else {
          const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (at - last) / 1000))
          last = at
          try {
            step(dt)
          } catch (error) {
            const what = String(error)
            thrown++
            const first = !said.has(what) && said.size < 10
            if (first) said.add(what)
            // A frame that throws every time would fill the console sixty times a second.
            if (first || Number.isInteger(Math.log2(thrown))) console.error(`[arcade] the game's frame threw (${thrown === 1 ? "the first time" : `${thrown} times now`}); the loop goes on`, error)
          }
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
      return () => {
        stopped = true
      }
    },

    audio() {
      if (context) return context
      const Context = globalThis.AudioContext as typeof AudioContext | undefined
      if (!Context || typeof window === "undefined" || refused) return null
      try {
        context = new Context()
      } catch (error) {
        refused = true
        console.error("[arcade] the browser made no audio context; the game plays without sound", error)
        return null
      }
      syncAudio()
      return context
    },
  }
}
