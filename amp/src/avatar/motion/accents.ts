/**
 * A reaction's light and particles (library.ts `Accent`): bursts of stars,
 * a puff at the new item, a ring of light that sweeps the body, confetti,
 * sparkles rising, hearts. Each is one draw, animated on the GPU, and gone
 * when it ends. The flash and the spotlight are drawn over the picture by
 * the view (engine.ts), not here. Look-independent: colours come from the
 * item's own art.
 */
import * as THREE from "three";
import { random } from "./curves";
import type { AccentKind } from "./types";

export type AccentHandle = {
  readonly object: THREE.Object3D;
  readonly duration: number;
  /** Seconds since it started. */
  update(age: number): void;
  dispose(): void;
};

type Shape = "star" | "dot" | "rect" | "heart";

const SHAPES: Record<Shape, number> = { dot: 0, star: 1, rect: 2, heart: 3 };

function particles(options: {
  count: number;
  duration: number;
  shape: Shape;
  size: number;
  gravity: number;
  drag: number;
  flutter?: number;
  pixelRatio: { value: number };
  seed: number;
  colors: readonly THREE.ColorRepresentation[];
  emit: (r: () => number, i: number, position: THREE.Vector3, velocity: THREE.Vector3) => void;
}): AccentHandle {
  const n = Math.max(1, Math.round(options.count));
  const r = random(options.seed);
  const pos = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const seed = new Float32Array(n * 2);
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    options.emit(r, i, p.set(0, 0, 0), v.set(0, 0, 0));
    pos.set([p.x, p.y, p.z], i * 3);
    vel.set([v.x, v.y, v.z], i * 3);
    c.set(options.colors[i % options.colors.length]!);
    col.set([c.r, c.g, c.b], i * 3);
    seed.set([r(), r()], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aVel", new THREE.BufferAttribute(vel, 3));
  g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 2));
  const age = { value: 0 };
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uAge: age,
      uDur: { value: options.duration },
      uG: { value: options.gravity },
      uDrag: { value: options.drag },
      uFlutter: { value: options.flutter ?? 0 },
      uSize: { value: options.size },
      uPR: options.pixelRatio,
    },
    defines: { SHAPE: SHAPES[options.shape] },
    vertexShader: /* glsl */ `
      attribute vec3 aVel; attribute vec3 aColor; attribute vec2 aSeed;
      uniform float uAge, uDur, uG, uDrag, uFlutter, uSize, uPR;
      varying vec3 vC; varying float vA; varying float vSpin;
      void main(){
        float t = max(0.0, uAge - aSeed.y * 0.12);
        float k = max(0.001, uDrag);
        vec3 p = position + aVel * (1.0 - exp(-k * t)) / k;
        p.y -= 0.5 * uG * t * t;
        p.x += sin(t * 5.0 + aSeed.x * 20.0) * uFlutter;
        p.z += cos(t * 4.0 + aSeed.x * 13.0) * uFlutter * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float life = t / uDur;
        vA = smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.6, 1.0, life));
        vC = aColor;
        vSpin = aSeed.x * 6.28 + t * (aSeed.y - 0.5) * 9.0;
        gl_PointSize = uSize * uPR * (0.6 + 0.8 * aSeed.x) * (300.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA; varying float vSpin;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float cs = cos(vSpin), sn = sin(vSpin);
        vec2 q = mat2(cs, -sn, sn, cs) * p;
        float a = 0.0;
        #if SHAPE == 0
          a = pow(max(0.0, 1.0 - length(p)), 1.5);
        #elif SHAPE == 1
          float arms = max(smoothstep(0.16, 0.0, abs(q.x)) * (1.0 - abs(q.y)), smoothstep(0.16, 0.0, abs(q.y)) * (1.0 - abs(q.x)));
          a = clamp(arms * 1.3 + pow(max(0.0, 1.0 - length(p) * 2.2), 1.5), 0.0, 1.0);
        #elif SHAPE == 2
          float flip = abs(cos(vSpin * 1.7));
          a = step(abs(q.x), 0.75) * step(abs(q.y), 0.42 * flip + 0.06);
        #else
          vec2 h = vec2(p.x, -p.y * 1.1 + 0.25);
          float x2 = h.x * h.x;
          float heart = x2 + pow(h.y - pow(x2, 0.33), 2.0);
          a = smoothstep(0.62, 0.5, heart);
        #endif
        if (a * vA < 0.01) discard;
        #if SHAPE == 2
          gl_FragColor = vec4(vC, a * vA);
        #else
          gl_FragColor = vec4(vC * a * vA, a * vA);
        #endif
      }`,
    transparent: true,
    depthWrite: false,
    blending: options.shape === "rect" ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 8;
  return {
    object: points,
    duration: options.duration + 0.15,
    update: (a) => {
      age.value = a;
    },
    dispose: () => {
      g.dispose();
      m.dispose();
    },
  };
}

