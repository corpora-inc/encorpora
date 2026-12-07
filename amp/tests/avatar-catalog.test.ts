import test from "node:test";
import assert from "node:assert/strict";
import {
  catalog,
  catalogItem,
  minimumGlow,
  shapes,
  skinTones,
  slots,
  validateCatalog,
  type RewardItem,
} from "../src/rewards/catalog.js";
import {
  DEFAULT_OUTFIT,
  isRequired,
  outfitKey,
  requiredSlots,
  resolveOutfit,
  wearable,
  withItem,
} from "../src/rewards/outfit.js";
import { studioSlots } from "../src/web/features/avatar/model.js";

const item = (id: string) => {
  const found = catalogItem(id);
  assert.ok(found, `${id} is in the catalog`);
  return found;
};

test("the catalog is valid", () => {
  assert.deepEqual(validateCatalog(catalog), []);
});

test("validation names each kind of problem", () => {
  const top = item("top-stripes");
  const broken: RewardItem[] = [
    top,
    top,
    { ...top, id: "Top Bad" },
    { ...top, id: "top-x", slot: "aura" } as unknown as RewardItem,
    { ...top, id: "top-y", rarity: "rare" },
    { ...top, id: "top-z", basePrice: 0, rarity: "uncommon" },
    { ...top, id: "top-w", name: "A name much too long for a tile" },
    { ...top, id: "top-v", art: { ...top.art, colors: { main: "red" } } } as unknown as RewardItem,
    { ...top, id: "top-u", art: { ...top.art, glow: 1 } } as unknown as RewardItem,
  ];
  const problems = validateCatalog(broken).join("\n");
  for (const words of [
    "id is used twice",
    "id must be lowercase",
    "aura has no shape tee",
    "a rare item glows at least 1",
    "a starter is common",
    "name must be 1 to",
    "not #rrggbb",
    "names its accent colour",
  ])
    assert.match(problems, new RegExp(words), words);
});

test("every slot has items, and free ones where an avatar needs one", () => {
  for (const slot of slots)
    assert.ok(catalog.some((i) => i.slot === slot), `${slot} has items`);
  for (const slot of requiredSlots)
    assert.ok(
      catalog.some((i) => i.slot === slot && i.basePrice === 0),
      `${slot} has a free item`,
    );
  const priced = catalog.filter((i) => i.basePrice > 0);
  assert.ok(priced.length >= 28, `about 30 to buy (${priced.length})`);
  for (const i of priced)
    assert.ok(i.art.glow >= minimumGlow[i.rarity], `${i.id} glows for its rarity`);
});

test("the free starters include every kind of child", () => {
  const free = catalog.filter((i) => i.basePrice === 0);
  const tones = free.filter((i) => i.slot === "skin");
  assert.equal(tones.length, skinTones.length);
  assert.ok(tones.length >= 10, "ten skin tones");
  const hair = new Set(free.filter((i) => i.slot === "hair").map((i) => i.art.shape));
  for (const shape of ["coils", "afro", "locs", "braids", "straight", "headscarf"] as const)
    assert.ok(hair.has(shape), `free ${shape}`);
  // Every style of hair comes in every natural colour.
  for (const shape of shapes.hair.filter((s) => s !== "headscarf")) {
    const colours = free.filter((i) => i.slot === "hair" && i.art.shape === shape);
    assert.ok(colours.length >= 5, `${shape} in five colours`);
  }
  assert.ok(
    free.some((i) => i.slot === "accessory" && i.art.shape.startsWith("glasses")),
    "free glasses",
  );
  assert.ok(free.some((i) => i.slot === "background"), "a free place");
});

test("an equipped set resolves to an outfit a look can draw", () => {
  const owned = new Set(["top-stripes"]);
  const outfit = resolveOutfit(
    {
      top: "top-stripes",
      // Not theirs: falls back to the default.
      shoes: "shoes-high-tops",
      // Wrong slot: ignored.
      hair: "top-stripes",
      // Unknown: ignored.
      headwear: "no-such-item",
      // A starter: always wearable.
      accessory: catalog.find((i) => i.slot === "accessory" && i.basePrice === 0)!.id,
    },
    owned,
  );
  assert.equal(outfit.top.id, "top-stripes");
  assert.equal(outfit.shoes.id, DEFAULT_OUTFIT.shoes);
  assert.equal(outfit.hair.id, DEFAULT_OUTFIT.hair);
  assert.equal(outfit.headwear, undefined);
  assert.ok(outfit.accessory);
  for (const slot of requiredSlots) assert.ok(outfit[slot], `${slot} is filled`);
  // A try-on (no ownership check) wears anything.
  assert.equal(resolveOutfit({ shoes: "shoes-high-tops" }, null).shoes.id, "shoes-high-tops");
});

test("putting items on and taking them off", () => {
  const base = resolveOutfit({}, null);
  const capped = withItem(base, "headwear", item("headwear-star-cap"));
  assert.equal(capped.headwear?.id, "headwear-star-cap");
  assert.notEqual(outfitKey(capped), outfitKey(base));
  assert.equal(withItem(capped, "headwear", null).headwear, undefined);
  // A required slot never empties: it goes back to its default.
  const bare = withItem(withItem(base, "top", item("top-stripes")), "top", null);
  assert.equal(bare.top.id, DEFAULT_OUTFIT.top);
  assert.throws(() => withItem(base, "top", item("shoes-high-tops")), /does not go in top/);
  assert.ok(isRequired("skin") && !isRequired("aura"));
  assert.ok(wearable(item(DEFAULT_OUTFIT.top), new Set()));
  assert.ok(!wearable(item("aura-prism"), new Set()));
  assert.ok(wearable(item("aura-prism"), new Set(["aura-prism"])));
});

test("the studio has a tab for every slot", () => {
  assert.deepEqual(
    studioSlots.map(([slot]) => slot).sort(),
    [...slots].sort(),
  );
});
