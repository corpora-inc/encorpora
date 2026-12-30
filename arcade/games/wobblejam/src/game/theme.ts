// Colours of the places, and small drawing helpers shared by the scenery.

import type { ArenaId } from "../sim/arenas.ts"
import type { Modifier, Perk } from "../sim/sim.ts"

export type Scenery = {
  readonly outsideTop: string
  readonly outsideBottom: string
  readonly outsideDetail: string
  readonly floor: string
  readonly floorDetail: string
  readonly floorShade: string
  readonly edgeTop: string
  readonly edgeSide: string
  readonly edgeDetail: string
  /** The page behind the canvas, while it loads. */
  readonly page: string
}

export const PLACES: Record<ArenaId, Scenery> = {
  green: {
    outsideTop: "#4f9e45",
    outsideBottom: "#3f8a3a",
    outsideDetail: "#2f7030",
    floor: "#8fd36a",
    floorDetail: "#84c95f",
    floorShade: "rgba(30,80,20,0.18)",
    edgeTop: "#3f9443",
    edgeSide: "#28672d",
    edgeDetail: "#4fae52",
    page: "#4f9e45",
  },
  bloom: {
    outsideTop: "#3d8a4a",
    outsideBottom: "#2f7a3e",
    outsideDetail: "#23602f",
    floor: "#b9eab0",
    floorDetail: "#a8df9e",
    floorShade: "rgba(30,90,40,0.16)",
    edgeTop: "#e889b2",
    edgeSide: "#b85a86",
    edgeDetail: "#f7a8cb",
    page: "#3d8a4a",
  },
  pond: {
    outsideTop: "#3a95dc",
    outsideBottom: "#2470bb",
    outsideDetail: "#ffffff",
    floor: "#dff4ff",
    floorDetail: "#cdeafa",
    floorShade: "rgba(60,120,180,0.22)",
    edgeTop: "#ffffff",
    edgeSide: "#a8d6f2",
    edgeDetail: "#ffffff",
    page: "#2a7cc6",
  },
  clouds: {
    outsideTop: "#7fbcff",
    outsideBottom: "#b9dcff",
    outsideDetail: "#ffffff",
    floor: "#f6f8ff",
    floorDetail: "#e8eeff",
    floorShade: "rgba(90,120,200,0.2)",
    edgeTop: "#ffffff",
    edgeSide: "#c4d4f5",
    edgeDetail: "#ffffff",
    page: "#8fc4ff",
  },
  factory: {
    outsideTop: "#8a4a3a",
    outsideBottom: "#6e3a2e",
    outsideDetail: "#5a2e24",
    floor: "#f6dfb4",
    floorDetail: "#ecd09c",
    floorShade: "rgba(110,60,20,0.2)",
    edgeTop: "#c9614c",
    edgeSide: "#8a3a2c",
    edgeDetail: "#dc7a62",
    page: "#7c4234",
  },
}

export function ellipseAt(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  g.beginPath()
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2)
}

/** Names of things a child reads, in one place. */
export const MODE_NAMES: Record<"first" | "scramble" | "buddies" | "boss" | "splash" | "daily" | "duel" | "cup", string> = {
  first: "First round",
  scramble: "Scramble",
  buddies: "Buddies",
  boss: "Big Wob",
  splash: "Splash Out",
  daily: "Daily",
  duel: "Duel",
  cup: "Jam Cup",
}

export const PERK_NAMES: Record<Perk, string> = {
  sticky: "Sticky tray",
  zoomies: "Zoomies",
  bigbonk: "Mighty paws",
  magnet: "Magnet",
  quick: "Quick paws",
  bouncy: "Bouncy",
}

export const PERK_LINES: Record<Perk, string> = {
  sticky: "Spill less",
  zoomies: "Run faster",
  bigbonk: "Bop harder",
  magnet: "Pull jellies in",
  quick: "Bop again sooner",
  bouncy: "Bounce back",
}

export const MODIFIER_NAMES: Record<Modifier, string> = {
  gold: "Falling gold",
  slick: "Slippery",
  giant: "Giants",
  rain: "Jelly storm",
  quick: "Speedy bopping",
  steady: "Steady towers",
  breezy: "Breezy",
  tiny: "Tiny",
  moon: "Moon day",
}

/** Each rival's trick, at rank 3 (rounds 12 to 29), and how to answer it: the rivals book shows this once it is learned. */
export const TRICK_LINES: Record<string, string> = {
  gobbo: "Slurp: winds up and pulls loose jellies in. Bop mid-slurp.",
  fizz: "Hop: jumps clear when you bop. Wait for the landing.",
  bonko: "Again!: bops twice. Dodge after the first.",
  clank: "Shell: you can't bop it from the front. Go round the side.",
  zigzag: "Bank shot: bounces off walls. Stay off the wall it aims at.",
  gloop: "Jam: bops hard and leaves sticky jam. Go round it.",
  snoot: "Swipe: keeps every jelly it knocks off. Bop first.",
}
