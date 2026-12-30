// Generated from arcade/kit/src/contract.ts by `npm run vendor` in arcade/kit. Do not edit.
// The wire between a game and its host: every method, every event, every
// limit, and the guards both sides run on what arrives.
//
// The envelope, the handshake and the call deadlines are the pack SDK's
// (as `wire.ts` holds it): one `MessagePort`, handed over after `ready`, with
// `{ id, method, params }` requests and `{ id, ok, result | error }` replies.
// What is new here is the method table. A game imports this file only through
// `index.ts`; a host imports it through `host.ts`.
//
// Three rules shape the table:
//
//   * The game never learns who the child is. Nothing here carries a name or a
//     learner id. A room member is an opaque id, an avatar and a label the host
//     chose.
//   * The host owns every number. A game asks for a declared thing by name; the
//     price, the amount and the seconds come back from the host.
//   * No free text. Every value a game sends is a number, a boolean, a declared
//     name, or opaque save data that only its own game reads back.

import type { ErrorCode } from "./wire.ts"
import { MAX_REQUESTS_PER_SECOND } from "./wire.ts"

/** Names this method surface. Changes only when an old game would misread it. */
export const CONTRACT = "arcade/1"

/** The kit's version, reported in the handshake for a developer's log. */
export const KIT_VERSION = "1.0.0"

// ─── Limits ──────────────────────────────────────────────────────────────────

/** Requests per rolling second, the pack SDK's limit. */
export const MAX_REQUESTS = MAX_REQUESTS_PER_SECOND

/** One save per game, at most this many bytes of JSON (UTF-8). */
export const SAVE_MAX_BYTES = 32 * 1024

/** A room message is at most this many numbers. */
export const ROOM_STATE_MAX = 64

/** A member may send at most this many room messages per rolling second. */
export const ROOM_SENDS_PER_SECOND = 10

/** The highest score a round may report. */
export const SCORE_MAX = 1_000_000_000

/** Seconds a round may run on after time is up, unless the host says otherwise. */
export const DEFAULT_GRACE_SECONDS = 20

/** The warnings a game is sent, once each per crossing. */
export const WARNING_SECONDS = [60, 10] as const

/**
 * The most seconds with no input a host waits before it pauses a game as
 * idle, whatever the host or the game's `idleSeconds` asks for. A game where
 * watching is play (an idle builder) asks for longer, up to this.
 */
export const IDLE_MAX_SECONDS = 900

/** A game's side says "there was input" at most this often (`input.activity`). */
export const INPUT_EVERY_MS = 2_000

// ─── Vocabulary ──────────────────────────────────────────────────────────────

/** Why a game asks for a problem. The host may treat each differently. */
export const PROBLEM_REASONS = ["revive", "boost", "chest", "between-levels", "extend-time"] as const
export type ProblemReason = (typeof PROBLEM_REASONS)[number]

/** Who a room may hold, as the adults have allowed it. */
export const ROOM_SCOPES = ["solo", "class", "school", "everyone"] as const
export type RoomScope = (typeof ROOM_SCOPES)[number]

/** The fastest play may spend the child's time: four seconds for each second played. */
export const MAX_BURN_RATE = 4

/**
 * How fast play spends the child's time, in seconds of time per second of
 * play: any number from 0 (free) to `MAX_BURN_RATE`. 1 is normal, 0.5 half
 * price. A game's manifest names its default class; the host may set any rate
 * (an adult's choice, an experiment).
 */
export type BurnRate = number

export type EndReason = "finished" | "quit"
export type WarningSeconds = (typeof WARNING_SECONDS)[number]

// ─── State the host pushes ───────────────────────────────────────────────────

export type Insets = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number }

