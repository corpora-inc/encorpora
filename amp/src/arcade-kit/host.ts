// Generated from arcade/kit/src/host.ts by `npm run vendor` in arcade/kit. Do not edit.
// The host's side of the wire: one game session, and the frame that holds it.
//
// AMP's page and the development host both run this file, so a game meets the
// same rules in both. What a host supplies is `HostServices`: the problem it
// shows, the child's yes or no, the server's wallet and saves, and rooms. What
// this file owns is everything that must not differ between hosts:
//
//   * every message from the game is checked here: shape, method, feature,
//     rate, then parameters against the game's manifest;
//   * the play clock: it counts down only while the game runs, sends the
//     warnings, lets an open round finish for a short grace, then sends
//     `time-up`, which nothing undoes;
//   * pausing: the game is paused while a problem or a spend is on screen,
//     and, where the host names idle seconds, when no one has touched it for
//     that long (the game's side reports input; a game built before it is
//     never idled).
//
// The game never learns who the child is. Nothing here sends a name or an id
// the host did not invent for the room.

import type { RequestOf, Response } from "./wire.ts"
import { PROTOCOL_VERSION, parseRequestWith } from "./wire.ts"
import type {
  AwardRefusal,
  BurnRate,
  Clock,
  Connect,
  EndReason,
  ErrorCode,
  Feature,
  HostEvent,
  Json,
  Member,
  Method,
  ProblemOutcome,
  ProblemReason,
  ProblemResult,
  ProblemsState,
  RoomEvent,
  RoomScope,
  Save,
  HostSettings,
  Settings,
  WarningSeconds,
} from "./contract.ts"
import {
  AWARD_REFUSALS,
  CONTRACT,
  ownedAmong,
  DEFAULT_GRACE_SECONDS,
  IDLE_MAX_SECONDS,
  KIT_VERSION,
  MAX_REQUESTS,
  METHODS,
  ROOM_SENDS_PER_SECOND,
  SAVE_MAX_BYTES,
  SCORE_MAX,
  MAX_BURN_RATE,
  WARNING_SECONDS,
  isBurnRate,
  isMethod,
  isRoomScope,
  isRoomState,
  jsonBytes,
  permits,
} from "./contract.ts"
import type { GameManifest, REPEATS } from "./manifest.ts"
import { burnRateOf, featuresOf } from "./manifest.ts"

// ─── What a host supplies ────────────────────────────────────────────────────

/** A live room, as a host's room service hands it over. */
export type RoomLink = {
  readonly room: string
  readonly self: string
  /** Everyone in the room now, `self` included. */
  readonly members: readonly Member[]
  send(state: readonly number[]): void
  leave(): void
  /** Called with everyone in the room, `self` included, whenever it changes. */
  onMembers(listener: (members: readonly Member[]) => void): void
  onState(listener: (from: string, state: readonly number[]) => void): void
}

export type HostServices = {
  /**
   * Show one of the host's own problems over the paused game and resolve when
   * the child is done with it. The game never sees the problem. `unavailable`
   * when the host had none to show after all (its server refused, or nothing
   * was ready): the game plays on as if it had been told so at once.
   */
  askProblem(input: { reason: ProblemReason }): Promise<{
    outcome: ProblemOutcome
    secondsAdded: number
  }>
  /** Ask the child, over the paused game, whether to spend. */
  confirmSpend(input: { sku: string; points: number }): Promise<boolean>
  /**
   * Spend from the child's balance. The server checks it again and records the
   * purchase. `owned`, when given, is every sku of this game the server now has
   * on record; left out, the session adds this sku to what it knew.
   */
  spend(input: { sku: string; seconds: number }): Promise<
    { ok: true; balance: number; owned?: readonly string[] } | { ok: false; code: "insufficient" | "unavailable" }
  >
  /**
   * Pay a declared award. The server applies its repeat rule and its daily cap
   * on awards: `repeat` when this one was already paid, `capped` when the cap
   * is reached.
   */
  award(input: { name: string; seconds: number; repeat: (typeof REPEATS)[number] }): Promise<
    { ok: true; balance: number } | { ok: false; code: AwardRefusal }
  >
  loadSave(): Promise<Save | null>
  /** Store over revision `base`; refuse with the newer save when `base` is stale. */
  storeSave(input: { data: Json; base: number }): Promise<{ ok: true; revision: number } | { ok: false; save: Save }>
  report(input: { name: string; fields: Readonly<Record<string, number | string>> }): void
  joinRoom(input: { scope: RoomScope; avatar: readonly string[] | null }): Promise<RoomLink | null>
  /** The game said it finished, or the child quit from inside it. */
  ended(reason: EndReason): void
}

