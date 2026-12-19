/**
 * Bloom's stages: the place around the child, from the background item.
 *
 * Every stage is built the same way, so a child always reads clearly in
 * front of it: a soft round dais under a warm key light; behind it, layers
 * that fade into coloured haze with distance (near props, far silhouettes,
 * a gradient sky); out-of-focus lights floating at several depths; and rim
 * lights from behind that draw the child's edge. Each place changes the
 * colours and the props, not the light that flatters a face.
 */
import * as THREE from "three";
import type { RewardItem } from "../../../rewards/catalog";
import type { LookContext, StageHandle, ViewKind } from "../../look";
import { glowSprite, groundGlow, skyDome, sparkles } from "../../kit/fx";
import { bakeStatic, seeded } from "../../kit/shapes";
import { ball, limb, ring, turned } from "./forms";
import { facets, mat, rimLight, shade } from "./materials";

/** The dais's top: the child's feet stand here. */
export const DAIS_TOP = 0.12;

/** The room light, made once per renderer (index.ts `setupRenderer`):
 * soft reflections on every lit surface, high and medium tiers. */
export const environment: { map: THREE.Texture | null } = { map: null };

type Mood = {
  sky: { top: string; mid: string; bottom: string };
  haze: string;
  floorNear: string;
  floorFar: string;
  dais: string;
  daisRim: string;
  key: string;
  rimA: string;
  rimB: string;
  hemi: [string, string];
  bokeh: string[];
  /** The rim light's tint on skin and cloth (materials.ts). */
  edge: string;
};

function mood(shape: string, main: string, second: string, accent: string): Mood {
  const base: Mood = {
    sky: { top: shade(main, -0.06).getStyle(), mid: second, bottom: shade(second, -0.1).getStyle() },
    haze: shade(second, -0.04).getStyle(),
    floorNear: shade(main, 0.1).getStyle(),
    floorFar: shade(second, -0.08).getStyle(),
    dais: shade(main, 0.2).getStyle(),
    daisRim: accent,
    key: "#fff0e2",
    rimA: accent,
    rimB: shade(second, 0.25).getStyle(),
    hemi: [shade(second, 0.3).getStyle(), shade(main, -0.05).getStyle()],
    bokeh: [accent, "#ffe7c2", shade(second, 0.3).getStyle()],
    edge: new THREE.Color(accent).lerp(new THREE.Color("#ffffff"), 0.55).getStyle(),
  };
  switch (shape) {
    case "night-market":
      return {
        ...base,
        sky: { top: "#110d2e", mid: "#57387a", bottom: "#3a2752" },
        haze: "#3e2b5a",
        floorNear: "#523c70",
        floorFar: "#3e2b5a",
        dais: "#f3dcc8",
        daisRim: "#ffc477",
        key: "#fff1e0",
        rimA: "#ffb36b",
        rimB: "#a98cff",
        hemi: ["#e2d8f6", "#6a4a58"],
        bokeh: ["#ffc477", "#ff8fa8", "#ffe6b8", "#b9a2ff"],
        edge: "#ffe2c8",
      };
    case "crystal-cave":
      return { ...base, key: "#f2f6ff", edge: "#d8f4ff" };
    case "aurora":
      return { ...base, key: "#f6fbff", edge: "#d8fff1" };
    case "lantern-festival":
      return { ...base, key: "#fff0dc", edge: "#ffe0bd" };
    case "galaxy":
      return { ...base, key: "#f4f0ff", edge: "#e6dcff" };
    default:
      return base;
  }
}

