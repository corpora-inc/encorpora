/**
 * Lantern Night's companions (a friend that floats at the shoulder) and
 * auras (the glow-up: light round the whole child). Both live beside the
 * rig, not on it, and animate on their own. Auras are the most literal
 * glow: rings on the floor, columns of light, particles, prisms.
 */
import * as THREE from "three";
import type { ItemFor } from "../../../rewards/catalog";
import type { LookContext } from "../../look";
import {
  box,
  cyl,
  lathe,
  seeded,
  sphere,
  star,
  torus,
} from "../../kit/shapes";
import { glowSprite, groundGlow, sparkles } from "../../kit/fx";
import { BODY, FINE } from "./body";
import { mat, prismMat, pulse, shade } from "./materials";

type Ctx = LookContext;
export type Animated = {
  group: THREE.Group;
  update: (t: number, dt: number) => void;
};

/* ---------- companions ---------- */

function paperBird(context: Ctx, item: ItemFor<"companion">): Animated {
  const g = new THREE.Group();
  const paper = mat(context, { color: item.art.colors.main, rough: 0.7, side: THREE.DoubleSide });
  const fold = mat(context, { color: shade(item.art.colors.main, -0.1), rough: 0.7, side: THREE.DoubleSide });
  const beak = mat(context, { color: item.art.colors.second ?? "#ff8f6b", rough: 0.6 });
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const geometry = new THREE.BufferGeometry().setFromPoints([a, b, c]);
    geometry.computeVertexNormals();
    return geometry;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const body = new THREE.Mesh(tri(V(0, 0.02, 0.12), V(0, -0.03, -0.1), V(0, 0.05, -0.06)), paper);
  const keel = new THREE.Mesh(tri(V(0, 0.02, 0.12), V(0, -0.03, -0.1), V(0.0, -0.05, 0.0)), fold);
  const tail = new THREE.Mesh(tri(V(0, 0.05, -0.06), V(0, -0.03, -0.1), V(0, 0.1, -0.16)), fold);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 4), beak);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.02, 0.14);
  g.add(body, keel, tail, head);
  const wings: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(tri(V(0, 0.02, 0.06), V(0, 0.02, -0.07), V(side * 0.16, 0.05, -0.02)), side < 0 ? paper : fold);
    g.add(wing);
    wings.push(wing);
  }
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(FINE, 0.007), mat(context, { color: "#2a1a22" }));
    eye.position.set(s * 0.008, 0.03, 0.1);
    g.add(eye);
  }
  g.scale.setScalar(1.25);
  return {
    group: g,
    update: (t) => {
      const flap = Math.sin(t * 7) * 0.6;
      wings[0]!.rotation.z = flap;
      wings[1]!.rotation.z = -flap;
      g.position.y = Math.sin(t * 1.8) * 0.03;
    },
  };
}

function firefly(context: Ctx, item: ItemFor<"companion">): Animated {
  const g = new THREE.Group();
  const accent = item.art.colors.accent ?? "#fff27a";
  const bodyM = mat(context, { color: item.art.colors.main, rough: 0.5 });
  const lightM = mat(context, { color: accent, emissive: accent, glow: 2.2 });
  const head = new THREE.Mesh(sphere(FINE, 0.028), bodyM);
  head.position.z = 0.04;
  const thorax = new THREE.Mesh(sphere(FINE, 0.03, [1, 0.9, 1.1]), bodyM);
  const tailLight = new THREE.Mesh(sphere(BODY, 0.04, [1, 0.95, 1.35]), lightM);
  tailLight.position.z = -0.06;
  g.add(head, thorax, tailLight);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(sphere(FINE, 0.008), mat(context, { color: "#ffffff", emissive: "#ffffff", glow: 0.6 }));
    eye.position.set(s * 0.013, 0.01, 0.064);
    g.add(eye);
  }
  const wingM = mat(context, { color: "#e8f4ff", opacity: 0.5, rough: 0.2, side: THREE.DoubleSide });
  const wings: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(sphere(FINE, 1, [0.03, 0.004, 0.06]), wingM);
    w.position.set(s * 0.035, 0.03, -0.01);
    g.add(w);
    wings.push(w);
  }
  const halo = glowSprite(accent, 0.45, 0.8);
  halo.position.z = -0.06;
  g.add(halo);
  const glow = pulse(lightM, 1.6, 1.4, 3);
  g.scale.setScalar(1.3);
  return {
    group: g,
    update: (t) => {
      wings[0]!.rotation.z = Math.sin(t * 30) * 0.5;
      wings[1]!.rotation.z = -Math.sin(t * 30) * 0.5;
      g.position.set(Math.sin(t * 0.9) * 0.05, Math.sin(t * 2.3) * 0.04, Math.cos(t * 1.1) * 0.03);
      halo.material.opacity = 0.55 + 0.35 * Math.sin(t * 3);
      glow(t);
    },
  };
}

