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
import { ball, limb, ring, soft, turned } from "./forms";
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
  /** A band of light just above the horizon: its colour and strength. */
  glow: [string, number];
  /** Where the haze starts and where it hides everything. */
  fog: [number, number];
};

/* The camera looks a little down at a child who fills the frame, so the sky
 * it sees is a strip from the horizon to about seven degrees above it
 * (vP.y 0 to 0.12). Everything a place draws in its sky lives there. Each
 * place's haze, far floor and sky bottom are one colour: the floor meets
 * the sky with no seam. The key and fill stay warm white everywhere: the
 * place tints the rims and the edge, never the face. */
function mood(shape: string, main: string, second: string, accent: string): Mood {
  const base: Mood = {
    sky: { top: main, mid: second, bottom: second },
    haze: second,
    floorNear: shade(main, 0.06).getStyle(),
    floorFar: second,
    dais: shade(main, 0.6).getStyle(),
    daisRim: accent,
    key: "#fff0e2",
    rimA: accent,
    rimB: shade(second, 0.25).getStyle(),
    hemi: [shade(second, 0.3).getStyle(), main],
    bokeh: [accent, "#ffe7c2", shade(second, 0.3).getStyle()],
    edge: new THREE.Color(accent).lerp(new THREE.Color("#ffffff"), 0.55).getStyle(),
    glow: ["#ffa06b", 0.22],
    fog: [6, 26],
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
      // Deep teal rock lit from below by the crystals.
      return {
        ...base,
        sky: { top: "#03111a", mid: "#16505e", bottom: "#123f4c" },
        haze: "#123f4c",
        floorNear: "#1d5864",
        floorFar: "#123f4c",
        dais: "#e4f4f2",
        daisRim: "#7ff0ff",
        key: "#fff3e8",
        rimA: "#7ff0ff",
        rimB: "#c3a6ff",
        hemi: ["#d6f0f4", "#25424c"],
        bokeh: ["#7ff0ff", "#c3a6ff", "#e8fbff", "#8fffd6"],
        edge: "#e2f6ff",
        glow: ["#55dcff", 0.2],
        fog: [5, 22],
      };
    case "aurora":
      // A clear night over snow: blue below, green and violet light above.
      return {
        ...base,
        sky: { top: "#030a1e", mid: "#1d3a66", bottom: "#2c4872" },
        haze: "#2c4872",
        floorNear: "#62769f",
        floorFar: "#2c4872",
        dais: "#eef3ff",
        daisRim: "#7dffb2",
        key: "#fff3ea",
        rimA: "#7dffb2",
        rimB: "#b49cff",
        hemi: ["#dce8ff", "#3d4e74"],
        bokeh: ["#7dffb2", "#b49cff", "#e8f6ff", "#8fe6ff"],
        edge: "#e6fff4",
        glow: ["#6dffb0", 0.1],
        fog: [6, 28],
      };
    case "lantern-festival":
      // Dusk: plum overhead, a warm amber glow low where the lanterns rise.
      return {
        ...base,
        sky: { top: "#1c0b2c", mid: "#7a3458", bottom: "#4f2146" },
        haze: "#4f2146",
        floorNear: "#62305a",
        floorFar: "#4f2146",
        dais: "#f6e2cf",
        daisRim: "#ffb35a",
        key: "#fff1e0",
        rimA: "#ffb35a",
        rimB: "#ff8fb0",
        hemi: ["#f6dcd6", "#5a2a44"],
        bokeh: ["#ffb35a", "#ff8f6a", "#ffe2b0", "#ff9fc4"],
        edge: "#ffe4c8",
        glow: ["#ffa05a", 0.32],
        fog: [6, 30],
      };
    case "galaxy":
      // Deep space: violet near the horizon, black above, nothing hazy.
      return {
        ...base,
        sky: { top: "#030216", mid: "#1c1046", bottom: "#251650" },
        haze: "#251650",
        floorNear: "#33225f",
        floorFar: "#251650",
        dais: "#efe6ff",
        daisRim: "#ff8fe0",
        key: "#fff2ea",
        rimA: "#ff8fe0",
        rimB: "#8fb4ff",
        hemi: ["#e6dcff", "#3a2a5e"],
        bokeh: ["#ff8fe0", "#8fb4ff", "#f2ecff", "#b49cff"],
        edge: "#efe4ff",
        glow: ["#9a6cff", 0.14],
        fog: [12, 48],
      };
    default:
      return base;
  }
}

