// What the development host pretends: every dial on its panel, as one plain
// object. A page address can set any of them (`?remaining=30&sound=0`), which
// is how a Playwright script starts a game exactly where it wants it.

import { isBurnRate, ROOM_SCOPES, type RoomScope } from "../../kit/src/contract.ts"
import { VIEWPORTS } from "./viewports.ts"

export type Config = {
  /**
   * "panel": the developer's page. "frame": only the game's frame, filling the
   * window, for scripts and screenshots. "play": the player's page, the game
   * full screen under a slim host bar, for judging a game on a phone or laptop.
   */
  layout: "panel" | "frame" | "play"
  /** One of VIEWPORTS by name, or "fill" for the whole stage. */
  viewport: string
  /** 1 is off; 2, 4 or 6 times slower. */
  slow: number

  metered: boolean
  remaining: number
  /** "manifest" is the game's own burn class; otherwise any rate from 0 to 4. */
  rate: "manifest" | number
  grace: number

  /** No wallet at all: an adult trying the game, a public page. */
  wallet: boolean
  balance: number
  /** "ask" shows the confirmation; "yes" and "no" answer it at once. */
  confirm: "ask" | "yes" | "no"
  /** The server's daily cap on awards is reached: every award is refused as capped. */
  capped: boolean

  problems: boolean
  /** Problems left this session; 0 or less is no cap. */
  cap: number
  /**
   * "ask" shows a sample problem; the others resolve the next one at once.
   * "unavailable" is a host that had no problem to show after all.
   */
  next: "ask" | "correct" | "incorrect" | "declined" | "unavailable"
  /** Seconds added for a right answer when play is metered. */
  secondsPerRight: number

  sound: boolean
  reducedMotion: boolean
  scheme: "dark" | "light"
  locale: string
  /** The game's heaviest representative load (`settings.stress`), for the frame-rate rule. */
  stress: boolean
  /** The game plays itself (`settings.pilot`), when it declares it can. */
  pilot: boolean

  avatar: boolean
  saves: boolean
  /** Milliseconds before the host answers a game's `save.load`: a slow network. */
  loadDelay: number
  rooms: RoomScope[]
  bots: number
}

export const DEFAULTS: Config = {
  layout: "panel",
  viewport: "390x844",
  slow: 1,
  metered: true,
  remaining: 600,
  rate: "manifest",
  grace: 20,
  wallet: true,
  balance: 120,
  confirm: "ask",
  capped: false,
  problems: true,
  cap: 0,
  next: "ask",
  secondsPerRight: 60,
  sound: true,
  reducedMotion: false,
  scheme: "dark",
  locale: "en",
  stress: false,
  pilot: false,
  avatar: true,
  saves: true,
  loadDelay: 0,
  rooms: ["class"],
  bots: 3,
}

const CHOICES: Partial<Record<keyof Config, readonly string[]>> = {
  layout: ["panel", "frame", "play"],
  viewport: ["fill", ...VIEWPORTS.map((viewport) => viewport.name)],
  confirm: ["ask", "yes", "no"],
  next: ["ask", "correct", "incorrect", "declined", "unavailable"],
  scheme: ["dark", "light"],
}

const LIMITS: Partial<Record<keyof Config, readonly [number, number]>> = {
  slow: [1, 10],
  remaining: [0, 24 * 3600],
  grace: [0, 600],
  balance: [0, 1_000_000],
  cap: [0, 100],
  secondsPerRight: [0, 3600],
  bots: [0, 5],
  loadDelay: [0, 30_000],
}

/** One value from text, as a page address or a stored panel gives it, or undefined when it does not fit. */
function read<K extends keyof Config>(key: K, raw: unknown): Config[K] | undefined {
  const fallback = DEFAULTS[key]
  if (key === "rate") {
    if (raw === "manifest") return raw as Config[K]
    const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN
    return isBurnRate(value) ? (value as Config[K]) : undefined
  }
  if (typeof fallback === "boolean") {
    if (raw === true || raw === "1" || raw === "true") return true as Config[K]
    if (raw === false || raw === "0" || raw === "false") return false as Config[K]
    return undefined
  }
  if (typeof fallback === "number") {
    const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN
    const [min, max] = LIMITS[key] ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]
    return Number.isFinite(value) && value >= min && value <= max ? (value as Config[K]) : undefined
  }
  if (Array.isArray(fallback)) {
    const items = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",").filter(Boolean) : null
    if (!items?.every((item) => (ROOM_SCOPES as readonly unknown[]).includes(item))) return undefined
    return [...new Set(items)].sort((a, b) => ROOM_SCOPES.indexOf(a) - ROOM_SCOPES.indexOf(b)) as Config[K]
  }
  if (typeof raw !== "string") return undefined
  if (key === "locale") return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(raw) ? (raw as Config[K]) : undefined
  const choices = CHOICES[key]
  return choices?.includes(raw) ? (raw as Config[K]) : undefined
}

/**
 * The player's page starts from what a child at home would have: ten metered
 * minutes, a wallet of 3,000 points, the sample problems, saves that last, the
 * whole window.
 */
export const PLAY_DEFAULTS: Partial<Config> = {
  layout: "play",
  viewport: "fill",
  metered: true,
  remaining: 600,
  wallet: true,
  balance: 3000,
  confirm: "ask",
  problems: true,
  cap: 0,
  next: "ask",
  saves: true,
  bots: 0,
}

/** `?play=1` (or `layout=play`) asks for the player's page. */
export function wantsPlay(params: URLSearchParams | undefined): boolean {
  const play = params?.get("play")
  return play === "1" || play === "true" || params?.get("layout") === "play"
}

/**
 * The defaults, then a stored panel, then the page address. What does not fit
 * is reported and skipped. The player's page starts from `PLAY_DEFAULTS` and
 * ignores the stored panel.
 */
export function configFrom(sources: { stored?: unknown; params?: URLSearchParams }): { config: Config; problems: string[] } {
  const play = wantsPlay(sources.params)
  const config: Config = { ...DEFAULTS, ...(play ? PLAY_DEFAULTS : {}), rooms: [...DEFAULTS.rooms] }
  const problems: string[] = []
  const take = (key: string, raw: unknown, from: string) => {
    if (!(key in DEFAULTS)) {
      problems.push(`${from}: no setting ${key}`)
      return
    }
    const value = read(key as keyof Config, raw)
    if (value === undefined) problems.push(`${from}: ${key} cannot be ${JSON.stringify(raw)}`)
    else (config as Record<string, unknown>)[key] = value
  }
  const stored = sources.stored
  if (!play && typeof stored === "object" && stored !== null) {
    for (const [key, raw] of Object.entries(stored)) if (key !== "layout") take(key, raw, "stored panel")
  }
  for (const [key, raw] of sources.params ?? []) {
    if (key === "play") continue
    take(key, raw, "page address")
  }
  return { config, problems }
}

/** Dials changed from the panel or a script. A value that does not fit is reported and the dial keeps what it had. */
export function withDials(config: Config, partial: Partial<Config>): { config: Config; problems: string[] } {
  const next: Config = { ...config, rooms: [...config.rooms] }
  const problems: string[] = []
  for (const [key, raw] of Object.entries(partial)) {
    if (!(key in DEFAULTS)) {
      problems.push(`panel: no setting ${key}`)
      continue
    }
    const value = read(key as keyof Config, raw)
    if (value === undefined) problems.push(`panel: ${key} cannot be ${JSON.stringify(raw)}`)
    else (next as Record<string, unknown>)[key] = value
  }
  return { config: next, problems }
}