/** One message on the wire, for a log. */
export type WireEntry = { readonly at: number; readonly from: "game" | "host"; readonly data: unknown }

export type SessionOptions = {
  readonly manifest: GameManifest
  readonly services: HostServices
  readonly settings: HostSettings
  readonly avatar: readonly string[] | null
  /** Seconds of play left, or `null` when play is not metered. */
  readonly remaining: number | null
  /** Any rate from 0 to 4. Defaults to the manifest's burn class. */
  readonly rate?: BurnRate
  /** The child's balance in display points, or `null` with no child's wallet. */
  readonly balance: number | null
  /**
   * The skus of this game the host has recorded as bought. `null` or left out
   * when the host cannot say: the game is told ownership is unknown and falls
   * back to its own save. Ids the manifest does not declare are dropped, loudly.
   */
  readonly owned?: readonly string[] | null
  readonly saves: boolean
  readonly problems: { readonly enabled: boolean; readonly cap: number | null }
  readonly rooms: readonly RoomScope[]
  readonly graceSeconds?: number
  /**
   * Seconds with no input (a touch, click, key or gamepad press inside the
   * frame) before the session pauses the game as `idle`, for the host to
   * cover and ask. The manifest's `idleSeconds` may ask for longer; neither
   * passes `IDLE_MAX_SECONDS`. Only a game whose side said, as it got ready,
   * that it reports input is idled. Left out or null: never.
   */
  readonly idleSeconds?: number | null
  /** Display points for seconds of play. One point a second unless a host says otherwise. */
  readonly points?: (seconds: number) => number
  /** Every message, both ways. */
  readonly observe?: (entry: WireEntry) => void
  /** Something a host page may draw changed. */
  readonly onChange?: () => void
  /**
   * For the acceptance check and the development host only; AMP never sets
   * it. `stress` puts a game that declares `"stress": true` under its
   * heaviest load; `pilot` has a game that declares `"pilot": true` play
   * itself. Then nothing it does counts: no score, save, award, spend or
   * report reaches the services.
   */
  readonly checkOnly?: { readonly stress?: boolean; readonly pilot?: boolean }
  readonly now?: () => number
}

/**
 * Why play is paused. `idle`: no input for the idle seconds (`idleSeconds`);
 * the host covers the game and resumes it when the child says so.
 * `closed`: the host's visit ended under the game (it closed for a reason
 * other than time running out).
 */
export type PauseReason = "host" | "problem" | "spend" | "hidden" | "idle" | "closed"

export type SessionState = {
  readonly connected: boolean
  /** The game said, as it got ready, that it reports input. */
  readonly input: boolean
  readonly clock: Clock
  readonly paused: readonly PauseReason[]
  readonly over: boolean
  readonly ended: EndReason | null
  readonly round: { readonly open: boolean; readonly begun: number; readonly ended: number; readonly lastScore: number | null }
  readonly balance: number | null
  /** The skus on record as bought, or `null` when unknown. */
  readonly owned: readonly string[] | null
  readonly problems: ProblemsState & { readonly asked: number }
  readonly settings: Settings
  readonly room: { readonly id: string; readonly scope: RoomScope; readonly members: readonly Member[] } | null
}

/** What the game said as it got ready, beyond the contract. */
export type Hello = { readonly input?: boolean }

export type ArcadeSession = {
  /**
   * Attach the host's end of the port; returns the connect message to send
   * with the other end. `hello`: what the game's `ready` said it can do.
   */
  open(port: MessagePort, hello?: Hello): Connect
  /** Answer one message. Exposed for tests and for hosts with no port. */
  handle(message: unknown): Promise<Response | null>
  pause(reason?: PauseReason): void
  resume(reason?: PauseReason): void
  setRemaining(seconds: number | null): void
  /** Any rate from 0 to 4; anything else throws a `RangeError`. */
  setRate(rate: BurnRate): void
  setBalance(points: number | null): void
  /**
   * What the host now has on record as bought (a purchase on another device),
   * or `null` when it cannot say. The game hears it with its balance.
   */
  setOwned(skus: readonly string[] | null): void
  setProblems(problems: { enabled: boolean; cap: number | null }): void
  setSettings(settings: Partial<HostSettings>): void
  setGrace(seconds: number): void
  /** Send a warning now, as if the clock had crossed it. For a host's own controls. */
  warn(seconds: WarningSeconds): void
  /** End play now. Nothing resumes it. */
  timeUp(): void
  state(): SessionState
  dispose(): void
}

/** How often the clock is read while it runs. */
const TICK_MS = 250

/**
 * The most one tick may charge, in seconds of play. Ticks come every quarter
 * second; a longer gap means the page's timers stalled (a suspended laptop, a
 * throttled background tab the host did not pause for), and a child is not
 * charged for time nobody played.
 */