/** A colour as a GLSL constant, in the shader's (linear) space. */
function vec3(hex: string, k = 1) {
  const c = new THREE.Color(hex);
  return `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`;
}

/** Points of light in the sky strip: round, in cells of `per` a radian,
 * `share` of the cells lit, denser where `cluster` (a GLSL float) is 1. */
function starGLSL(id: string, per: number, share: number, color: string, cluster = "0.0") {
  return /* glsl */ `
      {
        vec2 sp${id} = vec2(atan(vP.x, -vP.z), h) * ${per.toFixed(1)};
        vec2 cell${id} = floor(sp${id});
        vec2 f${id} = fract(sp${id}) - 0.5;
        float n${id} = fract(sin(dot(cell${id}, vec2(12.9898, 78.233))) * 43758.5453);
        float lit${id} = step(1.0 - mix(${share.toFixed(3)}, ${Math.min(0.5, share * 5).toFixed(3)}, ${cluster}), n${id});
        float tw${id} = 0.7 + 0.3 * sin(uTime * (1.0 + n${id} * 3.0) + n${id} * 40.0);
        c += ${vec3(color)} * lit${id} * tw${id} * (0.35 + 0.65 * fract(n${id} * 91.0)) * exp(-dot(f${id}, f${id}) * 30.0) * smoothstep(0.004, 0.03, h);
      }`;
}