export type Settings = {
  readonly sound: boolean
  readonly reducedMotion: boolean
  readonly scheme: "light" | "dark"
  /** BCP-47. */
  readonly locale: string
  /**
   * Where the host's own chrome and the device's notch are, in CSS pixels of
   * the game's frame. A framed game cannot read `env(safe-area-inset-*)`: it
   * resolves to zero inside a cross-origin frame. These are the real numbers.
   */
  readonly safeArea: Insets
  /**
   * Put the game under its heaviest representative load. True only when the
   * game declares `"stress": true` in game.json and the host session was made
   * with `checkOnly: { stress: true }`, which only the acceptance check and the
   * development host do. Nothing a stress session does counts: see the kit's
   * README. A host that does not send it means false.
   */
  readonly stress: boolean
  /**
   * Play yourself: the game's own bot, at the level of a middling child,
   * through real rounds, losing some and trying again. True only when the game
   * declares `"pilot": true` in game.json and the host session was made with
   * `checkOnly: { pilot: true }`, as with `stress`; nothing such a session does
   * counts either. Left out means false.
   */
  readonly pilot?: boolean
  /**
   * The host shows the time left in its own bar (AMP's, the development
   * host's player's page). A game then draws no play clock of its own: two
   * clocks is one too many. A host that does not send it means false, and the
   * game shows the time itself.
   */
  readonly hostClock: boolean
}

/**
 * Settings as a host gives them. `stress` and `pilot` are not a host's to set: see
 * `SessionOptions.checkOnly`. `hostClock` may be left out: false.
 */
export type HostSettings = Omit<Settings, "stress" | "pilot" | "hostClock"> & { readonly hostClock?: boolean }

/** Settings with `stress`, `pilot` and `hostClock` booleans, whatever arrived on the wire. */
export function withDefaults(settings: HostSettings & { readonly stress?: unknown; readonly pilot?: unknown; readonly hostClock?: unknown }): Settings {
  return { ...settings, stress: settings.stress === true, pilot: settings.pilot === true, hostClock: settings.hostClock === true }
}

export type Clock = {
  /** Seconds of play left as the host last said, or `null` when play is not metered. */
  readonly remaining: number | null
  /** Seconds of time per second of play, 0 to 4: 1 normal, 0.5 half price, 0 free. */
  readonly rate: BurnRate
  /**
   * True while time has run out and the host is letting the open round finish.
   * The round should end soon; `time-up` follows regardless.
   */
  readonly grace: boolean
}

export type ProblemsState = {
  /** Whether asking now could show a problem. False when adults turned them off. */
  readonly available: boolean
  /** How many more this session, or `null` when there is no cap. */
  readonly remaining: number | null
}

export type Member = {
  /** Opaque, stable for the life of the room, never a learner id. */
  readonly id: string
  /** Catalog item ids, opaque to the game, or `null` for none. */
  readonly avatar: readonly string[] | null
  /** A label the host chose to show, or `null`. Never typed by a child. */
  readonly label: string | null
}

/** What a game is allowed to use, from what its manifest declares. */
export const FEATURES = ["problems", "wallet", "saves", "events", "rooms"] as const
export type Feature = (typeof FEATURES)[number]

/**
 * What the host records of what the child bought, as the wire carries it: the
 * ids of this game's skus with a spend on record, each once. A host that cannot
 * say sends `owned: []` and `ownedKnown: false`, and the game falls back to its
 * own save. Both fields are additive in `arcade/1`: a host that predates them
 * sends neither, which a guest reads as unknown.
 */
export type Ownership = { readonly owned: readonly string[]; readonly ownedKnown: boolean }

export type Wallet = Ownership & {
  readonly balance: number
  readonly prices: Readonly<Record<string, number>>
}

/** The host's first message, sent with the port. */
export type Connect = {
  readonly event: "connect"
  readonly contract: typeof CONTRACT
  readonly protocol: number
  readonly kit: string
  /** The manifest id of the game the host meant to start. */
  readonly game: string
  readonly features: readonly Feature[]
  readonly settings: Settings
  readonly avatar: readonly string[] | null
  readonly clock: Clock
  readonly paused: boolean
  /** Time is up already. Nothing will resume. */
  readonly over: boolean
  /** `null` when there is no child's wallet here (an adult trying a game, a public page). */
  readonly wallet: Wallet | null
  readonly problems: ProblemsState
  /** Whether saves are kept here. False with no child to keep them for. */
  readonly saves: boolean
  /** The room scopes the adults allow right now, widest last. Empty for none. */
  readonly rooms: readonly RoomScope[]
  /**
   * Whether the host pauses a game no one is touching: the game's side then
   * says when there was input (`input.activity`). Absent from a host built
   * before it: the game sends nothing.
   */
  readonly idle?: boolean
}

