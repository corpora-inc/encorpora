// What the check makes of a game played by the probe: one judgment a rule,
// from the run's summary. Pure, so each limit is tested without a browser.

import { OFFER_FAULT } from "../../devhost/src/offers.ts"
import type { GameManifest } from "../../kit/src/manifest.ts"
import type { Finding } from "./files.ts"
import { type Played, type Small, type Summary, TARGET_PX } from "./play.ts"

export const PLAY_LIMITS = {
  /** How long the monkey plays, and at the smaller phone. */
  monkeySeconds: 60,
  smallSeconds: 15,
  /** How long, after it, a tap has to begin a round. */
  afterSeconds: 30,
  /** Integrated loudness: quieter is lost on a tablet's speaker, louder is tiring. */
  lufs: { least: -40, most: -12 },
  /** A game with a score is as loud as the next: a child goes from one to another with one hand on the volume. */
  lufsWithMusic: { least: -23, most: -17 },
  /** The most of play that may be silent. */
  silentShare: 0.9,
  /** The same for a game that says it has a score (`"music": true`). */
  silentWithMusic: 0.2,
  /** Growth from 20 s in to the end of the run. */
  soakFromSeconds: 20,
  heapGrowthMb: 8,
  nodeGrowth: 1_500,
  audioNodeGrowth: 300,
  intervalGrowth: 10,
  /** How long the title may go with nothing moving. */
  idleMs: 3_000,
  /** How long a key is held, and how long a slow host takes to answer a load. */
  heldMs: 5_000,
  slowLoadMs: 1_500,
  /** How long a pilot is watched: by the length of its rounds, between these. */
  pilotLeast: 90,
  pilotMost: 360,
  /** The least of that time spent with a round open. */
  pilotShare: 0.4,
} as const

const seconds = (at: number) => `${at.toFixed(0)} s`

/** Errors, blank frames and scrolls: what no kind of play may bring about. */
export function broken(summary: Summary): string[] {
  return [
    ...summary.errors,
    ...(summary.blank.length > 0 ? [`the frame was one flat colour at ${summary.blank.slice(0, 5).map(seconds).join(", ")}`] : []),
    ...[...new Set(summary.scrolled.map((scroll) => scroll.what))].slice(0, 5),
  ]
}

export function judgeMonkey(summary: Summary, after: string | null): Finding {
  return {
    ok: true,
    detail: `${summary.acts} acts in ${seconds(summary.seconds)}, ${summary.rounds.begun} rounds begun, ${summary.rounds.ended} ended`,
    problems: [...broken(summary), ...(summary.rounds.begun === 0 ? ["no round was begun in all of it"] : []), ...(after ? [after] : [])],
  }
}

export function judgeSound({ sound }: Pick<Played, "sound">, manifest: Pick<GameManifest, "music">): Finding {
  if (!sound) return { ok: false, detail: "", problems: ["the run was not recorded"] }
  const { lufs } = sound
  const { least, most } = manifest.music === true ? PLAY_LIMITS.lufsWithMusic : PLAY_LIMITS.lufs
  const why = manifest.music === true ? " with a score, so that no game is louder than the next" : ""
  const silence = manifest.music === true ? PLAY_LIMITS.silentWithMusic : PLAY_LIMITS.silentShare
  return {
    ok: true,
    detail:
      `${lufs === null ? "nothing heard" : `${lufs} LUFS`}, peak ${sound.peakDb} dB, silent ${(sound.silentShare * 100).toFixed(0)}% of ${seconds(sound.playSeconds)} of play` +
      (sound.lostSeconds > 0 ? `; ${sound.lostSeconds} s missed by the recorder` : ""),
    problems:
      sound.playSeconds < 5
        ? [`only ${sound.playSeconds} s of play with sound on: not enough to judge`]
        : [
            ...(lufs === null || sound.silentShare > silence
              ? [`silent for ${(sound.silentShare * 100).toFixed(0)}% of play; at most ${silence * 100}%${manifest.music === true ? " with a score" : ""}`]
              : []),
            ...(sound.clippedSamples > 0 ? [`${sound.clippedSamples} samples clipped: more is sent to the speaker than it can play`] : []),
            ...(lufs !== null && lufs < least ? [`${lufs} LUFS is too quiet; at least ${least}${why}`] : []),
            ...(lufs !== null && lufs > most ? [`${lufs} LUFS is too loud; at most ${most}${why}`] : []),
          ],
  }
}

