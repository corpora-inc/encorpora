// Every sound is synthesized: no audio files. Each catch of the vine plucks
// the next note of a little tune, so a good chain of swings plays a melody;
// a fall starts it again. Wind rises with speed. A soft echo makes it dreamy.
// The kit owns the AudioContext: it is suspended while paused, while sound is
// off and after time is up, so nothing here watches for those.

/** A major pentatonic, two octaves and a bit. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]
/** The tune the catches climb through: up, a turn, up again. */
const TUNE = [0, 2, 4, 3, 5, 4, 6, 7, 5, 8, 7, 9, 10, 8, 11, 12]
const ROOT = 392 // G4

const hz = (step: number, root = ROOT) => root * 2 ** ((SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] as number) / 12)

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  private wet: GainNode | null = null
  private noise: AudioBuffer | null = null
  private windGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private readonly context: () => AudioContext | null
  private readonly enabled: () => boolean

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
    compressor.threshold.value = -16
    compressor.ratio.value = 4
    const master = ctx.createGain()
    master.gain.value = 0.65
    master.connect(compressor).connect(ctx.destination)
    this.master = master
    // A soft echo for the notes.
    const dry = ctx.createGain()
    dry.gain.value = 1
    dry.connect(master)
    const wet = ctx.createGain()
    wet.gain.value = 0.22
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.23
    const feedback = ctx.createGain()
    feedback.gain.value = 0.32
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 2600
    wet.connect(delay).connect(tone).connect(feedback).connect(delay)
    tone.connect(master)
    this.dry = dry
    this.wet = wet
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let seed = 99991
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0
      data[i] = (seed / 4294967296) * 2 - 1
    }
    this.noise = buffer
    // Wind, always running, its level set each frame.
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.frequency.value = 500
    filter.Q.value = 0.6
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(filter).connect(gain).connect(master)
    src.start()
    this.windGain = gain
    this.windFilter = filter
    return ctx
  }

  /** A plucked note: triangle and sine, quick attack, ringing decay, into the echo. */
  private pluck(freq: number, when = 0, length = 0.5, level = 0.3, type: OscillatorType = "triangle"): void {
    const ctx = this.ready()
    if (!ctx || !this.dry || !this.wet) return
    const t = ctx.currentTime + when
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    const a = ctx.createOscillator()
    a.type = type
    a.frequency.value = freq
    const b = ctx.createOscillator()
    b.type = "sine"
    b.frequency.value = freq * 2
    const bg = ctx.createGain()
    bg.gain.value = 0.25
    a.connect(env)
    b.connect(bg).connect(env)
    env.connect(this.dry)
    env.connect(this.wet)
    a.start(t)
    b.start(t)
    a.stop(t + length + 0.05)
    b.stop(t + length + 0.05)
  }

  /** Filtered noise, swept: whooshes, puffs and splashes. */
  private hiss(from: number, to: number, length: number, level: number, q = 1, when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.master || !this.noise) return
    const t = ctx.currentTime + when
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + Math.min(0.03, length / 3))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(this.master)
    src.start(t, Math.random() * 0.5)
    src.stop(t + length + 0.05)
  }

  /** A pitch slide: boings and blips. */
  private slide(from: number, to: number, length: number, level: number, type: OscillatorType = "sine", when = 0): void {
    const ctx = this.ready()
    if (!ctx || !this.dry) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(level, t + 0.01)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(this.dry)
    osc.start(t)
    osc.stop(t + length + 0.05)
  }

  /** The vine catches: a thwip and the next note of the tune. */
  attach(chain: number): void {
    this.hiss(2400, 5200, 0.09, 0.1, 2.5)
    const step = TUNE[(Math.max(1, chain) - 1) % TUNE.length] as number
    const lift = Math.floor((Math.max(1, chain) - 1) / TUNE.length) % 2
    this.pluck(hz(step) * (lift ? 2 : 1), 0, 0.7, 0.26)
  }

  release(sweet: boolean): void {
    this.hiss(700, 1600, 0.22, 0.07, 1.2)
    if (sweet) {
      this.pluck(hz(9, ROOT * 2), 0.02, 0.4, 0.12, "sine")
      this.pluck(hz(11, ROOT * 2), 0.08, 0.45, 0.1, "sine")
    }
  }

  berry(combo: number): void {
    this.pluck(hz(5 + Math.min(7, combo - 1), ROOT), 0, 0.18, 0.16, "sine")
  }

  drop(): void {
    this.pluck(hz(5, ROOT * 2), 0, 1.2, 0.16, "sine")
    this.pluck(hz(7, ROOT * 2), 0.07, 1.2, 0.14, "sine")
    this.pluck(hz(9, ROOT * 2), 0.14, 1.4, 0.14, "sine")
  }

  bounce(strength: number): void {
    const s = Math.max(0.3, Math.min(1, strength / 18))
    this.slide(140, 420, 0.22, 0.32 * s)
    this.slide(300, 160, 0.16, 0.1 * s, "triangle", 0.02)
  }

  bump(): void {
    this.slide(220, 120, 0.08, 0.12)
  }

  puff(): void {
    this.hiss(3000, 8000, 0.35, 0.08, 0.8)
  }

  /** Bobbin pops on a bramble or sinks in the mist: soft, never harsh. */
  pop(why: "thorn" | "mist"): void {
    if (why === "thorn") {
      this.hiss(1800, 600, 0.25, 0.14, 1.5)
      this.slide(660, 330, 0.3, 0.12, "triangle")
    } else {
      this.hiss(900, 200, 0.5, 0.14, 0.7)
      this.slide(500, 250, 0.4, 0.08)
    }
  }

  respawn(): void {
    this.slide(300, 600, 0.18, 0.08, "triangle")
  }

  checkpoint(): void {
    this.pluck(hz(4), 0, 0.5, 0.14, "sine")
    this.pluck(hz(7), 0.09, 0.6, 0.14, "sine")
  }

  finish(): void {
    const steps = [0, 2, 4, 5, 7, 10]
    steps.forEach((s, i) => {
      this.pluck(hz(s), i * 0.08, 0.9, 0.2)
    })
    this.pluck(hz(12), 0.55, 1.6, 0.2)
  }

  /** The results card fills its moon drops one at a time. */
  star(i: number): void {
    this.pluck(hz(7 + i * 2), 0, 0.8, 0.18, "sine")
  }

  /** A problem came back: what it meant. */
  good(): void {
    ;[0, 4, 7, 12].forEach((s, i) => {
      this.pluck(hz(s), i * 0.07, 0.8, 0.18, "sine")
    })
  }

  soft(): void {
    this.pluck(hz(4), 0, 0.6, 0.12, "sine")
    this.pluck(hz(2), 0.12, 0.7, 0.1, "sine")
  }

  click(): void {
    this.slide(900, 1200, 0.05, 0.06, "triangle")
  }

  /** Each frame: wind with speed, 0 when still. */
  wind(speed: number): void {
    const ctx = this.ctx
    if (!ctx || !this.windGain || !this.windFilter) {
      if (speed > 1) this.ready()
      return
    }
    const level = this.enabled() ? Math.min(0.09, Math.max(0, speed - 4) * 0.005) : 0
    this.windGain.gain.setTargetAtTime(level, ctx.currentTime, 0.08)
    this.windFilter.frequency.setTargetAtTime(350 + speed * 45, ctx.currentTime, 0.1)
  }

  hush(): void {
    const ctx = this.ctx
    if (ctx && this.windGain) this.windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
  }
}
