/**
 * Look B, "Lantern Night": a faceted, cut-gem world at blue hour. Low,
 * flat facets everywhere; jewel colours; warm lantern light against a cool
 * sky. Glow is the light of the scene, not a decoration on it.
 *
 * This module implements `AvatarLook` (../../look.ts). Its flat half, for
 * canvases without WebGL, is ./flat.ts.
 */
import * as THREE from "three";
import type { ItemFor, RewardItem } from "../../../rewards/catalog";
import { catalogItem } from "../../../rewards/catalog";
import type { Outfit } from "../../../rewards/outfit";
import type {
  AvatarLook,
  CharacterHandle,
  ItemHandle,
  LookContext,
  Tier,
  TierSettings,
  ViewKind,
} from "../../look";
import type { Slot } from "../../../rewards/catalog";
import { bakeStatic, disposeGeometries, sphere } from "../../kit/shapes";
import { disposeFx, glowSprite, sparkles } from "../../kit/fx";
import { buildFace, buildRig, HEAD, skinSpec, type Rig } from "./body";
import { makePuppet } from "./puppet";
import { browColor, buildHair } from "./hair";
import {
  accessoryAlone,
  buildHeadwear,
  shoePair,
  wearAccessory,
  wearBottom,
  wearHeadwear,
  wearShoes,
  wearTop,
} from "./wear";
import { buildAura, buildCompanion, type Animated } from "./extras";
import { buildStage, DAIS_TOP } from "./stage";
import { disposeMaterials, mat } from "./materials";

const tiers: Record<Tier, TierSettings> = {
  high: { pixelRatio: 2, particles: 1, pbr: true, pointLights: true, antialias: true },
  medium: { pixelRatio: 1.5, particles: 0.7, pbr: true, pointLights: false, antialias: true },
  low: { pixelRatio: 1, particles: 0.4, pbr: false, pointLights: false, antialias: false },
};

type Dressed = { rig: Rig; extras: Animated[]; friend: THREE.Group; hasFriend: boolean };

/** Run `build`, and tag everything it added with `slot`, so the slot's
 * item can be found after baking (its arrival moves it). */
function tagged(rig: Rig, slot: Slot, build: () => void) {
  const before = new Set<THREE.Object3D>();
  rig.root.traverse((o) => before.add(o));
  build();
  rig.root.traverse((o) => {
    if (!before.has(o)) o.userData.slot = slot;
  });
}

/** A child in an outfit, before baking. */
function dress(context: LookContext, outfit: Outfit, small = false): Dressed {
  const rig = buildRig(context, outfit.skin, outfit.build);
  buildFace(context, rig, outfit.face, browColor(outfit.hair));
  tagged(rig, "hair", () => buildHair(context, rig, outfit.hair));
  tagged(rig, "bottom", () => wearBottom(context, rig, outfit.bottom));
  tagged(rig, "top", () => wearTop(context, rig, outfit.top));
  tagged(rig, "shoes", () => wearShoes(context, rig, outfit.shoes));
  if (outfit.headwear) tagged(rig, "headwear", () => wearHeadwear(context, rig, outfit.headwear!));
  if (outfit.accessory) tagged(rig, "accessory", () => wearAccessory(context, rig, outfit.accessory!));
  const extras: Animated[] = [];
  // Where a companion floats: it trails the child on a spring.
  const friend = new THREE.Group();
  friend.name = "dangle:friend";
  friend.position.set(-0.44, rig.dims.hipY + rig.dims.neckY + 0.12, 0.12);
  rig.world.add(friend);
  rig.keep.add(friend);
  const hasFriend = !!outfit.companion && !small;
  if (outfit.companion && !small) {
    const companion = buildCompanion(context, outfit.companion);
    companion.group.userData.slot = "companion";
    companion.group.traverse((o) => (o.userData.slot = "companion"));
    friend.add(companion.group);
    extras.push(companion);
    rig.dangles.push({ node: friend, kind: "follow", stiffness: 26, damping: 5.5, gain: 1, limit: 0.16 });
  }
  if (outfit.aura && !small) {
    const aura = buildAura(context, outfit.aura);
    aura.group.traverse((o) => (o.userData.slot = "aura"));
    rig.world.add(aura.group);
    extras.push(aura);
  }
  if (outfit.skin.art.glow > 0) {
    const accent = outfit.skin.art.colors.accent ?? "#ffffff";
    const sp = sparkles({
      count: 16 * context.settings.particles,
      radius: 0.36,
      height: 1.5,
      colors: [accent, "#ffffff"],
      size: 0.05,
      speed: 0.12,
      shape: "star",
      seed: 41,
      time: context.time,
      pixelRatio: context.pixelRatio,
    });
    rig.world.add(sp);
  }
  return { rig, extras, friend, hasFriend };
}