const MAX_TICK_SECONDS = 1

/** What a game declares in game.json to be granted each feature. */
const DECLARES: Record<Feature, string> = {
  problems: "the problem reasons it uses (problems)",
  wallet: "skus or awards",
  saves: "saves: true",
  events: "the events it reports (events)",
  rooms: "multiplayer: optional or required",
}

/** A rate outside 0 to 4 is the host's bug, not something to burn at. */
function checkedRate(rate: unknown): BurnRate {
  if (!isBurnRate(rate)) throw new RangeError(`a burn rate is a number from 0 to ${MAX_BURN_RATE}, not ${String(rate)}`)
  return rate
}

// ─── The session ─────────────────────────────────────────────────────────────

export function createSession(options: SessionOptions): ArcadeSession {
  const { manifest, services } = options
  const features: Feature[] = featuresOf(manifest)
  const now = options.now ?? (() => Date.now())
  const points = options.points ?? ((seconds: number) => seconds)

  let port: MessagePort | null = null
  let disposed = false
  /** Stress: the game declares it and the host named the check. Fixed for the session. */
  const stress = options.checkOnly?.stress === true && manifest.stress === true
  /** The game plays itself, on the same terms. */
  const pilot = options.checkOnly?.pilot === true && manifest.pilot === true
  /** Nothing this session does counts. */
  const rehearsal = stress || pilot
  /**
   * The host's settings, with `stress` and `pilot` the session's own whatever a host wrote
   * into them, and `hostClock` false unless the host says it shows the time.
   */
  const gameSettings = (given: HostSettings): Settings => ({ ...given, stress, pilot, hostClock: given.hostClock === true })
  let settings = gameSettings(options.settings)
  let rate: BurnRate = checkedRate(options.rate ?? burnRateOf(manifest))
  /** Exact seconds left; the game is told the whole seconds, rounded up. */
  let remaining: number | null = options.remaining
  let graceSeconds = options.graceSeconds ?? DEFAULT_GRACE_SECONDS
  let graceLeft: number | null = null
  const paused = new Set<PauseReason>()
  let over = false
  let ended: EndReason | null = null
  let balance = options.balance
  /** Only what the manifest declares: a retired or foreign sku is never the game's. */
  const declaredOwned = (given: readonly string[] | null | undefined, from: string) => {
    const { owned: kept, dropped } = ownedAmong(given, manifest.skus)
    if (dropped.length > 0) {
      console.error(`[arcade] ${from} named skus ${manifest.id}'s game.json does not declare, or named one twice; dropped: ${dropped.map(String).join(", ")}`)
    }
    return kept
  }
  let owned = declaredOwned(options.owned, "the host's owned skus")
  let problems = { ...options.problems }
  let asked = 0
  let busy: "problem" | "spend" | null = null
  const round = { open: false, begun: 0, ended: 0, lastScore: null as number | null }
  /** Thresholds already sent, re-armed when time rises above them again. */
  const warned = new Set<WarningSeconds>()
  let room: { link: RoomLink; scope: RoomScope; members: readonly Member[]; sends: number[] } | null = null
  const requests: number[] = []
  let lastTick = now()
  /** The game reports input (its `ready` said so), and when it last did. */
  let input = false
  let lastInput = now()
  let ticker: ReturnType<typeof setInterval> | null = null
  let lastClock = ""

  const changed = () => options.onChange?.()

  const post = (message: HostEvent | Response | Connect) => {
    if (!port || disposed) return
    options.observe?.({ at: now(), from: "host", data: message })
    port.postMessage(message)
  }
  const emit = (event: HostEvent) => post(event)

  const shown = (): number | null => (remaining === null ? null : Math.max(0, Math.ceil(remaining - 1e-9)))
  const clock = (): Clock => ({ remaining: shown(), rate, grace: graceLeft !== null })
  const problemsState = (): ProblemsState => {
    const left = problems.cap === null ? null : Math.max(0, problems.cap - asked)
    return { available: problems.enabled && !over && (left === null || left > 0), remaining: left }
  }
  let lastProblems = JSON.stringify(problemsState())

  const pushClock = () => {
    const next = clock()
    const key = JSON.stringify(next)
    if (key === lastClock) return
    lastClock = key
    emit({ event: "clock", data: next })
    changed()
  }
  const pushProblems = () => {
    const next = problemsState()
    const key = JSON.stringify(next)
    if (key === lastProblems) return
    lastProblems = key
    emit({ event: "problems", data: next })
    changed()
  }

  /** Whether the clock burns: connected, not over, not ended by the game, not paused. */
  const running = () => port !== null && !disposed && !over && ended === null && paused.size === 0

  /** Send each warning the clock has crossed, and re-arm the ones it rose above. */
  const checkWarnings = () => {
    const left = shown()
    if (left === null) return
    for (const seconds of WARNING_SECONDS) {
      if (left > seconds) warned.delete(seconds)
      else if (left > 0 && !warned.has(seconds)) {
        warned.add(seconds)
        emit({ event: "warning", data: { seconds } })
      }
    }
  }

  /** At zero: end now, or let an open round finish first. */
  const checkExpiry = () => {
    if (over || remaining === null) return
    if (remaining > 0) {
      if (graceLeft !== null) {
        graceLeft = null
        pushClock()
      }
      return
    }
    if (!round.open) return timeUp()
    if (graceLeft === null) {
      graceLeft = graceSeconds
      pushClock()
    }
    if (graceLeft <= 0) timeUp()
  }

  /** Seconds with no input before play pauses as idle, or null: never. */
  const idleLimit = (): number | null => {
    if (!input || options.idleSeconds == null) return null
    return Math.min(IDLE_MAX_SECONDS, Math.max(options.idleSeconds, manifest.idleSeconds ?? 0))
  }
  /** No one touched the game for its idle seconds: paused for the host. */
  const goIdle = () => {
    const was = paused.size
    paused.add("idle")
    if (was === 0 && !over) emit({ event: "pause" })
    changed()
  }

  const tick = () => {
    const at = now()
    const elapsed = Math.min(MAX_TICK_SECONDS, Math.max(0, (at - lastTick) / 1000))
    lastTick = at
    if (!running()) return
    const idle = idleLimit()
    if (idle !== null && at - lastInput >= idle * 1000) return goIdle()
    if (graceLeft !== null) {
      graceLeft -= elapsed
      checkExpiry()
      return
    }
    if (remaining !== null && rate > 0) {
      remaining = Math.max(0, remaining - elapsed * rate)
      pushClock()
      checkWarnings()
      checkExpiry()
    }
  }

  const timeUp = () => {
    if (over) return
    over = true
    graceLeft = null
    closeRoom()
    pushClock()
    emit({ event: "time-up" })
    pushProblems()
    changed()
  }

  const closeRoom = () => {
    if (!room) return
    const { link } = room
    const id = link.room
    room = null
    try {
      link.leave()
    } catch (error) {
      console.error("[arcade] leaving a room failed", error)
    }
    emit({ event: "room", data: { room: id, type: "closed" } })
  }

  // ─── Requests ──────────────────────────────────────────────────────────────

  /**
   * Steps a request leaves for after its answer is on the wire, by request id.
   * A problem or a spend resumes the game only once the game holds its answer:
   * resumed first, it would move on the screen it asked from (choices that do
   * nothing) before it could say what the answer meant.
   */
  const afterReply = new Map<number, () => void>()
  const settle = (id: number) => {
    const step = afterReply.get(id)
    afterReply.delete(id)
    step?.()
  }

  const ok = (id: number, result: unknown): Response => ({ id, ok: true, result })
  const err = (id: number, code: ErrorCode, message: string): Response => ({ id, ok: false, error: { code, message } })

  const withinRate = (window: number[], limit: number): boolean => {
    const cutoff = now() - 1000
    while (window.length > 0 && (window[0] ?? 0) <= cutoff) window.shift()
    if (window.length >= limit) return false
    window.push(now())
    return true
  }

  const dispatch = async (request: RequestOf<Method>): Promise<Response> => {
    const { id, method, params } = request
    switch (method) {
      case "round.begin": {
        if (over) return err(id, "unavailable", "time is up: no new round")
        if (ended !== null) return err(id, "unavailable", "the game has ended: no new round")
        if (round.open) return err(id, "invalid_params", "a round is already open: end it first")
        round.open = true
        round.begun += 1
        changed()
        return ok(id, null)
      }

      case "round.end": {
        if (!round.open) return err(id, "invalid_params", "no round is open")
        const score = params["score"]
        if (score !== undefined && !(Number.isSafeInteger(score) && (score as number) >= 0 && (score as number) <= SCORE_MAX)) {
          return err(id, "invalid_params", `score must be a whole number, 0 to ${SCORE_MAX}`)
        }
        round.open = false
        round.ended += 1
        // A stress or pilot run's score is not a score.
        round.lastScore = score === undefined || rehearsal ? null : (score as number)
        // A round that ends in its grace is the kind ending the grace was for.
        if (graceLeft !== null) timeUp()
        changed()
        return ok(id, null)
      }

      case "input.activity": {
        lastInput = now()
        return ok(id, null)
      }

      case "game.end": {
        const reason = params["reason"]
        if (reason !== "finished" && reason !== "quit") return err(id, "invalid_params", "reason must be finished or quit")
        // Said once. A second call (a double tap on Quit) changes nothing.
        if (ended !== null) return ok(id, null)
        // Charge the play up to now; from here the clock stops.
        tick()
        ended = reason
        closeRoom()
        services.ended(reason)
        changed()
        return ok(id, null)
      }

      case "problem.ask": {
        const reason = params["reason"]
        if (!manifest.problems.includes(reason as ProblemReason)) {
          return err(id, "invalid_params", `reason must be one game.json declares: ${manifest.problems.join(", ")}`)
        }
        const none: ProblemResult = { outcome: "unavailable", secondsAdded: 0 }
        if (!problemsState().available || busy !== null) return ok(id, none)
        busy = "problem"
        pause("problem")
        try {
          const answer = await services.askProblem({ reason: reason as ProblemReason })
          // Only an answered problem counts toward the cap: the cap bounds
          // interruptions that took the child's play and paid them, and one
          // declined or never shown did neither.
          if (answer.outcome === "correct" || answer.outcome === "incorrect") asked += 1
          const added = remaining === null || over || answer.outcome === "unavailable" ? 0 : Math.max(0, Math.floor(answer.secondsAdded))
          if (added > 0 && remaining !== null) {
            remaining += added
            checkWarnings()
            checkExpiry()
            pushClock()
          }
          const result: ProblemResult = { outcome: answer.outcome, secondsAdded: added }
          return ok(id, result)
        } finally {
          busy = null
          afterReply.set(id, () => {
            resume("problem")
            pushProblems()
          })
        }
      }

      case "wallet.spend": {
        const sku = params["sku"]
        const declared = typeof sku === "string" && Object.hasOwn(manifest.skus, sku) ? manifest.skus[sku] : undefined
        if (typeof sku !== "string" || !declared) return err(id, "invalid_params", "sku must be one game.json declares")
        if (balance === null || rehearsal || over || busy !== null) return ok(id, { ok: false, code: "unavailable" })
        const price = points(declared.price)
        // Never ask a child to confirm something that cannot go through.
        if (balance < price) return ok(id, { ok: false, code: "insufficient" })
        busy = "spend"
        pause("spend")
        try {
          const yes = await services.confirmSpend({ sku, points: price })
          if (!yes) return ok(id, { ok: false, code: "declined" })
          const result = await services.spend({ sku, seconds: declared.price })
          if (!result.ok) return ok(id, result)
          // The wallet event (balance and what is owned) goes before the answer,
          // so the game's `spend` resolves with both already current.
          const kept = result.owned === undefined ? (owned === null ? null : [...new Set([...owned, sku])]) : declaredOwned(result.owned, "the spend service's owned skus")
          setWallet(result.balance, kept)
          return ok(id, { ok: true, balance: result.balance })
        } finally {
          busy = null
          afterReply.set(id, () => resume("spend"))
        }
      }

      case "wallet.award": {
        const name = params["name"]
        const declared = typeof name === "string" && Object.hasOwn(manifest.awards, name) ? manifest.awards[name] : undefined
        if (typeof name !== "string" || !declared) return err(id, "invalid_params", "name must be an award game.json declares")
        if (balance === null || rehearsal) return ok(id, { ok: false, code: "unavailable" })
        const result = await services.award({ name, seconds: declared.amount, repeat: declared.repeat })
        if (!result.ok) {
          if (AWARD_REFUSALS.includes(result.code)) return ok(id, { ok: false, code: result.code })
          console.error(`[arcade] the host's award service refused with ${String(result.code)}, which is not in the contract; the game is told unavailable`)
          return ok(id, { ok: false, code: "unavailable" })
        }
        setBalance(result.balance)
        return ok(id, { ok: true, amount: points(declared.amount), balance: result.balance })
      }

      case "save.load": {
        if (!options.saves || rehearsal) return ok(id, { ok: false, code: "unavailable" })
        return ok(id, { ok: true, save: await services.loadSave() })
      }

      case "save.store": {
        const base = params["revision"]
        if (!Number.isSafeInteger(base) || (base as number) < 0) {
          return err(id, "invalid_params", "revision must be the revision the save was loaded at, 0 for none")
        }
        const bytes = jsonBytes(params["data"])
        if (bytes === null) return err(id, "invalid_params", "data must be plain JSON")
        if (bytes > SAVE_MAX_BYTES) return ok(id, { ok: false, code: "too-large" })
        if (!options.saves || rehearsal) return ok(id, { ok: false, code: "unavailable" })
        const result = await services.storeSave({ data: params["data"] as Json, base: base as number })
        return ok(id, result.ok ? result : { ok: false, code: "stale", save: result.save })
      }

      case "event.report": {
        const name = params["name"]
        const spec = typeof name === "string" && Object.hasOwn(manifest.events, name) ? manifest.events[name] : undefined
        if (typeof name !== "string" || !spec) return err(id, "invalid_params", "name must be an event game.json declares")
        const fields = params["fields"]
        if (typeof fields !== "object" || fields === null || Array.isArray(fields)) {
          return err(id, "invalid_params", "fields must be an object")
        }
        const given = fields as Record<string, unknown>
        for (const key of Object.keys(given)) {
          if (!Object.hasOwn(spec, key)) return err(id, "invalid_params", `${name} has no field ${key}`)
        }
        const clean: Record<string, number | string> = {}
        for (const [key, field] of Object.entries(spec)) {
          const value = given[key]
          if (field.type === "enum") {
            if (typeof value !== "string" || !field.values.includes(value)) {
              return err(id, "invalid_params", `${name}.${key} must be one of ${field.values.join(", ")}`)
            }
          } else if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < field.min ||
            value > field.max ||
            (field.type === "integer" && !Number.isInteger(value))
          ) {
            return err(id, "invalid_params", `${name}.${key} must be ${field.type === "integer" ? "a whole number" : "a number"}, ${field.min} to ${field.max}`)
          }
          clean[key] = value
        }
        // Dropped quietly, answered ok: a stress or pilot run's events, and anything said
        // after time-up once its last round has ended. Until then a game may
        // still report the round time-up cut short.
        if (rehearsal || (over && !round.open)) return ok(id, null)
        services.report({ name, fields: clean })
        return ok(id, null)
      }

      case "room.join": {
        const scope = params["scope"]
        if (!isRoomScope(scope)) return err(id, "invalid_params", "scope must be solo, class, school or everyone")
        if (over) return ok(id, { ok: false, code: "unavailable" })
        if (room) return ok(id, { ok: false, code: "busy" })
        if (!options.rooms.includes(scope)) return ok(id, { ok: false, code: "not-allowed" })
        const link = await services.joinRoom({ scope, avatar: options.avatar })
        if (!link) return ok(id, { ok: false, code: "unavailable" })
        if (over || disposed) {
          link.leave()
          return ok(id, { ok: false, code: "unavailable" })
        }
        room = { link, scope, members: link.members, sends: [] }
        link.onMembers((members) => {
          if (room?.link !== link) return
          room.members = members
          emit({ event: "room", data: { room: link.room, type: "members", members } satisfies RoomEvent })
          changed()
        })
        link.onState((from, state) => {
          if (room?.link !== link || from === link.self) return
          emit({ event: "room", data: { room: link.room, type: "state", from, state } satisfies RoomEvent })
        })
        changed()
        return ok(id, { ok: true, room: link.room, self: link.self, members: link.members })
      }

      case "room.send": {
        const state = params["state"]
        if (!isRoomState(state)) return err(id, "invalid_params", "state must be at most 64 finite numbers")
        if (!room || over) return err(id, "unavailable", "not in a room")
        if (!withinRate(room.sends, ROOM_SENDS_PER_SECOND)) {
          return err(id, "rate_limited", `at most ${ROOM_SENDS_PER_SECOND} room messages a second`)
        }
        room.link.send(state)
        return ok(id, null)
      }

      case "room.leave": {
        closeRoom()
        changed()
        return ok(id, null)
      }
    }
  }

  /** Answer one message, then take the steps its answer leaves (`afterReply`). */
  const handle = async (message: unknown): Promise<Response | null> => {
    const response = await respond(message)
    if (response) settle(response.id)
    return response
  }

  const respond = async (message: unknown): Promise<Response | null> => {
    if (disposed) return null
    const parsed = parseRequestWith(message, isMethod)
    if (!parsed.ok) {
      const id = (message as { id?: unknown } | null)?.id
      if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 0) return null
      return err(id, parsed.code, parsed.message)
    }
    const { request } = parsed
    const needs = METHODS[request.method].feature
    // A method open to every game (needs === null) is always permitted.
    if (needs !== null && !permits(features, request.method)) {
      return err(request.id, "denied", `${request.method} needs game.json to declare ${DECLARES[needs]}`)
    }
    if (!withinRate(requests, MAX_REQUESTS)) {
      return err(request.id, "rate_limited", `at most ${MAX_REQUESTS} requests a second`)
    }
    try {
      return await dispatch(request)
    } catch (error) {
      console.error(`[arcade] ${request.method} failed in the host`, error)
      return err(request.id, "internal", "the host could not do that")
    }
  }

  // ─── Host controls ─────────────────────────────────────────────────────────

  const pause = (reason: PauseReason = "host") => {
    if (paused.has(reason)) return
    tick()
    const was = paused.size
    paused.add(reason)
    if (was === 0 && !over) emit({ event: "pause" })
    changed()
  }

  const resume = (reason: PauseReason = "host") => {
    if (!paused.has(reason)) return
    paused.delete(reason)
    lastTick = now()
    // Idle time counts only while the game runs: from the moment it does.
    if (paused.size === 0) lastInput = now()
    if (paused.size === 0 && !over) emit({ event: "resume" })
    changed()
  }

  const ownership = () => ({ owned: owned ?? [], ownedKnown: owned !== null })
  const sameOwned = (a: readonly string[] | null, b: readonly string[] | null) =>
    a === b || (a !== null && b !== null && a.length === b.length && a.every((sku) => b.includes(sku)))
  /** One wallet event for a change to either, and none for no change. */
  const setWallet = (value: number | null, skus: readonly string[] | null) => {
    if (value === balance && sameOwned(skus, owned)) return
    balance = value
    owned = skus
    if (value !== null && !rehearsal && features.includes("wallet")) emit({ event: "wallet", data: { balance: value, ...ownership() } })
    changed()
  }
  const setBalance = (value: number | null) => setWallet(value, owned)

  return {
    open(given, hello = {}) {
      if (port) throw new Error("this session is already open")
      port = given
      input = hello.input === true
      lastInput = now()
      port.onmessage = (event: MessageEvent) => {
        options.observe?.({ at: now(), from: "game", data: event.data })
        void respond(event.data).then((response) => {
          if (!response) return
          post(response)
          settle(response.id)
        })
      }
      port.start()
      lastTick = now()
      ticker = setInterval(tick, TICK_MS)
      lastClock = JSON.stringify(clock())
      const connect: Connect = {
        event: "connect",
        contract: CONTRACT,
        protocol: PROTOCOL_VERSION,
        kit: KIT_VERSION,
        game: manifest.id,
        features,
        settings,
        avatar: options.avatar,
        clock: clock(),
        paused: paused.size > 0,
        over,
        wallet:
          balance === null || rehearsal || !features.includes("wallet")
            ? null
            : {
                balance,
                prices: Object.fromEntries(Object.entries(manifest.skus).map(([sku, { price }]) => [sku, points(price)])),
                ...ownership(),
              },
        problems: problemsState(),
        saves: options.saves && !rehearsal && features.includes("saves"),
        rooms: features.includes("rooms") ? [...options.rooms] : [],
        idle: options.idleSeconds != null,
      }
      options.observe?.({ at: now(), from: "host", data: connect })
      // The warnings and an already-empty clock apply from the first moment.
      queueMicrotask(() => {
        checkWarnings()
        checkExpiry()
      })
      changed()
      return connect
    },
    handle,
    pause,
    resume,
    setRemaining(seconds) {
      tick()
      remaining = seconds === null ? null : Math.max(0, seconds)
      if (remaining === null) {
        warned.clear()
        graceLeft = null
      }
      pushClock()
      checkWarnings()
      checkExpiry()
    },
    setRate(next) {
      const checked = checkedRate(next)
      tick()
      rate = checked
      pushClock()
    },
    setBalance,
    setOwned(skus) {
      setWallet(balance, declaredOwned(skus, "setOwned"))
    },
    setProblems(next) {
      problems = { ...next }
      pushProblems()
    },
    setSettings(next) {
      settings = gameSettings({ ...settings, ...next })
      emit({ event: "settings", data: settings })
      changed()
    },
    setGrace(seconds) {
      graceSeconds = Math.max(0, seconds)
      changed()
    },
    warn(seconds) {
      emit({ event: "warning", data: { seconds } })
    },
    timeUp,
    state: () => ({
      connected: port !== null,
      input,
      clock: clock(),
      paused: [...paused],
      over,
      ended,
      round: { ...round },
      balance,
      owned,
      problems: { ...problemsState(), asked },
      settings,
      room: room ? { id: room.link.room, scope: room.scope, members: room.members } : null,
    }),
    dispose() {
      if (disposed) return
      closeRoom()
      emit({ event: "dispose" })
      disposed = true
      if (ticker !== null) clearInterval(ticker)
      ticker = null
      if (port) {
        port.onmessage = null
        port.close()
      }
    },
  }
}

