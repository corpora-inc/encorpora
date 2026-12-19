/**
 * Bloom's materials: soft, lit surfaces with a little light around every
 * edge. Skin is warm where light passes through it, cloth has a velvet
 * sheen, hair a band of shine, and the small hard things (buttons, eyes,
 * shoe soles) a clear gloss.
 *
 * One material per distinct spec and tier, shared by every mesh and view,
 * and marked bakeable so rigid parts merge into a few draw calls. The tiers
 * differ for real: high is physically based with sheen and clearcoat, medium
 * standard, low lambert. Every tier keeps the rim light, the cheapest thing
 * that makes a form read round.
 */
import * as THREE from "three";
import type { LookContext } from "../../look";
import type { Facets } from "../../kit/shapes";

/** What a surface is made of. */
export type Stuff =
  /** Skin: warm in its shadows and at its edges. */
  | "skin"
  /** Woven or knitted: soft sheen, no hard highlight. */
  | "cloth"
  /** Hair: a band of shine across the curve. */
  | "hair"
  /** Painted or moulded: soles, buttons, toys. */
  | "plastic"
  /** Clear gloss: eyes, lenses, patent shoes. */
  | "gloss"
  /** Metal: buckles, frames, tiaras. */
  | "metal"
  /** No shading: lines, glints, glowing trims. */
  | "flat";

export type MatSpec = {
  color: THREE.ColorRepresentation;
  stuff?: Stuff;
  rough?: number;
  emissive?: THREE.ColorRepresentation;
  glow?: number;
  opacity?: number;
  side?: THREE.Side;
};

/** Bloom's own colours for the stage and the face. */
export const P = {
  ink: "#2a1622",
  mouth: "#5a1f2e",
  tongue: "#ff8a98",
  teeth: "#fffaf3",
  white: "#fffdf8",
  rim: "#ffe6f2",
  shadow: "#1a0f2a",
} as const;

/** How round things are cut, by tier: high is smooth, low still curved. */
const FACETS: Record<string, Record<"body" | "head" | "fine" | "hair", Facets>> = {
  high: { body: { seg: 26, flat: false }, head: { seg: 40, flat: false }, fine: { seg: 16, flat: false }, hair: { seg: 26, flat: false } },
  medium: { body: { seg: 20, flat: false }, head: { seg: 30, flat: false }, fine: { seg: 12, flat: false }, hair: { seg: 18, flat: false } },
  low: { body: { seg: 12, flat: false }, head: { seg: 18, flat: false }, fine: { seg: 8, flat: false }, hair: { seg: 10, flat: false } },
};
export const facets = (context: LookContext, part: "body" | "head" | "fine" | "hair") => FACETS[context.tier]![part];

/** A light from behind on every edge: shared, so a stage can tint it. */
export const rimLight = {
  color: { value: new THREE.Color(P.rim) },
  strength: { value: 0.16 },
};

const hex = (c: THREE.ColorRepresentation) => new THREE.Color(c).getHexString();
const keyOf = (tier: string, s: MatSpec) =>
  [
    tier,
    s.stuff ?? "plastic",
    hex(s.color),
    s.rough ?? -1,
    s.emissive === undefined ? "" : hex(s.emissive),
    s.glow ?? 0,
    s.opacity ?? 1,
    s.side ?? 0,
  ].join(",");

const cache = new Map<string, THREE.Material>();

/** GLSL added after the emissive is read: rim light, and per stuff its
 * own touch. `normal` and `vViewPosition` are in view space. */