function pivots(rig: Rig) {
  return [
    rig.pelvis,
    rig.torso,
    rig.neck,
    rig.head,
    rig.skull,
    rig.back,
    rig.armL.root,
    rig.armL.mid,
    rig.armL.end,
    rig.armR.root,
    rig.armR.mid,
    rig.armR.end,
    rig.legL.root,
    rig.legL.mid,
    rig.legL.end,
    rig.legR.root,
    rig.legR.mid,
    rig.legR.end,
  ];
}

/** Merge each rigid part into one mesh per material: a few draw calls. */
function bake(rig: Rig) {
  const all = pivots(rig);
  for (const group of all)
    bakeStatic(group, new Set<THREE.Object3D>([...rig.keep, rig.world, ...all.filter((g) => g !== group)]));
}

function buildCharacter(outfit: Outfit, context: LookContext, kind?: ViewKind): CharacterHandle {
  const { rig, extras, friend, hasFriend } = dress(context, outfit, kind === "badge");
  bake(rig);
  const d = rig.dims;
  const root = new THREE.Group();
  root.position.y = DAIS_TOP;
  root.add(rig.root);
  const height = DAIS_TOP + d.hipY + d.neckY + 0.02 + d.headY + rig.crown.y;
  const puppet = makePuppet(rig, friend, hasFriend);
  return {
    root,
    height,
    puppet,
    update: (t, dt) => {
      for (const tick of rig.tick) tick(t, dt);
      for (const extra of extras) extra.update(t, dt);
    },
    dispose: () => disposeGeometries(root),
  };
}

/* ---------- one item alone ---------- */

/** An outfit for showing one item: the defaults, the given skin. */
function mannequin(skin: RewardItem, item: RewardItem): Outfit {
  const pick = <S extends RewardItem["slot"]>(slot: S, id: string) =>
    (item.slot === slot ? item : catalogItem(id)) as ItemFor<S>;
  return {
    skin: (skin.slot === "skin" ? skin : catalogItem("skin-tone-honey")) as ItemFor<"skin">,
    build: pick("build", "build-middle"),
    face: pick("face", "face-bright"),
    hair: pick("hair", "hair-buzz-dark-brown"),
    top: pick("top", "top-tee-sky"),
    bottom: pick("bottom", "bottom-trousers-navy"),
    shoes: pick("shoes", "shoes-sneakers-white"),
    background: pick("background", "background-night-market"),
  };
}

/** Everything but what's under `keep`: a top on no one, trousers on no one. */
function only(rig: Rig, context: LookContext, keepSlot: "top" | "bottom" | "accessory") {
  const skin = mat(context, skinSpec(rig.skin));
  const deep = mat(context, skinSpec(rig.skin, -0.05));
  const drop: THREE.Object3D[] = [];
  rig.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && (mesh.material === skin || mesh.material === deep)) drop.push(mesh);
  });
  for (const o of drop) o.removeFromParent();
  if (keepSlot !== "accessory") {
    rig.skull.visible = false;
    rig.face.idle.visible = false;
  }
}