// ─── The frame ───────────────────────────────────────────────────────────────

export type MountOptions = {
  readonly container: HTMLElement
  /** The game's `index.html`. Served under a policy that names only the game's own directory. */
  readonly src: string
  /** The frame's accessible name: the game's title. */
  readonly title: string
  readonly session: ArcadeSession
  /** The game did not start: no handshake in time, or not an arcade game. For a developer's log. */
  readonly onError?: (reason: string) => void
  readonly handshakeMs?: number
}

export type MountedGame = {
  readonly frame: HTMLIFrameElement
  readonly connected: () => boolean
  dispose(): void
}

/**
 * The sandbox a game runs in, the same on its frame (`mountGame`) and in its
 * documents' policy (`gamePolicy`): scripts, and nothing else.
 */
export const GAME_SANDBOX = "allow-scripts"

/**
 * Frame a game and connect it.
 *
 * `sandbox="allow-scripts"` (`GAME_SANDBOX`) and nothing else: the frame's origin is opaque, so
 * it cannot read the host page, keep storage or cookies, open windows, or
 * navigate the page. `allow=""` turns off every device permission. The game's
 * document must also be served with a Content Security Policy that names only
 * the game's own directory (`gamePolicy`), which is what keeps it off the
 * network. The port handed over at the handshake is its only channel out.
 */