function cubeBot(context: Ctx, item: ItemFor<"companion">): Animated {
  const g = new THREE.Group();
  const c = item.art.colors;
  const accent = c.accent ?? "#43f0ff";
  const shellM = mat(context, { color: c.main, rough: 0.35, shiny: true });
  const screen = mat(context, { color: c.second ?? "#2a2350", rough: 0.2 });
  const light = mat(context, { color: accent, emissive: accent, glow: 2 });
  const head = new THREE.Mesh(box(BODY, 0.16, 0.13, 0.13), shellM);
  const face = new THREE.Mesh(box(FINE, 0.13, 0.09, 0.01), screen);
  face.position.z = 0.066;
  g.add(head, face);
  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(box(FINE, 0.022, 0.03, 0.006), light);
    e.position.set(s * 0.032, 0.006, 0.073);
    g.add(e);
    eyes.push(e);
  }
  const smile = new THREE.Mesh(torus(FINE, 0.018, 0.004, Math.PI, 0.6), light);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.02, 0.073);
  g.add(smile);
  const stalk = new THREE.Mesh(cyl(FINE, 0.006, 0.006, 0.06), shellM);
  stalk.position.y = 0.095;
  const bulb = new THREE.Mesh(sphere(FINE, 0.018), light);
  bulb.position.y = 0.13;
  g.add(stalk, bulb);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(cyl(FINE, 0.03, 0.03, 0.02), screen);
    ear.rotation.z = Math.PI / 2;
    ear.position.x = s * 0.088;
    g.add(ear);
  }
  const jet = glowSprite(accent, 0.22, 0.7);
  jet.position.y = -0.09;
  g.add(jet);
  const halo = glowSprite(accent, 0.3, 0.5);
  halo.position.y = 0.13;
  g.add(halo);
  return {
    group: g,
    update: (t) => {
      g.position.y = Math.sin(t * 2) * 0.03;
      g.rotation.z = Math.sin(t * 1.3) * 0.08;
      const blink = t % 3.7 < 0.12 ? 0.15 : 1;
      for (const e of eyes) e.scale.y = blink;
      jet.material.opacity = 0.5 + 0.3 * Math.sin(t * 12);
    },
  };
}

export function lanternFriend(context: Ctx, item: ItemFor<"companion">, face = true): Animated {
  const g = new THREE.Group();
  const c = item.art.colors;
  const accent = c.accent ?? "#ff9a3c";
  const bodyM = mat(context, { color: c.main, emissive: accent, glow: 1.5 });
  const capM = mat(context, { color: c.second ?? "#3b2a5a", rough: 0.5 });
  const body = new THREE.Mesh(lathe(FINE, [[0.0, -0.11], [0.08, -0.09], [0.12, 0.0], [0.08, 0.09], [0.0, 0.11]], 1, 1), bodyM);
  const capT = new THREE.Mesh(cyl(FINE, 0.05, 0.07, 0.04), capM);
  capT.position.y = 0.12;
  const capB = new THREE.Mesh(cyl(FINE, 0.07, 0.05, 0.03), capM);
  capB.position.y = -0.115;
  const loop = new THREE.Mesh(torus(FINE, 0.035, 0.009), mat(context, { color: "#ffc15a", metal: 0.7, rough: 0.3 }));
  loop.position.y = 0.17;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 5), mat(context, { color: "#d63a8f", rough: 0.6 }));
  tassel.position.y = -0.17;
  tassel.rotation.x = Math.PI;
  g.add(body, capT, capB, loop, tassel);
  if (face) {
    const ink = mat(context, { color: "#3b1d12" });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(sphere(FINE, 0.013, [1, 1.4, 0.6]), ink);
      e.position.set(s * 0.035, 0.012, 0.112);
      g.add(e);
    }
    const smile = new THREE.Mesh(torus(FINE, 0.02, 0.005, Math.PI), ink);
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.012, 0.115);
    g.add(smile);
  }
  const halo = glowSprite(accent, 0.75, 0.75);
  g.add(halo);
  if (context.settings.pointLights) {
    const light = new THREE.PointLight(accent, 1.4, 1.6, 1.8);
    g.add(light);
  }
  return {
    group: g,
    update: (t) => {
      g.rotation.z = Math.sin(t * 1.6 + 1) * 0.15;
      g.rotation.y = 0.5 + Math.sin(t * 0.5) * 0.3;
      g.position.y = Math.sin(t * 1.6) * 0.05;
      halo.material.opacity = 0.62 + 0.18 * Math.sin(t * 2.6);
    },
  };
}

