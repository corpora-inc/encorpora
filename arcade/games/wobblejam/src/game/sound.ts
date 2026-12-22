// Every sound is synthesized: no audio files. Jellies squelch higher as a
// tower grows, a bonk boings, a pinned bonk thwacks, the bell rings. A small
// bouncy tune plays under a round and quickens in the last rush. The kit owns
// the AudioContext: it is suspended while paused, while sound is off and
// after time is up, so nothing here watches for those.
//
// A sound heard often has several forms, and never the same one twice
// running; what differs means something (a bigger spill thumps deeper, a
// taller tower squelches higher).

import type { ArenaId } from "../sim/arenas.ts"

// ─── What a score needs to know ──────────────────────────────────────────────

/** Where the child is. `calm` to `rush` are inside a round, by how it is going. */
export type ScoreState =
  | "title"
  | "shelf" // Pick, the book, the wardrobe
  | "count" // three, two, one
  | "calm" // play, nothing pressing
  | "lead" // the child is ahead
  | "tense" // it is close, late in the round
  | "danger" // someone is winding up at the child
  | "rush" // the last seconds
  | "bubble" // out of Splash Out, floating
  | "offer" // a second chance on the card, the round frozen
  | "won"
  | "lost"
  | "friend" // a duel won: a friend for good
  | "end"

export type Mood = { readonly state: ScoreState; readonly arena: ArenaId; readonly mode: string }

/** One thing that happened. `weight` 0..1: how big; `pitch` 0..1: low to high, where height means something (a tower, a goal). */
export type ScoreAct = { readonly name: string; readonly weight: number; readonly pitch: number; readonly mine: boolean }

/**
 * The seam for a composed score: everything play has to say to one goes
 * through these two calls and nowhere else. `mood` is called only when it
 * changes, `act` with every effect that sounds.
 */
export interface ScoreSeam {
  mood(mood: Mood): void
  act(act: ScoreAct): void
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
const ROOT = 330 // E4
const hz = (step: number, root = ROOT) => root * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12)
const semi = (n: number, root = ROOT) => root * 2 ** (n / 12)

