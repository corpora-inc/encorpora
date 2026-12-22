// The sound (arcade/parts/audio). Placeholder instruments: choose a root, a
// scale, partials and a tune that are no other game's before this is one.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Desk, type Instrument, plucked, scale, Tune, Vary } from "../../../../parts/audio/index.ts"

const step = scale(207.65, [0, 3, 5, 7, 10])

export class Sound {
  private readonly desk: Desk<"music">
  private readonly tine: Instrument<"music">
  private readonly vary = new Vary()
  private readonly tune: Tune
  constructor(arcade: Arcade) {
    this.desk = Desk.of<"music">(arcade, { level: 0.6, squeeze: { threshold: -15, ratio: 4 }, room: { kind: "echo", time: 0.19, back: 0.24, dull: 1700 }, wet: 0.24, buses: { music: { level: 0.4, send: 0.5 } } })
    this.tine = plucked(this.desk, {
      attack: 0.005,
      room: true,
      partials: [
        { ratio: 1, level: 1, wave: "sine", length: 1 },
        { ratio: 3.93, level: 0.2, wave: "sine", length: 0.3 },
        { ratio: 9.2, level: 0.1, wave: "sine", length: { seconds: 0.03 } },
      ],
    })
    this.tune = new Tune(this.desk, {
      tempo: 150,
      stepsInBar: 8,
      swing: 0.2,
      rush: 0.25,
      play: ({ inBar, bar, at, length, tension }) => {
        if (inBar === 0) this.tine(step([-5, -3, -4, -2][bar % 4] as number), { level: 0.14, length: length * 5, at, bus: "music" })
        else if (Math.random() < 0.28 + tension * 0.3) this.tine(step(this.vary.of(6)), { level: 0.07, length: length * 2.4, at, bus: "music" })
      },
    })
  }

  /** Each frame. `tension`: how near the end of the round, or 0. */
  update(tension: number): void {
    this.tune.tension = tension
    this.tune.tick()
  }
  music(on: boolean): void {
    if (on && !this.tune.playing) this.tune.start()
    if (!on) this.tune.stop()
  }
  /** The n-th lamp pressed: the row climbs, so a good round is a tune. */
  hit(n: number): void {
    this.tine(this.vary.about(step(n), 0.004), { level: 0.2, length: 0.7 })
  }
  out(): void {
    this.desk.tone({ freq: this.vary.about(130, 0.05), length: 0.3, level: 0.13, wave: "sine", attack: 0.01, bend: 0.7 })
  }
  dark(): void {
    this.desk.tone({ freq: this.vary.about(180, 0.06), length: 0.07, level: 0.09, wave: "triangle", attack: 0.003, bend: 0.8 })
  }
  win(): void {
    this.desk.duck("music", 0.3, 1.2)
    for (const [i, s] of [0, 2, 4, 5, 7].entries()) this.tine(step(s), { level: 0.18, length: 1.1, at: i * 0.09 })
  }
  soft(): void {
    for (const [i, s] of [3, 1].entries()) this.tine(step(s), { level: 0.12, length: 0.9, at: i * 0.15 })
  }
  press(): void {
    this.desk.tone({ freq: this.vary.about(520, 0.03), length: 0.05, level: 0.08, wave: "sine", attack: 0.003, bend: 1.3 })
  }
  step(): void {
    this.desk.tone({ freq: 390, length: 0.03, level: 0.05, wave: "sine", attack: 0.002 })
  }
}
