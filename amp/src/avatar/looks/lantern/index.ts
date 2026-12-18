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
import { bakeStatic, disposeGeometries, seeded, sphere } from "../../kit/shapes";
import { disposeFx, glowSprite, sparkles } from "../../kit/fx";
import { buildFace, buildRig, HEAD, skinSpec, type Rig } from "./body";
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

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Stars that burst from the chest when something new goes on. */
function burst(context: LookContext) {
  const n = 28;
  const random = seeded(77);
  const dir = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const palette = ["#ffd76a", "#43f0ff", "#ff7ad9", "#ffffff"].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    const u = random() * Math.PI * 2;
    const v = Math.acos(2 * random() - 1);
    const s = 0.6 + random() * 0.5;
    dir.set([Math.sin(v) * Math.cos(u) * s, Math.abs(Math.cos(v)) * s * 0.9 + 0.2, Math.sin(v) * Math.sin(u) * s * 0.6 + 0.25], i * 3);
    const c = palette[i % palette.length]!;
    col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(dir, 3));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  const progress = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms: { uP: progress, uPR: context.pixelRatio },
    vertexShader: /* glsl */ `
      attribute vec3 aColor; uniform float uP, uPR; varying vec3 vC; varying float vA;
      void main(){
        float e = 1.0 - pow(1.0 - uP, 3.0);
        vec3 p = position * e * 0.75;
        p.y -= uP * uP * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vC = aColor; vA = 1.0 - smoothstep(0.55, 1.0, uP);
        gl_PointSize = 0.09 * uPR * (300.0 / -mv.z) * (1.0 - 0.4 * uP);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float arms = max(smoothstep(0.18, 0.0, abs(p.x)) * (1.0 - abs(p.y)), smoothstep(0.18, 0.0, abs(p.y)) * (1.0 - abs(p.x)));
        float a = clamp(arms * 1.3 + pow(max(0.0, 1.0 - length(p) * 2.2), 1.5), 0.0, 1.0) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vC * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  m.userData.own = true;
  const points = new THREE.Points(g, m);
  points.renderOrder = 7;
  points.frustumCulled = false;
  points.visible = false;
  return { points, progress };
}

type Dressed = { rig: Rig; extras: Animated[] };

/** A child in an outfit, before baking. */
function dress(context: LookContext, outfit: Outfit, small = false): Dressed {
  const rig = buildRig(context, outfit.skin, outfit.build);
  buildFace(context, rig, outfit.face, browColor(outfit.hair));
  buildHair(context, rig, outfit.hair);
  wearBottom(context, rig, outfit.bottom);
  wearTop(context, rig, outfit.top);
  wearShoes(context, rig, outfit.shoes);
  if (outfit.headwear) wearHeadwear(context, rig, outfit.headwear);
  if (outfit.accessory) wearAccessory(context, rig, outfit.accessory);
  const extras: Animated[] = [];
  if (outfit.companion && !small) {
    const friend = buildCompanion(context, outfit.companion);
    const anchor = new THREE.Group();
    anchor.position.set(-0.44, rig.dims.hipY + rig.dims.neckY + 0.12, 0.12);
    anchor.add(friend.group);
    rig.world.add(anchor);
    extras.push(friend);
  }
  if (outfit.aura && !small) {
    const aura = buildAura(context, outfit.aura);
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
  return { rig, extras };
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
  const { rig, extras } = dress(context, outfit, kind === "badge");
  bake(rig);
  const d = rig.dims;
  const root = new THREE.Group();
  root.position.y = DAIS_TOP;
  root.add(rig.root);
  const pop = burst(context);
  pop.points.position.y = d.hipY + d.shoulderY * 0.7;
  root.add(pop.points);
  const height = DAIS_TOP + d.hipY + d.neckY + 0.02 + d.headY + rig.crown.y;
  const armRest = 0.1 + 0.07 * d.b;
  const legLength = d.kneeDrop + d.ankleDrop;
  let reaction: { start: number; size: "small" | "big" } | null = null;
  let blinkAt = 1.2;
  let blinkTwice = false;
  let last = 0;

  const animate = (t: number, dt: number, still: boolean) => {
    const breath = still ? 0 : Math.sin(t * 2.1);
    const shift = still ? 0.25 : Math.sin(t * 0.72);
    const dx = 0.016 * shift;
    rig.torso.scale.set(1 + 0.006 * breath, 1 + 0.011 * breath, 1 + 0.008 * breath);
    rig.pelvis.position.set(dx, d.hipY, 0);
    rig.pelvis.rotation.z = -0.025 * shift;
    rig.torso.rotation.z = 0.045 * shift;
    // Weight on one foot: the legs angle to keep the feet planted, and the
    // free knee softens.
    for (const [leg, side] of [[rig.legL, -1], [rig.legR, 1]] as const) {
      leg.root.rotation.z = -dx / legLength + 0.025 * shift;
      const free = side < 0 ? Math.max(0, shift) : Math.max(0, -shift);
      leg.mid.rotation.x = 0.16 * free;
      leg.root.rotation.x = -0.07 * free;
      leg.end.rotation.x = -(leg.mid.rotation.x + leg.root.rotation.x);
      leg.end.rotation.z = -(leg.root.rotation.z + rig.pelvis.rotation.z);
    }
    rig.head.rotation.set(
      still ? -0.03 : Math.sin(t * 0.8) * 0.04 - 0.02,
      still ? 0.12 : Math.sin(t * 0.41) * 0.2 + Math.sin(t * 1.3) * 0.035,
      still ? 0.02 : -0.035 * shift + Math.sin(t * 0.6 + 1) * 0.03,
    );
    rig.armL.root.rotation.set(Math.sin(t * 0.72) * 0.05, 0, -armRest - 0.02 * breath - 0.03 * shift);
    rig.armR.root.rotation.set(-Math.sin(t * 0.72) * 0.05, 0, armRest + 0.02 * breath - 0.03 * shift);
    rig.armL.mid.rotation.x = -0.14 - 0.04 * Math.sin(t * 0.9);
    rig.armR.mid.rotation.x = -0.14 - 0.04 * Math.sin(t * 0.9 + 1);
    rig.root.position.y = 0;

    // Blink, now and then twice.
    let open = 1;
    if (!still) {
      const tb = t % 4.2;
      if (tb > blinkAt && tb < blinkAt + 0.13) open = 0.1;
      if (blinkTwice && tb > blinkAt + 0.26 && tb < blinkAt + 0.37) open = 0.1;
      if (tb < last % 4.2) {
        blinkAt = 0.8 + ((t * 7.3) % 2.6);
        blinkTwice = (t * 13.1) % 1 < 0.25;
      }
    }
    for (const eye of rig.face.eyes) eye.scale.y = open;

    // The happy reaction: a crouch, a hop with both arms up, a big smile,
    // a burst of stars; a try-on gets a little bounce.
    let happy = false;
    if (reaction) {
      const big = reaction.size === "big";
      const span = big ? 1.25 : 0.75;
      const p = (t - reaction.start) / span;
      if (p >= 1 || p < 0) {
        reaction = null;
        pop.points.visible = false;
      } else {
        happy = p < (big ? 0.88 : 0.8);
        if (big) {
          const crouch = p < 0.16 ? Math.sin((Math.PI * p) / 0.16) : 0;
          const hop = p > 0.16 && p < 0.58 ? Math.sin((Math.PI * (p - 0.16)) / 0.42) : 0;
          const land = p > 0.58 && p < 0.72 ? Math.sin((Math.PI * (p - 0.58)) / 0.14) : 0;
          rig.root.position.y = hop * 0.1 - crouch * 0.03 - land * 0.018;
          for (const leg of [rig.legL, rig.legR]) {
            leg.mid.rotation.x += (crouch + land * 0.6) * 0.35;
            leg.root.rotation.x -= (crouch + land * 0.6) * 0.18;
            leg.end.rotation.x = -(leg.mid.rotation.x + leg.root.rotation.x);
          }
          const up = smooth(0.08, 0.3, p) * (1 - smooth(0.7, 1, p));
          rig.armL.root.rotation.z -= up * 2.25;
          rig.armR.root.rotation.z += up * 2.25;
          rig.armL.mid.rotation.x -= up * 0.35;
          rig.armR.mid.rotation.x -= up * 0.35;
          rig.head.rotation.x -= up * 0.14;
          rig.head.rotation.y *= 1 - up;
          pop.points.visible = p > 0.18;
          pop.progress.value = smooth(0.18, 1, p);
        } else {
          const b = Math.sin(Math.PI * p);
          rig.root.position.y = b * 0.035;
          rig.armL.root.rotation.z -= b * 0.4;
          rig.armR.root.rotation.z += b * 0.4;
          rig.head.rotation.z += b * 0.08;
        }
      }
    }
    rig.face.idle.visible = !happy;
    rig.face.happy.visible = happy;
    last = t;
    for (const tick of rig.tick) tick(t, dt);
    for (const extra of extras) extra.update(t, dt);
  };
  animate(0, 0, true);
  return {
    root,
    height,
    update: (t, dt) => animate(t, dt, false),
    pose: (t) => {
      if (reaction && t - reaction.start > 1.3) reaction = null;
      animate(t, 0, true);
    },
    react: (size) => {
      reaction = { start: context.time.value, size };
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
