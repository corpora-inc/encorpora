/**
 * Bloom: a soft, warm, animated-film look. Smooth rounded forms, a big
 * expressive face, materials that read as what they are (skin warm where
 * light passes through, cloth with a velvet sheen, hair with a band of
 * shine), light from behind on every edge, a contact shadow under the
 * feet, and stages that fall away into coloured haze.
 *
 * This module implements `AvatarLook` (../../look.ts); its flat half is
 * ./flat.ts. The tiers differ for real: fewer segments on every form and
 * cheaper materials on low (materials.ts), fewer halos and particles.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { ItemFor, RewardItem, Slot } from "../../../rewards/catalog";
import { catalogItem } from "../../../rewards/catalog";
import type { Outfit } from "../../../rewards/outfit";
import type { AvatarLook, CharacterHandle, ItemHandle, LookContext, Tier, TierSettings, ViewKind } from "../../look";
import { bakeStatic, disposeGeometries } from "../../kit/shapes";
import { blobShadow, disposeFx, glowSprite, sparkles } from "../../kit/fx";
import { browColor, buildFace, buildRig, skinSpec, type Rig } from "./body";
import { ball, disposeForms } from "./forms";
import { makePuppet } from "./puppet";
import { buildHair } from "./hair";
import { accessoryAlone, buildHeadwear, shoePair, wearAccessory, wearBottom, wearHeadwear, wearShoes, wearTop } from "./wear";
import { buildAura, buildCompanion, type Animated } from "./extras";
import { buildStage, DAIS_TOP, environment } from "./stage";
import { disposeMaterials, facets, mat, P } from "./materials";

const tiers: Record<Tier, TierSettings> = {
  high: { pixelRatio: 2, particles: 1, pbr: true, pointLights: true, antialias: true },
  medium: { pixelRatio: 1.5, particles: 0.6, pbr: true, pointLights: false, antialias: false },
  low: { pixelRatio: 1, particles: 0.3, pbr: false, pointLights: false, antialias: false },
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
  const friend = new THREE.Group();
  friend.name = "dangle:friend";
  const d = rig.dims;
  friend.position.set(-0.42, d.hipY + d.neckY + 0.1, 0.14);
  rig.world.add(friend);
  rig.keep.add(friend);
  const hasFriend = !!outfit.companion && !small;
  if (outfit.companion && !small) {
    const companion = buildCompanion(context, outfit.companion);
    companion.group.traverse((o) => (o.userData.slot = "companion"));
    friend.add(companion.group);
    extras.push(companion);
    rig.dangles.push({ node: friend, kind: "follow", stiffness: 24, damping: 5, gain: 1, limit: 0.16 });
  }
  if (outfit.aura && !small) {
    const aura = buildAura(context, outfit.aura);
    aura.group.traverse((o) => (o.userData.slot = "aura"));
    rig.world.add(aura.group);
    extras.push(aura);
  }
  if (outfit.skin.art.glow > 0) {
    const accent = outfit.skin.art.colors.accent ?? "#ffffff";
    rig.world.add(
      sparkles({
        count: 16 * context.settings.particles,
        radius: 0.34,
        height: 1.4,
        colors: [accent, "#ffffff"],
        size: 0.045,
        speed: 0.12,
        shape: "star",
        seed: 41,
        time: context.time,
        pixelRatio: context.pixelRatio,
      }),
    );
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
  for (const group of all) bakeStatic(group, new Set<THREE.Object3D>([...rig.keep, rig.world, ...all.filter((g) => g !== group)]));
}

/** Where the child touches the ground: one soft shadow under the body and
 * one under each foot, on the floor whatever the child does. A hop lifts
 * the body away and the shadow spreads and fades. */
