// Every sound is made here, on arcade/parts/audio. A door is wood: a knock, a
// creak whose pitch wanders, a soft thud. Each of the folk has a small voice
// of its own. A pair moving in plays the next notes of a tune that belongs to
// the hill, so a finished hill has played its song; a run of matches climbs
// an octave over it.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Desk, scale, type Struck, struck, type Tone, talker } from "../../../../parts/audio/index.ts"
import { type Folk, FOLK } from "../core/pictures.ts"

/** A hexatonic scale on D, a little folk-like. */
const hz = scale(293.66, [0, 2, 4, 7, 9, 11])

/** Tunes, each two to nine phrases long as the hill needs; steps of the scale. */
const TUNES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 2, 3], [4, 3, 2], [0, 2, 4], [3, 2, 1], [2, 3, 5], [6, 5, 4], [3, 4, 2], [1, 2, 0]],
  [[3, 3, 4], [2, 0, 2], [3, 4, 6], [4, 3, 2], [6, 7, 6], [4, 3, 4], [2, 1, 2], [0, 2, 0]],
  [[0, 3, 2], [3, 6, 4], [3, 2, 3], [1, 0, 1], [2, 4, 6], [8, 6, 4], [3, 4, 3], [2, 1, 0]],
  [[4, 2, 4], [6, 4, 3], [2, 3, 4], [2, 1, 0], [4, 6, 8], [6, 4, 6], [3, 2, 1], [2, 0, 0]],
  [[2, 4, 3], [2, 0, 1], [2, 3, 6], [5, 4, 3], [4, 6, 7], [8, 7, 6], [4, 2, 3], [1, 2, 0]],
]

/** Each voice: pitch, how it bends, how long, how many times, and its color. */
const VOICES: Record<Folk, readonly [number, number, number, number, OscillatorType]> = {
  mole: [330, 1.25, 0.13, 2, "triangle"],
  rabbit: [720, 1.35, 0.08, 2, "sine"],
  hedgehog: [520, 0.8, 0.07, 3, "triangle"],
  fox: [440, 1.6, 0.16, 1, "sawtooth"],
  badger: [210, 0.8, 0.14, 2, "triangle"],
  mouse: [1250, 1.2, 0.06, 3, "sine"],
  frog: [170, 1.5, 0.11, 2, "sawtooth"],
  owl: [390, 0.82, 0.2, 2, "sine"],
  squirrel: [900, 0.75, 0.05, 4, "triangle"],
  bear: [140, 0.85, 0.24, 1, "sawtooth"],
  duckling: [620, 0.7, 0.09, 2, "square"],
  skunk: [480, 1.2, 0.12, 2, "sine"],
  raccoon: [360, 1.4, 0.09, 3, "triangle"],
  turtle: [230, 1.12, 0.26, 1, "sine"],
  bat: [1500, 0.7, 0.05, 3, "sine"],
  beaver: [260, 0.7, 0.07, 3, "square"],
  robin: [1100, 1.5, 0.07, 3, "sine"],
  newt: [560, 1.7, 0.1, 2, "sine"],
  ladybird: [1000, 1.08, 0.1, 2, "triangle"],
  lamb: [430, 0.92, 0.22, 1, "sawtooth"],
}
const buzzes = (wave: OscillatorType) => wave === "sawtooth" || wave === "square"

export class Sound {
  private readonly desk: Desk
  /** A plucked string over a soft wooden body. */
  private readonly string: Struck
  private readonly voices: readonly ReturnType<typeof talker>[]
  private tune = 0

  constructor(arcade: Arcade) {
    this.desk = Desk.of(arcade, {
      level: 0.62,
      squeeze: { threshold: -15, ratio: 4 },
      // A small room.
      room: { kind: "taps", taps: [{ time: 0.043, level: 0.5, dull: 2600 }, { time: 0.097, level: 0.34, dull: 1900 }, { time: 0.171, level: 0.22, dull: 1300 }] },
      wet: 0.3,
      buses: {},
    })
    this.string = struck(this.desk, {
      attack: 0.006,
      room: true,
      partials: [
        { ratio: 1, level: 1, wave: "triangle", length: 1 },
        { ratio: 2.003, level: 0.35, wave: "sine", length: 0.45 },
        { ratio: 5.1, level: 0.25, wave: "sine", length: { seconds: 0.04 } },
      ],
    })
    this.voices = FOLK.map((who) => {
      const [pitch, bend, length, syllables, wave] = VOICES[who]
      return talker(this.desk, { pitch, wave, bend, length, syllables, pace: 1.35, lilt: 0.09, wander: 0.06, ...(buzzes(wave) ? { soften: 3.2 } : {}) })
    })
  }

  private tone(freq: number, at: number, length: number, level: number, wave: OscillatorType = "sine", bend = 1, attack = 0.006, room = true): void {
    const note: Tone = { freq, at, length, level, wave, bend, bendOver: 0.8, attack }
    this.desk.tone(buzzes(wave) ? { ...note, soften: 3.2 } : note, { room })
  }
  private pluck(freq: number, at: number, level = 0.17, length = 0.7): void {
    this.string(freq, { level, length, at })
  }
  private hiss(from: number, to: number, length: number, level: number, q = 1, at = 0): void {
    this.desk.hiss({ from, to, length, level, q, at, filter: "bandpass", attack: 0.06 })
  }