/** The tune: bass and a hop of a melody, a bar of eight eighths each. */
const BASS = [0, -5, -3, -5, 0, -5, 2, -1]
const MELODY: (number | null)[][] = [
  [4, null, 7, null, 9, 7, null, 4],
  [2, null, 4, 7, null, 4, 2, null],
  [4, null, 7, null, 12, 9, null, 7],
  [9, 7, 4, null, 2, null, 0, null],
]

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private music: GainNode | null = null
  private noise: AudioBuffer | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean
  private beat = 0
  private nextBeatAt = 0
  private playing = false
  private tempo = 1
  private last = new Map<string, number>()
  private readonly turn = new Map<string, number>()
  /** A composed score listens here. */
  score: ScoreSeam | null = null
  private now: Mood | null = null

  constructor(context: () => AudioContext | null, enabled: () => boolean) {
    this.context = context
    this.enabled = enabled
  }

  private ready(): AudioContext | null {
    if (!this.enabled()) return null
    if (this.ctx) return this.ctx
    const ctx = this.context()
    if (!ctx) return null
    this.ctx = ctx
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 1
    // The last word on loudness: a pin, a stomp and the bell at once still do not clip.
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -6
    limit.knee.value = 0
    limit.ratio.value = 20
    limit.attack.value = 0.001
    limit.release.value = 0.08
    master.connect(compressor).connect(limit).connect(ctx.destination)
    this.master = master
    const music = ctx.createGain()
    music.gain.value = 0.36
    music.connect(master)
    this.music = music
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 7177
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    return ctx
  }

  /** Not more than one of a kind every `gap` seconds: a crowd of jellies stays a patter, not a roar. */
  private ok(kind: string, gap: number): boolean {
    const ctx = this.ready()
    if (!ctx) return false
    const t = ctx.currentTime
    if (t - (this.last.get(kind) ?? -1) < gap) return false
    this.last.set(kind, t)
    return true
  }

  /** Where the child is now: passed on when it changes. */
  mood(state: ScoreState, arena: ArenaId, mode: string): void {
    const n = this.now
    if (n && n.state === state && n.arena === arena && n.mode === mode) return
    this.now = { state, arena, mode }
    this.score?.mood(this.now)
  }

  private act(name: string, weight = 0.5, pitch = 0.5, mine = true): void {
    this.score?.act({ name, weight: Math.max(0, Math.min(1, weight)), pitch: Math.max(0, Math.min(1, pitch)), mine })
  }

  /** The next of `n` ways to make a sound: never the one just used, and no short loop of them either. */
  private vary(kind: string, n: number): number {
    const t = (this.turn.get(kind) ?? -1) + 1
    this.turn.set(kind, t)
    // Steps of one, then two: 0 1 3 4 6 7 …, so each lands next to different ones as it goes round.
    return (n % 3 === 0 ? t : t + Math.floor(t / 2)) % n
  }

  private tone(freq: number, length: number, level: number, type: OscillatorType = "sine", when = 0, to?: number, out?: AudioNode | null): void {
    const ctx = this.ready()
    const dest = out ?? this.master
    if (!ctx || !dest) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(dest)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0, type: BiquadFilterType = "bandpass"): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.02, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(this.master)
    src.start(t, (this.beat * 0.137) % 0.5)
    src.stop(t + length + 0.05)
  }

  // ─── Play ──────────────────────────────────────────────────────────────────

  /** A jelly lands on a tray: a squelch, higher as the tower grows. */
  grab(height: number, mine: boolean, gold: boolean): void {
    if (!this.ok(mine ? "grab" : "grab-far", mine ? 0.03 : 0.12)) return
    this.act("grab", gold ? 1 : 0.4, height / 40, mine)
    const level = mine ? 0.2 : 0.05
    // The squelch climbs with the tower; each one is a slightly different jelly.
    const v = this.vary(mine ? "grab" : "grab-far", 5)
    const base = (220 + Math.min(40, height) * 14) * ([1, 1.03, 0.97, 1.06, 0.94][v] as number)
    this.tone(base, 0.09 + v * 0.012, level, "sine", 0, base * (1.75 + v * 0.09))
    this.tone(base * 0.5, 0.08, level * 0.6, v % 2 ? "sine" : "triangle", 0, base * (0.7 + v * 0.05))
    if (gold && mine) {
      this.tone(hz(7, ROOT * 2), 0.5, 0.12, "sine", 0.03)
      this.tone(hz(9, ROOT * 2), 0.6, 0.1, "sine", 0.09)
    }
  }

  /** A wind-up starts: a rising wobble, the child's own louder. */
  charge(mine: boolean): void {
    if (!this.ok(mine ? "charge" : "charge-far", 0.15)) return
    this.act("wind-up", 0.4, 0.5, mine)
    const v = this.vary("charge", 4)
    this.tone(170 + v * 12, 0.6, mine ? 0.1 : 0.03, v % 2 ? "sine" : "triangle", 0, 400 + v * 22)
  }

  dash(power: number, mine: boolean): void {
    if (!this.ok(mine ? "dash" : "dash-far", 0.06)) return
    this.act("dash", power, power, mine)
    const v = this.vary("dash", 4)
    // A bigger wind-up goes off lower and longer.
    this.hiss(620 - power * 200 + v * 45, 2100 + v * 230, 0.16 + power * 0.1, (mine ? 0.14 : 0.05) * (0.5 + power), 1 + v * 0.2)
  }

  /**
   * A bonk lands: a thump you feel, a boing, and the jellies scattering. A
   * pin is a thwack on top, a crunch, and the crowd's gasp. Louder near the
   * child.
   */
  bonk(spilled: number, pinned: boolean, near: number): void {
    if (!this.ok("bonk", 0.05)) return
    const big = Math.min(1, spilled / 10)
    this.act(pinned ? "pin" : "bonk", pinned ? 1 : 0.3 + big * 0.6, 1 - big, near >= 1)
    const level = 0.12 + 0.18 * near
    // Five boings, and the more jellies fly the deeper the thump under them.
    const v = this.vary("bonk", 5)
    const deep = 1 - big * 0.3
    this.tone((112 + v * 5) * deep, 0.22 + big * 0.08, level * 1.4, "sine", 0, 42 * deep)
    this.tone(([160, 185, 144, 172, 200][v] as number) * deep, 0.24 + v * 0.02, level, v % 2 ? "triangle" : "sine", 0.01, [520, 430, 610, 380, 560][v])
    this.tone(90 * deep, 0.12, level * 0.6, "triangle", 0, 58)
    this.hiss(3000 - v * 260, 800, 0.1 + big * 0.06, level * 0.5, 0.8)
    if (pinned) {
      this.tone(70, 0.45, level * 1.5, "triangle", 0.02, 32)
      this.hiss(1500, 200, 0.35, level * 0.9, 0.6, 0.02)
      this.hiss(5000, 1800, 0.08, level * 0.7, 2, 0)
      // The crowd: "ooh".
      this.tone(330, 0.55, level * 0.22, "triangle", 0.12, 250)
      this.tone(415, 0.55, level * 0.18, "triangle", 0.13, 300)
    }
    // Jellies flying: a little scatter of blips.
    const n = Math.min(6, spilled)
    const fall = v % 2 === 0
    for (let i = 0; i < n; i++) {
      const step = fall ? n - i : i
      this.tone(560 + v * 25 + step * 115, 0.06, 0.05 * near + 0.02, "sine", 0.04 + i * (0.026 + v * 0.003), 860 + step * 150)
    }
  }

  /** Clank's shell turns a bonk back: a bright clang. */
  clang(): void {
    if (!this.ok("clang", 0.1)) return
    this.act("block", 0.8, 0.8)
    const v = this.vary("clang", 3)
    this.tone(880 - v * 70, 0.35, 0.12, "triangle", 0, 840 - v * 70)
    this.tone(1320, 0.3, 0.08, "sine", 0, 1300)
    this.tone(120, 0.15, 0.12, "sine", 0, 60)
  }

  /** Fizz hops, Zigzag glances off a wall: a quick zip. */
  zip(up: boolean): void {
    if (!this.ok("zip", 0.08)) return
    this.act(up ? "hop" : "bank", 0.3, up ? 0.8 : 0.6, false)
    const v = 1 + this.vary("zip", 4) * 0.05
    this.tone((up ? 500 : 900) * v, 0.14, 0.08, "sine", 0, (up ? 1400 : 1800) * v)
  }

  /** Gloop's jam lands: a splat. */
  splat(): void {
    if (!this.ok("splat", 0.1)) return
    this.act("jam", 0.5, 0.2, false)
    this.hiss(900 + this.vary("splat", 3) * 160, 200, 0.25, 0.12, 0.8)
    this.tone(140, 0.2, 0.1, "sine", 0, 80)
  }

  /** Something is about to happen: the big gold jelly's chime, rain's patter, the squeeze's creak. */
  soon(kind: "rain" | "star" | "squeeze"): void {
    this.act(`soon-${kind}`, 0.7, kind === "star" ? 1 : 0.4)
    if (kind === "star") for (const [i, st] of [0, 4, 7, 12].entries()) this.tone(hz(st, ROOT * 2), 0.5, 0.09, "sine", i * 0.09)
    else if (kind === "rain") for (let i = 0; i < 8; i++) this.tone(900 + ((i * 377) % 600), 0.05, 0.04, "sine", i * 0.11, 700)
    else this.tone(140, 0.9, 0.1, "sawtooth", 0, 110)
  }

  /** Big Wob gets cross: a rumble. */
  growl(): void {
    this.act("cross", 1, 0, false)
    this.tone(55, 0.9, 0.3, "sawtooth", 0, 40)
    this.hiss(400, 120, 0.8, 0.12, 0.6)
  }

  clash(): void {
    if (!this.ok("clash", 0.1)) return
    this.act("clash", 0.5, 0.5)
    const v = 1 + this.vary("clash", 4) * 0.08
    this.tone(300 * v, 0.15, 0.12, "triangle", 0, 150)
    this.tone(400 * v, 0.12, 0.08, "triangle", 0.01, 200 * v)
  }

  shrug(): void {
    if (!this.ok("shrug", 0.1)) return
    this.act("shrug", 0.3, 0.1)
    const v = this.vary("shrug", 3)
    this.tone(90 + v * 9, 0.25, 0.16, "sine", 0, 70)
  }

  topple(mine: boolean): void {
    if (!this.ok("topple", 0.1)) return
    const level = mine ? 0.14 : 0.05
    this.act("wobble", 0.4, 0.5, mine)
    const v = this.vary("topple", 4)
    for (let i = 0; i < 3 + (v % 2); i++) this.tone(480 + v * 30 - i * (60 + v * 5), 0.09, level, "triangle", i * (0.045 + v * 0.004), 380 + v * 30 - i * 66)
  }

  splash(water: boolean, mine: boolean): void {
    this.act(water ? "splash" : "fall", 0.8, 0.2, mine)
    const level = mine ? 0.2 : 0.08
    const v = this.vary("splash", 4)
    if (water) {
      this.hiss(1800 + v * 170, 280, 0.52 + v * 0.05, level, 0.7)
      this.tone(480 + v * 35, 0.4, level * 0.5, "sine", 0, 140 + v * 12)
      this.tone(210 + v * 24, 0.14, level * 0.35, "sine", 0.3 + v * 0.03, 420 + v * 30)
    } else {
      this.hiss(2800 + v * 220, 760, 0.7, level * 0.8, 0.5)
      this.tone(660 + v * 45, 0.6, level * 0.4, "sine", 0, 240 + v * 14)
    }
  }

  /** A bubble's puff: soft breath, lower for a bigger one. */
  puff(power: number): void {
    if (!this.ok("puff", 0.1)) return
    this.act("puff", power, 1 - power)
    const v = this.vary("puff", 4)
    this.hiss(420 + v * 60, 1300 - power * 400, 0.24 + power * 0.14, 0.18, 0.7)
    this.tone(300 + v * 22, 0.12, 0.06, "sine", 0, 520 - power * 120)
  }

  back(mine: boolean): void {
    this.act("back", 0.4, 0.7, mine)
    const v = 1 + this.vary("back", 3) * 0.06
    this.tone(300 * v, 0.18, mine ? 0.12 : 0.04, "triangle", 0, 700 * v)
  }

  bump(): void {
    if (!this.ok("bump", 0.08)) return
    this.act("bump", 0.4, 0.6, false)
    const v = this.vary("bump", 5)
    this.tone([220, 247, 196, 262, 233][v] as number, 0.18 + v * 0.015, 0.12, "sine", 0, [500, 560, 430, 610, 470][v])
  }

  whomp(): void {
    if (!this.ok("whomp", 0.12)) return
    this.act("whomp", 0.5, 0.2, false)
    this.tone(120 + this.vary("whomp", 3) * 12, 0.2, 0.14, "triangle", 0, 70)
  }

  stomp(): void {
    this.act("stomp", 1, 0, false)
    this.tone(60 + this.vary("stomp", 3) * 5, 0.5, 0.3, "sine", 0, 35)
    this.hiss(800, 120, 0.5, 0.18, 0.6)
  }

  gust(phase: 0 | 1 | 2): void {
    if (phase > 0) this.act(phase === 1 ? "wind-soon" : "wind", phase / 2, 0.5, false)
    if (phase === 1) this.hiss(300, 700, 1.5, 0.04, 0.6)
    else if (phase === 2) this.hiss(500, 1500, 2.4, 0.09, 0.5)
  }

  flip(): void {
    this.act("spoon-turns", 0.3, 0.7, false)
    for (let i = 0; i < 5; i++) this.tone(820 + i * 40, 0.03, 0.05, "square", i * 0.06, 700)
  }

  land(): void {
    if (!this.ok("land", 0.09)) return
    const v = this.vary("land", 5)
    this.tone(350 + v * 21, 0.07, 0.03, "sine", 0, 245 + v * 11)
  }

  count(n: number): void {
    this.act(n > 0 ? "count" : "go", 0.5, n > 0 ? 1 - n / 4 : 1)
    // Three, two, one climb to the go.
    this.tone(n > 0 ? hz(3 - Math.min(3, n)) : hz(5), n > 0 ? 0.16 : 0.4, 0.14, "triangle")
  }

  rush(): void {
    this.act("rush", 0.8, 0.9)
    ;[0, 4, 7].forEach((s, i) => {
      this.tone(hz(s, ROOT * 2), 0.18, 0.1, "square", i * 0.08)
    })
  }

  /** The bell at the end. */
  bell(): void {
    this.act("bell", 1, 0.8)
    for (const [f, l] of [
      [880, 0.18],
      [1320, 0.08],
      [1760, 0.05],
    ] as const) {
      this.tone(f, 1.6, l, "sine")
      this.tone(f, 1.6, l, "sine", 0.4)
    }
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  fanfare(): void {
    this.act("win", 1, 0.9)
    ;[0, 2, 4, 5, 7].forEach((s, i) => {
      this.tone(hz(s), 0.3, 0.16, "triangle", i * 0.09)
    })
    this.tone(hz(7), 1.2, 0.16, "triangle", 0.5)
    this.tone(hz(9), 1.2, 0.1, "sine", 0.5)
  }

  star(i: number): void {
    this.act("goal", 0.6, i / 3)
    this.tone(hz(5 + i * 2), 0.6, 0.16, "sine")
    this.tone(hz(5 + i * 2) * 2, 0.4, 0.05, "sine", 0.02)
  }

  stamp(): void {
    this.act("stamp", 0.3, 0.3)
    this.tone(140, 0.12, 0.2, "triangle", 0, 90)
    this.hiss(1400, 500, 0.1, 0.1, 0.8)
  }

  good(): void {
    this.act("good", 0.8, 0.9)
    ;[0, 4, 7, 12].forEach((s, i) => {
      this.tone(semi(s), 0.6, 0.16, "sine", i * 0.07)
    })
  }

  soft(): void {
    this.act("soft", 0.3, 0.4)
    this.tone(semi(4), 0.5, 0.1, "sine")
    this.tone(semi(2), 0.6, 0.08, "sine", 0.12)
  }

  click(): void {
    this.act("tap", 0.1, 0.6)
    const v = 1 + this.vary("click", 4) * 0.07
    this.tone(860 * v, 0.05, 0.06, "triangle", 0, 1150 * v)
  }

  // ─── The tune ──────────────────────────────────────────────────────────────

  startMusic(): void {
    this.playing = true
    this.beat = 0
    this.nextBeatAt = 0
    this.tempo = 1
  }

  /** After the menu or a card: on from where it was, at the pace it had. */
  resumeMusic(): void {
    this.playing = true
    this.nextBeatAt = 0
  }

  quicken(): void {
    this.tempo = 1.18
  }

  stopMusic(): void {
    this.playing = false
  }

  /** Each frame: schedule the tune a little ahead. */
  tick(): void {
    if (!this.playing) return
    const ctx = this.ready()
    if (!ctx || !this.music) return
    const eighth = 60 / (118 * this.tempo) / 2
    if (this.nextBeatAt < ctx.currentTime) this.nextBeatAt = ctx.currentTime + 0.05
    while (this.nextBeatAt < ctx.currentTime + 0.2) {
      const when = this.nextBeatAt - ctx.currentTime
      const bar = Math.floor(this.beat / 8) % MELODY.length
      const i = this.beat % 8
      if (i % 2 === 0) this.tone(semi((BASS[(this.beat / 2) % BASS.length | 0] as number) - 12), eighth * 1.6, 0.22, "triangle", when, undefined, this.music)
      const m = (MELODY[bar] as (number | null)[])[i]
      if (m !== null && m !== undefined) this.tone(semi(m), eighth * 0.9, 0.1, "square", when, undefined, this.music)
      if (i % 4 === 2) this.hissTo(when, eighth)
      this.beat += 1
      this.nextBeatAt += eighth
    }
  }

  private hissTo(when: number, eighth: number): void {
    const ctx = this.ctx
    if (!ctx || !this.music || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = "highpass"
    filter.frequency.value = 6000
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.12, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + eighth * 0.5)
    src.connect(filter).connect(env).connect(this.music)
    src.start(t, 0.1)
    src.stop(t + eighth)
  }

  hush(): void {
    this.playing = false
  }
}
