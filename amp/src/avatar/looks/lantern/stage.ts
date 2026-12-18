/**
 * Lantern Night's stages: the place the avatar stands, made from the
 * background item. Each background is a sky, its light and a few things in
 * the dark that give depth; the studio adds a cut-gem dais. A badge gets the
 * sky and the light only. Fog does the depth for free.
 */
import * as THREE from "three";
import type { RewardItem } from "../../../rewards/catalog";
import type { LookContext, StageHandle, ViewKind } from "../../look";
import { cyl, disc, seeded, torus } from "../../kit/shapes";
import { glowSprite, skyDome, sparkles } from "../../kit/fx";
import { FINE } from "./body";
import { mat, prismMat, shade } from "./materials";

type Ctx = LookContext;
type Palette = { main: string; second: string; accent: string };

type Mood = {
  sky: { top: string; mid: string; bottom: string };
  fog: string;
  floor: string;
  hemi: [string, string, number];
  key: string;
  rimA: string;
  rimB: string;
  dais: string;
  daisRim: string;
};

function mood(shape: string, p: Palette): Mood {
  switch (shape) {
    case "crystal-cave":
      return {
        sky: { top: "#04141a", mid: p.second, bottom: "#06181d" },
        fog: "#0b2c33",
        floor: "#0e2a30",
        hemi: ["#5fd8ff", "#0a2a2a", 1.15],
        key: "#d8fbff",
        rimA: p.accent,
        rimB: "#7d6bff",
        dais: "#1b4a55",
        daisRim: p.accent,
      };
    case "aurora":
      return {
        sky: { top: "#050c1f", mid: p.second, bottom: "#0b1626" },
        fog: "#10223a",
        floor: "#1a2c44",
        hemi: ["#7fb8ff", "#16263a", 1.15],
        key: "#e8f2ff",
        rimA: p.accent,
        rimB: "#b17dff",
        dais: "#2a3f63",
        daisRim: p.accent,
      };
    case "lantern-festival":
      return {
        sky: { top: "#1a0a26", mid: p.second, bottom: "#2a1030" },
        fog: "#3a1838",
        floor: "#2a1430",
        hemi: ["#ff9ad0", "#2a1030", 1.1],
        key: "#ffd2a0",
        rimA: p.accent,
        rimB: "#ff5fa8",
        dais: "#4a2350",
        daisRim: p.accent,
      };
    case "galaxy":
      return {
        sky: { top: "#04030f", mid: p.second, bottom: "#0a0620" },
        fog: "#140a30",
        floor: "#120b2e",
        hemi: ["#a07dff", "#140a30", 1.15],
        key: "#ffe6ff",
        rimA: p.accent,
        rimB: "#43e6ff",
        dais: "#2a1a5a",
        daisRim: p.accent,
      };
    default:
      return {
        sky: { top: "#0d0b2e", mid: p.second, bottom: "#1a1236" },
        fog: "#2a1a4a",
        floor: "#22183f",
        hemi: ["#6c78ff", "#3a1a40", 1.2],
        key: "#ffd2a0",
        rimA: "#7ff0ff",
        rimB: "#ff6ad5",
        dais: "#3b2a6b",
        daisRim: "#43f0ff",
      };
  }
}

function stars(scene: THREE.Scene, count: number, seed = 2, color = "#fff4d6") {
  const random = seeded(seed);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const th = random() * Math.PI * 2;
    const ph = 0.06 + random() * 1.3;
    pos.set([Math.cos(th) * Math.cos(ph) * 50, Math.sin(ph) * 50, Math.sin(th) * Math.cos(ph) * 50], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false });
  m.userData.own = true;
  const points = new THREE.Points(g, m);
  scene.add(points);
  return points;
}

