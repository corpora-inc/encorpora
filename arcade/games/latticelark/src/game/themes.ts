// The gardens: each a day and an evening. A few colours are chosen; the rest
// of the board's colours are mixed from them, so every garden keeps the same
// contrast (themes.test.ts measures it).

export type Scheme = "light" | "dark"
type Base = {
  readonly sky: readonly [string, string, string]
  readonly sun: string
  readonly hills: readonly [string, string, string]
  readonly wood: readonly [string, string, string]
  readonly pane: string
  readonly ink: string
  /** The numbers the child puts in. */
  readonly mine: string
  /** Buttons and what is chosen. */
  readonly accent: string
  readonly onAccent: string
  readonly vine: string
  readonly ui: string
  readonly uiInk: string
}
export type Theme = Base & {
  readonly id: string
  readonly dark: boolean
  readonly paneAlt: string
  readonly line: string
  readonly peer: string
  readonly same: string
  readonly chosen: string
  readonly special: string
  readonly note: string
  readonly clash: string
  readonly clashInk: string
  readonly tints: readonly [string, string, string, string]
}

const parse = (c: string): [number, number, number] => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16)) as [number, number, number]
export function mix(a: string, b: string, t: number): string {
  const x = parse(a)
  const y = parse(b)
  return `#${x.map((v, i) => Math.round(v + ((y[i] as number) - v) * t).toString(16).padStart(2, "0")).join("")}`
}
export const fade = (c: string, a: number): string => `rgba(${parse(c).join(",")},${a})`
const lum = (c: string) => {
  const [r, g, b] = parse(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]
  return (x + 0.05) / (y + 0.05)
}

/** The edge to give something of these colours standing before `on`, or null where all of them stand out by themselves: a white lamb on a white bed is lost without one. */
export const edgeOn = (on: string, ...colors: string[]): string | null => (colors.every((c) => contrast(c, on) >= 2.4) ? null : mix(on, lum(on) > 0.3 ? "#16302a" : "#ffffff", 0.62))

