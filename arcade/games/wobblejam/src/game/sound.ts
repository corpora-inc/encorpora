// What the game sounds like. The music and every sound of the hand are one
// score, "The Jelly Nine" (arcade/parts/music/scores/wobblejam.ts): a wobbling
// band in nine, a key and a front player for each arena, and jellies that
// squelch in the key of the moment, higher as the tower grows. This file says
// to the score where the child is (`mood`) and what has just happened (the
// rest). The kit owns the AudioContext: suspended while paused, while sound is
// off and after time is up, so nothing here watches for those.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/wobblejam.ts"
import type { ArenaId } from "../sim/arenas.ts"

/** Where the child is. `calm` to `danger` are inside a round, by how it is going. */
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
  | "offer" // a card or the menu over the round, or a problem open
  | "won"
  | "lost"
  | "friend" // a duel won: a friend for good
  | "end"

/** The state for what is on screen. `busy`: a problem is being asked, whatever card it was asked from. */
export function moodOf(at: { readonly screen: string; readonly busy: boolean; readonly menu: boolean; readonly tension: ScoreState; readonly ending: "won" | "lost" | "friend" }): ScoreState {
  if (at.busy || at.screen === "revive" || at.screen === "moment") return "offer"
  if (at.screen === "play") return at.menu ? "offer" : at.tension
  if (at.screen === "home") return "title"
  if (at.screen === "results") return at.ending
  return at.screen === "end" ? "end" : "shelf"
}

type State = keyof typeof SCORE.states & string
type Cue = keyof typeof SCORE.cues & string
type Effect = keyof typeof SCORE.sounds & string
/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<State, Cue, Effect>, "to" | "set" | "cue" | "sound" | "stop">

/** How full the band plays, and how the round leans, for each way a round can be going. */
const GOING: Partial<Record<ScoreState, { readonly intensity: number; readonly danger: number; readonly progress: number }>> = {
  calm: { intensity: 0.35, danger: 0, progress: 0 },
  lead: { intensity: 0.6, danger: 0, progress: 1 },
  tense: { intensity: 0.75, danger: 0.4, progress: 0.5 },
  danger: { intensity: 0.6, danger: 1, progress: 0 },
  rush: { intensity: 1, danger: 0.4, progress: 1 },
}
/** How a round ended is danced once, by its own flourish, which leads into the state after it. */
const ENDINGS: Partial<Record<ScoreState, Cue & State>> = { lost: "lost", friend: "friend" }
/** Rungs of the harmony a sound may climb. */
const RUNGS = 4
const TOWER_RUNGS = 14

export class Sound {
  private readonly band: Band | null
  private readonly turn = new Map<string, number>()
  private at: State | null = null
  private danced = false
  private readonly now = { intensity: 0.35, danger: 0, progress: 0 }

  /** Without a band (the title's own round), nothing is said. */
  constructor(band: Band | null) {
    this.band = band
  }

  static of(arcade: Arcade): Sound {
    return new Sound(Music.of(arcade, SCORE))
  }

  private to(state: State): void {
    if (this.at === state) return
    this.at = state
    this.band?.to(state)
  }

  /** Where the child is now. Called every frame: only a change goes on to the score. */
  mood(state: ScoreState, arena: ArenaId): void {
    const going = GOING[state]
    if (going) {
      // Leaning, not jumping; danger comes at once and leaves slowly.
      const ease = (from: number, to: number, k: number) => from + (to - from) * k
      this.now.intensity = ease(this.now.intensity, going.intensity, 0.05)
      this.now.danger = ease(this.now.danger, going.danger, going.danger > this.now.danger ? 0.4 : 0.03)
      this.now.progress = ease(this.now.progress, going.progress, 0.05)
      this.band?.set(this.now)
      this.danced = false
    }
    if (state === "count" || state === "bubble") this.danced = false
    if (state === "end") {
      this.at = null
      this.band?.stop()
    } else if (state === "won" || state === "lost" || state === "friend") {
      if (this.danced) this.to(state)
      else {
        this.danced = true
        this.at = state
        this.band?.cue(state === "won" ? "win" : (ENDINGS[state] ?? "lost"))
      }
    } else if (state === "calm" || state === "lead" || state === "tense" || state === "danger") this.to(arena)
    else this.to(state)
  }

  /** The next of `n` ways to say a thing said often: never the one just used. */
  private vary(kind: string, n: number): number {
    const t = (this.turn.get(kind) ?? -1) + 1
    this.turn.set(kind, t)
    return (n % 3 === 0 ? t : t + Math.floor(t / 2)) % n
  }

  /** `pitch` 0..1, low to high; `weight` 0..1, how hard or how big. */
  private play(name: Effect, weight = 0.5, pitch = 0.5, rungs = RUNGS): void {
    this.band?.sound(name, { degree: Math.round(Math.max(0, Math.min(1, pitch)) * rungs), weight: Math.max(0, Math.min(1, weight)) })
  }

  /** Something a rival did, far from the child's own hand: small. */
  private far(pitch: number): void {
    this.play("far", 0.4, pitch, TOWER_RUNGS)
  }