/** A floor that fades from lit near the dais to the haze far away. */
function floor(near: string, far: string) {
  const g = new THREE.CircleGeometry(30, 64);
  g.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { uNear: { value: new THREE.Color(near) }, uFar: { value: new THREE.Color(far) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uNear, uFar; varying vec3 vW;
      void main(){
        float d = length(vW.xz - vec2(0.0, -0.4));
        vec3 c = mix(uNear, uFar, smoothstep(0.6, 9.0, d));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  material.userData.own = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = -5;
  return mesh;
}

/** Out-of-focus lights: soft discs at several depths, drifting slowly. */
function bokeh(scene: THREE.Scene, colors: string[], count: number, seed: number, updates: ((t: number) => void)[]) {
  const rand = seeded(seed);
  for (let i = 0; i < count; i++) {
    const color = colors[i % colors.length]!;
    const depth = 2.5 + rand() * 7;
    const size = 0.16 + depth * 0.06 + rand() * 0.15;
    const s = glowSprite(color, size, 0.22 + rand() * 0.25);
    const x = (rand() * 2 - 1) * (1.2 + depth * 0.7);
    const y = 0.6 + rand() * (1.4 + depth * 0.3);
    s.position.set(x, y, -depth);
    const phase = rand() * Math.PI * 2;
    const speed = 0.15 + rand() * 0.25;
    updates.push((t) => {
      s.position.y = y + Math.sin(t * speed + phase) * 0.06;
      s.position.x = x + Math.cos(t * speed * 0.7 + phase) * 0.05;
    });
    scene.add(s);
  }
}

/** A night market behind the child: stalls with scalloped awnings fading
 * into the haze, strings of warm lights overhead. */
function market(context: LookContext, scene: THREE.Group, m: Mood, updates: ((t: number) => void)[]) {
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  const rand = seeded(7);
  const awnings = ["#ff8f8f", "#ffc477", "#8fd3c7", "#b9a2ff", "#ff9fc4"];
  const wood = mat(context, { color: "#5b3b4f", stuff: "plastic", rough: 0.8 });
  const stalls: [number, number, number][] = [
    [-2.4, -3.2, 0.35], [2.5, -3.4, -0.35], [-4.6, -5.6, 0.25], [4.8, -5.8, -0.25], [0, -7.5, 0], [-7.2, -8.5, 0.3], [7.4, -8.6, -0.3],
  ];
  for (const [i, [x, z, turn]] of stalls.entries()) {
    const stall = new THREE.Group();
    stall.position.set(x, 0, z);
    stall.rotation.y = turn;
    const w = 1.5 + rand() * 0.4;
    // Counter and posts.
    const counter = new THREE.Mesh(ball(BODY, 1, [w * 0.5, 0.42, 0.32]), mat(context, { color: shade("#6b4a62", rand() * 0.06), stuff: "plastic", rough: 0.75 }));
    counter.position.y = 0.42;
    stall.add(counter);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(limb(FINE, 0.035, 0.035, 1.7), wood);
      post.position.set(s * w * 0.46, 0, 0.1);
      stall.add(post);
    }
    // A scalloped awning: a striped, puffed roof.
    const color = awnings[i % awnings.length]!;
    const roof = new THREE.Mesh(turned(BODY, [[0.0, 0.4], [0.5, 0.33], [0.92, 0.12], [1.0, 0.0], [0.94, -0.06], [0.0, -0.06]], 0.55, 1.2), mat(context, { color, stuff: "cloth" }));
    roof.scale.set(w * 0.62, 0.9, 1);
    roof.position.y = 1.72;
    stall.add(roof);
    const trim = new THREE.Mesh(ring(FINE, 1, 0.045, [w * 0.6, 1, 0.55]), mat(context, { color: "#fff3e6", stuff: "cloth" }));
    trim.position.y = 1.72;
    stall.add(trim);
    // A warm lamp under each awning.
    const lamp = new THREE.Mesh(ball(FINE, 0.07), mat(context, { color: "#fff0c8", emissive: "#ffc477", glow: 2.2, stuff: "plastic" }));
    lamp.position.set(0, 1.52, 0.25);
    stall.add(lamp);
    const halo = glowSprite("#ffc477", 0.9, 0.5);
    halo.position.copy(lamp.position);
    stall.add(halo);
    scene.add(stall);
  }
  // Strings of lights across the market, sagging between poles.
  const bulb = mat(context, { color: "#fff4d6", emissive: "#ffcf86", glow: 2.6, stuff: "plastic" });
  const strings: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-4.5, 3.0, -2.2), new THREE.Vector3(4.5, 3.0, -2.6)],
    [new THREE.Vector3(-5.5, 3.3, -4.8), new THREE.Vector3(5.5, 3.4, -5.2)],
  ];
  // Halos cost a draw each: every bulb on high, every other on medium,
  // none on low (the bulbs still glow).
  const every = context.tier === "high" ? 1 : context.tier === "medium" ? 2 : 0;
  for (const [a, b] of strings) {
    const n = 18;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = a.clone().lerp(b, u);
      p.y -= Math.sin(u * Math.PI) * 0.55;
      const bulbMesh = new THREE.Mesh(ball(FINE, 0.035, [1, 1, 1], 0.5), bulb);
      bulbMesh.position.copy(p);
      scene.add(bulbMesh);
      if (!every || i % every) continue;
      const glow = glowSprite(i % 3 === 0 ? "#ff9fb8" : "#ffd28f", 0.34, 0.55);
      glow.position.copy(p);
      const phase = i * 1.7;
      updates.push((t) => {
        (glow.material as THREE.SpriteMaterial).opacity = 0.42 + 0.14 * Math.sin(t * 1.3 + phase);
      });
      scene.add(glow);
    }
  }
}

