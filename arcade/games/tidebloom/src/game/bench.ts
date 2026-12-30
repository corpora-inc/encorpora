// For the tests: the frames a child might hold, and the pool on a canvas that
// only takes notes, with a finger to put on it.

import type { Game, MoveResult } from "../core/game.ts"
import type { Insets } from "./layout.ts"
import { PlayView } from "./play.ts"
import { PIECE_SKINS, POOL_SKINS } from "./skins.ts"
import { Sound } from "./sound.ts"
import { Words } from "./words.ts"

const none: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
export const FRAMES: readonly (readonly [number, number, Insets])[] = [
  [320, 568, { ...none, top: 20 }],
  [390, 844, { top: 47, right: 0, bottom: 34, left: 0 }],
  [430, 932, { top: 59, right: 0, bottom: 34, left: 0 }],
  [768, 1024, { top: 24, right: 0, bottom: 20, left: 0 }],
  [1024, 768, { top: 24, right: 0, bottom: 20, left: 0 }],
  [1280, 800, none],
  [1920, 1080, none],
  [832, 384, { top: 0, right: 47, bottom: 21, left: 47 }],
  [844, 346, { top: 0, right: 47, bottom: 21, left: 47 }],
  [800, 360, none],
  [667, 331, none],
  [568, 276, none],
  [568, 320, none],
]

/** A canvas and its context that write down each call. */
export function paper(game: Game, [width, height, insets]: (typeof FRAMES)[number] = FRAMES[1] as (typeof FRAMES)[number]) {
  const calls: { name: string; args: unknown[] }[] = []
  const make = (keep: boolean) => {
    const listeners = new Map<string, (e: unknown) => void>()
    const context: unknown = new Proxy({} as Record<string, unknown>, {
      get: (target, name: string) => {
        if (name in target) return target[name]
        return (...args: unknown[]) => {
          if (keep) calls.push({ name, args })
          if (name === "measureText") return { width: 10 }
          return name.startsWith("create") ? { addColorStop: () => {} } : undefined
        }
      },
      set: (target, name: string, value) => {
        target[name] = value
        return true
      },
    })
    return {
      width: 0,
      height: 0,
      getContext: () => context,
      addEventListener: (type: string, f: (e: unknown) => void) => listeners.set(type, f),
      getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
      setPointerCapture: () => {},
      fire: (type: string, x: number, y: number, pointerId = 1) => listeners.get(type)?.({ pointerId, pointerType: "touch", button: 0, clientX: x, clientY: y, preventDefault: () => {} }),
    }
  }
  ;(globalThis as { document?: unknown }).document = { createElement: () => make(false) }
  const canvas = make(true)
  const moves: MoveResult[] = []
  const hooks = { onMove: (r: MoveResult) => void moves.push(r), onOver: () => {}, flyTarget: () => ({ x: 0, y: 0 }), onLanded: () => {}, visitor: () => null }
  const looks = () => ({ pieces: PIECE_SKINS[0] as (typeof PIECE_SKINS)[number], pool: POOL_SKINS[0] as (typeof POOL_SKINS)[number], splash: "bubbles" as const })
  const view = new PlayView(canvas as unknown as HTMLCanvasElement, canvas.getContext() as CanvasRenderingContext2D, new Sound(), hooks, looks, new Words())
  view.setGame(game, "shallows")
  view.resize(width, height, 1, insets)
  /** One turn of the game's loop; whether it drew, and where each small picture went. */
  const frame = () => {
    calls.length = 0
    view.update(1 / 60)
    view.tick()
    view.draw()
    return { drew: calls.length > 0, tiles: calls.filter((c) => c.name === "drawImage" && c.args.length === 5).map((c) => c.args.slice(1).map((n) => Math.round(Number(n))).join()) }
  }
  return { view, game, canvas, frame, moves }
}

