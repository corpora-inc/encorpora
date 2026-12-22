// Every sound is made here, on arcade/parts/audio. A door is wood: a knock, a
// creak whose pitch wanders, a soft thud, and the knock is higher the further
// along the hill it stands. Whoever looks out is heard: each of the folk has a
// voice, and each thing a sound, the same behind both of its doors, so an ear
// helps an eye remember. A pair moving in plays the next notes of a tune that
// belongs to the hill; a full hill plays it through, a note from each home.
//
// The score comes from outside (arcade/parts/music): `listen` is its one way
// in. It hears the mood (mood.ts) and every action as it sounds.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Desk, scale, type Struck, struck, type Tone, talker, Vary } from "../../../../parts/audio/index.ts"
import { features, familyOf, type Folk, FOLK, type Pic } from "../core/pictures.ts"
import { type Mood, sameMood } from "./mood.ts"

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

/** What a score may answer: each action, how heavy it is, and the step of the scale it sounds at where its pitch means something. */
export type Action = { readonly name: string; /** 0 to 1. */ readonly weight: number; readonly degree: number | null }
export type Score = { mood(now: Mood): void; act(action: Action): void }

export class Sound {
  private readonly desk: Desk
  private readonly varies = new Map<string, Vary>()
  private score: Score | null = null
  private mood: Mood | null = null
  /** A plucked string over a soft wooden body. */
  private readonly string: Struck
  private readonly voices: readonly ReturnType<typeof talker>[]
  private tune = 0