function shaderExtras(stuff: Stuff) {
  const rimPower = stuff === "skin" ? "2.6" : stuff === "cloth" ? "2.2" : "3.0";
  const rimScale = stuff === "metal" || stuff === "gloss" ? "0.5" : stuff === "cloth" ? "1.1" : "1.0";
  let extra = "";
  if (stuff === "skin") {
    // Light passing through: a warm red-orange lift in the half-shadow
    // and at the edge, scaled by the skin's own colour so every tone
    // warms the same way, darker tones included.
    extra = `
      float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      vec3 warm = mix(vec3(1.0, 0.36, 0.26), vec3(1.0, 0.55, 0.42), facing);
      totalEmissiveRadiance += diffuseColor.rgb * warm * (0.05 + 0.16 * pow(1.0 - facing, 1.6));`;
  } else if (stuff === "hair") {
    // A band of shine across the hair's curve (seen from the front, the
    // normals pointing a little up), in a lighter tint of the hair.
    extra = `
      float band = smoothstep(0.18, 0.42, normal.y) * smoothstep(0.78, 0.5, normal.y);
      band *= clamp(dot(normal, normalize(vViewPosition)) * 1.3, 0.0, 1.0);
      totalEmissiveRadiance += (diffuseColor.rgb * 0.6 + vec3(0.12)) * band * 0.32;`;
  }
  return `
    #include <emissivemap_fragment>
    {
      float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${rimPower});
      totalEmissiveRadiance += uRimColor * rimF * uRimStrength * ${rimScale} * uRimLift;
      ${extra}
    }`;
}

function withRim<M extends THREE.Material>(m: M, stuff: Stuff, color: THREE.Color): M {
  if (stuff === "flat") return m;
  // Dark colours get a little more rim, so a black jumper still has edges.
  const lum = color.r * 0.3 + color.g * 0.59 + color.b * 0.11;
  const lift = { value: 1.15 - Math.min(1, lum) * 0.5 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimLight.color;
    shader.uniforms.uRimStrength = rimLight.strength;
    shader.uniforms.uRimLift = lift;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uRimLift;\nvoid main() {")
      .replace("#include <emissivemap_fragment>", shaderExtras(stuff));
  };
  // One program per stuff: the lift is a uniform.
  m.customProgramCacheKey = () => `bloom:${stuff}`;
  return m;
}

/** The material for a spec in this tier: made once, shared. */
export function mat(context: LookContext, s: MatSpec): THREE.Material {
  const k = keyOf(context.tier, s);
  const found = cache.get(k);
  if (found) return found;
  const stuff = s.stuff ?? "plastic";
  const color = new THREE.Color(s.color);
  const opacity = s.opacity ?? 1;
  const common = {
    color,
    emissive: new THREE.Color(s.emissive ?? 0x000000),
    emissiveIntensity: s.glow ?? 0,
    transparent: opacity < 1,
    opacity,
    side: s.side ?? THREE.FrontSide,
    depthWrite: opacity >= 1,
  };
  let m: THREE.Material;
  if (stuff === "flat") m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: common.side, depthWrite: opacity >= 1 });
  else if (context.tier === "low") m = new THREE.MeshLambertMaterial(common);
  else {
    const rough =
      s.rough ??
      { skin: 0.62, cloth: 0.86, hair: 0.55, plastic: 0.5, gloss: 0.16, metal: 0.32, flat: 1 }[stuff];
    const metalness = stuff === "metal" ? 0.85 : 0;
    if (context.tier === "high" && (stuff === "cloth" || stuff === "gloss" || stuff === "skin")) {
      m = new THREE.MeshPhysicalMaterial({
        ...common,
        roughness: rough,
        metalness,
        ...(stuff === "cloth"
          ? { sheen: 0.5, sheenRoughness: 0.6, sheenColor: color.clone().lerp(new THREE.Color("#ffffff"), 0.25) }
          : stuff === "gloss"
            ? { clearcoat: 1, clearcoatRoughness: 0.08 }
            : { sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color("#ffd2c4") }),
      });
    } else m = new THREE.MeshStandardMaterial({ ...common, roughness: rough, metalness });
  }
  withRim(m, stuff, color);
  m.userData.bake = true;
  cache.set(k, m);
  return m;
}

/** Lighter (l > 0) or darker (l < 0) in lightness, same hue. */
export function shade(c: THREE.ColorRepresentation, l: number) {
  const color = new THREE.Color(c);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + l)));
}

/** Free every shared material (the engine is going away). */
export function disposeMaterials() {
  for (const m of cache.values()) m.dispose();
  cache.clear();
}
