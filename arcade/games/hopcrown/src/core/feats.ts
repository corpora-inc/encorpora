// Feats: things to do once, for the child who likes a list. Each is told from
// a finished game or from the save.

import type { SaveData } from "../save.ts"
import type { Bot } from "./bots.ts"
import type { KindId } from "./kinds.ts"
import type { Match } from "./match.ts"

export type FeatId =
  | "double" | "triple" | "four" | "crown" | "three-crowns" | "hop-crown" | "crown-hop" | "dry" | "crowd" | "comeback" | "last-frog" | "no-crown"
  | "quick" | "long" | "hands" | "all-ponds" | "own-eyes" | "bends-5" | "bends-12" | "book-16" | "book-64" | "days-7" | "days-30" | "moonfin"

export type Feat = { readonly id: FeatId; readonly name: string; readonly how: string }

export const FEATS: readonly Feat[] = [
  { id: "double", name: "Hop, Hop", how: "Hop two in one turn" },
  { id: "triple", name: "Skipping Stone", how: "Hop three in one turn" },
  { id: "four", name: "Pond Shaker", how: "Hop four in one turn" },
  { id: "crown", name: "First Crown", how: "Cross the pond" },
  { id: "three-crowns", name: "Royal Family", how: "Win three crowns in one game" },
  { id: "hop-crown", name: "Grand Entrance", how: "Land on the far bank with a hop" },
  { id: "crown-hop", name: "Royal Tour", how: "Hop two with a crowned frog" },
  { id: "dry", name: "Dry Feet", how: "Win and lose no frogs" },
  { id: "crowd", name: "Full Choir", how: "Win a Big Pond with nine frogs left" },
  { id: "comeback", name: "Turn of the Tide", how: "Win after being three frogs behind" },
  { id: "last-frog", name: "One Brave Frog", how: "Win with a single frog left" },
  { id: "no-crown", name: "Bare Heads", how: "Win a Big Pond with no crown" },
  { id: "quick", name: "Quick Splash", how: "Win in twelve moves or fewer" },
  { id: "long", name: "Long Evening", how: "Win a game of fifty moves" },
  { id: "hands", name: "Wet Handshake", how: "Shake hands on a draw" },
  { id: "all-ponds", name: "Pond Hopper", how: "Win on every pond" },
  { id: "own-eyes", name: "Own Two Eyes", how: "Win ten games with no hint" },
  { id: "bends-5", name: "Upriver", how: "Pass five bends" },
  { id: "bends-12", name: "Near the Spring", how: "Pass twelve bends" },
  { id: "book-16", name: "Bookfrog", how: "Solve 16 puzzles" },
  { id: "book-64", name: "Whole Book", how: "Solve all 64 puzzles" },
  { id: "days-7", name: "Week of Ripples", how: "Solve seven daily puzzles" },
  { id: "days-30", name: "Month of Ripples", how: "Solve thirty daily puzzles" },
  { id: "moonfin", name: "Small Legend", how: "Beat Moonfin on the Big Pond" },
]

/** What a finished game shows. */
export function featsOfMatch(match: Match, kind: KindId | null, bot: Bot): FeatId[] {
  const out: FeatId[] = []
  if (match.bestHop >= 2) out.push("double")
  if (match.bestHop >= 3) out.push("triple")
  if (match.bestHop >= 4) out.push("four")
  if (match.crowned >= 1) out.push("crown")
  if (match.crowned >= 3) out.push("three-crowns")
  if (match.hopCrown) out.push("hop-crown")
  if (match.crownHop >= 2) out.push("crown-hop")
  if (match.over?.why === "hands") out.push("hands")
  if (match.over?.winner !== 1) return out
  const mine = match.log.filter((_, i) => (i % 2 === 0) === (match.first === 1)).length
  if (match.rules.goal === "last") {
    const left = match.frogs(1)
    if (match.hopped(1) === 0) out.push("dry")
    if (kind === "classic" && left >= 9) out.push("crowd")
    if (match.behind >= 3) out.push("comeback")
    if (left === 1) out.push("last-frog")
    if (kind === "classic" && match.crowned === 0) out.push("no-crown")
  }
  if (mine <= 12) out.push("quick")
  if (mine >= 50) out.push("long")
  if (kind === "classic" && bot.id === "moonfin") out.push("moonfin")
  return out
}

/** What the save shows. */
export function featsOfSave(save: SaveData): FeatId[] {
  const out: FeatId[] = []
  const ponds = new Set(Object.keys(save.fl).filter((k) => (save.fl[k] ?? 0) & 1).map((k) => k.split(":")[0]))
  if (ponds.size >= 6) out.push("all-ponds")
  if (save.clean >= 10) out.push("own-eyes")
  if (save.up.best >= 5) out.push("bends-5")
  if (save.up.best >= 12) out.push("bends-12")
  if (save.puz.length >= 16) out.push("book-16")
  if (save.puz.length >= 64) out.push("book-64")
  if (save.daily.days >= 7) out.push("days-7")
  if (save.daily.days >= 30) out.push("days-30")
  return out
}
