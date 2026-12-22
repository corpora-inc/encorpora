// The nine ponds, each by day and by night (the host's light and dark). Pads
// stay darker than the child's frogs and lighter than the rival's in all of
// them, so the two sides never need colour to be told apart.

export type Air = "motes" | "petals" | "rain" | "leaves" | "bubbles" | "snow" | "fireflies" | "aurora"

export type Theme = {
  readonly water: readonly [string, string, string]
  readonly shine: string
  /** Light, body, edge, vein. */
  readonly pad: readonly [string, string, string, string]
  readonly bank: readonly [string, string]
  readonly grass: readonly [string, string]
  readonly bloom: readonly [string, string]
  readonly air: Air
  readonly rock: readonly [string, string]
}

const DAY: Record<string, Theme> = {
  morning: { water: ["#8fdcd6", "#4db4bd", "#2b8a9d"], shine: "#ffffff", pad: ["#5fb878", "#359063", "#1f6b50", "#8fd394"], bank: ["#a5d06a", "#6fa548"], grass: ["#5c9c3e", "#87bf4c"], bloom: ["#fff4fb", "#ff9ec4"], air: "motes", rock: ["#b7c0c4", "#7c8b93"] },
  lotus: { water: ["#ffd9c9", "#e79fb0", "#a8688f"], shine: "#fff6ea", pad: ["#58ad8c", "#2f8372", "#1e6260", "#8accab"], bank: ["#d9b98c", "#a9825f"], grass: ["#6e9a5a", "#9cbd6b"], bloom: ["#fff2f7", "#ff6fa3"], air: "petals", rock: ["#d8c2bf", "#9d8088"] },
  rain: { water: ["#a9c6d2", "#6f97ab", "#466f88"], shine: "#eaf7ff", pad: ["#58a386", "#317a68", "#1e5a54", "#87c1a5"], bank: ["#7fae77", "#4f7f58"], grass: ["#437a4d", "#6ba061"], bloom: ["#eef0ff", "#8c9cf0"], air: "rain", rock: ["#a8b4bd", "#6b7a86"] },
  maple: { water: ["#f3d9a4", "#c9a068", "#86683f"], shine: "#fff3d4", pad: ["#7c9f4f", "#577a38", "#3d5a2c", "#a7c273"], bank: ["#dd9a4e", "#a7632f"], grass: ["#b5632b", "#dd9139"], bloom: ["#fff0d0", "#f07a3a"], air: "leaves", rock: ["#cdb79a", "#8f7659"] },
  spring: { water: ["#b7f3ea", "#5cc9d6", "#2f86b8"], shine: "#ffffff", pad: ["#46b08d", "#24846f", "#13615a", "#7bd4b3"], bank: ["#cfd8c0", "#93a58c"], grass: ["#4fa36c", "#83c98a"], bloom: ["#ffffff", "#7fd0ff"], air: "bubbles", rock: ["#dfe8e8", "#94a9b0"] },
  snow: { water: ["#dff1fb", "#9cc8e2", "#6596bf"], shine: "#ffffff", pad: ["#6aa8a0", "#417f7f", "#2a5e65", "#a4d2cb"], bank: ["#ffffff", "#c9ddeb"], grass: ["#7fa7b8", "#b7d3df"], bloom: ["#ffffff", "#9db8ff"], air: "snow", rock: ["#eef4f8", "#a5b9c8"] },
  dusk: { water: ["#ffc98a", "#ee8a6d", "#8a4f86"], shine: "#fff0cf", pad: ["#6f9f63", "#477a55", "#2d5548", "#a3c283"], bank: ["#c79a86", "#85607a"], grass: ["#6b5a78", "#a07f86"], bloom: ["#fff4d8", "#ffb03a"], air: "motes", rock: ["#d3b3ac", "#8b6b80"] },
  bamboo: { water: ["#d9efc0", "#93c9a0", "#4d8f83"], shine: "#fbfff0", pad: ["#4f9f78", "#2c7560", "#1b534b", "#88c49c"], bank: ["#c9cf8a", "#8c9c56"], grass: ["#5f9a3c", "#a3c957"], bloom: ["#fffbe8", "#f2dc6a"], air: "leaves", rock: ["#c3cdbf", "#7f9084"] },
  aurora: { water: ["#b9c9f5", "#7f8fdc", "#4e55a6"], shine: "#f0eaff", pad: ["#4fa79b", "#2b7a7c", "#1b5a66", "#86d1c4"], bank: ["#9fb0d8", "#6473ab"], grass: ["#4f6aa3", "#8094cf"], bloom: ["#f7efff", "#b18cff"], air: "aurora", rock: ["#cdd5ee", "#808cbb"] },
}