function buildItem(item: RewardItem, skin: RewardItem, context: LookContext): ItemHandle {
  const root = new THREE.Group();
  const ticks: ((t: number, dt: number) => void)[] = [];
  const outfit = mannequin(skin, item);
  let framed: THREE.Box3 | null = null;
  const head = (withFace: boolean) => {
    const { rig } = dress(context, outfit);
    if (!withFace) rig.face.idle.visible = false;
    // Just the head: the body is hidden, and the head sits at the origin.
    for (const part of [rig.legL.root, rig.legR.root, rig.armL.root, rig.armR.root]) part.visible = false;
    rig.torso.children.forEach((c) => {
      if (c !== rig.neck) c.visible = false;
    });
    rig.pelvis.children.forEach((c) => {
      if (c !== rig.torso) c.visible = false;
    });
    rig.root.position.y = -(rig.dims.hipY + rig.dims.neckY + 0.02 + rig.dims.headY);
    const holder = new THREE.Group();
    holder.add(rig.root);
    ticks.push(...rig.tick);
    return { holder, rig };
  };
  switch (item.slot) {
    case "skin": {
      const gem = new THREE.Mesh(sphere(HEAD, 0.2, [1, 1, 1], 0.8), mat(context, { color: item.art.colors.main, rough: 0.55 }));
      gem.rotation.set(0.4, 0.5, 0);
      root.add(gem);
      if (item.art.glow > 0) {
        const halo = glowSprite(item.art.colors.accent ?? "#ffffff", 0.7, 0.4);
        root.add(halo);
      }
      break;
    }
    case "face":
    case "hair": {
      const { holder, rig } = head(true);
      holder.rotation.y = item.slot === "hair" ? 0.45 : 0.15;
      root.add(holder);
      if (item.slot === "hair") ticks.push(...rig.tick);
      break;
    }
    case "build": {
      const { rig } = dress(context, outfit);
      rig.root.rotation.y = 0.25;
      root.add(rig.root);
      break;
    }
    case "headwear": {
      const hat = buildHeadwear(context, item, 0.205, ticks);
      hat.rotation.y = 0.35;
      hat.rotation.x = 0.2;
      root.add(hat);
      break;
    }
    case "top":
    case "bottom": {
      const { rig } = dress(context, outfit);
      only(rig, context, item.slot);
      // Keep the clothes, drop the shoes and hair (they belong to others).
      if (item.slot === "top") {
        rig.legL.root.visible = rig.legR.root.visible = false;
        rig.pelvis.children.forEach((c) => {
          if (c !== rig.torso) c.visible = false;
        });
      } else {
        rig.torso.visible = false;
        rig.legL.end.visible = rig.legR.end.visible = false;
      }
      rig.root.rotation.y = 0.3;
      root.add(rig.root);
      ticks.push(...rig.tick);
      break;
    }
    case "shoes": {
      const pair = shoePair(context, item);
      pair.rotation.y = 0.5;
      root.add(pair);
      break;
    }
    case "accessory": {
      const alone = accessoryAlone(context, item, 0.205);
      if (alone) {
        alone.rotation.y += 0.35;
        root.add(alone);
      } else {
        // Worn at the neck or face: show it on a head and shoulders.
        const worn = dress(context, { ...outfit, accessory: item as ItemFor<"accessory"> });
        const r = worn.rig;
        r.legL.root.visible = r.legR.root.visible = false;
        r.armL.mid.visible = r.armR.mid.visible = false;
        r.root.rotation.y = 0.3;
        root.add(r.root);
        ticks.push(...r.tick);
        const headY = r.dims.hipY + r.dims.neckY + 0.02 + r.dims.headY;
        framed = new THREE.Box3(new THREE.Vector3(-0.3, headY - 0.42, -0.2), new THREE.Vector3(0.3, headY + 0.2, 0.2));
      }
      break;
    }
    case "companion": {
      const friend = buildCompanion(context, item);
      friend.group.rotation.y = 0.4;
      root.add(friend.group);
      ticks.push(friend.update);
      break;
    }
    case "aura": {
      const aura = buildAura(context, item);
      root.add(aura.group);
      ticks.push(aura.update);
      break;
    }
    case "background": {
      // The background's own stage is the picture: frame its dais.
      const marker = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 0.1), new THREE.MeshBasicMaterial({ visible: false }));
      marker.position.y = 0.55;
      root.add(marker);
      break;
    }
  }
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.geometry || !o.visible || (o as THREE.Points).isPoints) return;
    let visible = true;
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) visible = false;
    if (!visible && item.slot !== "background") return;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
    bounds.union(box);
  });
  if (bounds.isEmpty()) bounds.setFromCenterAndSize(new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(0.6, 0.6, 0.6));
  if (framed) bounds.copy(framed);
  if (item.slot === "aura") bounds.set(new THREE.Vector3(-0.7, 0, -0.5), new THREE.Vector3(0.7, 2.1, 0.5));
  return {
    root,
    bounds,
    update: (t, dt) => ticks.forEach((tick) => tick(t, dt)),
    dispose: () => disposeGeometries(root),
  };
}

/* ---------- framing ---------- */

function frameBox(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  w: number,
  h: number,
  dir: THREE.Vector3,
  aspect: number,
) {
  camera.aspect = aspect;
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const dist = Math.max(h / 2 / t, w / 2 / (t * aspect));
  camera.position.copy(target).addScaledVector(dir.clone().normalize(), dist);
  camera.lookAt(target);
  camera.near = Math.max(0.05, dist * 0.05);
  camera.far = 140;
  camera.updateProjectionMatrix();
}

function frame(camera: THREE.PerspectiveCamera, kind: ViewKind, aspect: number, character: CharacterHandle) {
  camera.fov = kind === "badge" ? 24 : 30;
  const top = character.height;
  if (kind === "badge") {
    // Head and shoulders.
    const head = top - 0.26;
    frameBox(camera, new THREE.Vector3(0, head - 0.03, 0), 0.62, 0.66, new THREE.Vector3(0, 0.06, 1), aspect);
  } else if (kind === "portrait") {
    // Head and body to the waist.
    frameBox(camera, new THREE.Vector3(0, top - 0.42, 0), 0.9, 0.95, new THREE.Vector3(0, 0.08, 1), aspect);
  } else {
    // The whole child on the dais, with room for a companion and a crown.
    const h = top + 0.12;
    frameBox(camera, new THREE.Vector3(0, h * 0.5 + 0.04, 0), aspect < 1 ? 1.36 : 1.6, h * 1.04, new THREE.Vector3(0, 0.12, 1), aspect);
  }
}

export const lanternLook: AvatarLook = {
  id: "lantern",
  name: "Lantern Night",
  tiers,
  setupRenderer(renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
  },
  buildCharacter,
  buildItem,
  buildStage: (kind, background, context) => buildStage(context, kind, background),
  frame,
  dispose() {
    disposeMaterials();
    disposeFx();
  },
};