export function mountGame(options: MountOptions): MountedGame {
  const frame = document.createElement("iframe")
  frame.title = options.title
  frame.setAttribute("sandbox", GAME_SANDBOX)
  frame.setAttribute("allow", "")
  frame.setAttribute("referrerpolicy", "no-referrer")
  frame.style.cssText = "display:block;width:100%;height:100%;border:0"

  let connected = false
  let disposed = false

  const timer = setTimeout(() => {
    if (!connected && !disposed) options.onError?.("The game did not connect.")
  }, options.handshakeMs ?? 20_000)

  const onMessage = (event: MessageEvent) => {
    // The frame it came from is the only thing that authenticates it, and a
    // sandboxed frame's origin is always the string "null".
    if (disposed || connected || event.source !== frame.contentWindow || event.origin !== "null") return
    const data = event.data as { event?: unknown; contract?: unknown } | null
    if (typeof data !== "object" || data === null || data.event !== "ready") return
    if (data.contract !== CONTRACT) {
      options.onError?.(`The frame is not an arcade game (contract ${String(data.contract)}).`)
      return
    }
    connected = true
    clearTimeout(timer)
    const channel = new MessageChannel()
    const hello = data as { input?: unknown }
    const connect = options.session.open(channel.port1, { input: hello.input === true })
    frame.contentWindow?.postMessage(connect, "*", [channel.port2])
    // Keys go to the game without a first click.
    frame.focus()
  }

  window.addEventListener("message", onMessage)
  frame.addEventListener("error", () => options.onError?.("The game could not be loaded."))
  frame.src = options.src
  options.container.append(frame)

  return {
    frame,
    connected: () => connected,
    dispose() {
      if (disposed) return
      disposed = true
      clearTimeout(timer)
      options.session.dispose()
      window.removeEventListener("message", onMessage)
      frame.src = "about:blank"
      frame.remove()
    },
  }
}