function groundShadows(rig: Rig) {
  const group = new THREE.Group();
  const body = blobShadow(0.42, 0.34, P.shadow);
  body.scale.set(1, 1, 0.72);
  group.add(body);
  const feet = [rig.legL, rig.legR].map(() => {
    const s = blobShadow(0.11, 0.42, P.shadow);
    s.scale.set(0.9, 1, 1.4);
    group.add(s);
    return s;
  });
  const local = new THREE.Vector3();
  const update = (parent: THREE.Object3D) => {
    parent.updateMatrixWorld(true);
    const lift = Math.max(0, rig.root.position.y);
    body.position.set(rig.pelvis.position.x + rig.root.position.x, 0.002, rig.root.position.z);
    body.scale.set(1 + lift * 1.2, 1, 0.72 * (1 + lift * 1.2));
    (body.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.34 / (1 + lift * 5);
    for (const [i, leg] of [rig.legL, rig.legR].entries()) {
      leg.end.getWorldPosition(local);
      parent.worldToLocal(local);
      const above = Math.max(0, local.y - (rig.dims.ground - 0.0));
      const s = feet[i]!;
      s.position.set(local.x, 0.003, local.z + 0.03);
      (s.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.42 / (1 + above * 14);
      s.scale.set(0.9 * (1 + above * 2), 1, 1.4 * (1 + above * 2));
    }
  };
  return { group, update };
}

function buildCharacter(outfit: Outfit, context: LookContext, kind?: ViewKind): CharacterHandle {
  const { rig, extras, friend, hasFriend } = dress(context, outfit, kind === "badge");
  bake(rig);
  const d = rig.dims;
  const root = new THREE.Group();
  root.position.y = DAIS_TOP;
  root.add(rig.root);
  rig.root.position.y = 0;
  // The sole is `ground` below the ankle: stand the child on the dais.
  const shadows = groundShadows(rig);
  shadows.group.position.y = 0;
  root.add(shadows.group);
  const height = DAIS_TOP + d.hipY + d.neckY + 0.015 + d.headY + rig.crown.y;
  const puppet = makePuppet(rig, friend, hasFriend);
  return {
    root,
    height,
    puppet,
    update: (t, dt) => {
      for (const tick of rig.tick) tick(t, dt);
      for (const extra of extras) extra.update(t, dt);
      shadows.update(root);
    },
    dispose: () => disposeGeometries(root),
  };
}

/* ---------- one item alone ---------- */

/** An outfit for showing one item: the defaults, the given skin. */
function mannequin(skin: RewardItem, item: RewardItem): Outfit {
  const pick = <S extends RewardItem["slot"]>(slot: S, id: string) => (item.slot === slot ? item : catalogItem(id)) as ItemFor<S>;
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

/** Hide the body's skin, keeping the clothes: a top on no one. */
function onlyClothes(rig: Rig, context: LookContext) {
  const skin = mat(context, skinSpec(rig.skin));
  const drop: THREE.Object3D[] = [];
  rig.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.material === skin) drop.push(mesh);
  });
  for (const o of drop) o.removeFromParent();
  rig.skull.visible = false;
}

