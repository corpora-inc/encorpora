// Action sounds, made in Web Audio, nothing loaded: water, wood and little
// bells, all in one five-note scale (`note`), so whatever sounds together
// agrees. Pitch means something: a station's place in the line, a dragon's
// size of pay, how far a scrub has come. No sound is quite the same three
// times running: each turns its own small wheel of pitch, weight and colour.
//
// Music is not here. `state` and `act` are the one place play reports to a
// score: what the springs are doing, and each thing done with its weight.

/** What the springs are doing now, for a score to follow. Day and night are part of it: the mountains come round again at dawn. */
export type Mood = "title" | "calm" | "busy" | "rush" | "festival" | "geysers" | "nests" | "garden" | "shelf" | "problem" | "win" | "rest"
export type Light = "night" | "dawn" | "snow" | "bloom" | "moon"

/** Each thing done. `weight` 0 to 1: how much it matters. `pitch`: a step in the scale, where it means something. */
export type Act = "splash" | "wash" | "buy" | "open" | "leave" | "burst" | "visitor" | "greet" | "goal" | "sparkle" | "firework" | "wish" | "scrub" | "part" | "wake" | "crate" | "card" | "press" | "short" | "move" | "right" | "wrong" | "rest"

export type Score = { readonly state: (mood: Mood, light: Light) => void; readonly act: (act: Act, weight: number, pitch: number) => void }

/** Five notes: D E G A B, from D4. Step 5 is the octave. */
const SCALE = [0, 2, 5, 7, 9] as const
export const note = (step: number): number => 293.66 * 2 ** (Math.floor(step / 5) + (SCALE[((step % 5) + 5) % 5] as number) / 12)

export class Sound {
  private readonly get: () => AudioContext | null
  private readonly on: () => boolean
  private out: AudioNode | null = null
  private noise: AudioBuffer | null = null
  private lastLeave = 0
  private lastSmall = 0
  private wheel = 0
  /** A score to tell, once there is one. */
  score: Score | null = null
  private mood = ""

  constructor(get: () => AudioContext | null, on: () => boolean) {
    this.get = get
    this.on = on
  }

  /** What the springs are doing: told once a change. */
  state(mood: Mood, light: Light): void {
    const key = `${mood}:${light}`
    if (key === this.mood) return
    this.mood = key
    this.score?.state(mood, light)
  }

  /** A thing done: its sound, and word of it to the score. */
  act(act: Act, weight = 0.5, pitch = 0): void {
    this.score?.act(act, weight, pitch)
    const ctx = this.ctx()
    if (!ctx) return
    this.wheel += 1
    const w = this.wheel
    const v = (n: number) => (w * 7) % n
    switch (act) {
      case "splash":
        if (!this.soon(ctx, 0.07)) return
        this.water(0, 0.16 + v(3) * 0.03, 0.42, 1500 + v(5) * 260, 520 + v(4) * 90)
        this.drop(note(8 + v(6)), 0.02, 0.2)
        return
      case "wash":
        // Suds: nearer clean, higher.
        if (!this.soon(ctx, 0.07)) return
        this.water(0, 0.2, 0.4, 900 + v(4) * 200, 2200)
        this.drop(note(5 + pitch * 2 + v(3)), 0.03, 0.26)
        this.drop(note(7 + pitch * 2 + v(3)), 0.1, 0.18)
        return
      case "buy": {
        // A wooden bar for the station, a second for what it became.
        if (!this.soon(ctx, 0.05)) return
        const at = pitch + v(3)
        this.wood(note(at), 0, 0.3 + weight * 0.12)
        this.wood(note(at + 2 + v(2)), 0.07, 0.24)
        if (weight > 0.6) this.bell(note(at + 9), 0.13, 0.12, 0.7)
        return
      }
      case "open":
        for (let i = 0; i < 5; i++) this.wood(note(pitch + i * 2), i * 0.08, 0.34)
        this.bell(note(pitch + 12), 0.42, 0.2, 1.3)
        this.water(0.1, 0.7, 0.2, 800, 5000)
        return
      case "leave":
        // The springs' own sound: three rising notes shaken off, as a clean dragon takes wing.
        if (ctx.currentTime - this.lastLeave < 0.55) return
        this.lastLeave = ctx.currentTime
        for (let i = 0; i < 3; i++) this.bell(note(10 + pitch + v(3) + i * (1 + (w % 2))), i * 0.055, 0.15 - i * 0.02, 0.45)
        this.water(0, 0.12, 0.1, 3000, 6000)
        return
      case "burst":
        this.water(0, 1, 0.3 + weight * 0.2, 260 + pitch * 80, 2600)
        this.tone(note(-7 + pitch), 0, 0.6, "sine", 0.36, 0.6)
        return
      case "visitor":
        this.bell(note(9 + v(3)), 0, 0.24, 1.2)
        this.bell(note(12 + v(3)), 0.16, 0.2, 1.4)
        return
      case "greet":
        for (let i = 0; i < 4; i++) this.bell(note(7 + ((i * 2 + v(4)) % 7)), i * 0.09, 0.2, 0.8)
        return
      case "goal":
        for (let i = 0; i < 3; i++) this.wood(note(5 + v(3) + i * 2), i * 0.09, 0.36)
        this.bell(note(14 + v(2)), 0.3, 0.18, 1)
        return
      case "sparkle":
      case "card":
        for (let i = 0; i < 6; i++) this.bell(note(8 + i + (i % 2) * 2), i * 0.07, 0.16, 0.9)
        return
      case "firework":
        this.water(0, 0.5, 0.36, 2600 + v(4) * 300, 500)
        for (let i = 0; i < 3; i++) this.bell(note(9 + v(5) + i * 2), 0.03 + i * 0.05, 0.14, 0.7)
        return
      case "wish":
        for (let i = 0; i < 7; i++) this.bell(note(14 - i), i * 0.08, 0.14, 1.1)
        return
      case "scrub":
        // Up the scale, a step for each splash: a child hears how far there is to go.
        this.water(0, 0.22, 0.4, 700 + pitch * 90, 1900 + pitch * 120)
        this.wood(note(pitch - 3), 0, 0.3)
        return
      case "part":
        for (let i = 0; i < 6; i++) this.wood(note(i * 2 - 3), i * 0.09, 0.34)
        this.tone(note(-10), 0, 1.6, "sine", 0.4, 1.12)
        return
      case "wake":
        this.tone(note(-15), 0, 3, "sine", 0.5, 1.5)
        for (let i = 0; i < 12; i++) this.bell(note(i + 2), 0.5 + i * 0.12, 0.18, 1.6)
        return
      case "crate":
        for (let i = 0; i < 3; i++) this.drop(note(6 + i * 2 + v(2)), i * 0.14, 0.3)
        this.wood(note(0), 0.46, 0.34)
        return
      case "press":
        if (!this.soon(ctx, 0.04)) return
        this.wood(note(6 + v(4)), 0, 0.22)
        return
      case "short":
        // Not enough yet: a soft knock, never a buzz.
        this.wood(note(-3 + v(2)), 0, 0.22)
        this.wood(note(-4 + v(2)), 0.09, 0.16)
        return
      case "move":
        for (let i = 0; i < 9; i++) this.wood(note(i + v(2)), i * 0.09, 0.32)
        this.water(0, 1.4, 0.3, 400, 5200)
        this.bell(note(15), 0.9, 0.2, 1.8)
        return
      case "right":
        for (let i = 0; i < 4; i++) this.bell(note(7 + i * 2), i * 0.08, 0.2, 0.9)
        return
      case "wrong":
        this.wood(note(4), 0, 0.26)
        this.wood(note(2), 0.14, 0.22)
        return
      case "rest":
        for (let i = 0; i < 4; i++) this.bell(note(9 - i * 2), i * 0.2, 0.15, 1.6)
        return
    }
  }

