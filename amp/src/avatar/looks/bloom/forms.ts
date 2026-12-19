/**
 * Bloom's smooth forms. Everything is curved and shaded smooth, so a seam
 * in the normals would show as a crease: every form here is welded
 * (`soft`) before its normals are computed. Segment counts come from the
 * tier (materials.ts `facets`): the low tier is the same shapes, coarser.
 */
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Facets } from "../../kit/shapes";

/** Weld the seams and recompute normals: one smooth surface. */
export function soft(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const key of Object.keys(g.attributes)) if (key !== "position") g.deleteAttribute(key);
  const welded = mergeVertices(g, 1e-5);
  welded.computeVertexNormals();
  return welded;
}

/** A ball, stretched by `scale`. */
export function ball(f: Facets, r: number, scale: readonly [number, number, number] = [1, 1, 1], segMul = 1) {
  const around = Math.max(8, Math.round(f.seg * segMul));
  const down = Math.max(6, Math.round(f.seg * 0.7 * segMul));
  const g = new THREE.SphereGeometry(r, around, down);
  g.scale(...scale);
  return soft(g);
}

/** A rounded limb from radius r0 (bottom, at the origin) to r1 at
 * `length` up, both ends domed. */
export function limb(f: Facets, r0: number, r1: number, length: number, segMul = 1) {
  const around = Math.max(8, Math.round(f.seg * 0.8 * segMul));
  const caps = Math.max(3, Math.round(f.seg / 5));
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= caps; i++) {
    const a = -Math.PI / 2 + (i / caps) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0));
  }
  // A gentle belly along the limb: a little fuller a third of the way.
  const mid = 3;
  for (let i = 1; i < mid; i++) {
    const u = i / mid;
    const r = r0 + (r1 - r0) * u + Math.sin(u * Math.PI) * 0.06 * Math.max(r0, r1);
    points.push(new THREE.Vector2(r, length * u));
  }
  for (let i = 0; i <= caps; i++) {
    const a = (i / caps) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(a) * r1, length + Math.sin(a) * r1));
  }
  points[0]!.x = 0;
  points[points.length - 1]!.x = 0;
  return soft(new THREE.LatheGeometry(points, around));
}

/** A lathe through (radius, y) control points, smoothed by a spline, and
 * squashed front to back by `zScale`. Open ends stay open. */
export function turned(
  f: Facets,
  points: readonly (readonly [number, number])[],
  zScale = 1,
  segMul = 1,
  steps = 0,
) {
  const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const n = steps || Math.max(points.length * 2, Math.round(f.seg * 0.9));
  const profile = curve.getPoints(n).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const g = new THREE.LatheGeometry(profile, Math.max(8, Math.round(f.seg * segMul)));
  g.scale(1, 1, zScale);
  return soft(g);
}

/** A ring of cloth or a cuff: a torus, squashed by `scale`. */
export function ring(f: Facets, r: number, tube: number, scale: readonly [number, number, number] = [1, 1, 1], arc = Math.PI * 2) {
  // Round along the ring; a thin tube needs few sides.
  const g = new THREE.TorusGeometry(r, tube, Math.max(5, Math.min(10, Math.round(f.seg / 3))), Math.max(10, Math.round(f.seg * 1.2)), arc);
  g.rotateX(Math.PI / 2);
  g.scale(...scale);
  return arc < Math.PI * 2 ? (g.computeVertexNormals(), g) : soft(g);
}

/** A soft stroke along points with round ends: brows, smiles, piping. */
export function stroke(f: Facets, points: THREE.Vector3[], radius: number, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  const radial = Math.max(6, Math.round(f.seg / 2));
  const tube = new THREE.TubeGeometry(curve, Math.max(10, points.length * 6), radius, radial, closed);
  if (closed) return soft(tube);
  const ends = [curve.getPoint(0), curve.getPoint(1)].map((p) => {
    const cap = new THREE.SphereGeometry(radius, radial, Math.max(4, Math.round(radial * 0.7)));
    cap.translate(p.x, p.y, p.z);
    return cap;
  });
  const parts = [tube, ...ends].map((g) => {
    for (const key of Object.keys(g.attributes)) if (key !== "position") g.deleteAttribute(key);
    return g.index ? g.toNonIndexed() : g;
  });
  const merged = new THREE.BufferGeometry();
  const total = parts.reduce((n, g) => n + g.attributes.position!.count, 0);
  const pos = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position!.array as Float32Array, o);
    o += g.attributes.position!.count * 3;
  }
  merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return soft(merged);
}

/** A flat outline (a mouth, a patch, a star), puffed: rounded edges all
 * round, `depth` thick, centred on z = 0. */
export function puffed(f: Facets, shape: THREE.Shape, depth: number, bevel = depth * 0.6) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: Math.max(2, Math.round(f.seg / 8)),
    curveSegments: Math.max(6, Math.round(f.seg / 2)),
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

/**
 * The head: one smooth surface, not a ball. Full cheeks low at the front,
 * a soft chin, a rounder crown behind. `r` is its radius at the eyes.
 */
export function headForm(f: Facets, r: number) {
  const g = new THREE.SphereGeometry(r, Math.round(f.seg * 1.2), Math.round(f.seg * 0.9));
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(r);
    const front = THREE.MathUtils.smoothstep(v.z, -0.3, 0.7);
    // Cheeks: fuller low on the face's sides.
    const cheek = Math.exp(-(((v.y + 0.32) / 0.32) ** 2)) * front;
    // The jaw narrows a little under the cheeks into a soft chin.
    const jaw = THREE.MathUtils.smoothstep(-v.y, 0.55, 0.95);
    // The back of the head is rounder and fuller than the face.
    const back = THREE.MathUtils.smoothstep(-v.z, 0.0, 0.8) * THREE.MathUtils.smoothstep(v.y, -0.4, 0.4);
    const x = v.x * (1.05 + 0.07 * cheek - 0.1 * jaw) * (1 + 0.02 * back);
    const y = v.y * (v.y < 0 ? 0.92 : 0.98);
    const z = v.z * (v.z > 0 ? 0.93 + 0.04 * cheek : 1.0 + 0.04 * back) + 0.02 * cheek;
    p.setXYZ(i, x * r, y * r, z * r);
  }
  return soft(g);
}

/** Where the head's surface is in front of (x, y), in skull space: for
 * putting features on the face. Matches `headForm` closely enough. */
export function faceZ(r: number, x: number, y: number) {
  const u = x / (r * 1.05);
  const w = y / (r * (y < 0 ? 0.92 : 0.98));
  const cheek = Math.exp(-(((w + 0.32) / 0.32) ** 2));
  const zz = Math.sqrt(Math.max(0, 1 - u * u - w * w));
  return r * (zz * (0.93 + 0.04 * cheek) + 0.02 * cheek);
}

/** A soft round spot, for blush and glows: white in the middle, clear at
 * the edge. Drawn once, in code. */
let spotTexture: THREE.DataTexture | null = null;
export function spot() {
  if (spotTexture) return spotTexture;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (x + 0.5) / n - 0.5;
      const dy = (y + 0.5) / n - 0.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const a = Math.pow(1 - d, 1.8);
      const i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  spotTexture = new THREE.DataTexture(data, n, n);
  spotTexture.needsUpdate = true;
  spotTexture.magFilter = THREE.LinearFilter;
  spotTexture.minFilter = THREE.LinearFilter;
  return spotTexture;
}
export function disposeForms() {
  spotTexture?.dispose();
  spotTexture = null;
}