/** What each place paints in its sky strip. */
function skyGLSL(shape: string) {
  const a = "float az = atan(vP.x, -vP.z);";
  switch (shape) {
    case "crystal-cave":
      // Far walls: glints of crystal in the rock and slow light ripples.
      return /* glsl */ `
      ${a}
      ${starGLSL("g", 260, 0.03, "#9ff4ff")}
      ${starGLSL("v", 180, 0.015, "#d2b8ff")}
      c += ${vec3("#3fb8d0")} * 0.08 * pow(0.5 + 0.5 * sin(az * 22.0 + sin(h * 60.0 + az * 5.0 + uTime * 0.3) * 1.6), 6.0) * smoothstep(0.0, 0.1, h);`;
    case "aurora":
      // Two curtains, green at their foot and violet above, rippling.
      return /* glsl */ `
      ${a}
      ${starGLSL("s", 230, 0.035, "#eef4ff")}
      for (int i = 0; i < 2; i++) {
        float k = float(i);
        float y0 = 0.034 + 0.04 * k + 0.018 * sin(az * (2.3 + k) + uTime * 0.12 + k * 2.0) + 0.01 * sin(az * 5.1 - uTime * 0.17 + k);
        float d = h - y0;
        float curtain = smoothstep(-0.008, 0.004, d) * exp(-max(d, 0.0) / (0.05 + 0.03 * k));
        float streak = 0.55 + 0.45 * sin(az * 70.0 + sin(az * 6.0 + uTime * 0.25 + k * 3.0) * 4.0);
        float come = 0.55 + 0.45 * sin(az * 1.7 + 0.8 + k * 2.4 + uTime * 0.05);
        vec3 col = mix(${vec3("#5dffa0")}, ${vec3("#a070ff")}, smoothstep(0.0, 0.06, d));
        c += col * curtain * streak * come * (1.15 - 0.35 * k);
      }`;
    case "lantern-festival":
      // Hundreds of sky lanterns far away, drifting up.
      return /* glsl */ `
      ${a}
      {
        vec2 g = vec2(az * 90.0, h * 90.0 - uTime * 0.08);
        vec2 cell = floor(g);
        vec2 f = fract(g) - 0.5 - (vec2(fract(sin(dot(cell, vec2(7.1, 3.3))) * 917.0), fract(sin(dot(cell, vec2(2.7, 9.1))) * 517.0)) - 0.5) * 0.5;
        float r = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        float lit = step(0.7, r) * smoothstep(0.006, 0.05, h);
        float flick = 0.75 + 0.25 * sin(uTime * 2.0 + r * 50.0);
        c += mix(${vec3("#ffb060")}, ${vec3("#ff7a4a")}, fract(r * 13.0)) * lit * flick * exp(-dot(f * vec2(1.4, 1.0), f * vec2(1.4, 1.0)) * 26.0) * (0.5 + 0.7 * fract(r * 7.0));
      }
      ${starGLSL("s", 200, 0.012, "#ffe6d0")}`;
    case "galaxy":
      // A nebula across the strip with dust lanes, and stars that crowd
      // into clusters.
      return /* glsl */ `
      ${a}
      float w1 = sin(az * 3.1 + h * 26.0 + sin(az * 7.3 - h * 40.0) * 1.3);
      float w2 = sin(az * 5.7 - h * 44.0 + sin(az * 2.9 + h * 60.0 + uTime * 0.03) * 1.7);
      float neb = smoothstep(-0.3, 1.0, w1 * 0.6 + w2 * 0.4);
      float band = exp(-pow((h - 0.06 - 0.025 * sin(az * 1.4 + 0.6)) / 0.05, 2.0));
      vec3 nc = mix(${vec3("#ff5ac8")}, ${vec3("#5a78ff")}, 0.5 + 0.5 * sin(az * 2.2 + h * 30.0));
      c += nc * neb * band * 0.42;
      c += ${vec3("#ffd0f4")} * pow(neb, 4.0) * band * 0.25;
      c *= 1.0 - 0.4 * band * smoothstep(0.55, 1.0, sin(az * 9.0 + h * 90.0 + w1 * 2.0));
      float clump = smoothstep(0.75, 1.0, (0.5 + 0.5 * sin(az * 13.0 + 1.3)) * (0.5 + 0.5 * sin(h * 120.0 + 0.7)));
      ${starGLSL("a", 240, 0.04, "#f4f0ff", "clump")}
      ${starGLSL("b", 120, 0.02, "#ffd6f2")}`;
    default:
      return "";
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
  // Inside a tall stage's frame (about 0.19 x (3.2 + depth) each side):
  // one stall either side of the child, one behind with its awning over
  // the child's head, then deeper ones toward the edges.
  const stalls: [number, number, number][] = [
    [-1.35, -4.6, 0.3], [1.5, -5.5, -0.3], [0, -7.8, 0], [-3.0, -7.6, 0.25], [3.3, -8.8, -0.25], [-5.8, -11.5, 0.3], [6.1, -12.5, -0.3],
  ];
  // Low keeps the four nearest; the far ones are mostly haze.
  for (const [i, [x, z, turn]] of stalls.slice(0, context.tier === "low" ? 4 : stalls.length).entries()) {
    const stall = new THREE.Group();
    stall.position.set(x, 0, z);
    stall.rotation.y = turn;
    const w = 1.5 + rand() * 0.4;
    // Counter and posts.
    const counter = new THREE.Mesh(ball(BODY, 1, [w * 0.5, 0.42, 0.32]), mat(context, { color: shade("#6b4a62", rand() * 0.06), stuff: "plastic", rough: 0.75 }));
    counter.position.y = 0.42;
    stall.add(counter);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(context.tier === "low" ? new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6).translate(0, 0.85, 0) : limb(FINE, 0.035, 0.035, 1.7), wood);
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
    [new THREE.Vector3(-4.2, 2.55, -3.6), new THREE.Vector3(4.2, 2.55, -4.0)],
    [new THREE.Vector3(-5.5, 3.0, -6.6), new THREE.Vector3(5.5, 3.05, -7.0)],
  ];
  // Halos cost a draw each: every bulb on high, every other on medium,
  // none on low (the bulbs still glow).
  const every = context.tier === "high" ? 1 : context.tier === "medium" ? 2 : 0;
  const bulbLow = new THREE.IcosahedronGeometry(0.035, 0);
  for (const [a, b] of strings) {
    const n = context.tier === "low" ? 10 : 18;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = a.clone().lerp(b, u);
      p.y -= Math.sin(u * Math.PI) * 0.55;
      // Far and small: on low, twenty faces are round enough.
      const bulbMesh = new THREE.Mesh(context.tier === "low" ? bulbLow : ball(FINE, 0.035, [1, 1, 1], 0.5), bulb);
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

/* Where things show: the frame is about 0.18 x (2.5 + depth) wide on each
 * side of the child on a tall stage, and its top edge climbs from about
 * 1.6 m at 2 m back to 2.6 m at 10 m and 3.9 m at 20 m. Props sit in that
 * wedge, the near ones cut by the frame's edge. */

/** A crystal: a six-sided prism with a soft, rounded point. */
function gem(context: LookContext, r: number, h: number) {
  const p: [number, number][] =
    context.tier === "high"
      ? [[0, 0], [r * 0.84, 0], [r, h * 0.1], [r, h * 0.6], [r * 0.84, h * 0.78], [r * 0.48, h * 0.93], [r * 0.12, h], [0, h]]
      : [[0, 0], [r, h * 0.08], [r, h * 0.64], [r * 0.42, h * 0.93], [0, h]];
  return soft(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 6));
}

/** The crystal cave: clusters of glowing crystals near and far, tall dim
 * spires in the haze, a few hanging from the dark above, light pooling
 * under each cluster. */
function cave(context: LookContext, scene: THREE.Group, glows: THREE.Group, updates: ((t: number) => void)[]) {
  const rand = seeded(11);
  const low = context.tier === "low";
  const colors = ["#7ff0ff", "#a6c2ff", "#c3a6ff", "#8fffd6"];
  const mats = colors.map((c) => mat(context, { color: c, emissive: c, glow: 0.7, stuff: "gloss" }));
  const dim = mat(context, { color: "#2f8696", emissive: "#3fb8d0", glow: 0.35, stuff: "gloss" });
  // [x, z, size, crystals]: near ones cut by the frame, then deeper.
  const clusters: [number, number, number, number][] = [
    [-0.82, -1.7, 0.55, 4], [0.9, -2.1, 0.7, 5], [-1.25, -4.2, 0.95, 4], [1.45, -5.2, 1.1, 5],
    [0.2, -7.5, 1.0, 3], [-2.4, -9, 1.6, 5], [2.6, -11, 1.8, 4], [-0.9, -14, 1.6, 3], [4.6, -15, 2.4, 4], [-4.8, -16, 2.6, 4],
  ];
  const keep = low ? 7 : context.tier === "medium" ? 9 : clusters.length;
  for (const [ci, [x, z, size, n]] of clusters.slice(0, keep).entries()) {
    const count = low ? Math.min(3, n) : n;
    for (let i = 0; i < count; i++) {
      const h = size * (i === 0 ? 1 : 0.45 + rand() * 0.45);
      const c = new THREE.Mesh(gem(context, h * 0.17, h), mats[(ci + i) % mats.length]!);
      const spread = i === 0 ? 0 : size * (0.16 + rand() * 0.14);
      const turn = (i / count) * Math.PI * 2 + rand();
      c.position.set(x + Math.cos(turn) * spread, 0, z + Math.sin(turn) * spread * 0.7);
      // Lean out from the cluster's heart.
      c.rotation.set(Math.sin(turn) * (i ? 0.5 : 0.08), rand() * Math.PI, -Math.cos(turn) * (i ? 0.5 : 0.08));
      scene.add(c);
    }
    // The light the crystals throw on the floor and the air around them.
    if (ci < (low ? 3 : context.tier === "medium" ? 6 : 9)) {
      const pool = glowSprite(colors[ci % colors.length]!, size * 2.2, ci < 2 ? 0.5 : 0.4);
      pool.position.set(x, size * 0.3, z);
      glows.add(pool);
      const phase = ci * 1.3;
      updates.push((t) => {
        pool.material.opacity = (ci < 2 ? 0.5 : 0.4) * (0.85 + 0.15 * Math.sin(t * 0.9 + phase));
      });
    }
  }
  // Tall spires far back, fading into the haze, taller than the frame.
  const spires: [number, number, number][] = [[-3.4, -19, 4.6], [3.2, -21, 5.2], [-7.5, -23, 5.8], [7.8, -20, 4.8], [0.6, -25, 6]];
  for (const [x, z, h] of spires.slice(0, low ? 3 : spires.length)) {
    const sp = new THREE.Mesh(gem(context, h * 0.14, h), dim);
    sp.position.set(x, 0, z);
    sp.rotation.set(0, rand(), (rand() - 0.5) * 0.2);
    scene.add(sp);
  }
  // Crystals hanging from the dark above, their tips just in frame.
  const hanging: [number, number, number][] = [[-1.6, -7, 1.4], [1.9, -9, 1.7], [-3.4, -12, 2], [0.4, -13, 1.5]];
  for (const [i, [x, z, h]] of hanging.slice(0, low ? 2 : hanging.length).entries()) {
    const top = 1 - (2.5 - z) * 0.14 + (2.5 - z) * 0.27 + h * 0.75;
    const g = new THREE.Mesh(gem(context, h * 0.15, h), mats[(i + 2) % mats.length]!);
    g.position.set(x, top, z);
    g.rotation.set(Math.PI, rand(), (rand() - 0.5) * 0.3);
    scene.add(g);
  }
}

/** A soft round hill, its top half only. */
function mound(context: LookContext, sx: number, sy: number, sz: number) {
  const [around, down] = context.tier === "high" ? [44, 12] : context.tier === "medium" ? [28, 8] : [14, 4];
  const g = new THREE.SphereGeometry(1, around, down, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(sx, sy, sz);
  return g;
}

/** The aurora: soft snowy hills rolling back into the blue, dark pines on
 * them, small drifts by the dais. The light is in the sky shader. */
function snowfield(context: LookContext, scene: THREE.Group) {
  const low = context.tier === "low";
  // Low's matcap lights a colour brighter and less blue than high's lights
  // do: its own colours land on the same moonlit blue.
  const snow = mat(context, { color: low ? "#a0bcd4" : "#a9b9e0", stuff: "cloth" });
  const shadowed = mat(context, { color: low ? "#8ea6c4" : "#8d9fcf", stuff: "cloth" });
  // [x, z, width, height, depth]
  const hills: [number, number, number, number, number][] = [
    [-1.3, -2.6, 0.9, 0.22, 0.5], [1.4, -3.0, 1.1, 0.28, 0.6],
    [-2.6, -6.5, 3.2, 0.7, 1.8], [2.9, -7.5, 3.6, 0.85, 2],
    [0.4, -11, 5, 1.25, 2.6], [-5.2, -14, 6, 1.5, 3], [6, -16, 7, 1.6, 3.2], [-1.2, -21, 10, 1.85, 3.5],
  ];
  for (const [i, [x, z, w, h, d]] of hills.slice(0, low ? 7 : hills.length).entries()) {
    const m = new THREE.Mesh(mound(context, w, h, d), i % 2 ? shadowed : snow);
    m.position.set(x, -0.02, z);
    scene.add(m);
  }
  // Pines: three stacked cones each, dark blue-green against the snow.
  const pine = mat(context, { color: "#1e3c55", stuff: "cloth" });
  const sides = low ? 6 : 9;
  const pines: [number, number, number][] = [
    [-2.1, -6.2, 0.9], [-3.1, -6.9, 1.2], [3.4, -7.4, 1.1], [2.5, -8.2, 0.8], [-0.6, -10.6, 1.3], [1.2, -11.4, 1.0], [-5.6, -13.5, 1.6], [6.6, -15.2, 1.7], [5.4, -15.8, 1.3],
  ];
  for (const [x, z, s] of pines.slice(0, low ? 5 : pines.length)) {
    const base = 0.5 * s;
    for (let k = 0; k < 3; k++) {
      const r = (0.34 - k * 0.08) * s;
      const h = (0.62 - k * 0.1) * s;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0), pine);
      cone.position.set(x, base * 0.35 + k * 0.3 * s, z);
      scene.add(cone);
    }
  }
}

