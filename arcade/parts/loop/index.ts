// Time in a game. Everything runs from the kit's frame loop, so a host pause
// and time-up stop all of it: no part of a game uses a timer of the
// browser's.
//
//   `runLoop`     one update and one drawing a frame, held while a sheet is up
//   `FixedStep`   the rules in equal steps, however fast the screen is
//   `Waits`       what happens a moment from now
//   `Governor`    a slow device draws fewer pixels, then fewer effects

import type { Arcade } from "../../kit/src/index.ts"

/** What waits, waits in play time. `run` it from the loop. */
export class Waits {
  private list: { t: number; readonly run: () => void; readonly key: string }[] = []

  /** In `seconds` of play. One with a key replaces the last of that key. */
  after(seconds: number, run: () => void, key = ""): void {
    if (key) this.cancel(key)
    this.list.push({ t: seconds, run, key })
  }
  has(key: string): boolean {
    return this.list.some((w) => w.key === key)
  }
  /** Those of one key; or all of them, as a screen changes. */
  cancel(key?: string): void {
    this.list = key === undefined ? [] : this.list.filter((w) => w.key !== key)
  }
  /** A tap while something is on its way: let it come. To at most `to` seconds from now, if it was nearer than `within`. */
  hurry(key: string, to = 0, within = Number.POSITIVE_INFINITY): void {
    for (const w of this.list) if (w.key === key && w.t < within) w.t = Math.min(w.t, to)
  }
  run(dt: number): void {
    for (const w of [...this.list]) {
      // One that ran may have canceled the rest.
      if (!this.list.includes(w)) continue
      w.t -= dt
      if (w.t > 0) continue
      this.list = this.list.filter((x) => x !== w)
      w.run()
    }
  }
}

/**
 * Rules in equal steps, so the same presses make the same round on every
 * screen, and a replay is exact. `run` says how far the drawing is between
 * two steps (0 to 1). A stall is dropped, never chased.
 */
export class FixedStep {
  readonly dt: number
  private readonly most: number
  private owed = 0
  constructor(hz: number, mostInAFrame = 6) {
    this.dt = 1 / hz
    this.most = mostInAFrame
  }
  run(frame: number, step: (dt: number) => void): number {
    this.owed += frame
    let n = 0
    while (this.owed >= this.dt - 1e-9) {
      if (n === this.most) {
        this.owed = 0
        break
      }
      this.owed = Math.max(0, this.owed - this.dt)
      n += 1
      step(this.dt)
    }
    return Math.min(1, this.owed / this.dt)
  }
  /** Before a new round. */
  clear(): void {
    this.owed = 0
  }
}

/** A frame that takes longer than this (1/48 s) is slow; one quicker than 1/56 s has room to spare. */
const SLOW = 1 / 48
const QUICK = 1 / 56

export type GovernorSpec = {
  /** Which gives way first: a game of fine drawing gives up effects, one of big shapes gives up pixels. */
  readonly first: "pixels" | "effects"
  /** The least of each. */
  readonly least: { readonly pixels: number; readonly effects: number }
  /** Whether the pixels come back once it is quick again. Each change is seen: a game that is mostly still says no. */
  readonly pixelsReturn: boolean
  /** The share of pixels changed: size the canvas again. */
  readonly onPixels: () => void
  readonly onEffects?: (share: number) => void
}

export class Governor {
  /** The share of the device's pixels to draw, `least.pixels` to 1. */
  pixels = 1
  /** The share of particles to make, `least.effects` to 1. */
  effects = 1
  private readonly spec: GovernorSpec
  private frame = 1 / 60
  private last = 0
  private slow = 0
  private quick = 0
  constructor(spec: GovernorSpec) {
    this.spec = spec
  }

  /** Once a drawn frame, with `performance.now()`. */
  tick(now: number): void {
    const gap = this.last > 0 ? (now - this.last) / 1000 : 0
    this.last = now
    if (gap <= 0 || gap > 0.25) return
    this.frame += (gap - this.frame) * 0.1
    if (this.frame > SLOW) {
      this.slow += gap
      this.quick = 0
    } else if (this.frame < QUICK) {
      this.quick += gap
      this.slow = 0
    } else this.slow = this.quick = 0
    if (this.slow > 0.9) {
      this.slow = 0
      this.frame = 1 / 50
      const order = this.spec.first === "pixels" ? (["pixels", "effects"] as const) : (["effects", "pixels"] as const)
      const which = order.find((w) => this[w] > this.spec.least[w])
      if (which) this.set(which, -0.25)
    } else if (this.quick > 6) {
      this.quick = 0
      if (this.effects < 1) this.set("effects", 0.25)
      else if (this.pixels < 1 && this.spec.pixelsReturn) this.set("pixels", 0.25)
    }
  }
  /** Frames were not drawn (a sheet, a pause): the gap says nothing. */
  rest(): void {
    this.last = 0
  }
  /** The scale to draw at. */
  scale(devicePixelRatio: number): number {
    return Math.max(0.75, Math.min(2, devicePixelRatio || 1) * this.pixels)
  }

  private set(which: "pixels" | "effects", by: number): void {
    this[which] = Math.max(this.spec.least[which], Math.min(1, this[which] + by))
    if (which === "pixels") this.spec.onPixels()
    else this.spec.onEffects?.(this.effects)
  }
}

/** The one loop of a game. */
export function runLoop(
  arcade: Arcade,
  game: {
    readonly waits: Waits
    readonly governor: Governor
    /** The game is held (its menu is open over play): nothing waits, moves or is drawn. */
    readonly held: () => boolean
    /** A screen of plain DOM covers the canvas: what waits goes on, nothing is drawn. */
    readonly covered: () => boolean
    /** Every frame that is not held, before anything moves. */
    readonly always?: (dt: number) => void
    readonly update: (dt: number) => void
    readonly draw: () => void
    /** After the drawing. */
    readonly late?: (dt: number) => void
  },
): void {
  arcade.on("resume", () => game.governor.rest())
  arcade.loop((dt) => {
    if (game.held()) {
      game.governor.rest()
      return
    }
    game.waits.run(dt)
    game.always?.(dt)
    if (game.covered()) {
      game.governor.rest()
      return
    }
    game.update(dt)
    game.draw()
    game.governor.tick(performance.now())
    game.late?.(dt)
  })
}
