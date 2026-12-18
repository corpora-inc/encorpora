/**
 * The studio's addresses and its slot tabs. Kept free of the catalog, so
 * the route's loader can check a slot without loading every item.
 * tests/avatar-catalog.test.ts holds these to the catalog's `slots`.
 */

/** Each slot's tab, in the studio's order. */
export const studioSlots = [
  ["hair", "Hair"],
  ["top", "Tops"],
  ["bottom", "Bottoms"],
  ["shoes", "Shoes"],
  ["headwear", "Hats"],
  ["accessory", "Extras"],
  ["companion", "Friends"],
  ["aura", "Auras"],
  ["background", "Places"],
  ["face", "Face"],
  ["skin", "Skin"],
  ["build", "Body"],
] as const;
export type StudioSlot = (typeof studioSlots)[number][0];
export const DEFAULT_STUDIO_SLOT: StudioSlot = "hair";

export const isStudioSlot = (value: string | undefined): value is StudioSlot =>
  studioSlots.some(([slot]) => slot === value);

/** `/learners/<learner>/studio` and `…/studio/<slot>`. */
export const studioPath = (learnerId: string, slot?: StudioSlot) =>
  `/learners/${encodeURIComponent(learnerId)}/studio${slot ? `/${slot}` : ""}`;
