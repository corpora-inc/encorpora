// The arcade kit, as DEEPSWARM's two surfaces: the `Host` it was written
// against for Dynawalla, and the arcade mode it gained (`PlayHost`). Every
// kit feature the game uses passes through here and nowhere else.
//
//   kit                          game
//   settings, on("settings")     PlaySettings: sound, reduced motion, scheme, safe area, the host's clock
//   pause / resume               held: nothing steps, draws or sounds
//   clock, warning, time-up      the play clock, the wind-down, the finale, the end
//   round.begin / round.end      a run is a round; its score is everything slain
//   problems.ask("chest")        the sealed card's offer
//   problems.ask("revive")       one revive a run
//   problems.available           offers, or caches that open on their own
//   saves                        Progress: best run, lifetime total, bonus weapons
//   report                       run-ended, seal
//   audio()                      the one audio context, which the kit pauses
//   parts/music                  the band: its score, and the sound of every action

// These three are the game's DOM-free modules, so the seam's tests run in Node.
import type { Host } from "../../../../dynawalla/games/horde/src/contract.ts"
import { mergeProgress, type Progress, readProgress } from "../../../../dynawalla/games/horde/src/game/progress.ts"
import type { Band } from "../../../../dynawalla/games/horde/src/core/band.ts"
import type { Offered, PlayEvents, PlayHost, PlaySettings } from "../../../../dynawalla/games/horde/src/play.ts"
import type { Arcade, Json, ProblemResult, Settings } from "../../../kit/src/index.ts"
import { Music } from "../../../parts/music/index.ts"
import { markOffer } from "../../../parts/offer/index.ts"
import { SCORE } from "../../../parts/music/scores/deepswarm.ts"

/**
 * The game's original surface, as far as the arcade fills it. `next` and
 * `report` are how Dynawalla hands the game its arithmetic; in the arcade the
 * game is in its arcade mode and never asks for a question.
 */
export function hostFor(arcade: Arcade): Host {
  return {
    next() {
      throw new Error("deepswarm: the arcade never hands the game a question; the host shows its own problems")
    },
    report() {},
    // A sandboxed frame has no vibration to give.
    haptic() {},
    prefersReducedMotion: () => arcade.settings.reducedMotion,
  }
}

export function playSettings(settings: Settings): PlaySettings {
  return {
    sound: settings.sound,
    reducedMotion: settings.reducedMotion,
    scheme: settings.scheme,
    insets: settings.safeArea,
    stress: settings.stress,
    pilot: settings.pilot === true,
    hostClock: settings.hostClock,
  }
}

export function offered(result: ProblemResult): Offered {
  const outcome = { correct: "opened", incorrect: "shut", declined: "declined", unavailable: "unavailable" } as const
  return { outcome: outcome[result.outcome], secondsAdded: result.secondsAdded }
}

/** A score the kit accepts: a whole number, 0 to a billion. */
export function score(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.min(1_000_000_000, Math.floor(n))) : 0
}

/**
 * The child's progress, kept in the kit's one save. The store keeps the last
 * state it knows (loaded, stored, or found on the server), merges every store
 * into it, keeping the larger of every number, and hands the merged state back
 * to the game, so a game that played on with old numbers never writes them
 * over another device's. Stores are sent one at a time, newest last; a store
 * over a stale revision merges what the server holds and stores again.
 */
export class ProgressStore {
  private revision = 0
  private known: Progress = readProgress(null)
  private pending = false
  private writing = false
  private waiting: ((kept: Progress) => void)[] = []
  private readonly saves: Arcade["saves"]

  constructor(saves: Arcade["saves"]) {
    this.saves = saves
  }

  /**
   * What the host held, and only that: a dive stored before it answered is
   * already the game's own, and would be counted a second time. What is known
   * here has both.
   */
  async load(): Promise<Progress> {
    if (!this.saves.available) return readProgress(null)
    const loaded = await this.saves.load()
    if (loaded.ok && loaded.save !== null) {
      this.revision = Math.max(this.revision, loaded.save.revision)
      const held = readProgress(loaded.save.data)
      this.known = mergeProgress(this.known, held)
      return held
    }
    return readProgress(null)
  }

