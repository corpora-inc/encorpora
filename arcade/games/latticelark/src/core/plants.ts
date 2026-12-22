// The garden: one plant for each kind of puzzle, and the day-lily for today's
// puzzles. The first win brings it up as a sprout, more make it bloom, and
// twelve make it grand, and thirty turn it golden. So the garden shows what a child has played, and there
// is always a bed with room in it.

import { KINDS, type Kind, kindKey } from "./bank.ts"
import type { Size } from "./shape.ts"

export type Head = "daisy" | "tulip" | "bell" | "sun" | "rose" | "spire" | "star" | "puff" | "berry" | "cup" | "fan" | "lily"
export type Plant = {
  readonly key: string
  readonly name: string
  readonly head: Head
  readonly petal: string
  readonly heart: string
  readonly leaf: string
  readonly size: Size | 0
  readonly kind: Kind | null
}

/** Wins for each stage: a sprout, in bloom, grand, golden. */
export const STAGES = [1, 4, 12, 30] as const
export type Stage = 0 | 1 | 2 | 3 | 4
export const stageOf = (wins: number): Stage => (wins >= STAGES[3] ? 4 : wins >= STAGES[2] ? 3 : wins >= STAGES[1] ? 2 : wins >= STAGES[0] ? 1 : 0)
export const nextStageAt = (wins: number): number | null => STAGES.find((s) => s > wins) ?? null

const LOOKS: Readonly<Record<string, readonly [string, Head, string, string, string]>> = {
  "4-plain-1": ["Button daisy", "daisy", "#ffffff", "#ffc53d", "#5fae5a"],
  "4-cross-1": ["Kite star", "star", "#ffd15c", "#ff8f3f", "#5aa65a"],
  "4-cross-2": ["Four-way bell", "bell", "#8fa8ff", "#fff0a8", "#4c9870"],
  "4-patch-1": ["Quilt puff", "puff", "#ffb3e0", "#ff6fb5", "#66ad62"],
  "4-patch-2": ["Snippet berry", "berry", "#ff5a5f", "#ffd9c9", "#3f8f55"],
  "6-plain-1": ["Milk cup", "cup", "#fff3c9", "#ffb52e", "#62a95c"],
  "6-plain-2": ["Sky daisy", "daisy", "#8fd0ff", "#ffe27a", "#4c9d6a"],
  "6-plain-3": ["Plum bell", "bell", "#b884f0", "#ffe9b0", "#4a9068"],
  "6-cross-2": ["Ribbon fan", "fan", "#ff9f6e", "#fff0d8", "#5a9f55"],
  "6-cross-3": ["Compass star", "star", "#6fdcd0", "#fff3a6", "#3f9070"],
  "6-cross-4": ["Arrow spire", "spire", "#f277b2", "#ffe0ef", "#4b9360"],
  "6-patch-1": ["Mitten tulip", "tulip", "#ffc24a", "#fff1c4", "#5ba65a"],
  "6-patch-2": ["Patch rose", "rose", "#ff8fa3", "#ffd9df", "#478f5c"],
  "6-patch-3": ["Scrap puff", "puff", "#9fe08a", "#4faa58", "#58a052"],
  "6-patch-4": ["Harlequin lily", "lily", "#c79bff", "#ffd45e", "#3f8a68"],
  "9-plain-1": ["Morning cup", "cup", "#ff9ec4", "#fff2b0", "#5aa85f"],
  "9-plain-2": ["Meadow spire", "spire", "#7f9bff", "#dfe6ff", "#4f9a60"],
  "9-plain-3": ["Larkspur bell", "bell", "#5c7cf0", "#f6f3ff", "#43905f"],
  "9-plain-4": ["Lattice rose", "rose", "#f2526b", "#ffc2cb", "#3c8553"],
  "9-plain-5": ["Briar crown", "rose", "#8f3fbf", "#f1c4ff", "#2f7550"],
  "9-cross-2": ["Weathervane", "fan", "#5ec6f2", "#fff7cf", "#4a9862"],
  "9-cross-3": ["Crossvine", "star", "#ff7a45", "#ffe08a", "#3f8c55"],
  "9-cross-4": ["Saltire lily", "lily", "#fff0f3", "#ff5d7e", "#398458"],
  "9-patch-2": ["Crazy daisy", "daisy", "#ffb347", "#a1502a", "#589e4f"],
  "9-patch-3": ["Tatter berry", "berry", "#7b5be6", "#e6dcff", "#3b875a"],
  "9-patch-4": ["Motley sun", "sun", "#ff6a3d", "#5b2a1f", "#4a8f42"],
  "9-panes-2": ["Sill cup", "cup", "#a7ecff", "#ffd76a", "#4c9f68"],
  "9-panes-3": ["Glass puff", "puff", "#d6f5ff", "#69bfe8", "#459468"],
  "9-panes-4": ["Moonpane", "lily", "#e8e2ff", "#8d7cff", "#347f62"],
}

export const DAY_PLANT = "day"

export const PLANTS: readonly Plant[] = [
  ...KINDS.map((kind): Plant => {
    const key = kindKey(kind)
    const look = LOOKS[key]
    if (!look) throw new Error(`no plant for ${key}`)
    const [name, head, petal, heart, leaf] = look
    return { key, name, head, petal, heart, leaf, size: kind.size, kind }
  }),
  { key: DAY_PLANT, name: "Day-lily", head: "lily", petal: "#ffa23e", heart: "#fff2a0", leaf: "#4f9c58", size: 0, kind: null },
]
export const findPlant = (key: string): Plant | null => PLANTS.find((p) => p.key === key) ?? null