  // ─── Play ──────────────────────────────────────────────────────────────────

  /** A jelly lands on a tray: a squelch, higher as the tower grows; a gold one rings. */
  grab(height: number, mine: boolean, gold: boolean): void {
    const pitch = Math.min(40, height) / 40
    if (!mine) this.far(pitch)
    else if (gold) this.play("gold", 1, pitch)
    // The rung is the tower's; a small step about it keeps a run of grabs from hammering one note.
    else this.play("grab", 0.4 + this.vary("grab", 3) * 0.12, pitch + (this.vary("grab-step", 3) - 1) / TOWER_RUNGS, TOWER_RUNGS)
  }

  /** The big gold jelly is caught: the child's own is a fanfare, the largest thing a jelly says. */
  bigGold(mine: boolean): void {
    if (mine) this.band?.cue("big-gold")
    else this.far(1)
  }

  /** A wind-up starts. */
  charge(mine: boolean): void {
    if (mine) this.play("wind-up", 0.5, this.vary("charge", 4) / 4)
    else this.far(0.3)
  }

  dash(power: number, mine: boolean): void {
    if (mine) this.play("dash", power, power)
    else this.far(0.15)
  }

  /**
   * A bonk lands: the more jellies fly, the deeper and heavier. A pin the
   * child is part of, or near, is the band's biggest moment. `near`: 1 is the
   * child's own, down to 0 far away.
   */
  bonk(spilled: number, pinned: boolean, near: number): void {
    if (pinned && near > 0.4) {
      this.band?.cue("pin")
      return
    }
    const big = Math.min(1, spilled / 10)
    this.play("bonk", (0.35 + big * 0.65) * (0.3 + 0.7 * near), (1 - big) * 0.5 + (this.vary("bonk", 3) - 1) * 0.25 + 0.25)
  }

  /** Clank's shell turns a bonk back. */
  clang(): void {
    this.play("block", 0.8, 0.5 + this.vary("clang", 3) * 0.25)
  }

  /** Fizz hops, Zigzag glances off a wall. */
  zip(up: boolean): void {
    this.play(up ? "hop" : "bank", 0.4, 0.4 + this.vary("zip", 3) * 0.25)
  }

  /** Gloop's jam lands. */
  splat(): void {
    this.play("jam", 0.5, this.vary("splat", 3) * 0.25)
  }

  /** Something is about to happen. */
  soon(kind: "rain" | "star" | "squeeze"): void {
    this.band?.cue(`soon-${kind}`)
  }

  /** Big Wob gets cross. */
  growl(): void {
    this.band?.cue("cross")
  }

  clash(): void {
    this.play("clash", 0.5, this.vary("clash", 4) * 0.25)
  }

  shrug(): void {
    this.play("shrug", 0.4, this.vary("shrug", 3) * 0.25)
  }

  /** A jelly slides off a tower steered too hard. */
  topple(mine: boolean): void {
    if (mine) this.play("wobble", 0.5, 0.25 + this.vary("topple", 4) * 0.2)
    else this.far(0.5)
  }

  splash(water: boolean, mine: boolean): void {
    this.play(water ? "splash" : "fall", mine ? 1 : 0.4, this.vary("splash", 4) * 0.25)
  }

  /** A bubble's puff. */
  puff(power: number): void {
    this.play("puff", power, 1 - power)
  }

  back(mine: boolean): void {
    if (mine) this.play("back", 0.6, 0.4 + this.vary("back", 3) * 0.25)
    else this.far(0.7)
  }

  bump(): void {
    this.play("bump", 0.5, this.vary("bump", 5) * 0.25)
  }

  whomp(): void {
    this.play("whomp", 0.5, 0.2)
  }

  stomp(): void {
    this.band?.cue("stomp")
  }

  gust(phase: 0 | 1 | 2): void {
    if (phase > 0) this.play(phase === 1 ? "wind-soon" : "wind", phase / 2)
  }

  /** The spoon is about to turn the other way. */
  flip(): void {
    this.play("spoon-turns", 0.4)
  }

  /** A jelly lands on the floor. */
  land(): void {
    this.play("land", 0.3, this.vary("land", 5) * 0.25)
  }

  /** Three, two, one climb to the go. */
  count(n: number): void {
    if (n > 0) this.play("count", 0.5, 1 - n / 4)
    else this.play("go", 0.8, 0.5)
  }

  /** The last stretch: its call, which leads the band into it. */
  rush(): void {
    this.at = "rush"
    this.band?.cue("rush")
  }

  /** The bell at the end. */
  bell(): void {
    this.band?.cue("bell")
  }

  // ─── Screens ───────────────────────────────────────────────────────────────

  /** The i-th goal's star. */
  star(i: number): void {
    this.play("goal", 0.6, i / 3)
  }

  stamp(): void {
    this.play("stamp", 0.5)
  }

  good(): void {
    this.band?.cue("good")
  }

  soft(): void {
    this.band?.cue("soft")
  }

  click(): void {
    this.play("tap", 0.4, this.vary("click", 5) * 0.25)
  }
}