/** The sky's extra light, per background, as GLSL on `c`. */
function skyExtra(shape: string, p: Palette) {
  const a = new THREE.Color(p.accent);
  const v = (c: THREE.Color) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
  switch (shape) {
    case "aurora": {
      const b = new THREE.Color("#b17dff");
      return `
        float x = atan(vP.z, vP.x);
        float band = sin(x * 3.0 + uTime * 0.25 + sin(x * 7.0 - uTime * 0.4) * 0.6);
        float y = vP.y - 0.28 - band * 0.06;
        float curtain = smoothstep(0.16, 0.0, abs(y)) * (0.55 + 0.45 * sin(x * 40.0 + uTime));
        c += mix(${v(a)}, ${v(b)}, smoothstep(-0.05, 0.2, y)) * curtain * 0.75;`;
    }
    case "galaxy": {
      const b = new THREE.Color("#43e6ff");
      return `
        float x = atan(vP.z, vP.x);
        float arm = sin(x * 2.0 + vP.y * 6.0 - uTime * 0.08) * 0.5 + 0.5;
        float neb = smoothstep(0.55, 0.0, abs(vP.y - 0.12 - 0.12 * sin(x * 2.0))) * arm;
        c += mix(${v(a)}, ${v(b)}, arm) * neb * 0.45;`;
    }
    case "lantern-festival":
      return `c += vec3(1.0, 0.55, 0.3) * pow(max(0.0, 1.0 - abs(h) * 3.5), 3.0) * 0.45;`;
    case "crystal-cave":
      return `c += ${v(a)} * pow(max(0.0, 1.0 - abs(h + 0.05) * 5.0), 4.0) * 0.18;`;
    default:
      return `c += vec3(1.0, 0.45, 0.35) * pow(max(0.0, 1.0 - abs(h) * 4.0), 3.0) * 0.35;`;
  }
}

