/**
 * Light effects any look can use: an additive halo, GPU particles, rings on
 * the floor, a gradient sky and a soft contact shadow. The halo's falloff is
 * drawn in code; it is the only texture. Ported from the art spike.
 */
import * as THREE from "three";
import { seeded } from "./shapes";

let glowTexture: THREE.Texture | null = null;
/** A soft round falloff, computed once (no canvas: it builds anywhere,
 * tests included). */
export function glowTex() {
  if (glowTexture) return glowTexture;
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  // The same stops as a radial gradient: 1 → 0.75 → 0.22 → 0.
  const stops: [number, number][] = [[0, 1], [0.18, 0.75], [0.45, 0.22], [1, 0]];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2));
      let a = 0;
      for (let i = 1; i < stops.length; i++) {
        const [r0, a0] = stops[i - 1]!;
        const [r1, a1] = stops[i]!;
        if (r <= r1) {
          a = a0 + ((a1 - a0) * (r - r0)) / (r1 - r0);
          break;
        }
      }
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
    }
  glowTexture = new THREE.DataTexture(data, n, n);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  glowTexture.magFilter = THREE.LinearFilter;
  glowTexture.minFilter = THREE.LinearFilter;
  glowTexture.needsUpdate = true;
  return glowTexture;
}

export function disposeFx() {
  glowTexture?.dispose();
  glowTexture = null;
}