/** Every control under 44 px at the sizes named, less those the game excuses. */
export function judgeTargets(small: readonly Small[], sizes: readonly string[], manifest: Pick<GameManifest, "smallTargets">, named: boolean): Finding {
  const excuses = manifest.smallTargets ?? []
  const used = new Set<string>()
  const failing: Small[] = []
  for (const control of small) {
    if (!sizes.includes(control.viewport)) continue
    const excuse = excuses.find((entry) => control.label.toLowerCase().startsWith(entry.label.toLowerCase()))
    if (excuse) used.add(excuse.label)
    else failing.push(control)
  }
  const unused = excuses.filter((entry) => !used.has(entry.label)).map((entry) => entry.label)
  return {
    ok: true,
    detail: [
      sizes.join(", "),
      ...(named ? [] : ["the game draws its controls on a canvas, where the page cannot measure them"]),
      ...(used.size > 0 ? [`excused: ${[...used].join(", ")}`] : []),
      ...(unused.length > 0 ? [`excused but not seen small: ${unused.join(", ")}`] : []),
    ].join("; "),
    problems: failing.map((control) => `${control.viewport}: "${control.label}" answers a finger over ${control.width}×${control.height} px; at least ${TARGET_PX} each way (seen at ${seconds(control.at)})`),
  }
}

/**
 * Every problem asked for in these runs came of a press on a button that said
 * so first. The development host saw the presses (`devhost/src/offers.ts`).
 * What was never asked for was not judged, and is named.
 */
export function judgeOffers(runs: readonly Pick<Summary, "asked" | "errors">[], declared: readonly string[]): Finding & { partial?: string } {
  const problems = [...new Set(runs.flatMap((run) => run.errors.filter((error) => error.includes(OFFER_FAULT))))]
  if (declared.length === 0) return { ok: true, detail: "the game declares no problem", problems }
  const asked = runs.flatMap((run) => run.asked)
  const never = declared.filter((reason) => !asked.includes(reason))
  return {
    ok: true,
    detail: declared.map((reason) => `${reason} asked for ${asked.filter((one) => one === reason).length} times`).join(", "),
    problems,
    ...(never.length > 0 ? { partial: `offers: ${never.join(" and ")} never asked for in these runs, so not judged here: see that the game's layout walk presses it` } : {}),
  }
}

export function judgeSoak(summary: Summary): Finding {
  const first = summary.memory.at(0)
  const last = summary.memory.at(-1)
  if (!first || !last || first === last) return { ok: false, detail: "", problems: ["the memory was not read twice"] }
  const grown = (what: string, from: number, to: number, most: number, unit = "") =>
    to - from > most ? [`${what} grew by ${Number((to - from).toFixed(1))}${unit} in ${seconds(last.at - first.at)}, from ${from}${unit} to ${to}${unit}; at most ${most}${unit}`] : []
  return {
    ok: true,
    detail: `heap ${first.heapMb} MB at ${seconds(first.at)}, ${last.heapMb} MB at ${seconds(last.at)}; page nodes ${first.nodes} to ${last.nodes}, audio nodes ${first.audioNodes} to ${last.audioNodes}, intervals ${first.intervals} to ${last.intervals}`,
    problems: [
      ...grown("the heap", first.heapMb, last.heapMb, PLAY_LIMITS.heapGrowthMb, " MB"),
      ...grown("the page's nodes", first.nodes, last.nodes, PLAY_LIMITS.nodeGrowth),
      ...grown("the audio nodes", first.audioNodes, last.audioNodes, PLAY_LIMITS.audioNodeGrowth),
      ...grown("the intervals running", first.intervals, last.intervals, PLAY_LIMITS.intervalGrowth),
    ],
  }
}

/** How long a pilot is watched: two and a half of the game's own rounds, within reason. */
export const pilotSeconds = (roundSeconds: number) => Math.min(PLAY_LIMITS.pilotMost, Math.max(PLAY_LIMITS.pilotLeast, Math.ceil(roundSeconds * 2.5)))

/** Rounds that must end in that time: two where two fit, one where one does, none where a round outlasts it. */
export const pilotRounds = (roundSeconds: number, watched: number) => (watched >= roundSeconds * 2.5 ? 2 : watched >= roundSeconds * 1.2 ? 1 : 0)

export function judgePilot(summary: Summary, roundSeconds: number, watched: number): Finding {
  const { rounds } = summary
  const scored = rounds.scores.filter((score) => score !== null)
  const least = pilotRounds(roundSeconds, watched)
  const share = rounds.playSeconds / Math.max(1, summary.seconds)
  return {
    ok: true,
    detail: `${rounds.begun} rounds begun, ${rounds.ended} ended in ${seconds(summary.seconds)}, ${(share * 100).toFixed(0)}% of it in play (a round is ${roundSeconds} s); scores ${rounds.scores.map((score) => score ?? "none").join(", ") || "none"}`,
    problems: [
      ...broken(summary),
      ...(rounds.ended < least
        ? [`the pilot ended ${rounds.ended} rounds in ${seconds(summary.seconds)}; at least ${least}`]
        : scored.length < least
          ? [`only ${scored.length} of the pilot's ${rounds.ended} rounds ended with a score`]
          : least > 0 && !scored.some((score) => score > 0)
            ? ["every round the pilot played ended with 0: it does not play as a child would"]
            : []),
      ...(share < PLAY_LIMITS.pilotShare ? [`the pilot was in play for ${(share * 100).toFixed(0)}% of the time; at least ${PLAY_LIMITS.pilotShare * 100}%`] : []),
    ],
  }
}
