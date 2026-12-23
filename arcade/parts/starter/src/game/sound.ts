// The effects (arcade/parts/audio). Placeholders: choose a root, a scale and
// partials that are no other game's. The score comes from arcade/parts/music,
// into the desk's music bus.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Desk, scale, type Struck, struck, Vary } from "../../../../parts/audio/index.ts"

const step = scale(207.65, [0, 3, 5, 7, 10])

export class Sound {
  private readonly desk: Desk<"music">
  private readonly tine: Struck<"music">
  private readonly vary = new Vary()
  constructor(arcade: Arcade) {
    this.desk = Desk.of<"music">(arcade, { level: 0.6, squeeze: { threshold: -15, ratio: 4 }, room: { kind: "echo", time: 0.19, back: 0.24, dull: 1700 }, wet: 0.24, buses: { music: { level: 0.4, send: 0.5 } } })
    this.tine = struck(this.desk, {
      attack: 0.005,
      room: true,
      partials: [
        { ratio: 1, level: 1, wave: "sine", length: 1 },
        { ratio: 3.93, level: 0.2, wave: "sine", length: 0.3 },
        { ratio: 9.2, level: 0.1, wave: "sine", length: { seconds: 0.03 } },
      ],
    })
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