function starWhale(context: Ctx, item: ItemFor<"companion">): Animated {
  const g = new THREE.Group();
  const c = item.art.colors;
  const accent = c.accent ?? "#ffe27a";
  const back = mat(context, { color: c.main, rough: 0.45 });
  const belly = mat(context, { color: c.second ?? "#9fd8ff", rough: 0.45 });
  const spot = mat(context, { color: accent, emissive: accent, glow: 1.8 });
  const whale = new THREE.Group();
  const body = new THREE.Mesh(lathe(BODY, [[0, -0.16], [0.06, -0.13], [0.085, -0.04], [0.08, 0.06], [0.05, 0.13], [0.02, 0.17], [0, 0.18]], 1, 1.1, 9), back);
  body.rotation.x = -Math.PI / 2;
  body.scale.set(1, 1, 0.85);
  const tummy = new THREE.Mesh(sphere(BODY, 1, [0.07, 0.04, 0.15]), belly);
  tummy.position.set(0, -0.035, 0.02);
  whale.add(body, tummy);
  const tail = new THREE.Group();
  tail.position.z = -0.17;
  for (const s of [-1, 1]) {
    const fluke = new THREE.Mesh(sphere(FINE, 1, [0.06, 0.01, 0.035]), back);
    fluke.position.set(s * 0.045, 0.01, -0.02);
    fluke.rotation.y = s * 0.5;
    tail.add(fluke);
  }
  whale.add(tail);
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(sphere(FINE, 1, [0.05, 0.008, 0.025]), belly);
    fin.position.set(s * 0.08, -0.04, 0.05);
    fin.rotation.z = s * 0.5;
    whale.add(fin);
    const eye = new THREE.Mesh(sphere(FINE, 0.011), mat(context, { color: "#1a1030" }));
    eye.position.set(s * 0.06, 0.0, 0.11);
    whale.add(eye);
  }
  const random = seeded(3);
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Mesh(star(FINE, 4, 0.016, 0.006, 0.005), spot);
    const a = (random() - 0.5) * 1.6;
    const z = -0.1 + random() * 0.2;
    s.position.set(Math.sin(a) * 0.08, 0.03 + Math.cos(a) * 0.05, z);
    s.lookAt(s.position.clone().multiplyScalar(3));
    whale.add(s);
  }
  g.add(whale);
  const sp = sparkles({
    count: 20 * context.settings.particles,
    radius: 0.06,
    height: 0.35,
    colors: [accent, "#ffffff", c.second ?? "#9fd8ff"],
    size: 0.05,
    speed: 0.4,
    swirl: 0.2,
    shape: "star",
    seed: 31,
    time: context.time,
    pixelRatio: context.pixelRatio,
  });
  sp.rotation.x = Math.PI / 2;
  sp.position.z = -0.14;
  whale.add(sp);
  const halo = glowSprite(accent, 0.5, 0.35);
  whale.add(halo);
  whale.scale.setScalar(1.25);
  return {
    group: g,
    update: (t) => {
      // A slow swim round the child.
      const a = t * 0.45;
      whale.position.set(Math.cos(a) * 0.12, Math.sin(t * 1.2) * 0.05, Math.sin(a) * 0.12);
      whale.rotation.y = -a + Math.PI;
      whale.rotation.z = Math.sin(t * 1.2) * 0.12;
      tail.rotation.x = Math.sin(t * 3) * 0.35;
    },
  };
}

export function buildCompanion(context: Ctx, item: ItemFor<"companion">): Animated {
  switch (item.art.shape) {
    case "paper-bird":
      return paperBird(context, item);
    case "firefly":
      return firefly(context, item);
    case "cube-bot":
      return cubeBot(context, item);
    case "lantern":
      return lanternFriend(context, item);
    case "star-whale":
      return starWhale(context, item);
  }
}

/* ---------- auras ---------- */

