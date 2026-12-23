// Every sound of play, by name: what each means to the score (score.ts), with
// its weight and its place on the scale. The band (music.ts) plays them, in the
// key of the moment. Only a dragon's own voice is made here: the growl of its
// roar, and its hello. The kit owns the AudioContext: it is suspended while
// paused, while sound is off and after time is up, so nothing here watches for
// those.

import type { DragonKind } from "./creatures.ts"
import { Score } from "./score.ts"

/** Where a dragon's voice goes: the context and the band's own desk. */
export type Desk = { readonly ctx: BaseAudioContext; readonly effects: AudioNode }

/** How a hello leans, in turn, so that it is never the same three times running: cents and length. */
const LEANS = [
  [0, 1],
  [70, 0.88],
  [-50, 1.12],
  [30, 0.94],
  [-90, 1.05],
  [110, 1.18],
  [-20, 0.82],
] as const

/** Each dragon's growl, in hertz: the storm deepest, the moon highest. */
const GROWL: Readonly<Record<DragonKind, number>> = { storm: 88, honey: 98, ember: 105, jade: 135, frost: 148, moon: 160 }

export class Sound {
  readonly score = new Score()
  private readonly desk: () => Desk | null
  private turn = 0

  constructor(desk: () => Desk | null) {
    this.desk = desk
  }

  /** Let go: lower for a bigger creature. */
  drop(tier: number): void {
    this.score.act("drop", tier / 4, 4 - tier)
  }

  /** A creature lands; many at once are thinned by the score. */
  land(tier: number, speed: number): void {
    this.score.act("land", Math.min(1, speed / 20 + tier / 18), null)
  }

  /** A merge: the maqam's next step for each in a chain. */
  merge(tier: number, chain: number): void {
    const step = chain - 1 + Math.floor(tier / 3)
    this.score.act("merge", tier / 9, step)
    if (chain >= 3) this.score.act("spark", Math.min(1, chain / 8), step)
  }

  /** What was let go landed on its twin: a step higher for each in a row. */
  match(run: number): void {
    this.score.act("match", Math.min(1, run / 5), Math.min(9, run - 1))
  }

  streak(n: number): void {
    this.score.act("streak", Math.min(1, n / 10), Math.min(9, n - 3))
  }

  newKind(): void {
    this.score.act("new-kind", 0.6)
  }

  powerReady(): void {
    this.score.act("power-ready", 0.5)
  }

  power(): void {
    this.score.act("power", 0.6)
  }

  trick(dragon: DragonKind): void {
    this.score.act("trick", 0.8)
    this.hello(dragon, 2)
  }

  fizzle(): void {
    this.score.act("fizzle", 0.2)
  }

  bumper(): void {
    this.score.act("bumper", 0.4)
  }

  gustWarn(): void {
    this.score.act("gust-warn", 0.4)
  }

  gust(): void {
    this.score.act("gust", 0.6)
  }

  shakeWarn(): void {
    this.score.act("shake-warn", 0.4)
  }

  shake(): void {
    this.score.act("shake", 0.7)
  }

  /** The egg cracks: three times, each harder. */
  crack(step: number): void {
    this.score.act("crack", (step + 1) / 3)
  }

  star(i: number): void {
    this.score.act("star", 0.8, i * 2)
  }

  sweep(): void {
    this.score.act("sweep", 0.7)
  }

  overflow(): void {
    this.score.act("overflow", 0.8)
  }

  /** Something rests over the line: quicker and harder the longer it does. */
  warn(near: number): void {
    this.score.act("warn", near)
  }

  /** A problem came back, or something was bought. */
  good(): void {
    this.score.act("good", 0.8, 0)
  }

  soft(): void {
    this.score.act("soft", 0.3)
  }

  click(): void {
    this.score.act("press", 0.2)
  }

  /** The roar: the score answers it, and over it the dragon's own growl. */
  roar(kind: DragonKind): void {
    this.score.act("roar", 1)
    const desk = this.desk()
    if (!desk) return
    const { ctx, effects } = desk
    const t = ctx.currentTime
    const base = GROWL[kind]
    const osc = ctx.createOscillator()
    osc.type = kind === "moon" || kind === "frost" ? "triangle" : "sawtooth"
    osc.frequency.setValueAtTime(base, t)
    osc.frequency.exponentialRampToValueAtTime(base * 2.1, t + 0.18)
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, t + 1.1)
    const wobble = ctx.createOscillator()
    wobble.frequency.value = 23
    const depth = ctx.createGain()
    depth.gain.value = base * 0.12
    wobble.connect(depth).connect(osc.frequency)
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(500, t)
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.2)
    filter.frequency.exponentialRampToValueAtTime(320, t + 1.1)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.2, t + 0.05)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
    osc.connect(filter).connect(env).connect(effects)
    osc.start(t)
    osc.stop(t + 1.3)
    wobble.start(t)
    wobble.stop(t + 1.3)
  }

  /** A dragon says hello: small and high for a hatchling, deeper each age. */
  hello(dragon: DragonKind, age: number): void {
    const desk = this.desk()
    if (!desk) return
    const { ctx, effects } = desk
    const [cents, length] = LEANS[this.turn++ % LEANS.length] as (typeof LEANS)[number]
    const base = GROWL[dragon] * 2 * ([1.7, 1.35, 1.1, 0.9][age] ?? 1) * 2 ** (cents / 1200)
    for (const [from, to, at, seconds, level] of [
      [base, base * 1.6, 0, 0.22, 0.08],
      [base * 1.4, base * 0.85, 0.16, 0.34, 0.07],
    ] as const) {
      const t = ctx.currentTime + at * length
      const end = t + seconds * length
      const osc = ctx.createOscillator()
      osc.type = "triangle"
      osc.frequency.setValueAtTime(from, t)
      osc.frequency.exponentialRampToValueAtTime(to, end)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(level, t + 0.02)
      env.gain.exponentialRampToValueAtTime(0.0001, end)
      osc.connect(env).connect(effects)
      osc.start(t)
      osc.stop(end + 0.05)
    }
  }
}