/**
 * The Content Security Policy a game's documents are served under.
 *
 * Everything is limited to `base`, the game's own directory (a URL ending in
 * `/`): its code, styles, images, sounds and the files it fetches. Nothing
 * else, so a game cannot reach the network. `'self'` cannot be used: the frame
 * is opaque and `'self'` would match nothing.
 *
 * A host served at several origins passes the game's directory at each of
 * them (at least one), so the frame loads wherever the host was reached;
 * every directive that names the directory names all of them, and nothing
 * more. Each is checked as one is.
 *
 * The policy sandboxes the document as its frame does (`GAME_SANDBOX`): a
 * game's file opened on its own, as a page in a tab, still runs at an opaque
 * origin, never the host's, so it cannot read the host's storage or call its
 * API with the host's credentials.
 *
 * One gap a policy cannot close: Chromium has no directive for WebRTC. The
 * acceptance check fails a game that constructs an `RTCPeerConnection`.
 */
export function gamePolicy(base: string | readonly string[]): string {
  const bases = typeof base === "string" ? [base] : [...base]
  if (bases.length === 0) throw new Error("a game's policy needs at least one base")
  for (const one of bases)
    if (!/^https?:\/\/[^\s;,']+\/$/.test(one)) throw new Error(`a game's base must be an http(s) URL ending in /: ${one}`)
  const at = [...new Set(bases)].join(" ")
  return [
    "default-src 'none'",
    `script-src ${at} 'wasm-unsafe-eval'`,
    `style-src ${at} 'unsafe-inline'`,
    `img-src ${at} data: blob:`,
    `media-src ${at} data: blob:`,
    `font-src ${at} data:`,
    `connect-src ${at} data: blob:`,
    `worker-src ${at} blob:`,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    `sandbox ${GAME_SANDBOX}`,
  ].join("; ")
}