/** Rounded crystals, for the cave. */
function crystals(context: LookContext, scene: THREE.Group, m: Mood) {
  const rand = seeded(11);
  const FINE = facets(context, "fine");
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI - Math.PI;
    const r = 3 + rand() * 4;
    const h = 0.6 + rand() * 1.8;
    const c = new THREE.Mesh(limb(FINE, 0.16 + rand() * 0.12, 0.02, h), mat(context, { color: m.daisRim, emissive: m.daisRim, glow: 0.5, stuff: "gloss", opacity: 0.85 }));
    c.position.set(Math.cos(a) * r, 0, Math.sin(a) * r - 1);
    c.rotation.z = (rand() - 0.5) * 0.5;
    scene.add(c);
  }
}

/** Paper lanterns that rise slowly, for the festival. */
function lanterns(context: LookContext, scene: THREE.Group, m: Mood, updates: ((t: number) => void)[]) {
  const rand = seeded(5);
  const FINE = facets(context, "fine");
  const paper = mat(context, { color: "#ffd9a0", emissive: m.daisRim, glow: 1.4, stuff: "plastic" });
  for (let i = 0; i < 16; i++) {
    const l = new THREE.Mesh(ball(FINE, 0.12 + rand() * 0.08, [1, 1.25, 1]), paper);
    const x = (rand() * 2 - 1) * 6;
    const z = -2.5 - rand() * 7;
    const y0 = rand() * 5;
    const speed = 0.08 + rand() * 0.08;
    const halo = glowSprite(m.daisRim, 0.9, 0.45);
    l.add(halo);
    updates.push((t) => {
      l.position.set(x + Math.sin(t * 0.3 + i) * 0.15, 0.5 + ((y0 + t * speed) % 5.5), z);
    });
    scene.add(l);
  }
}