/** A paper lantern: a round, ribbed-looking barrel. */
function paperLantern(context: LookContext, r: number) {
  const around = context.tier === "high" ? 12 : context.tier === "medium" ? 9 : 6;
  const p: [number, number][] =
    context.tier === "low"
      ? [[0, -1], [0.72, -0.8], [1, 0], [0.72, 0.8], [0, 1]]
      : [[0, -1], [0.45, -0.97], [0.84, -0.68], [1, 0], [0.84, 0.68], [0.45, 0.97], [0, 1]];
  return soft(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x * r, y * r * 1.15)), around));
}

/** The lantern festival: strings of paper lanterns at four depths, lit
 * from inside, and a few sky lanterns rising. Hundreds more far away are
 * in the sky shader. */
function festival(context: LookContext, scene: THREE.Group, live: THREE.Group, updates: ((t: number) => void)[]) {
  const rand = seeded(5);
  const tier = context.tier;
  const colors = ["#ff6a4a", "#ffb35a", "#ffd9a0", "#ff8fb0"];
  const paper = colors.map((c) => mat(context, { color: c, emissive: c, glow: 1.3, stuff: "plastic" }));
  const cap = mat(context, { color: "#4a1822", stuff: "plastic", rough: 0.7 });
  // [z, y, half span, lanterns, size]
  const strings: [number, number, number, number, number][] = [
    [-2.3, 1.62, 1.3, 7, 0.085], [-4.6, 1.98, 2.3, 9, 0.1], [-8.5, 2.45, 3.8, 11, 0.12], [-13.5, 3.05, 5.8, 13, 0.15],
  ];
  const keep = tier === "low" ? 3 : 4;
  const linePoints: number[] = [];
  for (const [si, [z, y, span, n0, size]] of strings.slice(0, keep).entries()) {
    const n = tier === "low" ? Math.ceil(n0 * 0.6) : tier === "medium" ? Math.ceil(n0 * 0.8) : n0;
    const at = (u: number) => new THREE.Vector3(-span + u * span * 2, y - Math.sin(u * Math.PI) * 0.22 * (1 + si * 0.3), z + Math.sin(u * Math.PI) * 0.3);
    for (let i = 0; i < 16; i++) {
      const p = at(i / 16);
      const q = at((i + 1) / 16);
      linePoints.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
    const geo = paperLantern(context, size);
    const capGeo = tier === "low" ? null : new THREE.CylinderGeometry(size * 0.42, size * 0.42, size * 0.16, 8);
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.5) / n);
      const drop = size * (1.5 + rand() * 0.8);
      const l = new THREE.Mesh(geo, paper[(i + si) % paper.length]!);
      l.position.set(p.x, p.y - drop, p.z);
      scene.add(l);
      linePoints.push(p.x, p.y, p.z, p.x, p.y - drop + size * 1.1, p.z);
      if (capGeo) {
        for (const s of [1, -1]) {
          const c = new THREE.Mesh(capGeo, cap);
          c.position.set(p.x, p.y - drop + s * size * 1.12, p.z);
          scene.add(c);
        }
      }
      // A halo each on the two nearest strings (every other on medium).
      if (tier !== "low" && si < 2 && (tier === "high" || i % 2 === 0)) {
        const halo = glowSprite(colors[(i + si) % colors.length]!, size * 7, 0.42);
        halo.position.set(p.x, p.y - drop, p.z);
        live.add(halo);
        const phase = rand() * 6;
        updates.push((t) => {
          halo.material.opacity = 0.36 + 0.08 * Math.sin(t * 2.1 + phase);
        });
      }
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePoints, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: "#2a1222" });
  lineMat.userData.own = true;
  live.add(new THREE.LineSegments(lineGeo, lineMat));
  // Sky lanterns rising slowly from behind the market, scaling in as they
  // are let go, so there are always some in the air.
  const around = tier === "high" ? 10 : 6;
  const sky = new THREE.CylinderGeometry(0.09, 0.065, 0.16, around, 1, true);
  const skyMat = mat(context, { color: "#ffc27a", emissive: "#ff9a4a", glow: 1.6, stuff: "plastic", side: THREE.DoubleSide });
  const rising: [number, number, number][] = [[-1.0, -3.6, 0.9], [1.3, -5.5, 0.2], [-2.2, -7.5, 0.55], [2.4, -9.5, 0.75], [0.3, -12, 0.35]];
  for (const [i, [x, z, phase]] of rising.slice(0, tier === "low" ? 3 : rising.length).entries()) {
    const l = new THREE.Group();
    l.add(new THREE.Mesh(sky, skyMat));
    const flame = glowSprite("#ffb060", 0.5, 0.6);
    flame.position.y = -0.04;
    l.add(flame);
    live.add(l);
    const speed = 0.06 + i * 0.008;
    const top = 1 - (2.5 - z) * 0.14 + (2.5 - z) * 0.27 + 0.4;
    const span = top - 0.4;
    updates.push((t) => {
      const u = (phase + (t * speed) / span) % 1;
      l.position.set(x + Math.sin(t * 0.4 + i) * 0.12, 0.4 + u * span, z);
      l.rotation.z = Math.sin(t * 0.7 + i) * 0.08;
      l.scale.setScalar(Math.min(1, u * 8));
    });
  }
}

