/**
 * Life between reactions (docs/avatar.md, "Motion"): breathing, a slow
 * weight shift, a few idle moods that drift into each other, and small
 * unprompted moments spaced irregularly. Pure.
 */
import { lerp, random } from "./curves";
import type { Frame } from "./types";

/** Idle moods, each a different way of standing. */
export const moods = ["easy", "bouncy", "curious", "swaying", "proud"] as const;
export type Mood = (typeof moods)[number];

/** Seconds before the first moment, and the shortest gap after one. */
export const FIRST_MOMENT = 4;
export const MIN_GAP = 3.2;

export class IdleClock {
  private readonly r: () => number;
  /** When the next unprompted moment is due. */
  next: number;
  mood: Mood = "easy";
  private from: Mood = "easy";
  private moodAt = 0;
  private moodUntil: number;
  readonly phase: readonly number[];

  constructor(seed: number, start = 0) {
    this.r = random(seed ^ 0x51ed);
    this.next = start + FIRST_MOMENT + this.r() * 4;
    this.moodUntil = start + 10 + this.r() * 12;
    this.phase = Array.from({ length: 8 }, () => this.r() * Math.PI * 2);
  }

  /** Irregular gaps: mostly 5 to 10 seconds, now and then longer. */
  schedule(t: number) {
    const u = Math.max(1e-6, this.r());
    this.next = t + MIN_GAP + 2 + Math.min(10, -Math.log(u) * 3.6);
  }

  /** Push the next moment past a reaction. */
  hold(until: number) {
    if (this.next < until + MIN_GAP) this.next = until + MIN_GAP + this.r() * 2;
  }

  /** The mood now, and how far it has blended in. */
  moodAtTime(t: number): { from: Mood; to: Mood; mix: number } {
    if (t > this.moodUntil) {
      this.from = this.mood;
      const others = moods.filter((m) => m !== this.mood);
      this.mood = others[Math.floor(this.r() * others.length)]!;
      this.moodAt = t;
      this.moodUntil = t + 12 + this.r() * 16;
    }
    return { from: this.from, to: this.mood, mix: Math.min(1, (t - this.moodAt) / 2.5) };
  }

  random() {
    return this.r();
  }
}

/** Smooth wandering noise from a few sines. */
const drift = (t: number, a: number, b: number, c: number, phase: number) =>
  (Math.sin(t * a + phase) + 0.6 * Math.sin(t * b + phase * 1.7) + 0.35 * Math.sin(t * c + phase * 2.3)) / 1.95;

function moodPose(mood: Mood, t: number, f: Frame, w: number, ph: readonly number[]) {
  const p = f.pose;
  const add = (k: keyof typeof p, v: number) => (p[k] = (p[k] ?? 0) + v * w);
  switch (mood) {
    case "bouncy": {
      const beat = Math.sin(t * Math.PI * 2 * 1.6);
      add("hips.y", -0.006 * (1 + beat));
      add("head.tilt", 0.03 * Math.sin(t * Math.PI * 1.6));
      add("armL.fwd", 0.06 * beat);
      add("armR.fwd", -0.06 * beat);
      break;
    }
    case "curious":
      add("head.tilt", 0.09 * drift(t, 0.35, 0.21, 0.13, ph[3]!));
      add("spine.bend", 0.03);
      add("head.nod", 0.03);
      break;
    case "swaying":
      add("hips.x", 0.022 * Math.sin(t * 1.1 + ph[4]!));
      add("hips.roll", 0.035 * Math.sin(t * 1.1 + ph[4]!));
      add("head.tilt", -0.03 * Math.sin(t * 1.1 + ph[4]!));
      break;
    case "proud":
      add("spine.bend", -0.04);
      add("head.nod", -0.05);
      add("armL.out", 0.06);
      add("armR.out", 0.06);
      break;
    default:
      break;
  }
}

/** The idle layer at `t`, scaled by `w` (less of it under a reaction). */
export function idlePose(clock: IdleClock, t: number, f: Frame, w: number) {
  const ph = clock.phase;
  const p = f.pose;
  const add = (k: keyof typeof p, v: number) => (p[k] = (p[k] ?? 0) + v * w);
  const breath = Math.sin(t * 2.0 + ph[0]!);
  const shift = drift(t, 0.55, 0.23, 0.11, ph[1]!);
  add("spine.bend", -0.012 * breath);
  add("root.squash", 0.006 * breath);
  add("hips.x", 0.018 * shift);
  add("hips.roll", -0.03 * shift);
  add("head.nod", 0.03 * drift(t, 0.7, 0.31, 0.17, ph[2]!) - 0.01);
  add("head.tilt", 0.03 * drift(t, 0.45, 0.19, 0.09, ph[5]!));
  add("armL.fwd", 0.045 * Math.sin(t * 0.72 + ph[6]!));
  add("armR.fwd", -0.045 * Math.sin(t * 0.72 + ph[6]!));
  add("elbowL.bend", 0.12 + 0.04 * Math.sin(t * 0.9));
  add("elbowR.bend", 0.12 + 0.04 * Math.sin(t * 0.9 + 1));
  add("armL.out", 0.02 * breath);
  add("armR.out", 0.02 * breath);
  // The free knee softens with the shift.
  add("footL.y", 0.008 * Math.max(0, shift));
  add("footR.y", 0.008 * Math.max(0, -shift));
  const { from, to, mix } = clock.moodAtTime(t);
  if (from !== to && mix < 1) moodPose(from, t, f, w * (1 - mix), ph);
  moodPose(to, t, f, w * (from === to ? 1 : mix), ph);
}

/** Blink timing: every few seconds, now and then twice. */
export class Blinker {
  private nextAt: number;
  private double = false;
  private readonly r: () => number;
  constructor(seed: number) {
    this.r = random(seed ^ 0xb11c);
    this.nextAt = 1 + this.r() * 2;
  }
  /** Blink now (a big look somewhere new). */
  trigger(t: number) {
    if (t - this.nextAt > 0.6 || this.nextAt - t > 0.4) this.nextAt = t;
  }
  /** 0 open, 1 shut. */
  at(t: number) {
    let x = t - this.nextAt;
    if (x > (this.double ? 0.42 : 0.17)) {
      this.nextAt = t + 1.6 + this.r() * 4.2;
      this.double = this.r() < 0.2;
      x = t - this.nextAt;
    }
    if (x < 0) return 0;
    const one = (s: number) => (s < 0 || s > 0.17 ? 0 : s < 0.06 ? s / 0.06 : s < 0.09 ? 1 : lerp(1, 0, (s - 0.09) / 0.08));
    return Math.max(one(x), this.double ? one(x - 0.25) : 0);
  }
}