/** A ring of light that sweeps down the body. */
function sweep(color: THREE.ColorRepresentation, top: number, bottom: number, radius: number): AccentHandle {
  const g = new THREE.TorusGeometry(radius, 0.012, 6, 48);
  g.rotateX(Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.05, 6, 48).rotateX(Math.PI / 2), m.clone());
  const group = new THREE.Group();
  const ring = new THREE.Mesh(g, m);
  group.add(ring, halo);
  group.renderOrder = 8;
  const duration = 0.85;
  return {
    object: group,
    duration,
    update: (age) => {
      const t = Math.min(1, age / duration);
      const e = 1 - Math.pow(1 - t, 2);
      group.position.y = top + (bottom - top) * e;
      const a = Math.sin(Math.PI * t);
      m.opacity = 0.95 * a;
      (halo.material as THREE.MeshBasicMaterial).opacity = 0.25 * a;
      group.scale.setScalar(1 + 0.25 * Math.sin(Math.PI * t));
    },
    dispose: () => {
      g.dispose();
      halo.geometry.dispose();
      m.dispose();
      (halo.material as THREE.Material).dispose();
    },
  };
}

export type AccentPlace = {
  /** Where the new thing is (world). */
  at: THREE.Vector3;
  /** The top of the head and the floor under the child (world y). */
  top: number;
  floor: number;
  colors: readonly THREE.ColorRepresentation[];
  pixelRatio: { value: number };
  /** Multiplies counts (the quality tier). */
  amount: number;
  seed: number;
};

/** An accent, placed in world space; null for the ones drawn flat. */
export function makeAccent(kind: AccentKind, place: AccentPlace): AccentHandle | null {
  const { at, colors } = place;
  const count = (n: number) => Math.max(4, Math.round(n * place.amount));
  const common = { pixelRatio: place.pixelRatio, seed: place.seed, colors };
  let handle: AccentHandle | null = null;
  switch (kind) {
    case "burst":
      handle = particles({
        ...common,
        count: count(34),
        duration: 1.3,
        shape: "star",
        size: 0.1,
        gravity: 0.7,
        drag: 2.6,
        emit: (r, _i, p, v) => {
          const u = r() * Math.PI * 2;
          const w = Math.acos(2 * r() - 1);
          const s = 1.4 + r() * 1.4;
          v.set(Math.sin(w) * Math.cos(u) * s, Math.abs(Math.cos(w)) * s * 0.8 + 0.5, Math.sin(w) * Math.sin(u) * s * 0.5 + 0.6);
          p.copy(at);
        },
      });
      break;
    case "puff":
      handle = particles({
        ...common,
        count: count(18),
        duration: 0.9,
        shape: "dot",
        size: 0.06,
        gravity: -0.3,
        drag: 4,
        emit: (r, i, p, v) => {
          const a = (i / 18) * Math.PI * 2 + r() * 0.3;
          v.set(Math.cos(a) * 1.1, 0.2 + r() * 0.4, Math.sin(a) * 1.1 + 0.3);
          p.copy(at);
        },
      });
      break;
    case "confetti":
      handle = particles({
        ...common,
        colors: [...colors, "#ffd76a", "#43f0ff", "#ff7ad9", "#9cff8a"],
        count: count(70),
        duration: 2.8,
        shape: "rect",
        size: 0.075,
        gravity: 0.55,
        drag: 3,
        flutter: 0.06,
        emit: (r, _i, p, v) => {
          p.set(at.x + (r() - 0.5) * 0.3, place.top + 0.15, at.z + (r() - 0.5) * 0.2);
          v.set((r() - 0.5) * 3.2, 1.6 + r() * 1.6, (r() - 0.2) * 1.6);
        },
      });
      break;
    case "rise":
      handle = particles({
        ...common,
        count: count(40),
        duration: 2.2,
        shape: "star",
        size: 0.07,
        gravity: -0.35,
        drag: 1.5,
        emit: (r, _i, p, v) => {
          const a = r() * Math.PI * 2;
          const rr = 0.35 + r() * 0.25;
          p.set(at.x + Math.cos(a) * rr, place.floor + r() * 0.5, at.z + Math.sin(a) * rr);
          v.set(-Math.sin(a) * 0.3, 0.5 + r() * 0.6, Math.cos(a) * 0.3);
        },
      });
      break;
    case "hearts":
      handle = particles({
        ...common,
        colors: ["#ff6f9a", "#ff9ec0", "#ffd0e0"],
        count: count(7),
        duration: 1.5,
        shape: "heart",
        size: 0.13,
        gravity: -0.4,
        drag: 2,
        flutter: 0.03,
        emit: (r, _i, p, v) => {
          p.set(at.x + (r() - 0.5) * 0.2, place.top - 0.05, at.z + 0.1);
          v.set((r() - 0.5) * 0.8, 0.4 + r() * 0.4, 0.2);
        },
      });
      break;
    case "sweep":
      handle = sweep(colors[0] ?? "#ffffff", place.top + 0.05, place.floor + 0.02, 0.34);
      handle.object.position.x = at.x;
      handle.object.position.z = at.z;
      break;
    case "flash":
    case "spotlight":
      return null;
  }
  return handle;
}
