// What the game sounds like. The music and every sound of the hand are one
// score, Under the Hill (arcade/parts/music/scores/peekaburrow.ts): three
// knocks from under the ground, and a village that joins in a player at a
// time as the homes fill. Each of the folk is a drum with its own voice, each
// thing a note of what it is made of, the same behind both of its doors, so an
// ear helps an eye remember. This file says to the score what has happened,
// and what the play feels like (mood.ts). The kit owns the AudioContext:
// suspended while paused, while sound is off, and after time is up.

import type { Arcade } from "../../../../kit/src/index.ts"
import { Vary } from "../../../../parts/audio/index.ts"
import { Music } from "../../../../parts/music/index.ts"
import { SCORE } from "../../../../parts/music/scores/peekaburrow.ts"
import type { Look } from "../core/hills.ts"
import type { Way } from "../core/ways.ts"
import { features, familyOf, FOLK, type Pic } from "../core/pictures.ts"
import { type Mood, sameMood } from "./mood.ts"

type States = keyof typeof SCORE.states & string
type Cues = keyof typeof SCORE.cues & string
type Sounds = keyof typeof SCORE.sounds & string
/** The score, playing: what this file asks of it. */
export type Band = Pick<Music<States, Cues, Sounds>, "start" | "to" | "set" | "cue" | "sound">

/** Each world's own ground, in the score. Any hill by moonlight has one more, "night". */
const GROUND: Readonly<Record<Look, States>> = { meadow: "down", bramble: "bank", ridge: "breezy", hollow: "hollow", terrace: "terrace", moor: "moor", fell: "fell", crest: "crest" }
/** What rings by itself on the way home, over how it moves. */
const RINGS: Readonly<Record<string, Sounds>> = { bell: "ringing", drum: "drumming", rocket: "rocket" }

export class Sound {
  private readonly band: Band
  private readonly vary = new Vary()
  private mood: Mood | null = null
  /** The state the score is in; `null` when a flourish has taken it on by itself. */
  private at: States | null = null
  private begun = false

  constructor(band: Band) {
    this.band = band
  }
  static of(arcade: Arcade): Sound {
    return new Sound(Music.of(arcade, SCORE))
  }

  // ─── What the play feels like ──────────────────────────────────────────────

  /** Only a change is passed on. */
  tell(now: Mood): void {
    if (sameMood(this.mood, now)) return
    const was = this.mood?.state
    this.mood = now
    const danger = now.state === "danger" ? 0.9 : now.state === "last" ? 0.5 : 0
    this.band.set({ intensity: Math.min(1, 0.2 + now.run * 0.15), progress: now.full, danger })
    // A flourish leads on to the cards by itself.
    if (this.at === null && (now.state === "won" || now.state === "lost" || now.state === "dark")) return
    if (now.state === was && this.at !== null && this.state(now) === this.at) return
    this.go(this.state(now))
  }
  private state(m: Mood): States {
    switch (m.state) {
      case "title":
      case "end":
        return "title"
      case "calm":
      case "last":
      case "danger":
        return m.night ? "night" : GROUND[m.world]
      case "friend":
      case "party":
      case "problem":
        return m.state
      default:
        return "shelf"
    }
  }
  private go(to: States): void {
    if (this.at === to) return
    this.at = to
    if (this.begun) this.band.to(to)
    else this.band.start(to)
    this.begun = true
  }
  /** A flourish that leads somewhere of its own. */
  private flourish(cue: "win" | "rest"): void {
    this.at = null
    this.band.cue(cue)
  }

  // ─── Doors ─────────────────────────────────────────────────────────────────

