/**
 * The real game with nobody watching: its rules, director, weapons and cards,
 * with drawing, sound and screens left out. Tests and the arcade's career
 * tools play it; no build imports it.
 */
import type { Host } from "../contract.ts"
import type { Renderer } from "../gfx/renderer.ts"
import type { Offered, PlayEvents, PlayHost, PlayReport, PlaySettings } from "../play.ts"
import type { Shell } from "../shell.ts"
import type { Overlay } from "../ui/overlay.ts"
import { Game } from "./game.ts"
import { freshProgress, type Progress } from "./progress.ts"

const noop = () => {}

function fakeElement(w: number, h: number): Record<string, unknown> {
  return {
    className: "", style: { setProperty: noop }, dataset: {}, clientWidth: w, clientHeight: h,
    classList: { toggle: noop, add: noop, remove: noop, contains: () => false },
    appendChild: noop, append: noop, remove: noop, addEventListener: noop, removeEventListener: noop,
    getBoundingClientRect: () => ({ width: w, height: h, left: 0, top: 0 }),
  }
}

/** What the screens were told to do: `calls` holds each method's name and arguments. */
export type Told = { calls: [string, unknown[]][]; last(name: string): unknown[] | undefined }

export type Headless = {
  readonly game: Game
  readonly told: Told
  readonly reports: PlayReport[]
  readonly rounds: (string | number)[]
  /** The save as the host holds it. */
  kept(): Progress
  /** What the next offer answers. */
  answer: Offered
  emit<K extends keyof PlayEvents>(event: K, data: PlayEvents[K]): void
  clock: { remaining: number | null; grace: boolean }
}

export function headless(options: {
  w?: number; h?: number; seed?: number; progress?: Progress; offers?: boolean; settings?: Partial<PlaySettings>
  /** When the save answers: at once unless given. */
  load?: Promise<Progress>
  /** A child who has never swum: the first lesson is on. */
  newcomer?: boolean
  /** `false`: under Dynawalla's host, with no arcade mode. */
  arcade?: boolean
} = {}): Headless {
  const w = options.w ?? 390
  const h = options.h ?? 800
  const g = globalThis as Record<string, unknown>
  g["document"] ??= { createElement: () => fakeElement(w, h), activeElement: null }
  g["window"] ??= { addEventListener: noop, removeEventListener: noop, innerWidth: w, innerHeight: h, devicePixelRatio: 1, setTimeout }
  g["ResizeObserver"] ??= class { observe = noop; disconnect = noop }
  g["requestAnimationFrame"] ??= () => 0
  g["cancelAnimationFrame"] ??= noop

  const calls: [string, unknown[]][] = []
  const told: Told = { calls, last: (name) => calls.filter(([n]) => n === name).at(-1)?.[1] }
  const kept: Record<string, unknown> = {}
  const ui = new Proxy(kept, {
    get: (t, k) => (k in t ? t[k as string] : (...args: unknown[]) => { if (calls.length > 4000) calls.splice(0, 2000); calls.push([String(k), args]) }),
    set: (t, k, v) => { t[k as string] = v; return true },
  }) as unknown as Overlay
  const drawn: Record<string, unknown> = { w, h, spriteCount: 0 }
  const renderer = new Proxy(drawn, { get: (t, k) => (k in t ? t[k as string] : noop), set: (t, k, v) => { t[k as string] = v; return true } }) as unknown as Renderer

  const listeners = new Map<string, Set<(data: never) => void>>()
  const out = { answer: { outcome: "opened", secondsAdded: 0 } as Offered, clock: { remaining: null as number | null, grace: false } }
  const reports: PlayReport[] = []
  const rounds: (string | number)[] = []
  let progress = options.progress ?? freshProgress()
  const insets = { top: 0, right: 0, bottom: 0, left: 0 }
  const play: PlayHost = {
    settings: { sound: false, reducedMotion: false, scheme: "dark", insets, hostClock: true, ...options.settings },
    get clock() { return out.clock },
    paused: false,
    over: false,
    get offersOpen() { return options.offers ?? false },
    offer: async () => out.answer,
    beginRound: () => void rounds.push("begin"),
    endRound: (n) => void rounds.push(n),
    audio: () => null,
    report: (e) => void reports.push(e),
    progress: { load: () => options.load ?? Promise.resolve(progress), store: async (p) => (progress = p) },
    on(event, fn) {
      const set = listeners.get(event) ?? new Set()
      set.add(fn as (data: never) => void)
      listeners.set(event, set)
      return () => set.delete(fn as (data: never) => void)
    },
  }
  const host: Host = { next: () => { throw new Error("headless: no questions") }, report: noop, haptic: noop, prefersReducedMotion: () => false }
  const shell: Shell = { insets: { current: () => insets, watch: () => noop }, publish: noop, chromeTop: 14, instructions: null }
  const game = new Game(fakeElement(w, h) as unknown as HTMLElement, host, shell, options.arcade === false ? null : play, { ui, renderer, seed: options.seed ?? 1 })
  // The save is in before the first press, unless a test holds it back.
  if (!options.load) (game as unknown as { loaded: boolean }).loaded = true
  // And the child knows how to swim, unless a test is about finding out.
  if (!options.newcomer) (game as unknown as { swum: boolean }).swum = true
  return Object.assign(out, {
    game, told, reports, rounds,
    kept: () => progress,
    emit: (event: string, data: unknown) => { for (const fn of listeners.get(event) ?? []) fn(data as never) },
  }) as Headless
}

/** The game's insides, for a test to look at and set. */
export type Insides = Record<string, any> // eslint-disable-line

export const inside = (h: Headless): Insides => h.game as unknown as Insides