export type RoomEvent =
  | { readonly room: string; readonly type: "members"; readonly members: readonly Member[] }
  | { readonly room: string; readonly type: "state"; readonly from: string; readonly state: readonly number[] }
  | { readonly room: string; readonly type: "closed" }

/** Everything the host sends after `connect`, unasked. */
export type HostEvent =
  | { readonly event: "settings"; readonly data: Settings }
  | { readonly event: "pause" }
  | { readonly event: "resume" }
  | { readonly event: "clock"; readonly data: Clock }
  | { readonly event: "warning"; readonly data: { readonly seconds: WarningSeconds } }
  | { readonly event: "time-up" }
  | { readonly event: "wallet"; readonly data: { readonly balance: number } & Partial<Ownership> }
  | { readonly event: "problems"; readonly data: ProblemsState }
  | { readonly event: "room"; readonly data: RoomEvent }
  | { readonly event: "dispose" }

// ─── Methods the game calls ──────────────────────────────────────────────────

/**
 * The whole method table. `feature: null` is open to every game: a round and
 * an ending are how play is play. Budgets are how long the guest waits: a
 * problem waits on a child solving it, a spend on a child deciding.
 */
export const METHODS = {
  "round.begin": { feature: null, budgetMs: 5_000 },
  "round.end": { feature: null, budgetMs: 5_000 },
  "game.end": { feature: null, budgetMs: 5_000 },
  // There was a touch, click, key or gamepad press. No content: only that.
  // The kit sends it itself, at most every `INPUT_EVERY_MS`.
  "input.activity": { feature: null, budgetMs: 5_000 },
  "problem.ask": { feature: "problems", budgetMs: 15 * 60_000 },
  "wallet.spend": { feature: "wallet", budgetMs: 5 * 60_000 },
  "wallet.award": { feature: "wallet", budgetMs: 10_000 },
  "save.load": { feature: "saves", budgetMs: 10_000 },
  "save.store": { feature: "saves", budgetMs: 10_000 },
  "event.report": { feature: "events", budgetMs: 5_000 },
  "room.join": { feature: "rooms", budgetMs: 10_000 },
  "room.send": { feature: "rooms", budgetMs: 5_000 },
  "room.leave": { feature: "rooms", budgetMs: 5_000 },
} as const satisfies Record<string, { readonly feature: Feature | null; readonly budgetMs: number }>

export type Method = keyof typeof METHODS

export function isMethod(value: unknown): value is Method {
  return typeof value === "string" && Object.hasOwn(METHODS, value)
}

/** Whether a game with these features may call this method. */
export function permits(features: readonly Feature[], method: Method): boolean {
  const feature = METHODS[method].feature
  return feature === null || features.includes(feature)
}

// ─── Results ─────────────────────────────────────────────────────────────────

export type ProblemOutcome = "correct" | "incorrect" | "declined" | "unavailable"
export type ProblemResult = { readonly outcome: ProblemOutcome; readonly secondsAdded: number }

export type SpendResult =
  | { readonly ok: true; readonly balance: number }
  | { readonly ok: false; readonly code: "declined" | "insufficient" | "unavailable" }

/**
 * Why the host may refuse an award: `repeat`, already paid under its repeat
 * rule; `capped`, the server's daily cap on awards is reached; `unavailable`,
 * no child's wallet here.
 */
export const AWARD_REFUSALS = ["repeat", "capped", "unavailable"] as const
export type AwardRefusal = (typeof AWARD_REFUSALS)[number]

export type AwardResult =
  | { readonly ok: true; readonly amount: number; readonly balance: number }
  | { readonly ok: false; readonly code: AwardRefusal }

/** Plain JSON: what a save may hold. */
export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }

export type Save = { readonly data: Json; readonly revision: number }