/** Things in the dark behind the dais, per background. */
function scenery(context: Ctx, scene: THREE.Scene, shape: string, p: Palette, updates: ((t: number) => void)[]) {
  const random = seeded(9);
  switch (shape) {
    case "crystal-cave":
    case "night-market": {
      if (shape === "night-market") {
        // Neighbouring stalls as silhouettes with their own lanterns.
        for (const [x, z, s, c] of [
          [-3.4, -3.6, 1.0, "#2b6f8a"],
          [3.3, -4.2, 1.1, "#6b2f8a"],
          [-1.6, -6.5, 0.95, "#8a2f5a"],
          [1.9, -7.2, 1.15, "#2f5a8a"],
        ] as const) {
          const stall = new THREE.Group();
          const roof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.8, 6), mat(context, { color: c, rough: 0.7 }));
          roof.position.y = 2.2;
          const counter = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.75, 0.7), mat(context, { color: "#2a1a3a", rough: 0.7 }));
          counter.position.y = 0.38;
          stall.add(roof, counter);
          for (const px of [-0.8, 0.8]) {
            const post = new THREE.Mesh(cyl(FINE, 0.04, 0.04, 1.9), mat(context, { color: "#1a1030" }));
            post.position.set(px, 0.95, 0.25);
            const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), mat(context, { color: "#ffd59a", emissive: p.accent, glow: 2 }));
            lantern.position.set(px * 0.7, 1.6, 0.42);
            const halo = glowSprite(p.accent, 0.8, 0.55);
            halo.position.copy(lantern.position);
            stall.add(post, lantern, halo);
          }
          stall.position.set(x, 0, z);
          stall.rotation.y = -x * 0.08;
          stall.scale.setScalar(s);
          scene.add(stall);
        }
        // A string of lights overhead.
        const bulbs: THREE.Vector3[] = [];
        const hang = (a: THREE.Vector3, b: THREE.Vector3, n: number, droop: number) => {
          for (let i = 1; i < n; i++) {
            const f = i / n;
            const q = a.clone().lerp(b, f);
            q.y -= Math.sin(Math.PI * f) * droop;
            bulbs.push(q);
          }
        };
        hang(new THREE.Vector3(-4, 3.1, -2.6), new THREE.Vector3(4, 3.3, -3), 14, 0.55);
        const colors = ["#ffcf6e", "#ff7ad9", "#6ff3ff"].map((c) => new THREE.Color(c));
        const pos = new Float32Array(bulbs.length * 3);
        const col = new Float32Array(bulbs.length * 3);
        bulbs.forEach((b, i) => {
          pos.set([b.x, b.y, b.z], i * 3);
          const c = colors[i % 3]!;
          col.set([c.r, c.g, c.b], i * 3);
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        const halo = glowSprite("#ffffff", 1);
        const pm = new THREE.PointsMaterial({ size: 0.42, map: halo.material.map, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
        pm.userData.own = true;
        halo.material.dispose();
        scene.add(new THREE.Points(g, pm));
      }
      // Crystal clusters in the dark round the dais.
      const prism = prismMat(context);
      const spots: [number, number, number][] = shape === "crystal-cave"
        ? [[-1.4, -1.2, 1.1], [1.5, -1.5, 1.3], [-2.5, -2.9, 1.8], [2.7, -2.7, 1.6], [-1.1, 0.6, 0.6], [1.2, 0.5, 0.7], [0, -4, 2.2], [-3.6, -1.2, 1.2], [3.6, -1.0, 1.1]]
        : [[-1.5, -1.3, 0.8], [1.6, -1.6, 0.9], [-1.15, 0.55, 0.45], [1.25, 0.5, 0.5]];
      for (const [x, z, s] of spots) {
        const cl = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), prism);
          c.scale.set(0.7, 1.6 + random() * 1.2, 0.7);
          c.position.set((random() - 0.5) * 0.35, 0.18, (random() - 0.5) * 0.35);
          c.rotation.set((random() - 0.5) * 0.6, random() * 3, (random() - 0.5) * 0.6);
          cl.add(c);
        }
        cl.position.set(x, 0, z);
        cl.scale.setScalar(s);
        scene.add(cl);
      }
      if (shape === "crystal-cave") {
        // A cave: faceted walls close in, glowing moss on the floor.
        for (const [x, z, s] of [[-6, -6, 5], [6, -7, 6], [0, -11, 7], [-9, 0, 5], [9, -1, 5]] as const) {
          const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mat(context, { color: "#0c2026", rough: 1 }));
          rock.position.set(x, s * 0.3, z);
          scene.add(rock);
        }
        const moss = sparkles({ count: 40 * context.settings.particles, radius: 3, height: 0.15, colors: [p.accent, "#7d6bff"], size: 0.07, speed: 0.02, swirl: 0.02, shape: "dot", seed: 13, fill: 1, time: context.time, pixelRatio: context.pixelRatio });
        scene.add(moss);
      }
      break;
    }
    case "aurora": {
      // Snowy, faceted hills under the lights.
      for (const [x, z, s] of [[-7, -12, 6], [2, -15, 8], [9, -11, 5], [-12, -6, 5]] as const) {
        const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mat(context, { color: "#cfe0f5", rough: 0.9 }));
        hill.position.set(x, -s * 0.4, z);
        hill.scale.y = 0.55;
        scene.add(hill);
      }
      for (let i = 0; i < 9; i++) {
        const tree = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.4, 5), mat(context, { color: "#123040", rough: 0.9 }));
        const a = -1.2 + (i / 8) * 2.4;
        tree.position.set(Math.sin(a) * 5.5, 0.7, -Math.cos(a) * 5.5 - 1);
        tree.scale.setScalar(0.7 + random() * 0.6);
        scene.add(tree);
      }
      break;
    }
    case "lantern-festival": {
      // Lanterns rising into the night: one instanced draw.
      const n = Math.round(60 * Math.max(0.4, context.settings.particles));
      const geo = new THREE.CylinderGeometry(0.09, 0.07, 0.17, 6);
      const inst = new THREE.InstancedMesh(geo, mat(context, { color: "#ffd59a", emissive: p.accent, glow: 1.6 }), n);
      inst.frustumCulled = false;
      const seeds = Array.from({ length: n }, () => [random(), random(), random()] as const);
      const m4 = new THREE.Matrix4();
      const v = new THREE.Vector3();
      const update = (t: number) => {
        seeds.forEach(([a, b, c], i) => {
          const life = (b + t * 0.015 * (0.6 + c)) % 1;
          const r = 2.2 + a * 7;
          const ang = a * 40 + c * 3;
          v.set(Math.cos(ang) * r, -0.5 + life * 9, -Math.abs(Math.sin(ang)) * r - 1.5);
          m4.makeTranslation(v.x + Math.sin(t * 0.5 + i) * 0.1, v.y, v.z);
          inst.setMatrixAt(i, m4);
        });
        inst.instanceMatrix.needsUpdate = true;
      };
      update(0);
      updates.push(update);
      scene.add(inst);
      const water = new THREE.Mesh(disc(30, 6), mat(context, { color: "#3a1838", rough: 0.15, metal: 0.4 }));
      water.position.y = -0.02;
      scene.add(water);
      break;
    }
    case "galaxy": {
      // Planets with rings, far off.
      for (const [x, y, z, r, c] of [[-5, 3.5, -10, 1.2, "#ff8fe0"], [6, 5, -14, 2, "#43e6ff"], [3, 1.6, -7, 0.45, "#ffd76a"]] as const) {
        const planet = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(context, { color: c, rough: 0.6, emissive: c, glow: 0.25 }));
        planet.position.set(x, y, z);
        scene.add(planet);
        if (r > 1) {
          const ring = new THREE.Mesh(torus(FINE, r * 1.7, r * 0.06, Math.PI * 2, 2), mat(context, { color: shade(c, 0.15), emissive: c, glow: 0.5 }));
          ring.position.copy(planet.position);
          ring.rotation.set(1.2, 0.3, 0.2);
          scene.add(ring);
        }
      }
      stars(scene, Math.round(200 * Math.max(0.5, context.settings.particles)), 7, "#d8c8ff");
      const dust = sparkles({ count: 50 * context.settings.particles, radius: 4, height: 4, colors: [p.accent, "#43e6ff", "#ffffff"], size: 0.06, speed: 0.02, swirl: 0.05, shape: "star", seed: 17, fill: 1, time: context.time, pixelRatio: context.pixelRatio });
      dust.position.z = -1.5;
      scene.add(dust);
      break;
    }
  }
}

