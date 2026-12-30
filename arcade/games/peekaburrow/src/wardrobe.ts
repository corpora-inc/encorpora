// The looks: the doors, the hill, and the welcome when a family moves in.
// Every one is earned by play; points buy one sooner, and a parcel (a problem
// solved) gives the next one. Prices live in game.json as skus.

import { defineWardrobe, type Item as AnyItem } from "../../../parts/wardrobe/index.ts"
import { familiesIn, type SaveData, totalDaisies, totalWins } from "./save.ts"

export type Shelf = "doors" | "hill" | "welcome"
export type Measure = "daisies" | "families" | "flowers" | "walk" | "daily" | "wins"
export type Item = AnyItem<Shelf, Measure>

export const WARDROBE = defineWardrobe<SaveData, Measure, Shelf>({
  measures: { daisies: totalDaisies, families: familiesIn, flowers: (s) => s.flowers, walk: (s) => s.walk.best, daily: (s) => s.daily.days, wins: totalWins },
  shelves: {
    doors: [
      { id: "painted", name: "Painted" },
      { id: "oak", name: "Old Oak", earn: { daisies: 10 } },
      { id: "toadstool", name: "Toadstool", earn: { families: 10 } },
      { id: "gingham", name: "Gingham", earn: { wins: 6 } },
      { id: "glass", name: "Colored Glass", earn: { daisies: 90 } },
      { id: "moon", name: "Moonstone", earn: { walk: 70 } },
      { id: "gold", name: "Gilded", earn: { daisies: 330 } },
      { id: "starry", name: "Starry Night", earn: { flowers: 400 } },
    ],
    hill: [
      { id: "green", name: "Green" },
      { id: "autumn", name: "Autumn", earn: { daisies: 24 } },
      { id: "blossom", name: "Blossom", earn: { flowers: 14 } },
      { id: "snow", name: "Snow", earn: { daily: 5 } },
      { id: "lavender", name: "Lavender", earn: { flowers: 100 } },
      { id: "aurora", name: "Northern Lights", earn: { daily: 40 } },
      { id: "dawn", name: "Dawn", earn: { wins: 25 } },
    ],
    welcome: [
      { id: "petals", name: "Petals" },
      { id: "bubbles", name: "Bubbles", earn: { families: 5 } },
      { id: "leaves", name: "Leaves", earn: { flowers: 4 } },
      { id: "notes", name: "Music", earn: { wins: 2 } },
      { id: "stars", name: "Stars", earn: { walk: 25 } },
      { id: "butterflies", name: "Butterflies", earn: { daisies: 160 } },
    ],
  },
  gifts: ["welcome:bubbles", "doors:oak", "hill:autumn", "welcome:notes", "doors:toadstool", "welcome:leaves", "hill:blossom", "doors:gingham", "welcome:stars", "hill:snow", "doors:glass"],
})
export const { items: ITEMS, skus: SKUS, earned, keys: haveKeys, progress: progressOf } = WARDROBE