export function buildStage(context: LookContext, kind: ViewKind | "item", background: RewardItem | undefined): StageHandle {
  const shape = background?.slot === "background" ? background.art.shape : "night-market";
  const colors = background?.art.colors;
  const m = mood(shape, colors?.main ?? "#1b1640", colors?.second ?? "#5a3a78", colors?.accent ?? "#ffc477");
  const scene = new THREE.Scene();
  const updates: ((t: number) => void)[] = [];
  rimLight.color.value.set(m.edge);
  const galaxy = shape === "galaxy";
  const aurora = shape === "aurora";
  const extra = galaxy || aurora
    ? /* glsl */ `
      float n = fract(sin(dot(floor(vP.xy * 160.0), vec2(12.9898, 78.233))) * 43758.5453);
      c += vec3(step(0.996, n) * smoothstep(0.0, 0.4, vP.y)) * 0.9;
      ${aurora ? "c += vec3(0.2, 0.9, 0.6) * 0.35 * smoothstep(0.1, 0.5, vP.y) * smoothstep(0.8, 0.4, vP.y) * (0.6 + 0.4 * sin(vP.x * 6.0 + uTime * 0.3));" : ""}`
    : /* glsl */ `
      float n = fract(sin(dot(floor(vP.xy * 120.0), vec2(12.9898, 78.233))) * 43758.5453);
      c += vec3(step(0.997, n) * smoothstep(0.25, 0.6, vP.y)) * 0.6;`;
  // A warm band of light low on the horizon: depth behind the props.
  const horizon = /* glsl */ `c += vec3(1.0, 0.62, 0.42) * 0.22 * exp(-pow((vP.y - 0.04) / 0.09, 2.0));`;
  scene.add(skyDome(m.sky, context.time, 40, extra + horizon));
  scene.add(new THREE.HemisphereLight(m.hemi[0], m.hemi[1], context.settings.pbr ? 1.1 : 1.6));
  // The key: warm, high and to the front-left, kind to every skin tone.
  const key = new THREE.DirectionalLight(m.key, 2.4);
  key.position.set(-2.2, 4.2, 4.6);
  // Two rims from behind, the place's colours, to draw the child's edge.
  const rimA = new THREE.DirectionalLight(m.rimA, 1.6);
  rimA.position.set(3.2, 2.6, -3.4);
  const rimB = new THREE.DirectionalLight(m.rimB, 1.2);
  rimB.position.set(-3.4, 2.2, -3);
  // A low, soft fill from the front: eyes and the underside of the chin.
  const fill = new THREE.DirectionalLight("#ffeede", 1.0);
  fill.position.set(0.6, 0.8, 5);
  scene.add(key, rimA, rimB, fill);
  if (context.settings.pbr && environment.map) {
    scene.environment = environment.map;
    scene.environmentIntensity = 0.35;
  }

  if (kind === "item") {
    return { scene, update: () => {}, dispose: () => disposeScene(scene) };
  }
  scene.fog = new THREE.Fog(m.haze, 6, 26);
  if (kind !== "badge") {
    scene.add(floor(m.floorNear, m.floorFar));
    // Props that stand still merge into a few draws.
    const props = new THREE.Group();
    if (shape === "night-market") market(context, props, m, updates);
    else if (shape === "crystal-cave") crystals(context, props, m);
    scene.add(bakeStatic(props));
    if (shape === "lantern-festival") {
      const floating = new THREE.Group();
      lanterns(context, floating, m, updates);
      scene.add(floating);
    }
    bokeh(scene, m.bokeh, Math.round(18 * context.settings.particles) + 4, 3, updates);
    const motes = sparkles({
      count: 30 * context.settings.particles,
      radius: 2.4,
      height: 2.6,
      colors: [m.daisRim, "#ffffff"],
      size: 0.04,
      speed: 0.05,
      swirl: 0.06,
      shape: "dot",
      seed: 17,
      fill: 1,
      time: context.time,
      pixelRatio: context.pixelRatio,
    });
    motes.position.z = -0.6;
    scene.add(motes);
  }
  // The dais: a soft, round step with a glowing inlay.
  const BODY = facets(context, "body");
  const dais = new THREE.Mesh(
    turned(BODY, [[0, DAIS_TOP], [0.6, DAIS_TOP], [0.69, DAIS_TOP - 0.012], [0.73, DAIS_TOP * 0.55], [0.74, 0.0], [0, 0]], 1, 2.4, 24),
    mat(context, { color: m.dais, stuff: "plastic", rough: 0.42 }),
  );
  scene.add(dais);
  // A big circle needs many segments to read round; a thin tube, few.
  const inlay = new THREE.Mesh(ring({ seg: context.tier === "low" ? 40 : 72, flat: false }, 0.6, 0.011, [1, 0.3, 1]), mat(context, { color: m.daisRim, emissive: m.daisRim, glow: 1.6, stuff: "flat" }));
  inlay.position.y = DAIS_TOP + 0.001;
  scene.add(inlay);
  if (kind === "studio") {
    // A pool of light on the floor around the dais.
    const pool = groundGlow(m.daisRim, 1.6, context.time, 0);
    pool.position.y = 0.004;
    pool.scale.setScalar(1);
    scene.add(pool);
    if (context.settings.pointLights) {
      const warm = new THREE.PointLight(m.daisRim, 1.6, 4.5, 1.6);
      warm.position.set(-1.3, 1.8, 1.4);
      scene.add(warm);
    }
  }
  return {
    scene,
    update: (t) => {
      for (const u of updates) u(t);
    },
    dispose: () => disposeScene(scene),
  };
}

function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material as THREE.Material | undefined;
    if (material && !Array.isArray(material) && material.userData.own) material.dispose();
  });
}