/** An additive halo billboard. */
export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 0.8) {
  const material = new THREE.SpriteMaterial({
    map: glowTex(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  material.userData.own = true;
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(size);
  sprite.renderOrder = 5;
  return sprite;
}

export type SparkShape = "dot" | "star" | "diamond";

/**
 * Rising, swirling particles, animated entirely on the GPU in one draw. Each
 * loops on its own phase, so nothing is ever respawned.
 */
export function sparkles(options: {
  count: number;
  radius: number;
  height: number;
  colors: THREE.ColorRepresentation[];
  size: number;
  time: { value: number };
  pixelRatio: { value: number };
  speed?: number;
  swirl?: number;
  shape?: SparkShape;
  seed?: number;
  /** Hug a ring (0) or fill the cylinder (1). */
  fill?: number;
}) {
  const random = seeded(options.seed ?? 7);
  const n = Math.max(1, Math.round(options.count));
  const position = new Float32Array(n * 3);
  const seed = new Float32Array(n * 4);
  const color = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    seed.set([random(), random(), random(), random()], i * 4);
    c.set(options.colors[i % options.colors.length]!);
    color.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  g.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
  g.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, options.height / 2, 0),
    Math.max(options.radius, options.height),
  );
  const shape = { dot: 0, star: 1, diamond: 2 }[options.shape ?? "dot"];
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: options.time,
      uPR: options.pixelRatio,
      uRadius: { value: options.radius },
      uHeight: { value: options.height },
      uSize: { value: options.size },
      uSpeed: { value: options.speed ?? 0.25 },
      uSwirl: { value: options.swirl ?? 0.6 },
      uFill: { value: options.fill ?? 0.6 },
      uBurst: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aColor;
      uniform float uTime, uPR, uRadius, uHeight, uSize, uSpeed, uSwirl, uFill, uBurst;
      varying vec3 vColor; varying float vAlpha; varying float vSpin;
      void main(){
        float life = fract(aSeed.y + uTime * uSpeed * (0.6 + 0.8 * aSeed.z));
        float ang = aSeed.x * 6.2831 + uTime * uSwirl * (0.5 + aSeed.w) + life * 2.0;
        float rr = uRadius * mix(1.0, 0.35 + 0.65 * aSeed.w, uFill) * (1.0 + uBurst * 0.8);
        vec3 p = vec3(cos(ang) * rr, life * uHeight, sin(ang) * rr);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.65 + 0.35 * sin(uTime * 7.0 + aSeed.x * 40.0);
        vAlpha = sin(3.14159 * life) * tw;
        vColor = aColor;
        vSpin = aSeed.z * 6.28 + uTime * (aSeed.w - 0.5) * 3.0;
        gl_PointSize = uSize * uPR * (0.6 + 0.6 * aSeed.z) * (1.0 + uBurst) * (300.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vAlpha; varying float vSpin;
      void main(){
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float a = 0.0;
        #if SHAPE == 0
          a = pow(max(0.0, 1.0 - length(p)), 1.6);
        #elif SHAPE == 1
          float cs = cos(vSpin), sn = sin(vSpin);
          p = mat2(cs, -sn, sn, cs) * p;
          float arms = max(smoothstep(0.16, 0.0, abs(p.x)) * (1.0 - abs(p.y)), smoothstep(0.16, 0.0, abs(p.y)) * (1.0 - abs(p.x)));
          a = clamp(arms * 1.2 + pow(max(0.0, 1.0 - length(p) * 2.2), 1.5), 0.0, 1.0);
        #else
          float cs = cos(vSpin), sn = sin(vSpin);
          p = mat2(cs, -sn, sn, cs) * p;
          a = smoothstep(0.85, 0.7, abs(p.x) + abs(p.y));
        #endif
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor * a * vAlpha, a * vAlpha);
      }`,
    defines: { SHAPE: shape },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  material.userData.own = true;
  const points = new THREE.Points(g, material);
  points.renderOrder = 6;
  return points;
}

/** Rings of light that pulse out across the floor. */
export function groundGlow(
  color: THREE.ColorRepresentation,
  radius: number,
  time: { value: number },
  rings = 1,
) {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2);
  g.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uColor: { value: new THREE.Color(color) },
      uRings: { value: rings },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uRings; uniform vec3 uColor; varying vec2 vUv;
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        float core = pow(max(0.0, 1.0 - r), 2.2) * 0.3;
        float ring = 0.0;
        for (int i = 0; i < 2; i++) {
          float ph = fract(uTime * 0.33 + float(i) * 0.5);
          ring += smoothstep(0.045, 0.0, abs(r - (0.2 + ph * 0.75))) * (1.0 - ph) * uRings;
        }
        float a = (core + ring * 0.9) * smoothstep(1.0, 0.9, r);
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  material.userData.own = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 4;
  return mesh;
}

/** A gradient dome for the sky; `extra` adds GLSL that changes `c`. */
export function skyDome(
  stops: {
    top: THREE.ColorRepresentation;
    mid: THREE.ColorRepresentation;
    bottom: THREE.ColorRepresentation;
  },
  time: { value: number },
  radius = 60,
  extra = "",
) {
  const g = new THREE.SphereGeometry(radius, 32, 16);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(stops.top) },
      uMid: { value: new THREE.Color(stops.mid) },
      uBot: { value: new THREE.Color(stops.bottom) },
      uTime: time,
    },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uMid, uBot; uniform float uTime; varying vec3 vP;
      void main(){
        float h = vP.y;
        vec3 c = h > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.55, h)) : mix(uMid, uBot, smoothstep(0.0, 0.25, -h));
        ${extra}
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  material.userData.own = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = -10;
  return mesh;
}

/** A soft contact shadow: cheaper than a shadow map, kind to weak GPUs. */
export function blobShadow(radius: number, opacity = 0.28, color: THREE.ColorRepresentation = 0x000000) {
  const g = new THREE.PlaneGeometry(radius * 2, radius * 2);
  g.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv; void main(){ float r = length(vUv*2.0-1.0); float a = smoothstep(1.0, 0.2, r) * uOpacity; gl_FragColor = vec4(uColor, a); }`,
    transparent: true,
    depthWrite: false,
  });
  material.userData.own = true;
  const mesh = new THREE.Mesh(g, material);
  mesh.position.y = 0.003;
  mesh.renderOrder = 1;
  return mesh;
}