const GARDENS: Readonly<Record<string, Readonly<Record<Scheme, Base>>>> = {
  morning: {
    light: { sky: ["#7fc9ec", "#c5e9f2", "#fdeecb"], sun: "#fff6d0", hills: ["#a9d8c4", "#7fc19a", "#55a274"], wood: ["#ffffff", "#e6efe9", "#a9c4b8"], pane: "#fbfffb", ink: "#1d3b3a", mine: "#08627f", accent: "#ff8a5c", onAccent: "#44150a", vine: "#3f9560", ui: "#f4fbf6", uiInk: "#1d3b3a" },
    dark: { sky: ["#0c1f3d", "#1c3f63", "#3d6a7a"], sun: "#f3f0d2", hills: ["#1d4a5c", "#173c48", "#0f2c34"], wood: ["#7fa3a8", "#4f757d", "#2b4a53"], pane: "#142f3b", ink: "#eef6ee", mine: "#8fe0f5", accent: "#ffa06e", onAccent: "#3c1408", vine: "#5cc286", ui: "#17333f", uiInk: "#eef6ee" },
  },
  orchard: {
    light: { sky: ["#f7c98b", "#fbe0ae", "#fff4d6"], sun: "#fffbe2", hills: ["#dcc98a", "#a9bf6b", "#7ba251"], wood: ["#d99f68", "#b9773f", "#824b22"], pane: "#fffbef", ink: "#3b2614", mine: "#a03a10", accent: "#d9472f", onAccent: "#ffffff", vine: "#5d9440", ui: "#fff6e4", uiInk: "#3b2614" },
    dark: { sky: ["#2a1830", "#5a2f45", "#a4583f"], sun: "#ffd9a0", hills: ["#4b3040", "#372637", "#241a2a"], wood: ["#b98253", "#855632", "#4f301b"], pane: "#2d2130", ink: "#fdf1e2", mine: "#ffbe85", accent: "#ff8a5e", onAccent: "#3a1206", vine: "#93bd5e", ui: "#35253a", uiInk: "#fdf1e2" },
  },
  glasshouse: {
    light: { sky: ["#8fdccb", "#c9f2e2", "#f3fde6"], sun: "#ffffff", hills: ["#8fd1b2", "#4fae8a", "#26806a"], wood: ["#3f8f86", "#226b66", "#0f4442"], pane: "#f4fffa", ink: "#0f3533", mine: "#7a3aa8", accent: "#ffc23d", onAccent: "#3d2a00", vine: "#2f9e6a", ui: "#eefbf5", uiInk: "#0f3533" },
    dark: { sky: ["#04211f", "#0b3f3b", "#1f6a58"], sun: "#d5ffe9", hills: ["#0e4a44", "#0a3935", "#062826"], wood: ["#58b3a6", "#2f8078", "#154f4b"], pane: "#0b2c2c", ink: "#e9fbf2", mine: "#dcb0ff", accent: "#ffcf5c", onAccent: "#3a2800", vine: "#55cf92", ui: "#0e3534", uiInk: "#e9fbf2" },
  },
  frost: {
    light: { sky: ["#a9c4ee", "#d3e2f8", "#f7f3fb"], sun: "#ffffff", hills: ["#c9d9ef", "#a5bfe0", "#7e9fca"], wood: ["#e9f1fb", "#b9cce6", "#7f9ac2"], pane: "#fafcff", ink: "#22304f", mine: "#2b58c9", accent: "#3f6de6", onAccent: "#ffffff", vine: "#4c93a0", ui: "#f3f7ff", uiInk: "#22304f" },
    dark: { sky: ["#0b1230", "#1d2c5e", "#4a5c9a"], sun: "#eef2ff", hills: ["#2a3a6e", "#1f2c58", "#151f42"], wood: ["#a9bde6", "#6a83b8", "#3a4d7f"], pane: "#18234a", ink: "#f0f4ff", mine: "#9fc4ff", accent: "#8fb0ff", onAccent: "#0c1838", vine: "#7fd0d6", ui: "#1c2954", uiInk: "#f0f4ff" },
  },
  lantern: {
    light: { sky: ["#8a7bd0", "#d6a4d2", "#ffd9b8"], sun: "#ffe9b5", hills: ["#a98cc4", "#7d6aa8", "#584b86"], wood: ["#8a5f9e", "#643f7c", "#3f2455"], pane: "#fff8fb", ink: "#33203f", mine: "#a8246a", accent: "#ffb52e", onAccent: "#3d2500", vine: "#58935f", ui: "#fdf3fa", uiInk: "#33203f" },
    dark: { sky: ["#150c30", "#3a1d5a", "#7d3a6b"], sun: "#ffd98c", hills: ["#38215a", "#2a1847", "#1b1033"], wood: ["#a87bc4", "#6f4a92", "#432862"], pane: "#251844", ink: "#fbf1ff", mine: "#ffb3dc", accent: "#ffc352", onAccent: "#3a2400", vine: "#7fc487", ui: "#2d1d52", uiInk: "#fbf1ff" },
  },
  rose: {
    light: { sky: ["#f7a7b5", "#fdd0cf", "#fff0e0"], sun: "#fff8e8", hills: ["#e6b0b8", "#b99aa6", "#7f8f7c"], wood: ["#fff3f0", "#f0ccc9", "#c98e93"], pane: "#fffafa", ink: "#46202e", mine: "#b01f55", accent: "#e23f74", onAccent: "#ffffff", vine: "#5f9164", ui: "#fff3f3", uiInk: "#46202e" },
    dark: { sky: ["#260a1e", "#5b1c3f", "#b04a5c"], sun: "#ffdccb", hills: ["#52203f", "#3b1731", "#280f23"], wood: ["#e0a0ac", "#a45c70", "#643041"], pane: "#341528", ink: "#fff0f2", mine: "#ffaac4", accent: "#ff7fa3", onAccent: "#3a0818", vine: "#8cc08a", ui: "#3d1930", uiInk: "#fff0f2" },
  },
}

const TINTS = ["#ff9d7a", "#6fc3ff", "#8fd16a", "#c79bff"] as const

export function theme(id: string, scheme: Scheme): Theme {
  const base = (GARDENS[id] ?? GARDENS["morning"])?.[scheme] as Base
  const dark = scheme === "dark"
  const k = dark ? 0.8 : 1
  // Of different depths, so that they differ in grey as well.
  const tints = TINTS.map((c, i) => mix(base.pane, c, ([0.14, 0.3, 0.2, 0.26][i] as number) * (dark ? 0.8 : 1))) as [string, string, string, string]
  return {
    ...base,
    id,
    dark,
    paneAlt: mix(base.pane, base.vine, dark ? 0.13 : 0.11),
    line: mix(base.pane, base.wood[dark ? 1 : 2], dark ? 0.55 : 0.62),
    peer: mix(base.pane, base.mine, 0.13 * k),
    same: mix(base.pane, base.mine, 0.2 * k),
    chosen: mix(base.pane, base.accent, dark ? 0.24 : 0.23),
    special: mix(base.pane, base.accent, dark ? 0.15 : 0.17),
    note: mix(base.ink, base.pane, 0.2),
    clash: mix(base.pane, dark ? "#ff5a4d" : "#ff8f7a", dark ? 0.3 : 0.34),
    clashInk: dark ? "#ffc9c0" : "#9c1c12",
    tints,
  }
}
export const GARDEN_IDS = Object.keys(GARDENS)
