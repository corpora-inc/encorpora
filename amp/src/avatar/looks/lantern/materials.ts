/**
 * Lantern Night's materials: flat-shaded, cut-gem surfaces at blue hour.
 * One material per distinct spec, shared by every mesh and every view, and
 * marked bakeable so rigid parts merge into a few draw calls. The low tier
 * swaps physically based shading for lambert; the facets look the same.
 */
import * as THREE from "three";
import type { LookContext } from "../../look";

export const P = {
  night: "#16123a",
  plum: "#3a2160",
  magenta: "#d63a8f",
  teal: "#1d8a8f",
  gold: "#ffc15a",
  amber: "#ff9a3c",
  cyan: "#43f0ff",
  violet: "#8f6bff",
  cream: "#ffe9c9",
  ink: "#1a1030",
  white: "#fbf6ef",
} as const;

export type MatSpec = {
  color: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  glow?: number;
  rough?: number;
  metal?: number;
  opacity?: number;
  /** A tighter highlight: shoes, visors, eyes. */
  shiny?: boolean;
  side?: THREE.Side;
  /** Smooth normals (eyes and glints read better round). */
  smooth?: boolean;
};

const hex = (c: THREE.ColorRepresentation) => new THREE.Color(c).getHexString();
const key = (tier: string, s: MatSpec) =>
  [
    tier,
    hex(s.color),
    s.emissive === undefined ? "" : hex(s.emissive),
    s.glow ?? 0,
    s.rough ?? -1,
    s.metal ?? -1,
    s.opacity ?? 1,
    s.shiny ? 1 : 0,
    s.side ?? 0,
    s.smooth ? 1 : 0,
  ].join(",");

const cache = new Map<string, THREE.Material>();

/** The material for a spec in this tier: made once, shared. */
export function mat(context: LookContext, s: MatSpec): THREE.Material {
  const k = key(context.tier, s);
  let m = cache.get(k);
  if (m) return m;
  const common = {
    color: s.color,
    emissive: s.emissive ?? 0x000000,
    emissiveIntensity: s.glow ?? 0,
    flatShading: !s.smooth,
    transparent: (s.opacity ?? 1) < 1,
    opacity: s.opacity ?? 1,
    side: s.side ?? THREE.FrontSide,
    depthWrite: (s.opacity ?? 1) >= 1,
  };
  m = context.settings.pbr
    ? new THREE.MeshStandardMaterial({
        ...common,
        roughness: s.shiny ? 0.25 : (s.rough ?? 0.62),
        metalness: s.metal ?? 0.04,
      })
    : new THREE.MeshLambertMaterial(common);
  m.userData.bake = true;
  cache.set(k, m);
  return m;
}

/** Shader materials made once per tier and shared. */
const shared = new Map<string, THREE.Material>();
function once<T extends THREE.Material>(k: string, make: () => T): T {
  let m = shared.get(k) as T | undefined;
  if (!m) {
    m = make();
    shared.set(k, m);
  }
  return m;
}

/** Facet-aware iridescence: each face catches a different colour as it
 * turns. The prism gems, crystals and shards. */
export function prismMat(context: LookContext, opacity = 0.92) {
  return once(`prism:${opacity}`, () => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: context.time },
      vertexShader: /* glsl */ `
        varying vec3 vV;
        void main(){
          mat4 mv = modelViewMatrix;
          #ifdef USE_INSTANCING
            mv = modelViewMatrix * instanceMatrix;
          #endif
          vec4 p = mv * vec4(position, 1.0);
          vV = p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vV;
        vec3 hue(float h){ return clamp(abs(mod(h*6.0 + vec3(0,4,2), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main(){
          vec3 n = normalize(cross(dFdx(vV), dFdy(vV)));
          float f = 1.0 - abs(dot(n, normalize(-vV)));
          vec3 c = hue(0.5 + n.x * 0.35 + n.y * 0.25 + uTime * 0.08);
          c = mix(vec3(0.75, 0.9, 1.0), c, 0.7) * (0.65 + 0.9 * f);
          float spec = pow(max(0.0, dot(reflect(normalize(vV), n), normalize(vec3(0.3, 0.8, 0.4)))), 12.0);
          gl_FragColor = vec4(c + spec * 0.8, ${opacity.toFixed(2)});
        }`,
      transparent: opacity < 1,
    });
    return m;
  });
}

/**
 * Light that flows across a surface: the legendary pieces' animated
 * material. Bands of `a`, `b` and `c` run up the object in its own space.
 */
export function flowMat(
  context: LookContext,
  base: THREE.ColorRepresentation,
  a: THREE.ColorRepresentation,
  b: THREE.ColorRepresentation,
  c: THREE.ColorRepresentation,
  strength = 0.75,
  scale = 9,
) {
  return once(
    `flow:${context.tier}:${hex(base)}:${hex(a)}:${hex(b)}:${hex(c)}:${strength}:${scale}`,
    () => {
      const params = {
        color: base,
        flatShading: true,
        emissive: 0xffffff,
        emissiveIntensity: 1,
      };
      const m = context.settings.pbr
        ? new THREE.MeshStandardMaterial({ ...params, roughness: 0.45, metalness: 0.1 })
        : new THREE.MeshLambertMaterial(params);
      const uniforms = {
        uTime: context.time,
        uA: { value: new THREE.Color(a) },
        uB: { value: new THREE.Color(b) },
        uC: { value: new THREE.Color(c) },
        uStrength: { value: strength },
        uScale: { value: scale },
      };
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vFlow;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = position;");
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            "#include <common>\nvarying vec3 vFlow; uniform float uTime, uStrength, uScale; uniform vec3 uA, uB, uC;",
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
            float k = sin(vFlow.y * uScale - uTime * 1.6 + vFlow.x * 5.0 + vFlow.z * 3.0) * 0.5 + 0.5;
            vec3 band = mix(uA, uB, k);
            band = mix(band, uC, pow(sin(vFlow.y * uScale * 0.45 + uTime * 1.1) * 0.5 + 0.5, 6.0));
            totalEmissiveRadiance = band * uStrength;`,
          );
      };
      m.customProgramCacheKey = () => `flow-${context.tier}`;
      m.userData.bake = true;
      return m;
    },
  );
}

/** Pulse a shared material's glow, whatever kind it is. */
export function pulse(m: THREE.Material, base: number, amp: number, speed: number, phase = 0) {
  return (t: number) => {
    const v = base + amp * (0.5 + 0.5 * Math.sin(t * speed + phase));
    if ("emissiveIntensity" in m) (m as THREE.MeshStandardMaterial).emissiveIntensity = v;
  };
}

/** A colour lightened or darkened by `l` in HSL lightness. */
export function shade(color: THREE.ColorRepresentation, l: number, s = 1) {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * s), Math.max(0, Math.min(1, hsl.l + l)));
  return c;
}

export function disposeMaterials() {
  for (const m of cache.values()) m.dispose();
  for (const m of shared.values()) m.dispose();
  cache.clear();
  shared.clear();
}