  /** `along`: where the door stands, 0 at the first to 1 at the last. A friend knocks lighter. */
  knock(along = 0.5, light = false): void {
    this.band.sound("knock", { degree: Math.round(along * 5), weight: light ? 0.3 : 0.6, pan: along * 0.6 - 0.3 })
  }
  /** A door that will not open just now: knuckles, no hinge. */
  nudge(): void {
    this.band.sound("nudge", { degree: this.vary.of(3) })
  }
  shut(): void {
    this.band.sound("shut", { degree: this.vary.of(3) })
  }
  /** One of the folk says hello. */
  voice(family: number, weight = 0.6): void {
    this.band.sound(FOLK[family] as Sounds, { weight })
  }
  /** Whoever looks out: one of the folk speaks; a thing sounds. Two alike sound alike, wherever they are. */
  peek(pic: Pic, weight = 0.6): void {
    const { a, b } = features(pic)
    const mark = (degree: number) => this.band.sound("mark", { degree, weight })
    if (pic.set === "folk" || pic.set === "hats") {
      this.voice(familyOf(pic) as number, weight)
      if (pic.set === "hats") mark(b + 2)
    } else if (pic.set === "pantry" || pic.set === "attic") {
      this.band.sound(pic.set, { degree: pic.i % 9, weight })
      mark((pic.i * 5) % 11)
    } else {
      this.band.sound(pic.set, { degree: a * 2, weight })
      mark(b + 3)
    }
  }

  // ─── What comes of a turn ──────────────────────────────────────────────────

  /** A family moves in: the tune's own knock, a step further along for each home, and the ground answers. */
  match(found: number, run: number): void {
    this.band.sound("match", { degree: (found - 1) % 7, weight: Math.min(1, 0.5 + run / 10) })
    this.band.cue("below")
  }
  /** One goes home: how it moves is heard, and a bell, a drum or a rocket for what it is. */
  home(way: Way): void {
    this.band.sound(RINGS[way.prop ?? ""] ?? way.path, { degree: this.vary.of(3) })
  }
  /** A door never looked behind asks a small question, up; one that was known sighs, down. Both begin where the door stands. */
  miss(along = 0.5, slip = false): void {
    this.band.sound(slip ? "slip" : "miss", { degree: Math.round(along * 4) + this.vary.of(2) })
  }
  puff(): void {
    this.band.sound("dark", { degree: this.vary.of(3) })
  }
  light(i = 0): void {
    this.band.sound("light", { degree: i })
  }

  // ─── What the hill does ────────────────────────────────────────────────────

  walk(): void {
    this.band.sound("walk", { degree: this.vary.of(4) })
  }
  wind(): void {
    this.band.sound("wind", { weight: 0.5 + this.vary.of(3) * 0.2 })
  }
  yawn(): void {
    this.band.sound("yawn", { degree: this.vary.of(3) })
  }
  dim(): void {
    this.band.sound("dim")
  }

  // ─── A full hill, and the cards ────────────────────────────────────────────

  /** One home after another is glad; `i` = `n`: all of them, and the knocks are answered. */
  cheer(i: number, n: number, pic: Pic | null): void {
    if (i === n) {
      this.band.cue("home")
      return
    }
    this.band.sound("cheer", { degree: i % 8 })
    if (pic && i % 2 === 0) this.peek(pic, 0.35)
  }
  daisy(i: number): void {
    this.band.sound("daisy", { degree: i })
  }
  gold(): void {
    this.band.cue("gold")
  }
  win(): void {
    this.flourish("win")
  }
  rest(): void {
    this.flourish("rest")
  }
  good(): void {
    this.band.cue("good")
  }
  soft(): void {
    this.band.sound("soft", { degree: this.vary.of(3) })
  }

  // ─── The title and the pages ───────────────────────────────────────────────

  /** Someone looks out on the title, quietly. */
  lookOut(pic: Pic, along: number): void {
    this.band.sound("knock", { degree: Math.round(along * 5), weight: 0.15, pan: along * 0.6 - 0.3 })
    this.peek(pic, 0.2)
  }
  /** Coming home to the title. */
  hello(): void {
    this.band.cue("hello")
  }
  click(): void {
    this.band.sound("tap", { degree: this.vary.of(3) })
  }
  step(): void {
    this.band.sound("step", { degree: this.vary.of(3) })
  }
}