export type LoadResult = { readonly ok: true; readonly save: Save | null } | { readonly ok: false; readonly code: "unavailable" }

export type StoreResult =
  | { readonly ok: true; readonly revision: number }
  /** Another device saved first. `save` is the newer one; merge or adopt it, then store again. */
  | { readonly ok: false; readonly code: "stale"; readonly save: Save }
  | { readonly ok: false; readonly code: "too-large" | "unavailable" }

export type JoinResult =
  | { readonly ok: true; readonly room: string; readonly self: string; readonly members: readonly Member[] }
  | { readonly ok: false; readonly code: "not-allowed" | "busy" | "unavailable" }

export type { ErrorCode }

// ─── Guards ──────────────────────────────────────────────────────────────────

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0

const isInsets = (value: unknown): value is Insets =>
  isRecord(value) &&
  (["top", "right", "bottom", "left"] as const).every((side) => {
    const n = value[side]
    return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1000
  })

export function isSettings(value: unknown): value is Settings {
  return (
    isRecord(value) &&
    typeof value["sound"] === "boolean" &&
    typeof value["reducedMotion"] === "boolean" &&
    (value["scheme"] === "light" || value["scheme"] === "dark") &&
    typeof value["locale"] === "string" &&
    /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(value["locale"]) &&
    isInsets(value["safeArea"]) &&
    (value["stress"] === undefined || typeof value["stress"] === "boolean") &&
    (value["pilot"] === undefined || typeof value["pilot"] === "boolean") &&
    (value["hostClock"] === undefined || typeof value["hostClock"] === "boolean")
  )
}

export function isBurnRate(value: unknown): value is BurnRate {
  return typeof value === "number" && value >= 0 && value <= MAX_BURN_RATE
}

export function isClock(value: unknown): value is Clock {
  if (!isRecord(value)) return false
  const remaining = value["remaining"]
  return (remaining === null || isCount(remaining)) && isBurnRate(value["rate"]) && typeof value["grace"] === "boolean"
}

export function isProblemsState(value: unknown): value is ProblemsState {
  return (
    isRecord(value) &&
    typeof value["available"] === "boolean" &&
    (value["remaining"] === null || isCount(value["remaining"]))
  )
}

export function isAvatar(value: unknown): value is readonly string[] | null {
  return (
    value === null ||
    (Array.isArray(value) &&
      value.length <= 32 &&
      value.every((item) => typeof item === "string" && item.length > 0 && item.length <= 64))
  )
}

export function isMember(value: unknown): value is Member {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    value["id"].length > 0 &&
    value["id"].length <= 64 &&
    isAvatar(value["avatar"]) &&
    (value["label"] === null || (typeof value["label"] === "string" && value["label"].length <= 40))
  )
}

export function isRoomState(value: unknown): value is readonly number[] {
  return (
    Array.isArray(value) &&
    value.length <= ROOM_STATE_MAX &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  )
}

export function isRoomScope(value: unknown): value is RoomScope {
  return ROOM_SCOPES.includes(value as RoomScope)
}

export function isFeature(value: unknown): value is Feature {
  return FEATURES.includes(value as Feature)
}

export function isAwardResult(value: unknown): value is AwardResult {
  if (!isRecord(value)) return false
  if (value["ok"] === true) return isCount(value["amount"]) && isCount(value["balance"])
  return value["ok"] === false && AWARD_REFUSALS.includes(value["code"] as AwardRefusal)
}

/** A list of sku ids, each once: the shape of `owned`, before it is checked against the skus. */
export function isSkuList(value: unknown): value is readonly string[] {
  return (
    Array.isArray(value) &&
    value.every((sku) => typeof sku === "string" && sku.length > 0) &&
    new Set(value).size === value.length
  )
}

/**
 * The owned skus a side may believe: only ids among `skus` (the manifest's on
 * the host, the connect's prices in the game), each once. `null` when nothing
 * was said. `dropped` names what was refused, for the side to say so loudly.
 */