const NIGHT: Record<string, Theme> = {
  morning: { water: ["#1f5a68", "#123f50", "#0a2535"], shine: "#9ff0e4", pad: ["#3c8a66", "#256a51", "#15473c", "#5fb084"], bank: ["#2f5a3c", "#1b3a2b"], grass: ["#2a5c3a", "#457f47"], bloom: ["#f5dcea", "#d9749f"], air: "fireflies", rock: ["#71828a", "#3f4f58"] },
  lotus: { water: ["#5a3560", "#3a2349", "#1f1430"], shine: "#ffc7d9", pad: ["#3b8171", "#265f59", "#173f41", "#5fa78f"], bank: ["#5a4252", "#36283a"], grass: ["#4a6650", "#6d8a60"], bloom: ["#ffe3ee", "#ff6fa3"], air: "fireflies", rock: ["#8b7488", "#54435a"] },
  rain: { water: ["#2f4a5c", "#1f3445", "#121f2d"], shine: "#b9dcf0", pad: ["#3a7a66", "#275a50", "#173c3a", "#5c9d85"], bank: ["#32503f", "#1f332b"], grass: ["#2c5239", "#4a7350"], bloom: ["#dfe3ff", "#7e8ee6"], air: "rain", rock: ["#6c7a86", "#3f4b56"] },
  maple: { water: ["#5a3f28", "#3b281b", "#22150f"], shine: "#ffcf8a", pad: ["#5f7e3c", "#435d2c", "#2b3e20", "#87a558"], bank: ["#7d4a24", "#4e2b17"], grass: ["#7f431f", "#ab6527"], bloom: ["#ffe6c0", "#e56f34"], air: "leaves", rock: ["#8f7a62", "#574535"] },
  spring: { water: ["#14566e", "#0c3a57", "#07203a"], shine: "#a8f4ff", pad: ["#2f8d74", "#1c6659", "#0f4542", "#5bbf9d"], bank: ["#4a5f5c", "#2b3b3d"], grass: ["#2f6b4c", "#4f9365"], bloom: ["#eafaff", "#5fbcf5"], air: "bubbles", rock: ["#8198a0", "#4a5f69"] },
  snow: { water: ["#33527c", "#213a5f", "#122440"], shine: "#dcefff", pad: ["#4a8488", "#306168", "#1d434d", "#78b0ae"], bank: ["#8ea9c8", "#5b7699"], grass: ["#4c6b86", "#7290a8"], bloom: ["#ffffff", "#8fa8ff"], air: "snow", rock: ["#93a7bd", "#5a6e88"] },
  dusk: { water: ["#5e3558", "#3d2450", "#1e1638"], shine: "#ffc78f", pad: ["#4a7a5e", "#31594c", "#1f3d3a", "#74a27c"], bank: ["#553a55", "#33253f"], grass: ["#4a3f5e", "#735a72"], bloom: ["#ffe9c4", "#ff9d3a"], air: "fireflies", rock: ["#8a6f80", "#4f4058"] },
  bamboo: { water: ["#24584c", "#173f3c", "#0c2629"], shine: "#d8ffc4", pad: ["#3d8463", "#275f4e", "#173f3a", "#68a883"], bank: ["#4c5a2f", "#2d391f"], grass: ["#3f6b2c", "#71923f"], bloom: ["#f7f3cf", "#d9c04c"], air: "leaves", rock: ["#74857a", "#424f4a"] },
  aurora: { water: ["#1e2d63", "#141d48", "#0a0e2a"], shine: "#a7ffd9", pad: ["#2f7f7c", "#1f5b61", "#143f4a", "#5bb0a6"], bank: ["#33406f", "#1f2849"], grass: ["#2d4a72", "#456a94"], bloom: ["#efe4ff", "#a47bff"], air: "aurora", rock: ["#6f7aa8", "#3f4874"] },
}

export function themeOf(id: string, dark: boolean): Theme {
  const set = dark ? NIGHT : DAY
  return (set[id] ?? set["morning"]) as Theme
}

/** A colour with an opacity. */
export function fade(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** Two colours mixed, t of the second. */
export function mix(a: string, b: string, t: number): string {
  const x = Number.parseInt(a.slice(1), 16)
  const y = Number.parseInt(b.slice(1), 16)
  const c = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t)
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`
}