/** A planet with bands and, if `ring`, a tilted ring; lit from the left,
 * with a thin bright edge. Unlit shader, the same on every tier. */
function planet(context: LookContext, r: number, a: string, b: string, haze: string, ring: string | null) {
  const g = new THREE.Group();
  const [around, down] = context.tier === "high" ? [56, 36] : context.tier === "medium" ? [36, 24] : [22, 14];
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(r, around, down),
    new THREE.ShaderMaterial({
      uniforms: { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uHaze: { value: new THREE.Color(haze) } },
      vertexShader: `varying vec3 vN; varying float vY; void main(){ vY = position.y / ${r.toFixed(3)}; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uA, uB, uHaze; varying vec3 vN; varying float vY;
        void main(){
          float band = 0.5 + 0.5 * sin(vY * 13.0 + sin(vY * 5.0) * 1.6);
          vec3 c = mix(uA, uB, band);
          float lit = clamp(dot(normalize(vN), normalize(vec3(-0.6, 0.45, 0.65))), 0.0, 1.0);
          c *= 0.18 + 0.95 * lit;
          c += mix(uA, vec3(1.0), 0.4) * pow(1.0 - max(normalize(vN).z, 0.0), 3.0) * 0.45;
          c = mix(c, uHaze, 0.18);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  (body.material as THREE.Material).userData.own = true;
  g.add(body);
  if (ring) {
    const rg = new THREE.RingGeometry(r * 1.35, r * 2.25, context.tier === "low" ? 28 : 64, 1);
    const rm = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(ring) } },
      vertexShader: `varying float vR; void main(){ vR = length(position.xy) / ${r.toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uC; varying float vR;
        void main(){
          float t = (vR - 1.35) / 0.9;
          float a = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.85, t) * (0.78 + 0.22 * sin(t * 17.0)) * (1.0 - 0.6 * smoothstep(0.42, 0.46, t) * smoothstep(0.52, 0.48, t));
          gl_FragColor = vec4(uC * (0.75 + 0.4 * t), a * 0.7);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    rm.userData.own = true;
    const rmesh = new THREE.Mesh(rg, rm);
    rmesh.rotation.x = -Math.PI / 2 + 0.32;
    g.add(rmesh);
  }
  return g;
}

/** The galaxy: two ringed planets low in the sky, drifting rocks at middle
 * depth, star clusters twinkling far off. The nebula is in the sky. */
function space(context: LookContext, scene: THREE.Group, m: Mood, updates: ((t: number) => void)[]) {
  const low = context.tier === "low";
  const big = planet(context, 1.5, "#c98cff", "#ff9fd0", m.haze, "#ffd8f0");
  big.position.set(-3.1, 3.0, -17);
  big.rotation.set(0.1, 0.3, 0.38);
  scene.add(big);
  const small = planet(context, 0.42, "#7fd8ff", "#5a8cff", m.haze, "#d6f2ff");
  small.position.set(1.75, 2.1, -9);
  small.rotation.set(0.2, -0.2, -0.3);
  scene.add(small);
  const moon = planet(context, 0.16, "#ffd2a8", "#f2a6c8", m.haze, null);
  moon.position.set(-0.95, 1.85, -8);
  if (!low) scene.add(moon);
  // Rocks tumbling slowly between the child and the planets.
  const rand = seeded(23);
  const rockMat = mat(context, { color: "#5d4c86", stuff: "plastic", rough: 0.9 });
  const rocks: [number, number, number, number][] = [[-1.1, 1.4, -4, 0.09], [1.3, 0.9, -5.5, 0.14], [-1.9, 2.0, -7, 0.2], [2.4, 2.2, -8, 0.12], [0.7, 2.2, -6, 0.07]];
  for (const [i, [x, y, z, r]] of rocks.slice(0, low ? 3 : rocks.length).entries()) {
    const g = new THREE.IcosahedronGeometry(r, low ? 0 : 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      const n = Math.sin(v.x * 37 + i) * Math.sin(v.y * 29) * Math.sin(v.z * 31 + i * 2);
      v.multiplyScalar(1 + n * 0.22);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
    const rock = new THREE.Mesh(soft(g), rockMat);
    rock.position.set(x, y, z);
    const spin = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.4);
    updates.push((t) => {
      rock.rotation.set(spin.x * t, spin.y * t + i, spin.z * t);
      rock.position.y = y + Math.sin(t * 0.3 + i * 1.7) * 0.05;
    });
    scene.add(rock);
  }
  // Star clusters: one draw each, twinkling.
  const clusters: [number, number, number, number][] = [[-4.5, 0.6, -20, 2.2], [5.5, 0.2, -24, 2.8], [0.8, 1.6, -28, 2]];
  for (const [i, [x, y, z, r]] of clusters.slice(0, low ? 2 : 3).entries()) {
    const stars = sparkles({
      count: Math.round(70 * context.settings.particles) + 20,
      radius: r,
      height: r * 1.6,
      colors: ["#ffffff", "#d8e2ff", "#ffd6f2"],
      size: 0.32,
      speed: 0.004,
      swirl: 0.01,
      shape: "star",
      seed: 41 + i,
      fill: 1,
      time: context.time,
      pixelRatio: context.pixelRatio,
    });
    stars.position.set(x, y, z);
    scene.add(stars);
  }
}

export function buildStage(context: LookContext, kind: ViewKind | "item", background: RewardItem | undefined): StageHandle {
  const shape = background?.slot === "background" ? background.art.shape : "night-market";
  const colors = background?.art.colors;
  const m = mood(shape, colors?.main ?? "#1b1640", colors?.second ?? "#5a3a78", colors?.accent ?? "#ffc477");
  const scene = new THREE.Scene();
  const updates: ((t: number) => void)[] = [];
  rimLight.color.value.set(m.edge);
  const designed = skyGLSL(shape);
  const sky = designed
    ? // The place's sky, its glow, then the strip at the horizon eased into
      // the sky's bottom colour, which is the far floor's: no seam.
      designed +
      `c += ${vec3(m.glow[0], m.glow[1])} * exp(-pow((h - 0.035) / 0.05, 2.0));
      c = mix(c, uBot, smoothstep(0.014, -0.004, h));`
    : // The night market: a few stars high up, a warm band low on the
      // horizon for depth behind the stalls.
      /* glsl */ `
      float n = fract(sin(dot(floor(vP.xy * 120.0), vec2(12.9898, 78.233))) * 43758.5453);
      c += vec3(step(0.997, n) * smoothstep(0.25, 0.6, vP.y)) * 0.6;
      c += vec3(1.0, 0.62, 0.42) * 0.22 * exp(-pow((vP.y - 0.04) / 0.09, 2.0));`;
  scene.add(skyDome(m.sky, context.time, 40, sky));
  scene.add(new THREE.HemisphereLight(m.hemi[0], m.hemi[1], context.tier === "high" ? 1.1 : 1.6));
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
  // Every light is a cost on every lit pixel. High has all four; medium
  // the key and one rim, the fill folded into a brighter sky; low's
  // materials read none (materials.ts bakes them).
  if (context.tier === "high") scene.add(key, rimA, rimB, fill);
  else if (context.tier === "medium") {
    key.intensity = 2.7;
    scene.add(key, rimA);
  }
  if (context.settings.pbr && environment.map) {
    scene.environment = environment.map;
    scene.environmentIntensity = 0.35;
  }

  if (kind === "item") {
    return { scene, update: () => {}, dispose: () => disposeScene(scene) };
  }
  scene.fog = new THREE.Fog(m.haze, m.fog[0], m.fog[1]);
  if (kind !== "badge") {
    scene.add(floor(m.floorNear, m.floorFar));
    // Props that stand still merge into a few draws; glows and things
    // that move stay apart.
    const props = new THREE.Group();
    const live = new THREE.Group();
    if (shape === "night-market") market(context, props, m, updates);
    else if (shape === "crystal-cave") cave(context, props, live, updates);
    else if (shape === "aurora") snowfield(context, props);
    else if (shape === "lantern-festival") festival(context, props, live, updates);
    else if (shape === "galaxy") space(context, live, m, updates);
    scene.add(bakeStatic(props), live);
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
    turned(BODY, [[0, DAIS_TOP], [0.6, DAIS_TOP], [0.69, DAIS_TOP - 0.012], [0.73, DAIS_TOP * 0.55], [0.74, 0.0], [0, 0]], 1, 2.4, context.tier === "low" ? 12 : 24),
    mat(context, { color: m.dais, stuff: "plastic", rough: 0.42 }),
  );
  scene.add(dais);
  // A big circle needs many segments to read round; a thin tube, few.
  const inlay = new THREE.Mesh(ring({ seg: context.tier === "low" ? 28 : 72, flat: false }, 0.6, 0.011, [1, 0.3, 1]), mat(context, { color: m.daisRim, emissive: m.daisRim, glow: 1.6, stuff: "flat" }));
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