function buildItem(item: RewardItem, skin: RewardItem, context: LookContext): ItemHandle {
  const root = new THREE.Group();
  const ticks: ((t: number, dt: number) => void)[] = [];
  const outfit = mannequin(skin, item);
  let framed: THREE.Box3 | null = null;
  const head = () => {
    const { rig } = dress(context, outfit);
    for (const part of [rig.legL.root, rig.legR.root, rig.armL.root, rig.armR.root]) part.visible = false;
    rig.torso.children.forEach((c) => {
      if (c !== rig.neck) c.visible = false;
    });
    rig.pelvis.children.forEach((c) => {
      if (c !== rig.torso) c.visible = false;
    });
    rig.root.position.y = -(rig.dims.hipY + rig.dims.neckY + 0.015 + rig.dims.headY);
    const holder = new THREE.Group();
    holder.add(rig.root);
    ticks.push(...rig.tick);
    return { holder, rig };
  };
  switch (item.slot) {
    case "skin": {
      const pebble = new THREE.Mesh(ball(facets(context, "head"), 0.2, [1, 0.86, 0.9]), mat(context, skinSpec(item.art.colors.main)));
      pebble.rotation.set(0.3, 0.5, 0);
      root.add(pebble);
      if (item.art.glow > 0) root.add(glowSprite(item.art.colors.accent ?? "#ffffff", 0.7, 0.4));
      break;
    }
    case "face":
    case "hair": {
      const { holder } = head();
      holder.rotation.y = item.slot === "hair" ? 0.45 : 0.12;
      root.add(holder);
      break;
    }
    case "build": {
      const { rig } = dress(context, outfit);
      rig.root.rotation.y = 0.25;
      root.add(rig.root);
      break;
    }
    case "headwear": {
      const hat = buildHeadwear(context, item, 0.172, ticks);
      hat.rotation.set(0.2, 0.35, 0);
      root.add(hat);
      break;
    }
    case "top":
    case "bottom": {
      const { rig } = dress(context, outfit);
      onlyClothes(rig, context);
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
      const alone = accessoryAlone(context, item, 0.172);
      if (alone) {
        alone.rotation.y += 0.35;
        root.add(alone);
      } else {
        const worn = dress(context, { ...outfit, accessory: item as ItemFor<"accessory"> });
        const r = worn.rig;
        r.legL.root.visible = r.legR.root.visible = false;
        r.armL.mid.visible = r.armR.mid.visible = false;
        r.root.rotation.y = 0.3;
        root.add(r.root);
        ticks.push(...r.tick);
        const headY = r.dims.hipY + r.dims.neckY + 0.015 + r.dims.headY;
        framed = new THREE.Box3(new THREE.Vector3(-0.28, headY - 0.4, -0.2), new THREE.Vector3(0.28, headY + 0.2, 0.2));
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
    if (!mesh.geometry || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) return;
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible && item.slot !== "background") return;
    mesh.geometry.computeBoundingBox();
    bounds.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
  });
  if (bounds.isEmpty()) bounds.setFromCenterAndSize(new THREE.Vector3(0, 0.3, 0), new THREE.Vector3(0.6, 0.6, 0.6));
  if (framed) bounds.copy(framed);
  if (item.slot === "aura") bounds.set(new THREE.Vector3(-0.7, 0, -0.5), new THREE.Vector3(0.7, 2.0, 0.5));
  return {
    root,
    bounds,
    update: (t, dt) => ticks.forEach((tick) => tick(t, dt)),
    dispose: () => disposeGeometries(root),
  };
}

/* ---------- framing ---------- */

function frameBox(camera: THREE.PerspectiveCamera, target: THREE.Vector3, w: number, h: number, dir: THREE.Vector3, aspect: number) {
  camera.aspect = aspect;
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const dist = Math.max(h / 2 / t, w / 2 / (t * aspect));
  camera.position.copy(target).addScaledVector(dir.clone().normalize(), dist);
  camera.lookAt(target);
  camera.near = Math.max(0.05, dist * 0.05);
  camera.far = 120;
  camera.updateProjectionMatrix();
}

function frame(camera: THREE.PerspectiveCamera, kind: ViewKind, aspect: number, character: CharacterHandle) {
  camera.fov = kind === "badge" ? 24 : 30;
  const top = character.height;
  if (kind === "badge") {
    const head = top - 0.22;
    frameBox(camera, new THREE.Vector3(0, head - 0.03, 0), 0.56, 0.58, new THREE.Vector3(0, 0.05, 1), aspect);
  } else if (kind === "portrait") {
    frameBox(camera, new THREE.Vector3(0, top - 0.33, 0), 0.8, 0.8, new THREE.Vector3(0, 0.07, 1), aspect);
  } else {
    // The whole child on the dais, with room for a companion and a crown.
    const h = top + 0.1;
    // A tall stage needs less width around the child, so the child fills
    // it; a companion floating beside the child needs room for itself.
    const w = character.puppet.friend ? (aspect < 1 ? 1.34 : 1.5) : aspect < 0.7 ? 1.0 : aspect < 1 ? 1.24 : 1.5;
    frameBox(camera, new THREE.Vector3(0, h * 0.5 + 0.03, 0), w, h * 1.04, new THREE.Vector3(0, 0.14, 1), aspect);
  }
}

export const bloomLook: AvatarLook = {
  id: "bloom",
  name: "Bloom",
  tiers,
  setupRenderer(renderer) {
    // Neutral tone mapping keeps skin tones true from the darkest to the
    // lightest.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    // Made by this renderer: a texture belongs to one WebGL context.
    environment.map?.dispose();
    const pmrem = new THREE.PMREMGenerator(renderer);
    environment.map = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  },
  buildCharacter,
  buildItem,
  buildStage: (kind, background, context) => buildStage(context, kind, background),
  frame,
  dispose() {
    disposeMaterials();
    disposeFx();
    disposeForms();
    environment.map?.dispose();
    environment.map = null;
  },
};
