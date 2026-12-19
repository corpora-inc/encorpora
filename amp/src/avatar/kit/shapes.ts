/**
 * Parametric geometry every look builds from: no models, no textures. A
 * faceted look asks for flat normals and few segments; a smooth one keeps
 * shared normals. Ported from the art spike (spikes/rewards-art).
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  mergeGeometries,
  mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";

/** How round things are cut: segments around, and facets or smooth. */
export type Facets = { readonly seg: number; readonly flat: boolean };

export function finish(f: Facets, g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!f.flat) return g;
  const flat = g.index ? g.toNonIndexed() : g;
  flat.computeVertexNormals();
  return flat;
}

export function sphere(
  f: Facets,
  r: number,
  scale: readonly [number, number, number] = [1, 1, 1],
  segMul = 1,
) {
  const around = Math.max(5, Math.round(f.seg * (f.flat ? 1.4 : 1) * segMul));
  const down = Math.max(4, Math.round(f.seg * (f.flat ? 1 : 0.75) * segMul));
  const g = new THREE.SphereGeometry(r, around, down);
  g.scale(...scale);
  return finish(f, g);
}

export function capsule(f: Facets, r: number, length: number, segMul = 1) {
  const around = Math.max(5, Math.round(f.seg * 0.85 * segMul));
  return finish(
    f,
    new THREE.CapsuleGeometry(r, length, Math.max(2, Math.round(around / 3)), around, 1),
  );
}

/** A capsule that tapers: radius r0 at the bottom, r1 at the top, both ends
 * rounded, origin at the bottom cap's centre. */
export function taper(f: Facets, r0: number, r1: number, length: number, segMul = 1) {
  const around = Math.max(5, Math.round(f.seg * 0.85 * segMul));
  const points: THREE.Vector2[] = [];
  const caps = 3;
  for (let i = 0; i <= caps; i++) {
    const a = -Math.PI / 2 + (i / caps) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0));
  }
  for (let i = 0; i <= caps; i++) {
    const a = (i / caps) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(a) * r1, length + Math.sin(a) * r1));
  }
  points[0]!.x = 0;
  points[points.length - 1]!.x = 0;
  const g = new THREE.LatheGeometry(points, around);
  g.computeVertexNormals();
  return finish(f, g);
}

export function cyl(
  f: Facets,
  rTop: number,
  rBottom: number,
  h: number,
  segMul = 1,
  open = false,
) {
  const around = Math.max(5, Math.round(f.seg * segMul));
  return finish(f, new THREE.CylinderGeometry(rTop, rBottom, h, around, 1, open));
}

export function torus(f: Facets, r: number, tube: number, arc = Math.PI * 2, segMul = 1) {
  const around = Math.max(6, Math.round(f.seg * segMul));
  return finish(
    f,
    new THREE.TorusGeometry(r, tube, Math.max(4, Math.round(around / 3)), around, arc),
  );
}

export function box(f: Facets, w: number, h: number, d: number, r = 0) {
  if (f.flat || r <= 0) return finish(f, new THREE.BoxGeometry(w, h, d));
  return new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
}

/** A lathe through control points (radius, y), smoothed by a spline. */
export function lathe(
  f: Facets,
  points: readonly (readonly [number, number])[],
  zScale = 1,
  segMul = 1,
  steps?: number,
) {
  const curve = new THREE.SplineCurve(
    points.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const n = steps ?? (f.flat ? points.length + 3 : 28);
  const profile = curve
    .getPoints(n)
    .map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const around = Math.max(6, Math.round(f.seg * segMul));
  const g = new THREE.LatheGeometry(profile, around);
  g.scale(1, 1, zScale);
  g.computeVertexNormals();
  return finish(f, g);
}

/** Part of a sphere's shell (caps, hoods, scarves): phi around, theta down. */
export function shell(
  f: Facets,
  r: number,
  phiStart: number,
  phiLength: number,
  thetaStart: number,
  thetaLength: number,
  segMul = 1,
) {
  const g = new THREE.SphereGeometry(
    r,
    Math.max(6, Math.round(f.seg * 1.4 * segMul)),
    Math.max(4, Math.round(f.seg * segMul)),
    phiStart,
    phiLength,
    thetaStart,
    thetaLength,
  );
  return finish(f, g);
}

/** Radial lumps for curls, puffs and clouds, on centred, roughly round
 * geometry. */
export function lumpy(g: THREE.BufferGeometry, amp: number, freq: number, seed = 0) {
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const merged = mergeVertices(g);
  const p = merged.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const len = v.length() || 1;
    const n =
      Math.sin(v.x * freq + seed) *
        Math.sin(v.y * freq * 1.17 + seed * 1.9) *
        Math.sin(v.z * freq * 0.93 + seed * 2.7) +
      0.5 * Math.sin(v.x * freq * 2.1 - seed) * Math.sin(v.z * freq * 2.3 + v.y * freq);
    v.multiplyScalar((len + amp * n) / len);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  merged.computeVertexNormals();
  return merged;
}

/** A flat n-pointed star in the XY plane, a little thick. */
export function star(f: Facets, points: number, outer: number, inner: number, depth: number) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: !f.flat,
    bevelSize: depth * 0.5,
    bevelThickness: depth * 0.5,
    bevelSegments: 2,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return finish(f, g);
}

