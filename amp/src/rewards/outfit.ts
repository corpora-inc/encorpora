/**
 * What an avatar wears: the equipped-set rules the server enforces and every
 * screen draws by (docs/avatar.md, "Wearing").
 *
 * - One item per slot.
 * - Only what the learner owns goes on: a starter (base price 0), or an item
 *   in their inventory.
 * - Nobody is ever bare: the body slots (skin, build, face, hair, top,
 *   bottom, shoes) and the background always hold something. Where the
 *   learner has chosen nothing, or what they chose can't be worn, the
 *   default starter stands in. The other slots may be empty.
 */
import {
  catalogItem,
  slots,
  type ItemFor,
  type RewardItem,
  type Slot,
} from "./catalog.js";

export const requiredSlots = [
  "skin",
  "build",
  "face",
  "hair",
  "top",
  "bottom",
  "shoes",
  "background",
] as const satisfies readonly Slot[];
export type RequiredSlot = (typeof requiredSlots)[number];
export const isRequired = (slot: Slot): slot is RequiredSlot =>
  (requiredSlots as readonly Slot[]).includes(slot);

/** What a learner wears before they choose: one starter per body slot. */
export const DEFAULT_OUTFIT: Readonly<Record<RequiredSlot, string>> =
  Object.freeze({
    skin: "skin-tone-honey",
    build: "build-middle",
    face: "face-bright",
    hair: "hair-coils-black",
    top: "top-tee-sky",
    bottom: "bottom-trousers-navy",
    shoes: "shoes-sneakers-white",
    background: "background-night-market",
  });

/** A whole outfit: every required slot filled, the rest optional. */
export type Outfit = { readonly [S in RequiredSlot]: ItemFor<S> } & {
  readonly [S in Exclude<Slot, RequiredSlot>]?: ItemFor<S>;
};

export const isStarter = (item: RewardItem) => item.basePrice === 0;

/** Whether this learner may wear the item: a starter, or theirs. */
export function wearable(
  item: RewardItem,
  owned: ReadonlySet<string>,
): boolean {
  return isStarter(item) || owned.has(item.id);
}

/**
 * The outfit an equipped set draws: each slot's chosen item where it exists,
 * belongs in that slot and can be worn; otherwise the default (body slots)
 * or nothing. With `owned` null, ownership is not checked: a try-on, where
 * anything may go on for a look.
 */
export function resolveOutfit(
  equipped: Readonly<Record<string, string | null | undefined>>,
  owned: ReadonlySet<string> | null,
): Outfit {
  const outfit: Partial<Record<Slot, RewardItem>> = {};
  for (const slot of slots) {
    const id = equipped[slot];
    const item = id ? catalogItem(id) : undefined;
    if (item && item.slot === slot && (!owned || wearable(item, owned)))
      outfit[slot] = item;
    else if (isRequired(slot)) outfit[slot] = catalogItem(DEFAULT_OUTFIT[slot]);
  }
  return outfit as Outfit;
}

/** The outfit with one item put on in its slot, or an optional slot
 * emptied. A required slot never empties: it returns to its default. */
export function withItem(
  outfit: Outfit,
  slot: Slot,
  item: RewardItem | null,
): Outfit {
  if (item && item.slot !== slot)
    throw new Error(`${item.id} does not go in ${slot}`);
  const next: Partial<Record<Slot, RewardItem>> = { ...outfit };
  if (item) next[slot] = item;
  else if (isRequired(slot)) next[slot] = catalogItem(DEFAULT_OUTFIT[slot]);
  else delete next[slot];
  return next as Outfit;
}

/** The ids an outfit wears, slot by slot. */
export function outfitIds(outfit: Outfit): Partial<Record<Slot, string>> {
  const ids: Partial<Record<Slot, string>> = {};
  for (const slot of slots) {
    const item = outfit[slot];
    if (item) ids[slot] = item.id;
  }
  return ids;
}

/** A stable key: two outfits with the same key look the same. */
export const outfitKey = (outfit: Outfit) =>
  slots.map((slot) => outfit[slot]?.id ?? "").join("|");

{
  for (const slot of requiredSlots) {
    const item = catalogItem(DEFAULT_OUTFIT[slot]);
    if (!item || item.slot !== slot || !isStarter(item))
      throw new Error(`The default ${slot} must be a starter in that slot`);
  }
}
