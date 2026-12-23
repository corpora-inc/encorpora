// What the game says more than once, in many forms. Each is true whenever it
// is shown: the first list after a seed has come up, the second when none has.

import type { Dance } from "../core/dance.ts"

export const GREW: readonly string[] = [
  "It grew!", "Up it came!", "Look what grew!", "Hello up there!", "Out of the earth!", "Something new!", "A new one is up!",
  "It pushed right up!", "There it is!", "Pop! It is up!", "The seeds woke up!", "Good morning, seed!", "Room for one more!",
]
export const SLEEP: readonly string[] = [
  "The seeds sleep on", "Still under the earth", "Not up yet", "The seeds are dozing", "Shh, seeds asleep", "The earth is quiet", "They stay in bed",
  "Later, say the seeds", "The seeds turn over", "The seeds dream on", "Sleepy seeds", "Snug in the earth", "Still in their coats",
]
export const DRUM_NAMES: readonly string[] = ["a gourd drum", "a mushroom drum", "a rattle pod"]
export const DANCE_NAMES: Readonly<Record<Dance, string>> = {
  sway: "The sway", hop: "The hop", spin: "The spin", stomp: "The stomp", tumble: "The tumble", bow: "The bow", shimmy: "The shimmy",
  arch: "The rainbow", echo: "The echo", leap: "The leapfrog", swing: "The great swing", wade: "The wade", drift: "The drift", hum: "The hum",
}
/** As they are said: which flowers of a column, from the lowest. */
export const ROW_NAMES: readonly string[] = ["first", "second", "third", "fourth", "fifth"]
