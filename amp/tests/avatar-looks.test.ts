/**
 * Every look draws every item, and its tiers differ for real (docs/avatar.md,
 * "Checks"). Built in node: no WebGL, the geometry and materials only.
 */
import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { catalog, catalogItem, type ItemFor } from "../src/rewards/catalog.js";
import { resolveOutfit, type Outfit } from "../src/rewards/outfit.js";
import type { AvatarLook, LookContext, Tier } from "../src/avatar/look.js";
import { lanternLook } from "../src/avatar/looks/lantern/index.js";
import { bloomLook } from "../src/avatar/looks/bloom/index.js";

const base = resolveOutfit(
  Object.fromEntries(
    ["skin-tone-chestnut", "build-middle", "face-bright", "hair-coils-black", "top-hoodie-teal", "bottom-trousers-navy", "shoes-sneakers-white"].map((id) => [catalogItem(id)!.slot, id]),
  ),
  null,
);
const contextOf = (look: AvatarLook, tier: Tier): LookContext => ({ tier, settings: look.tiers[tier], time: { value: 0 }, pixelRatio: { value: 1 } });

function measure(root: THREE.Object3D) {
  let triangles = 0;
  let draws = 0;
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    draws++;
    const g = mesh.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position!.count) / 3;
  });
  return { triangles, draws };
}

for (const look of [lanternLook, bloomLook]) {
  test(`${look.name}: every item in the catalog is drawn, worn and alone`, () => {
    const context = contextOf(look, "medium");
    const skin = catalogItem("skin-tone-espresso")!;
    for (const item of catalog) {
      const worn = look.buildCharacter({ ...base, [item.slot]: item as ItemFor<typeof item.slot> } as Outfit, context, "studio");
      assert.ok(measure(worn.root).triangles > 1000, `${item.id} worn`);
      // The body itself (skin, build, face) arrives whole; every other
      // slot's own meshes are found for its arrival.
      if (!["skin", "build", "face", "background", "aura"].includes(item.slot))
        assert.ok(worn.puppet.parts(item.slot).length > 0, `${item.id}: its parts are found`);
      worn.dispose();
      const alone = look.buildItem(item, skin, context);
      assert.ok(!alone.bounds.isEmpty(), `${item.id} alone`);
      alone.dispose();
    }
  });
}

test("Bloom's tiers are lighter for real: fewer triangles on low than medium than high", () => {
  const counts = (["high", "medium", "low"] as const).map((tier) => {
    const h = bloomLook.buildCharacter(base, contextOf(bloomLook, tier), "studio");
    const stage = bloomLook.buildStage("studio", base.background, contextOf(bloomLook, tier));
    const n = measure(h.root).triangles + measure(stage.scene).triangles;
    h.dispose();
    stage.dispose();
    return n;
  });
  assert.ok(counts[0]! > counts[1]! * 1.3 && counts[1]! > counts[2]! * 1.3, `high ${counts[0]}, medium ${counts[1]}, low ${counts[2]}`);
});