/** A column of light, banded and rising. */
function lightColumn(context: Ctx, a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, strength = 1) {
  const g = new THREE.CylinderGeometry(0.36, 0.62, 2.3, 6, 1, true);
  g.translate(0, 1.15, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: context.time,
      uA: { value: new THREE.Color(a) },
      uB: { value: new THREE.Color(b) },
      uS: { value: strength },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uS; uniform vec3 uA, uB; varying vec2 vUv;
      void main(){
        float bands = 0.5 + 0.5 * sin(vUv.y * 22.0 - uTime * 3.0);
        float a = pow(1.0 - vUv.y, 1.5) * (0.16 + 0.2 * bands) * uS;
        float edge = pow(abs(sin(vUv.x * 3.14159 * 6.0)), 30.0) * 0.12 * (1.0 - vUv.y) * uS;
        vec3 c = mix(uA, uB, vUv.y + 0.2 * sin(uTime + vUv.x * 6.28));
        gl_FragColor = vec4(c * (a + edge), a + edge);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  m.userData.own = true;
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 4;
  return mesh;
}

/** Crystal shards spiralling up round the child: one instanced draw. */
function shards(context: Ctx, count: number, radius: number, seed: number) {
  const n = Math.max(4, Math.round(count * context.settings.particles));
  const inst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05, 0), prismMat(context), n);
  inst.frustumCulled = false;
  const random = seeded(seed);
  const seeds = Array.from({ length: n }, () => [random(), random(), random()] as const);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const update = (t: number) => {
    seeds.forEach(([a, b, c], i) => {
      const life = (b + t * (0.06 + c * 0.05)) % 1;
      const ang = a * Math.PI * 2 + t * 0.7 + life * 3;
      const rr = radius + 0.12 * Math.sin(a * 20 + t);
      pos.set(Math.cos(ang) * rr, 0.08 + life * 2.0, Math.sin(ang) * rr);
      e.set(t * (1 + c), t * 2 + a * 10, 0);
      q.setFromEuler(e);
      const s = (0.6 + c * 0.9) * Math.min(1, Math.sin(Math.PI * life) * 2);
      sc.set(s * 0.8, s * 1.6, s * 0.8);
      m4.compose(pos, q, sc);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh: inst, update };
}

/** Thin rays turning slowly behind the child. */
function rays(context: Ctx, color: THREE.ColorRepresentation) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  m.userData.own = true;
  for (let i = 0; i < 10; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1.5), m);
    ray.geometry.translate(0, 0.75, 0);
    ray.rotation.z = (i / 10) * Math.PI * 2;
    g.add(ray);
  }
  g.position.set(0, 1.0, -0.35);
  g.renderOrder = 3;
  void context;
  return g;
}

export function buildAura(context: Ctx, item: ItemFor<"aura">): Animated {
  const g = new THREE.Group();
  const c = item.art.colors;
  const accent = c.accent ?? c.main;
  const updates: ((t: number) => void)[] = [];
  const particles = (count: number, options: Partial<Parameters<typeof sparkles>[0]>) => {
    const sp = sparkles({
      count: count * context.settings.particles,
      radius: 0.5,
      height: 1.9,
      colors: [c.main, accent, "#ffffff"],
      size: 0.08,
      time: context.time,
      pixelRatio: context.pixelRatio,
      ...options,
    });
    g.add(sp);
    return sp;
  };
  switch (item.art.shape) {
    case "soft-glow": {
      g.add(groundGlow(accent, 0.8, context.time, 0.6));
      const halo = glowSprite(c.main, 2.1, 0.32);
      halo.position.set(0, 0.95, -0.25);
      g.add(halo);
      updates.push((t) => (halo.material.opacity = 0.26 + 0.08 * Math.sin(t * 1.4)));
      particles(10, { shape: "dot", speed: 0.08, size: 0.06, radius: 0.55, fill: 1 });
      break;
    }
    case "fireflies": {
      g.add(groundGlow(accent, 0.85, context.time, 0.8));
      particles(34, { shape: "dot", speed: 0.06, swirl: 0.25, size: 0.085, radius: 0.62, fill: 0.9, colors: [c.main, accent] });
      const halo = glowSprite(accent, 1.6, 0.18);
      halo.position.set(0, 0.9, -0.3);
      g.add(halo);
      break;
    }
    case "crystal-column": {
      g.add(lightColumn(context, c.main, c.second ?? accent));
      const s = shards(context, 16, 0.5, 4);
      g.add(s.mesh);
      updates.push(s.update);
      particles(30, { shape: "diamond", speed: 0.2, size: 0.09, colors: [c.main, c.second ?? accent, "#ffffff"] });
      g.add(groundGlow(c.main, 0.95, context.time, 1));
      break;
    }
    case "prism": {
      g.add(lightColumn(context, c.main, c.second ?? accent, 1.25));
      const s = shards(context, 26, 0.56, 9);
      g.add(s.mesh);
      updates.push(s.update);
      const r = rays(context, c.main);
      g.add(r);
      updates.push((t) => (r.rotation.z = t * 0.15));
      particles(44, { shape: "star", speed: 0.24, size: 0.1, colors: [c.main, c.second ?? accent, accent, "#ffffff"] });
      g.add(groundGlow(c.main, 1.05, context.time, 1.2));
      const halo = glowSprite(c.main, 2.4, 0.3);
      halo.position.set(0, 1.0, -0.4);
      g.add(halo);
      break;
    }
  }
  return { group: g, update: (t) => updates.forEach((u) => u(t)) };
}

