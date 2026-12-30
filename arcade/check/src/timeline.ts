// The messages between a game and its host, read back as a timeline: when a
// round was open, when play was paused, when sound was on. Pure.

import type { Span } from "./sound.ts"

export type Message = { readonly at: number; readonly from: "game" | "host" | "note"; readonly data: unknown }

export type Round = { readonly begunAt: number; readonly endedAt: number | null; readonly score: number | null }

export type Timeline = {
  readonly rounds: readonly Round[]
  /** A round open, nothing paused, time not up. */
  readonly play: readonly Span[]
  /** The same, with sound on. */
  readonly audible: readonly Span[]
}

type Wire = { method?: unknown; params?: { score?: unknown }; event?: unknown; data?: { sound?: unknown }; settings?: { sound?: unknown }; paused?: unknown; over?: unknown }

export function timelineOf(messages: readonly Message[], end: number): Timeline {
  const rounds: { begunAt: number; endedAt: number | null; score: number | null }[] = []
  const play: Span[] = []
  const audible: Span[] = []
  let open = false
  let paused = false
  let over = false
  let sound = true
  let playFrom: number | null = null
  let soundFrom: number | null = null

  const settle = (at: number) => {
    const playing = open && !paused && !over
    if (playing && playFrom === null) playFrom = at
    if (!playing && playFrom !== null) {
      if (at > playFrom) play.push({ from: playFrom, to: at })
      playFrom = null
    }
    const heard = playing && sound
    if (heard && soundFrom === null) soundFrom = at
    if (!heard && soundFrom !== null) {
      if (at > soundFrom) audible.push({ from: soundFrom, to: at })
      soundFrom = null
    }
  }

  for (const { at, from, data } of messages) {
    if (typeof data !== "object" || data === null) continue
    const wire = data as Wire
    if (from === "game") {
      if (wire.method === "round.begin" && !over) {
        open = true
        rounds.push({ begunAt: at, endedAt: null, score: null })
      } else if (wire.method === "round.end") {
        const last = rounds.at(-1)
        if (open && last) {
          last.endedAt = at
          last.score = typeof wire.params?.score === "number" ? wire.params.score : null
        }
        open = false
      }
    } else if (from === "host") {
      if (wire.event === "connect") {
        // The game started afresh: a round left open is gone.
        open = false
        paused = wire.paused === true
        over = wire.over === true
        sound = wire.settings?.sound !== false
      } else if (wire.event === "pause") paused = true
      else if (wire.event === "resume") paused = false
      else if (wire.event === "time-up") over = true
      else if (wire.event === "settings") sound = wire.data?.sound !== false
    }
    settle(at)
  }
  open = false
  settle(end)
  return { rounds, play, audible }
}

/** Whether one of `spans` holds all of `from` to `to`. */
export const within = (spans: readonly Span[], from: number, to: number) => spans.some((span) => span.from <= from && span.to >= to)

export type Look = { readonly at: number; readonly changed: boolean }

/** The longest stretch of play in which the pictures taken were all the same, in milliseconds. */
export function longestStill(looks: readonly Look[], play: readonly Span[]): number {
  let longest = 0
  let from: number | null = null
  for (let i = 1; i < looks.length; i++) {
    const before = looks[i - 1] as Look
    const look = looks[i] as Look
    if (look.changed || !within(play, before.at, look.at)) from = null
    else {
      from ??= before.at
      longest = Math.max(longest, look.at - from)
    }
  }
  return longest
}
