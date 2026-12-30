// Which games sound too alike. Pure.

import { type Distance, distance, type Fingerprint } from "./sound.ts"

/** Two games nearer than this are one soundscape to a child. How it was chosen: the README. */
export const TOO_ALIKE = 0.3

export type Named = { readonly name: string; readonly fingerprint: Fingerprint }
export type Pair = { readonly a: string; readonly b: string; readonly distance: Distance }

export function compareSounds(games: readonly Named[], threshold = TOO_ALIKE): { readonly pairs: readonly Pair[]; readonly alike: readonly Pair[] } {
  const pairs: Pair[] = []
  games.forEach((a, i) => {
    for (const b of games.slice(i + 1)) pairs.push({ a: a.name, b: b.name, distance: distance(a.fingerprint, b.fingerprint) })
  })
  pairs.sort((x, y) => x.distance.total - y.distance.total)
  return { pairs, alike: pairs.filter((pair) => pair.distance.total < threshold) }
}

export function formatComparison(games: readonly Named[], compared: ReturnType<typeof compareSounds>): string {
  const width = Math.max(...games.map((game) => game.name.length))
  const between = (a: string, b: string) => compared.pairs.find((pair) => (pair.a === a && pair.b === b) || (pair.a === b && pair.b === a))?.distance.total
  const cell = (text: string) => text.padStart(6)
  const parts = ({ distance: d }: Pair) => `bands ${d.bands}, movement ${d.movement}, tone ${d.tone}, rhythm ${d.rhythm}, pitches ${d.pitches}`
  return [
    `${" ".repeat(width)} ${games.map((_, i) => cell(`${i + 1}`)).join("")}`,
    ...games.map((row, i) => `${row.name.padEnd(width)} ${games.map((column) => cell(row === column ? "·" : (between(row.name, column.name) ?? 0).toFixed(2))).join("")}  ${i + 1}`),
    "",
    "nearest:",
    ...compared.pairs.slice(0, 5).map((pair) => `  ${pair.distance.total.toFixed(3)}  ${pair.a} and ${pair.b}  (${parts(pair)})`),
    "",
    compared.alike.length === 0 ? `no two are nearer than ${TOO_ALIKE}.` : `too alike (nearer than ${TOO_ALIKE}): ${compared.alike.map((pair) => `${pair.a} and ${pair.b}`).join("; ")}`,
  ].join("\n")
}
