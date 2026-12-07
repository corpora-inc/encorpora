/**
 * The item contract the economy prices and stores (docs/rewards.md). The
 * avatar work replaces `catalog` with the real items; the server only needs
 * these four fields. An item with a base price of 0 is a starter: everyone
 * owns it without buying it.
 */
import { shelfIds } from "../games/shelf.js";

export const slots = [
  "body",
  "face",
  "hair",
  "top",
  "bottom",
  "shoes",
  "headwear",
  "accessory",
  "background",
  "aura",
] as const;
export type Slot = (typeof slots)[number];
export const rarities = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
] as const;
export type Rarity = (typeof rarities)[number];
export type RewardItem = {
  readonly id: string;
  readonly slot: Slot;
  readonly rarity: Rarity;
  /** Points before the policy's multipliers; 0 for a starter. */
  readonly basePrice: number;
};

/** Placeholder items, enough to exercise every rule. */
export const catalog: readonly RewardItem[] = Object.freeze(
  (
    [
      { id: "body-starter", slot: "body", rarity: "common", basePrice: 0 },
      { id: "face-starter", slot: "face", rarity: "common", basePrice: 0 },
      { id: "hair-starter", slot: "hair", rarity: "common", basePrice: 0 },
      { id: "top-starter", slot: "top", rarity: "common", basePrice: 0 },
      { id: "top-stripes", slot: "top", rarity: "common", basePrice: 5 },
      {
        id: "shoes-sneakers",
        slot: "shoes",
        rarity: "uncommon",
        basePrice: 12,
      },
      { id: "headwear-cap", slot: "headwear", rarity: "rare", basePrice: 25 },
      {
        id: "background-stars",
        slot: "background",
        rarity: "epic",
        basePrice: 60,
      },
      { id: "aura-glow", slot: "aura", rarity: "legendary", basePrice: 150 },
    ] satisfies RewardItem[]
  ).map((item) => Object.freeze(item)),
);
const byId = new Map(catalog.map((item) => [item.id, item]));
export function catalogItem(id: string): RewardItem | undefined {
  return byId.get(id);
}

/** Games a visit can buy time for: the arcade's shelf (src/games/shelf.ts). */
export const games: readonly string[] = shelfIds;