export function ownedAmong(
  owned: readonly unknown[] | null | undefined,
  skus: Readonly<Record<string, unknown>>,
): { readonly owned: readonly string[] | null; readonly dropped: readonly unknown[] } {
  if (owned === null || owned === undefined) return { owned: null, dropped: [] }
  const kept: string[] = []
  const dropped: unknown[] = []
  for (const sku of owned) {
    if (typeof sku === "string" && Object.hasOwn(skus, sku) && !kept.includes(sku)) kept.push(sku)
    else dropped.push(sku)
  }
  return { owned: kept, dropped }
}

export function isConnect(value: unknown): value is Connect {
  if (!isRecord(value) || value["event"] !== "connect" || value["contract"] !== CONTRACT) return false
  const wallet = value["wallet"]
  const walletOk =
    wallet === null ||
    (isRecord(wallet) &&
      isCount(wallet["balance"]) &&
      isRecord(wallet["prices"]) &&
      Object.values(wallet["prices"]).every(isCount))
  return (
    typeof value["protocol"] === "number" &&
    typeof value["kit"] === "string" &&
    typeof value["game"] === "string" &&
    Array.isArray(value["features"]) &&
    value["features"].every(isFeature) &&
    isSettings(value["settings"]) &&
    isAvatar(value["avatar"]) &&
    isClock(value["clock"]) &&
    typeof value["paused"] === "boolean" &&
    typeof value["over"] === "boolean" &&
    walletOk &&
    isProblemsState(value["problems"]) &&
    typeof value["saves"] === "boolean" &&
    Array.isArray(value["rooms"]) &&
    value["rooms"].every(isRoomScope)
  )
}

function parseRoomEvent(value: unknown): RoomEvent | null {
  if (!isRecord(value) || typeof value["room"] !== "string") return null
  const room = value["room"]
  switch (value["type"]) {
    case "members": {
      const members = value["members"]
      return Array.isArray(members) && members.every(isMember) ? { room, type: "members", members } : null
    }
    case "state": {
      const from = value["from"]
      const state = value["state"]
      return typeof from === "string" && isRoomState(state) ? { room, type: "state", from, state } : null
    }
    case "closed":
      return { room, type: "closed" }
    default:
      return null
  }
}

/** A host event, fully checked, or `null`. The guest reads nothing else. */
export function parseHostEvent(value: unknown): HostEvent | null {
  if (!isRecord(value)) return null
  const data = value["data"]
  switch (value["event"]) {
    case "pause":
    case "resume":
    case "time-up":
    case "dispose":
      return { event: value["event"] }
    case "settings":
      return isSettings(data) ? { event: "settings", data: withDefaults(data) } : null
    case "clock":
      return isClock(data) ? { event: "clock", data } : null
    case "warning":
      return isRecord(data) && WARNING_SECONDS.includes(data["seconds"] as WarningSeconds)
        ? { event: "warning", data: { seconds: data["seconds"] as WarningSeconds } }
        : null
    case "wallet": {
      if (!isRecord(data) || !isCount(data["balance"])) return null
      const owned = data["owned"]
      const known = data["ownedKnown"]
      // Ownership is additive: without it, or malformed, the balance still counts.
      return isSkuList(owned) && typeof known === "boolean"
        ? { event: "wallet", data: { balance: data["balance"], owned, ownedKnown: known } }
        : { event: "wallet", data: { balance: data["balance"] } }
    }
    case "problems":
      return isProblemsState(data) ? { event: "problems", data } : null
    case "room": {
      const room = parseRoomEvent(data)
      return room ? { event: "room", data: room } : null
    }
    default:
      return null
  }
}

/** JSON bytes of a value, or `null` when it is not plain JSON. */
export function jsonBytes(value: unknown): number | null {
  if (!isPlainJson(value, 0)) return null
  return new TextEncoder().encode(JSON.stringify(value)).length
}

function isPlainJson(value: unknown, depth: number): boolean {
  if (depth > 32) return false
  if (value === null || typeof value === "boolean" || typeof value === "string") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (Array.isArray(value)) return value.every((entry) => isPlainJson(entry, depth + 1))
  if (isRecord(value)) {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) return false
    return Object.values(value).every((entry) => isPlainJson(entry, depth + 1))
  }
  return false
}