/** A tube along points (piping, braids' strands, seams). */
export function tube(f: Facets, points: THREE.Vector3[], radius: number, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  return new THREE.TubeGeometry(curve, Math.max(8, points.length * 4), radius, f.flat ? 4 : 8, closed);
}

/** A flat disc lying on the ground. */
export function disc(r: number, segments = 48) {
  const g = new THREE.CircleGeometry(r, segments);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Merge geometries, keeping positions and normals only. */
export function merge(geometries: THREE.BufferGeometry[]) {
  const prepared = geometries.map((g) => {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const key of Object.keys(flat.attributes))
      if (key !== "position" && key !== "normal") flat.deleteAttribute(key);
    return flat;
  });
  const merged = mergeGeometries(prepared, false);
  if (!merged) throw new Error("The avatar's geometry did not merge");
  return merged;
}

/** A small seeded random, so every build of an item is the same. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Merge every static mesh under `root` into one mesh per material: a rigid
 * part of forty meshes becomes a few draw calls. Parts that move on their
 * own are listed in `skip` and stay as they are. Meshes tagged with a slot
 * (`userData.slot`) merge only with their own slot's, so an item's parts
 * can still be found and moved as it arrives.
 */
export function bakeStatic(
  root: THREE.Object3D,
  skip: ReadonlySet<THREE.Object3D> = new Set(),
) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<
    string,
    { material: THREE.Material; slot: unknown; geometries: THREE.BufferGeometry[]; order: number }
  >();
  const remove: THREE.Mesh[] = [];
  const visit = (object: THREE.Object3D) => {
    if (skip.has(object)) return;
    const mesh = object as THREE.Mesh;
    const material = mesh.material as THREE.Material | undefined;
    const bakeable =
      !!material &&
      !Array.isArray(material) &&
      material.userData.bake === true &&
      mesh.visible;
    if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && bakeable) {
      const g = mesh.geometry.index
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry.clone();
      g.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
      for (const key of Object.keys(g.attributes))
        if (key !== "position" && key !== "normal") g.deleteAttribute(key);
      const slot = mesh.userData.slot;
      const key = `${material.uuid}|${slot ?? ""}`;
      let entry = groups.get(key);
      if (!entry) {
        entry = { material, slot, geometries: [], order: mesh.renderOrder };
        groups.set(key, entry);
      }
      entry.geometries.push(g);
      remove.push(mesh);
    }
    for (const child of [...object.children]) visit(child);
  };
  visit(root);
  for (const mesh of remove) {
    for (const child of [...mesh.children]) {
      child.applyMatrix4(mesh.matrix);
      mesh.parent?.add(child);
    }
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
  }
  for (const entry of groups.values()) {
    const merged = mergeGeometries(entry.geometries, false);
    for (const g of entry.geometries) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, entry.material);
    mesh.renderOrder = entry.order;
    if (entry.slot) mesh.userData.slot = entry.slot;
    root.add(mesh);
  }
  return root;
}

/** Free every geometry under a root (materials are shared and cached). */
export function disposeGeometries(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | undefined;
    // Materials made for one object (shaders with their own uniforms) say so.
    if (material && !Array.isArray(material) && material.userData.own)
      material.dispose();
  });
}