  constructor(arcade: Arcade) {
    this.desk = Desk.of(arcade, {
      level: 0.8,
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

  /** Each action keeps its own count of what it did last. */
  private vary(of: string): Vary {
    const kept = this.varies.get(of) ?? new Vary()
    this.varies.set(of, kept)
    return kept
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

  // ─── The score's way in ────────────────────────────────────────────────────

  /** A score takes the mood as it is, and all that comes after. */
  listen(score: Score): void {
    this.score = score
    if (this.mood) score.mood(this.mood)
  }
  /** What the play feels like now. Only a change is passed on. */
  tell(now: Mood): void {
    if (sameMood(this.mood, now)) return
    this.mood = now
    this.score?.mood(now)
  }
  private did(name: string, weight: number, degree: number | null = null): void {
    this.score?.act({ name, weight, degree })
  }

  /** The hill's tune, by its seed. */
  song(seed: number): void {
    this.tune = Math.abs(seed) % TUNES.length
  }

  // ─── Doors ─────────────────────────────────────────────────────────────────

  /** `along`: where the door stands, 0 at the first to 1 at the last. A friend knocks lighter. */
  knock(along = 0.5, light = false): void {
    this.did("knock", light ? 0.35 : 0.6, Math.round(along * 5))
    const f = this.vary("knock").about(150 + along * 95, 0.035)
    const k = light ? 0.6 : 1
    this.tone(f, 0, 0.09, 0.32 * k, "sine", 0.6, 0.003)
    this.tone(f * 3.1, 0, 0.035, 0.09 * k, "triangle", 0.8, 0.002, false)
    // The creak: a slow, uneven rub.
    const c = 320 + Math.random() * 160
    this.tone(c, 0.04, 0.16, 0.022 * k, "sawtooth", 1.25 + Math.random() * 0.4, 0.05)
  }
  /** A door that will not open just now: knuckles, no hinge. */
  nudge(): void {
    this.did("nudge", 0.15)
    const f = this.vary("nudge").about(210, 0.08)
    this.tone(f, 0, 0.06, 0.13, "sine", 0.75, 0.003, false)
    this.tone(f * 1.06, 0.075, 0.05, 0.09, "sine", 0.75, 0.003, false)
  }
  shut(n = 0): void {
    this.did("shut", 0.4)
    this.tone(this.vary("shut").about(128, 0.09), n * 0.05, 0.12, 0.26, "sine", 0.6, 0.004)
    this.hiss(this.vary("shut").about(700, 0.15), 260, 0.07, 0.06, 1, n * 0.05)
  }

  /** One of the folk says hello. */
  voice(family: number, level = 0.06, when = 0.1): void {
    this.voices[family]?.(buzzes(VOICES[FOLK[family] as Folk][4]) ? level * 0.7 : level, when)
  }
  /** Whoever looks out: one of the folk speaks; a thing sounds. Two alike sound alike, wherever they are. */
  peek(pic: Pic, level = 0.06): void {
    const { a, b } = features(pic)
    const at = 0.1
    const low = a * 2
    const high = b + 3
    this.did("peek", 0.3, pic.set === "folk" ? pic.i % 12 : (low + high) % 12)
    if (pic.set === "folk" || pic.set === "hats") {
      this.voice(familyOf(pic) as number, level, at)
      // A hat is heard over the voice: which one, by its pitch.
      if (pic.set === "hats") this.tone(hz(b + 6), at + 0.24, 0.12, level * 0.6, "triangle", 1.02)
    } else if (pic.set === "moods") {
      // The mole, in this mood: eyes make the pitch, the mouth how it ends.
      const f = 250 * (1 + a * 0.16)
      for (let i = 0; i < 2; i++) this.tone(f * (1 + i * 0.12), at + i * 0.15, 0.14, level, "triangle", 0.72 + b * 0.17, 0.03)
    } else if (pic.set === "pantry") {
      // Good food, tapped with a spoon.
      const n = pic.i
      this.tone(hz(n % 9) / 2, at, 0.13, level * 1.9, "sine", 0.8, 0.003)
      this.tone(hz((n * 5) % 11), at + 0.1, 0.1, level, "triangle", 0.9, 0.003)
    } else if (pic.set === "attic") {
      // Old brass and tin.
      const f = hz(pic.i % 10)
      for (const [ratio, k, length] of [[1, 1, 0.42], [2.76, 0.5, 0.24], [5.4, pic.i % 2 ? 0.3 : 0.12, 0.1]] as const) this.tone(f * ratio, at, length, level * k, "sine", 1, 0.003)
    } else if (pic.set === "snails") {
      // Slowly up its own shell.
      this.tone(hz(low), at, 0.34, level * 1.1, "sine", 1.12 + b * 0.16, 0.07)
    } else if (pic.set === "moths") {
      for (let i = 0; i < 6; i++) this.tone(hz(high + (i % 2) * (a + 1)), at + i * 0.042, 0.045, level * 0.75, "triangle", 1, 0.008)
    } else if (pic.set === "socks") {
      // Two soft plucks: the cuff, then the pattern.
      this.pluck(hz(low) / 2, at, level * 1.8, 0.2)
      this.pluck(hz(high), at + 0.12, level * 1.2, 0.2)
    } else if (pic.set === "caps") {
      this.tone(hz(low) / 2, at, 0.24, level * 1.6, "sine", 1.35 + b * 0.22, 0.01)
    } else if (pic.set === "tea") {
      // A spoon in a cup.
      for (const [i, s] of [low, high].entries()) for (const [ratio, k] of [[1, 1], [2.32, 0.35]] as const) this.tone(hz(s + 7) * ratio, at + i * 0.11, 0.26, level * 0.7 * k, "sine", 1, 0.002)
    } else {
      // A kite: air over a string.
      this.hiss(hz(high) * 2, hz(high + low) * 2, 0.3, level * 1.9, 9, at)
      this.tone(hz(low) / 2, at, 0.22, level * 0.9, "triangle", 1.03, 0.03)
    }
  }

  // ─── What comes of a turn ──────────────────────────────────────────────────

  /** A family moves in: the next phrase of the tune, higher in a run. */
  match(found: number, groups: number, streak: number): void {
    const tune = TUNES[this.tune] as (typeof TUNES)[number]
    const phrase = found >= groups ? 7 : (found - 1) % 7
    const up = streak >= 3 ? 6 : 0
    const steps = tune[phrase] as readonly [number, number, number]
    this.did("match", Math.min(1, 0.6 + streak * 0.08), steps[0] + up)
    steps.forEach((s, i) => {
      this.pluck(hz(s + up), i * 0.105)
    })
    // The two of them, a third apart, under it.
    this.tone(hz((steps[0] as number) - 6), 0, 0.6, 0.07, "triangle")
    this.tone(hz((steps[2] as number) - 4), 0.2, 0.6, 0.05, "triangle")
    for (let k = 0; k < Math.min(4, streak - 1); k++) this.tone(hz(12 + k * 2), 0.36 + k * 0.055, 0.3, 0.045)
  }
  hop(): void {
    this.did("hop", 0.4)
    this.tone(this.vary("hop").about(360, 0.1), 0, 0.16, 0.09, "sine", 1.9)
  }
  /**
   * Not the same two. A door never looked behind asks a small question, up;
   * one passed by that was known sighs, down. Both begin where the door stands.
   */
  miss(along = 0.5, slip = false): void {
    const from = Math.round(along * 4) - (slip ? 4 : 5)
    const by = 1 + this.vary("miss").of(3)
    this.did("miss", slip ? 0.6 : 0.3, from)
    this.tone(hz(from), 0, 0.2, 0.085, "triangle", slip ? 0.94 : 1.01)
    this.tone(hz(slip ? from - by : from + by), 0.13, 0.28, 0.08, "triangle", slip ? 0.93 : 1.03)
  }
  puff(): void {
    this.did("lantern-out", 0.8)
    this.hiss(this.vary("puff").about(2400, 0.12), 500, 0.24, 0.12, 0.7)
    this.tone(this.vary("puff").about(260, 0.08), 0.03, 0.3, 0.08, "sine", 0.55)
  }
  light(i = 0): void {
    this.did("lantern-lit", 0.7, 6 + i * 2)
    this.hiss(500, 2600, 0.16, 0.07, 0.8, i * 0.13)
    this.pluck(hz(6 + i * 2), i * 0.13 + 0.05, 0.12)
  }

  // ─── What the hill does ────────────────────────────────────────────────────

  walk(): void {
    this.did("doors-walk", 0.5)
    const f = this.vary("walk").about(200, 0.12)
    const quick = 0.125 + Math.random() * 0.03
    for (let i = 0; i < 6; i++) this.tone(f * (1 + (i % 2) * 0.26), i * quick, 0.05, 0.14, "sine", 0.7, 0.003, false)
  }
  wind(): void {
    this.did("wind", 0.5)
    const f = this.vary("wind").about(340, 0.2)
    this.hiss(f, f * 4, 0.6, 0.12, 1.3)
    this.hiss(f * 2.8, f * 0.8, 0.7, 0.1, 1.5, 0.4)
  }
  yawn(): void {
    this.did("yawn", 0.5)
    const f = this.vary("yawn").about(300, 0.12)
    this.tone(f, 0, 0.75, 0.09, "triangle", 0.5, 0.2)
    this.tone(f * 0.62, 0.62, 0.2, 0.05, "triangle", 0.85, 0.05)
    this.hiss(500, 900, 0.7, 0.03, 1)
  }
  dim(): void {
    this.did("dim", 0.3)
    this.hiss(this.vary("dim").about(1500, 0.15), 400, 0.14, 0.05, 0.8)
  }

  // ─── A full hill, and the cards ────────────────────────────────────────────

  /** One home after another is glad: the tune, a note from each. `i` = `n`: all of them. */
  cheer(i: number, n: number, pic: Pic | null): void {
    const notes = (TUNES[this.tune] as (typeof TUNES)[number]).flat()
    if (i < n) {
      const step = notes[Math.floor((i * notes.length) / n)] as number
      this.did("cheer", 0.6, step)
      this.pluck(hz(step + 6), 0, 0.15, 0.6)
      this.tone(hz(step), 0, 0.3, 0.05, "triangle")
      if (pic && i % 2 === 0) this.peek(pic, 0.035)
      return
    }
    this.did("all-home", 1, 6)
    const spread = [[0, 2, 4, 6, 8, 10], [0, 3, 6, 8, 9, 12], [2, 4, 6, 9, 10, 12]][this.vary("cheer").of(3)] as number[]
    spread.forEach((s, k) => {
      this.pluck(hz(s), k * 0.045, 0.17, 1.2)
    })
    for (const s of [-6, 0, 2]) this.tone(hz(s), 0.05, 1.3, 0.07, "triangle", 1, 0.05)
    this.pluck(hz(12), 0.34, 0.2, 1.4)
  }
  daisy(i: number): void {
    this.did("daisy", 0.6, 6 + i * 2)
    this.pluck(hz(6 + i * 2), 0, 0.2, 0.9)
    this.tone(hz(12 + i * 2), 0.04, 0.5, 0.05)
  }
  /** The golden one: over the other three. */
  gold(): void {
    this.did("gold", 0.9, 14)
    for (const [k, s] of [12, 14, 16, 18].entries()) this.pluck(hz(s), k * 0.06, 0.13, 1)
    this.hiss(3200, 7000, 0.5, 0.025, 2)
  }
  win(): void {
    this.did("win", 1, 0)
    const way = [[0, 2, 3, 4, 6, 8, 9], [0, 4, 3, 6, 4, 8, 10], [2, 4, 6, 4, 6, 9, 12]][this.vary("win").of(3)] as number[]
    way.forEach((s, i) => {
      this.pluck(hz(s), i * 0.09, 0.18, 0.9)
    })
    for (const s of [0, 2, 4]) this.tone(hz(s) / 2, 0.66, 1.3, 0.07, "triangle", 1, 0.05)
    this.pluck(hz(12), 0.7, 0.2, 1.3)
  }
  rest(): void {
    const way = [[6, 4, 3, 2], [4, 6, 3, 0], [5, 4, 2, 0]][this.vary("rest").of(3)] as number[]
    this.did("rest", 0.5, way[0] as number)
    way.forEach((s, i) => {
      this.pluck(hz(s), i * 0.16, 0.12, 0.9)
    })
  }
  good(): void {
    const from = this.vary("good").of(3)
    this.did("good", 0.7, from)
    ;[0, 2, 4, 6, 8].forEach((s, i) => {
      this.pluck(hz(s + from), i * 0.065, 0.16)
    })
  }
  soft(): void {
    const from = this.vary("soft").of(3)
    this.did("soft", 0.4, 3 + from)
    this.pluck(hz(3 + from), 0, 0.12)
    this.pluck(hz(1 + from), 0.15, 0.11)
  }

  // ─── The title and the pages ───────────────────────────────────────────────

  /** Someone looks out on the title: the hinge, and a word, quietly. Never heard before the first touch wakes the sound. */
  lookOut(pic: Pic, along: number): void {
    if (this.desk.now === null || !this.desk.running) return
    this.did("look-out", 0.25, Math.round(along * 5))
    this.tone(this.vary("lookOut").about(150 + along * 95, 0.04), 0, 0.08, 0.1, "sine", 0.65, 0.004)
    this.tone(330 + Math.random() * 120, 0.03, 0.14, 0.012, "sawtooth", 1.3, 0.05)
    this.peek(pic, 0.032)
  }
  /** Coming home to the title: five knocks, up the hill. */
  hello(): void {
    if (this.desk.now === null || !this.desk.running) return
    this.did("hello", 0.6, 0)
    for (const [i, s] of [0, 2, 4, 3, 6].entries()) {
      this.tone(170 + i * 22, i * 0.11, 0.08, 0.16, "sine", 0.62, 0.003)
      this.pluck(hz(s), i * 0.11, 0.09, 0.6)
    }
  }
  click(): void {
    this.did("press", 0.2)
    this.tone(this.vary("click").about(650, 0.07), 0, 0.05, 0.08, "triangle", 1.25, 0.003, false)
  }
  step(): void {
    this.did("step", 0.1)
    this.tone(this.vary("step").about(420, 0.06), 0, 0.03, 0.05, "triangle", 1.1, 0.002, false)
  }
}
