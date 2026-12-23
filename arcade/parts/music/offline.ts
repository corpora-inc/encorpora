// A score played without a clock, into memory: the same conductor, the same
// player and the same mix as in a game, on an OfflineAudioContext. The render
// (`bin/render.ts`) and the tests of the sound itself run on this.

import { Conductor, type Event } from "./conductor.ts"
import { Player, Workshop } from "./index.ts"
import { made } from "./voices.ts"
import { room } from "./mix.ts"
import type { ScoreSpec } from "./score.ts"

/** Something the game does at a moment, in seconds. */
export type Action =
  | { readonly at: number; readonly to: string }
  | { readonly at: number; readonly set: { readonly intensity?: number; readonly danger?: number; readonly progress?: number } }
  | { readonly at: number; readonly cue: string }
  | { readonly at: number; readonly sound: string; readonly degree?: number; readonly weight?: number; readonly pan?: number }

export type Rendered = {
  readonly rate: number
  readonly left: Float32Array
  readonly right: Float32Array
  readonly events: readonly Event[]
  /** What was asked for when, and when it lands. */
  readonly landings: readonly { readonly asked: number; readonly state: string; readonly at: number }[]
  /** For each sound the game made, how far it was from the harmony, in cents, and how late in ms. */
  readonly heard: readonly { readonly name: string; readonly off: number; readonly late: number }[]
  readonly makeMs: number
  readonly bytes: number
  readonly missed: number
  readonly stolen: number
  readonly most: number
}

const SLICE = 0.1

export async function render(score: ScoreSpec, { state, seconds, seed, actions = [], rate = 48_000, solo }: { state: string; seconds: number; seed: number; actions?: readonly Action[]; rate?: number; /** Only these layers. */ solo?: readonly string[] }): Promise<Rendered> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate)
  const shop = new Workshop(score.voices)
  const player = new Player(ctx, score, shop)
  const conductor = new Conductor(score, seed)
  player.mix.setRoom(made(room(score.space, rate) as never))
  conductor.set({ intensity: 0.4, danger: 0, progress: 0 })
  conductor.start(0.02, state)
  const left = [...actions].sort((a, b) => a.at - b.at)
  const events: Event[] = []
  const landings: { asked: number; state: string; at: number }[] = []
  const heard: { name: string; off: number; late: number }[] = []
  let makeMs = 0
  let most = 0
  const play = (list: readonly Event[]) => {
    const t = performance.now()
    for (const e of list) if ("voice" in e) shop.want(e.voice, e.freq)
    shop.work(Number.POSITIVE_INFINITY)
    makeMs += performance.now() - t
    const kept = solo ? list.filter((e) => !("voice" in e) || solo.includes(e.layer)) : list
    player.play(kept)
    events.push(...kept)
    most = Math.max(most, player.sounding)
  }
  const step = (now: number) => {
    while (left[0] && left[0].at <= now + 0.0015) {
      const a = left.shift() as Action
      // A change not yet made when another is asked for is never made.
      const turns = "to" in a || ("cue" in a && score.cues[a.cue]?.next !== undefined)
      if (turns && (landings.at(-1)?.at ?? 0) > now) landings.pop()
      if ("to" in a) {
        // Asking for the state it is in calls off a change: nothing lands.
        const there = conductor.going === a.to || conductor.where(now).state === a.to
        const at = conductor.to(a.to)
        if (!there) landings.push({ asked: now, state: a.to, at })
      }
      else if ("set" in a) conductor.set(a.set)
      else if ("cue" in a) play(conductor.cue(a.cue, now + 0.003))
      else {
        const list = conductor.sound(a.sound, now + 0.002, a)
        play(list)
        const first = list.find((e) => "voice" in e && e.freq !== null)
        if (first && "voice" in first && first.freq !== null) {
          // The harmony where it lands, which a lean of some milliseconds may have carried over a change.
          const f = conductor.at(first.time)
          const cents = 1200 * Math.log2(first.freq / f.tonic)
          const off = Math.min(...f.scale.cents.map((_, n) => n).concat(-1).map((n) => (n < 0 ? Math.min(...f.tones.map((x) => away(cents, x.cents, f.scale.period))) : away(cents, f.scale.cents[n] as number, f.scale.period))))
          heard.push({ name: a.sound, off, late: (first.time - now) * 1000 })
        }
      }
    }
    play(conductor.advance(now + 0.24))
  }
  step(0)
  // The clock stops at each slice, and at each action's own moment.
  const stops = new Set<number>()
  for (let t = SLICE; t < seconds; t += SLICE) stops.add(Math.round((t * rate) / 128) * 128)
  for (const a of left) stops.add(Math.round((a.at * rate) / 128) * 128)
  for (const frame of [...stops].filter((f) => f > 0 && f < seconds * rate - 128)) {
    void ctx.suspend(frame / rate).then(() => {
      step(ctx.currentTime)
      return ctx.resume()
    })
  }
  const buffer = await ctx.startRendering()
  return { rate, left: buffer.getChannelData(0), right: buffer.getChannelData(1), events, landings, heard, makeMs, bytes: shop.size, missed: player.missed, stolen: player.stolen, most }
}

const away = (a: number, b: number, period: number): number => {
  const d = (((a - b) % period) + period) % period
  return Math.min(d, period - d)
}