  private ctx(): AudioContext | null {
    if (!this.on()) return null
    const ctx = this.get()
    if (ctx?.state !== "running") return null
    if (!this.out) {
      // A gentle limit, so a busy moment is full and never harsh.
      const master = ctx.createGain()
      master.gain.value = 0.62
      const limit = ctx.createDynamicsCompressor()
      limit.threshold.value = -14
      limit.ratio.value = 8
      limit.attack.value = 0.004
      limit.release.value = 0.16
      master.connect(limit)
      limit.connect(ctx.destination)
      this.out = master
    }
    return ctx
  }

  /** Small sounds keep a little apart. */
  private soon(ctx: AudioContext, gap: number): boolean {
    if (ctx.currentTime - this.lastSmall < gap) return false
    this.lastSmall = ctx.currentTime
    return true
  }

  private tone(freq: number, at: number, length: number, type: OscillatorType, gain: number, slide = 1, attack = 0.008): void {
    const ctx = this.ctx()
    if (!ctx || !this.out) return
    const t = ctx.currentTime + at
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + length)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g)
    g.connect(this.out)
    o.start(t)
    o.stop(t + length + 0.02)
  }

  /** A wooden bar: a round note with a short, bright knock on top. */
  private wood(freq: number, at: number, gain: number): void {
    this.tone(freq, at, 0.34, "sine", gain, 1, 0.004)
    this.tone(freq * 3.93, at, 0.07, "sine", gain * 0.35, 1, 0.002)
  }

  /** A little bell: two partials that are not quite a chord. */
  private bell(freq: number, at: number, gain: number, length: number): void {
    this.tone(freq, at, length, "sine", gain)
    this.tone(freq * 2.76, at, length * 0.45, "sine", gain * 0.3)
  }

  /** A drop: a note that jumps up as it lands. */
  private drop(freq: number, at: number, gain: number): void {
    this.tone(freq * 0.6, at, 0.11, "sine", gain, 1.9, 0.005)
  }

  private water(at: number, length: number, gain: number, from: number, to: number): void {
    const ctx = this.ctx()
    if (!ctx || !this.out) return
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = this.noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const t = ctx.currentTime + at
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = "bandpass"
    f.Q.value = 1.1
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + length)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(f)
    f.connect(g)
    g.connect(this.out)
    src.start(t, Math.random())
    src.stop(t + length + 0.02)
  }
}