  /** The hill's tune, by its seed. */
  song(seed: number): void {
    this.tune = Math.abs(seed) % TUNES.length
  }

  knock(): void {
    const f = 175 + Math.random() * 45
    this.tone(f, 0, 0.09, 0.32, "sine", 0.6, 0.003)
    this.tone(f * 3.1, 0, 0.035, 0.09, "triangle", 0.8, 0.002, false)
    // The creak: a slow, uneven rub.
    const c = 320 + Math.random() * 160
    this.tone(c, 0.04, 0.16, 0.022, "sawtooth", 1.25 + Math.random() * 0.4, 0.05)
  }
  shut(n = 0): void {
    this.tone(118 + Math.random() * 20, n * 0.05, 0.12, 0.26, "sine", 0.6, 0.004)
    this.hiss(700, 260, 0.07, 0.06, 1, n * 0.05)
  }

  /** One of the folk says hello. */
  voice(family: number, level = 0.06, when = 0.1): void {
    this.voices[family]?.(buzzes(VOICES[FOLK[family] as Folk][4]) ? level * 0.7 : level, when)
  }

  /** A family moves in: the next phrase of the tune, higher in a run. */
  match(found: number, groups: number, streak: number): void {
    const tune = TUNES[this.tune] as (typeof TUNES)[number]
    const phrase = found >= groups ? 7 : (found - 1) % 7
    const up = Math.min(2, Math.max(0, streak - 2)) >= 1 ? 6 : 0
    const steps = tune[phrase] as readonly [number, number, number]
    steps.forEach((s, i) => {
      this.pluck(hz(s + up), i * 0.105)
    })
    // The two of them, a third apart, under it.
    this.tone(hz((steps[0] as number) - 6), 0, 0.6, 0.07, "triangle")
    this.tone(hz((steps[2] as number) - 4), 0.2, 0.6, 0.05, "triangle")
    for (let k = 0; k < Math.min(4, streak - 1); k++) this.tone(hz(12 + k * 2), 0.36 + k * 0.055, 0.3, 0.045)
  }
  hop(): void {
    this.tone(330 + Math.random() * 60, 0, 0.16, 0.09, "sine", 1.9)
  }
  miss(): void {
    this.tone(hz(2) / 2, 0, 0.2, 0.08, "triangle", 0.94)
    this.tone(hz(0) / 2, 0.13, 0.28, 0.08, "triangle", 0.94)
  }
  puff(): void {
    this.hiss(2400, 500, 0.24, 0.12, 0.7)
    this.tone(260, 0.03, 0.3, 0.08, "sine", 0.55)
  }
  light(i = 0): void {
    this.hiss(500, 2600, 0.16, 0.07, 0.8, i * 0.13)
    this.pluck(hz(6 + i * 2), i * 0.13 + 0.05, 0.12)
  }
  walk(): void {
    for (let i = 0; i < 5; i++) this.tone(190 + (i % 2) * 50, i * 0.14, 0.05, 0.14, "sine", 0.7, 0.003, false)
  }
  wind(): void {
    this.hiss(320, 1300, 0.6, 0.12, 1.3)
    this.hiss(900, 260, 0.7, 0.1, 1.5, 0.4)
  }
  yawn(): void {
    this.tone(300, 0, 0.75, 0.09, "triangle", 0.5, 0.2)
    this.hiss(500, 900, 0.7, 0.03, 1)
  }
  dim(): void {
    this.hiss(1500, 400, 0.14, 0.05, 0.8)
  }
  daisy(i: number): void {
    this.pluck(hz(6 + i * 2), 0, 0.2, 0.9)
    this.tone(hz(12 + i * 2), 0.04, 0.5, 0.05)
  }
  win(): void {
    ;[0, 2, 3, 4, 6, 8, 9].forEach((s, i) => {
      this.pluck(hz(s), i * 0.09, 0.18, 0.9)
    })
    for (const s of [0, 2, 4]) this.tone(hz(s) / 2, 0.66, 1.3, 0.07, "triangle", 1, 0.05)
    this.pluck(hz(12), 0.7, 0.2, 1.3)
  }
  rest(): void {
    ;[6, 4, 3, 2].forEach((s, i) => {
      this.pluck(hz(s), i * 0.16, 0.12, 0.9)
    })
  }
  good(): void {
    ;[0, 2, 4, 6, 8].forEach((s, i) => {
      this.pluck(hz(s), i * 0.065, 0.16)
    })
  }
  soft(): void {
    this.pluck(hz(3), 0, 0.12)
    this.pluck(hz(1), 0.15, 0.11)
  }
  click(): void {
    this.tone(620 + Math.random() * 60, 0, 0.05, 0.08, "triangle", 1.25, 0.003, false)
  }
  step(): void {
    this.tone(420, 0, 0.03, 0.05, "triangle", 1.1, 0.002, false)
  }
}
