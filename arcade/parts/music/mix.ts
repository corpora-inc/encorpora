// One mix for the music and everything the game sounds: the music gives way,
// one room holds both, and nothing leaves over full.

import { Rng } from "../rng/index.ts"
import { db } from "./compose.ts"
import type { Space } from "./score.ts"

/** The most that ever leaves: 1 dB under full, so nothing after this clips either. */
export const CEILING = 0.89

/** Straight up to the knee, then bent so that nothing passes the ceiling. The input is -4 to 4. */
export function ceiling(points = 8193): Float32Array<ArrayBuffer> {
  const knee = 0.74
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i++) {
    const x = ((i / (points - 1)) * 2 - 1) * 4
    const over = Math.abs(x) - knee
    curve[i] = over <= 0 ? x : Math.sign(x) * (knee + (CEILING - knee) * Math.tanh(over / (CEILING - knee)))
  }
  return curve
}

/**
 * The room as an impulse: a few early walls, then a tail that thickens and
 * darkens. The walls stand at ratios with no common measure, so no two
 * reflections pile up into a ring. In slices, as voices are.
 */
export function* room(s: Space, rate: number): Generator<undefined, Float32Array<ArrayBuffer>[]> {
  const n = Math.ceil(s.seconds * rate)
  const out: Float32Array<ArrayBuffer>[] = []
  for (const side of [0, 1]) {
    const rng = new Rng(9176 + side)
    const c = new Float32Array(n + Math.ceil((s.before / 1000) * rate))
    const start = c.length - n
    let low = 0
    for (let i = 0; i < n; i++) {
      const t = i / rate
      const cut = Math.max(500, s.bright * 10 ** ((-1.1 * t) / s.seconds))
      const k = 1 - Math.exp((-2 * Math.PI * cut) / rate)
      low += k * (rng.next() * 2 - 1 - low)
      const thick = Math.min(1, 0.15 + t / 0.05)
      c[start + i] = (low * thick * 10 ** ((-3 * t) / s.seconds)) / Math.sqrt(k)
      if (i % 12_000 === 11_999) yield
    }
    for (const [i, r] of [1, 1.31, 1.73, 2.29, 2.87].entries()) {
      const at = start + Math.round((0.0061 + side * 0.0007) * r * (1 + i * 0.4) * rate)
      if (at < c.length) c[at] = (c[at] as number) + (i % 2 === side ? 1 : -1) * 6 * 0.72 ** i
    }
    let power = 0
    for (const x of c) power += x * x
    const g = 1 / Math.sqrt(power)
    for (let i = 0; i < c.length; i++) c[i] = (c[i] as number) * g
    out.push(c)
  }
  return out
}

export type Mix = {
  readonly ctx: BaseAudioContext
  /** What the score plays goes here... */
  readonly music: GainNode
  /** ...and what the hand does, here. A game's own nodes may join it. */
  readonly effects: GainNode
  readonly room: GainNode
  readonly echo: GainNode
  /** The music's own fader, for ducking. */
  readonly duck: GainNode
  readonly out: GainNode
  setRoom(channels: Float32Array<ArrayBuffer>[]): void
  setStep(seconds: number, at: number): void
}

export function mix(ctx: BaseAudioContext, space: Space, trim: number, into: AudioNode = ctx.destination): Mix {
  const gain = (value: number) => {
    const g = ctx.createGain()
    g.gain.value = value
    return g
  }
  const filter = (type: BiquadFilterType, frequency: number, q: number, level = 0) => {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = frequency
    f.Q.value = q
    f.gain.value = level
    return f
  }
  // The way out: no rumble, a limiter that is seldom touched, and a ceiling.
  const out = gain(1)
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -6
  limit.knee.value = 0
  limit.ratio.value = 12
  limit.attack.value = 0.002
  limit.release.value = 0.16
  // A compressor makes up for what it takes, by the standard's own rule: take that back, so below the threshold nothing is changed.
  const makeup = db((6 - 6 / 12) * 0.6)
  const shape = ctx.createWaveShaper()
  shape.curve = ceiling()
  const sum = gain(db(trim))
  sum.connect(filter("highpass", 42, 0.6)).connect(limit).connect(gain(1 / makeup / 4)).connect(shape).connect(out).connect(into)

  const music = gain(1)
  const duck = gain(1)
  // The music leaves the middle to the hand.
  music.connect(filter("peaking", 1900, 0.7, -2.5)).connect(duck).connect(sum)
  const effects = gain(1)
  effects.connect(sum)

  const wet = gain(1)
  const back = gain(db(space.level))
  back.connect(sum)
  let hall: ConvolverNode | null = null

  const echo = gain(1)
  const line = ctx.createDelay(3)
  if (space.echo) {
    const { back: again, bright, level } = space.echo
    if (again >= 0.8) throw new Error("mix: an echo that hardly fades never ends")
    const dull = filter("lowpass", bright, 0.5)
    echo.connect(line).connect(dull)
    dull.connect(gain(again)).connect(line)
    const g = gain(db(level))
    dull.connect(g)
    g.connect(sum)
    g.connect(wet)
  }

  return {
    ctx,
    music,
    effects,
    room: wet,
    echo,
    duck,
    out,
    setRoom(channels) {
      const buffer = ctx.createBuffer(channels.length, (channels[0] as Float32Array).length, ctx.sampleRate)
      for (const [i, c] of channels.entries()) buffer.copyToChannel(c, i)
      const next = ctx.createConvolver()
      next.normalize = false
      next.buffer = buffer
      wet.connect(next).connect(back)
      if (hall) wet.disconnect(hall)
      hall = next
    },
    setStep(seconds, at) {
      if (space.echo) line.delayTime.setTargetAtTime(Math.min(2.9, seconds * space.echo.steps), at, 0.05)
    },
  }
}