  /** Merge, store, and resolve with the merged state that was kept. */
  store(progress: Progress): Promise<Progress> {
    // The game's own newest state first: its chosen start weapon wins.
    this.known = mergeProgress(progress, this.known)
    if (!this.saves.available) return Promise.resolve(this.known)
    this.pending = true
    const kept = new Promise<Progress>((resolve) => this.waiting.push(resolve))
    if (!this.writing) void this.flush()
    return kept
  }

  private async flush(): Promise<void> {
    this.writing = true
    try {
      while (this.pending) {
        this.pending = false
        let result = await this.saves.store(this.known as unknown as Json, this.revision)
        for (let tries = 0; !result.ok && result.code === "stale" && tries < 3; tries++) {
          this.known = mergeProgress(this.known, readProgress(result.save.data))
          this.revision = result.save.revision
          result = await this.saves.store(this.known as unknown as Json, this.revision)
        }
        if (result.ok) this.revision = result.revision
        else console.error(`[deepswarm] the save was not kept (${result.code})`)
      }
    } finally {
      this.writing = false
      const waiting = this.waiting
      this.waiting = []
      for (const resolve of waiting) resolve(this.known)
    }
  }
}

type State = keyof typeof SCORE.states
type Cue = keyof typeof SCORE.cues
type Effect = keyof typeof SCORE.sounds

/** The Three-Fold Sea, in the names the game says. `adapter.test.ts` holds every one of them to the score. */
export function bandOf(arcade: Arcade): Band {
  const music = Music.of(arcade, SCORE)
  return {
    to: (state) => music.to(state as State),
    set: (levels) => music.set(levels),
    cue: (name) => music.cue(name as Cue),
    sound: (name, how) => music.sound(name as Effect, how),
    stop: () => music.stop(),
  }
}

export function playFor(arcade: Arcade): PlayHost {
  const progress = new ProgressStore(arcade.saves)
  let band: Band | null = null
  return {
    get settings() {
      return playSettings(arcade.settings)
    },
    get clock() {
      return { remaining: arcade.clock.remaining, grace: arcade.clock.grace }
    },
    get paused() {
      return arcade.paused
    },
    get over() {
      return arcade.over
    },
    get offersOpen() {
      return arcade.problems.available
    },
    offer: async (reason) => offered(await arcade.problems.ask(reason)),
    markOffer: (button, words) => void markOffer(button, words),
    beginRound: () => arcade.round.begin(),
    endRound: (n) => arcade.round.end(score(n)),
    audio: () => arcade.audio(),
    get band() {
      band ??= bandOf(arcade)
      return band
    },
    report(event) {
      if (event.name === "run-ended") {
        arcade.report("run-ended", {
          seconds: Math.min(7200, Math.max(0, Math.round(event.seconds))),
          level: Math.min(999, Math.max(1, event.level)),
          slain: Math.min(1_000_000, Math.max(0, event.slain)),
          ending: event.ending,
        })
      } else {
        arcade.report("seal", { kind: event.kind, step: event.step })
      }
    },
    progress: {
      load: () => progress.load(),
      store: (p) => progress.store(p),
    },
    on<K extends keyof PlayEvents>(event: K, listener: (data: PlayEvents[K]) => void): () => void {
      const emit = listener as (data: unknown) => void
      switch (event) {
        case "settings":
          return arcade.on("settings", (s) => emit(playSettings(s)))
        case "pause":
          return arcade.on("pause", () => emit(undefined))
        case "resume":
          return arcade.on("resume", () => emit(undefined))
        case "clock":
          return arcade.on("clock", (c) => emit({ remaining: c.remaining, grace: c.grace }))
        case "warning":
          return arcade.on("warning", (seconds) => emit(seconds))
        case "time-up":
          return arcade.on("time-up", () => emit(undefined))
        case "offers":
          return arcade.on("problems", (p) => emit(p.available))
      }
      return () => {}
    },
  }
}