export function buildStage(
  context: Ctx,
  kind: ViewKind | "item",
  background: RewardItem | undefined,
): StageHandle {
  const shape = background?.slot === "background" ? background.art.shape : "night-market";
  const colors = background?.art.colors;
  const p: Palette = {
    main: colors?.main ?? "#16123a",
    second: colors?.second ?? "#4b2a78",
    accent: colors?.accent ?? "#ffb35a",
  };
  const m = mood(shape, p);
  const scene = new THREE.Scene();
  const updates: ((t: number) => void)[] = [];
  scene.add(skyDome(m.sky, context.time, 60, skyExtra(shape, p)));
  scene.fog = new THREE.FogExp2(m.fog, kind === "studio" ? 0.05 : 0.03);
  scene.add(new THREE.HemisphereLight(m.hemi[0], m.hemi[1], m.hemi[2]));
  const key = new THREE.DirectionalLight(m.key, 2.3);
  key.position.set(-2.5, 4, 4.5);
  const rimA = new THREE.DirectionalLight(m.rimA, 2.0);
  rimA.position.set(3, 3, -3);
  const rimB = new THREE.DirectionalLight(m.rimB, 1.3);
  rimB.position.set(-3, 2, -3);
  // A soft fill from the front, so faces read on every skin tone.
  const fill = new THREE.DirectionalLight("#fff3e6", 0.75);
  fill.position.set(0.5, 1.2, 5);
  scene.add(key, rimA, rimB, fill);

  if (kind === "item") {
    // A display case: the sky, the light, nothing else.
    scene.fog = null;
    return {
      scene,
      update: () => {},
      dispose: () => disposeScene(scene),
    };
  }
  if (kind !== "badge") {
    stars(scene, shape === "galaxy" ? 120 : 220, 2);
    const floor = new THREE.Mesh(disc(40, 6), mat(context, { color: m.floor, rough: 0.5 }));
    scene.add(floor);
    scenery(context, scene, shape, p, updates);
    const fireflies = sparkles({ count: 26 * context.settings.particles, radius: 2.6, height: 3, colors: [p.accent, "#ffe7b0"], size: 0.06, speed: 0.04, swirl: 0.08, shape: "dot", seed: 31, fill: 1, time: context.time, pixelRatio: context.pixelRatio });
    fireflies.position.z = -1;
    scene.add(fireflies);
  }
  // The dais the child stands on: a cut gem with a ring of light.
  const daisTop = 0.16;
  const dais = new THREE.Mesh(cyl(FINE, 0.72, 0.82, daisTop, 1), mat(context, { color: m.dais, rough: 0.35, shiny: true }));
  dais.position.y = daisTop / 2;
  const face = new THREE.Mesh(cyl(FINE, 0.64, 0.64, 0.015, 1), mat(context, { color: shade(m.dais, 0.08), rough: 0.3 }));
  face.position.y = daisTop + 0.004;
  const rim = new THREE.Mesh(torus(FINE, 0.77, 0.016, Math.PI * 2, 1), mat(context, { color: m.daisRim, emissive: m.daisRim, glow: 1.1 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = daisTop - 0.005;
  scene.add(dais, face, rim);
  if (context.settings.pointLights && kind === "studio") {
    const warm = new THREE.PointLight(p.accent, 2.2, 4, 1.6);
    warm.position.set(-1.2, 1.9, 1.2);
    scene.add(warm);
  }
  return {
    scene,
    update: (t) => updates.forEach((u) => u(t)),
    dispose: () => disposeScene(scene),
  };
}

/** The height of the dais's top, where the child stands. */
export const DAIS_TOP = 0.16;

function disposeScene(scene: THREE.Scene) {
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material as THREE.Material | undefined;
    if (material && !Array.isArray(material) && material.userData.own) material.dispose();
  });
}
