/**
 * Bloom's hair: every style in the catalog, built in the skull's space (the
 * head's centre is the origin, the face looks down +z).
 *
 * Hair is real, smooth volume, never painted on. Most styles are one
 * surface grown out from the head (`cap`, `mane`): it hugs the head's own
 * shape (forms.ts `headForm`), rises into volume, and rolls under at its
 * edge so it has thickness. Curls are clustered lumps on that surface;
 * straight hair has clumps and a part; locs and braids are ropes. Long
 * hair swings on springs (motion/performer.ts). The hairline sits above
 * the brows and hair never covers the eyes.
 *
 * Each style says where a hat sits on it (`rig.crown`) and what a hat
 * hides (`rig.hairTop`). The low tier draws the same styles with fewer
 * segments, lumps and strands.
 */
import * as THREE from "three";
import type { ItemFor } from "../../../rewards/catalog";
import type { LookContext } from "../../look";
import { sparkles } from "../../kit/fx";
import { merge, seeded } from "../../kit/shapes";
import type { Rig } from "./body";
import { ball, puffed, ring, soft, turned } from "./forms";
import { facets, mat, shade } from "./materials";

type V3 = THREE.Vector3;
const TAU = Math.PI * 2;
const ss = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;

/** The head's surface in a unit direction, as forms.ts `headForm` shapes
 * it, grown by `grow`. */
function headPoint(d: V3, R: number, grow: number, out: V3) {
  const front = ss(d.z, -0.3, 0.7);
  const cheek = Math.exp(-(((d.y + 0.32) / 0.32) ** 2)) * front;
  const jaw = ss(-d.y, 0.55, 0.95);
  const back = ss(-d.z, 0.0, 0.8) * ss(d.y, -0.4, 0.4);
  const x = d.x * (1.05 + 0.07 * cheek - 0.1 * jaw) * (1 + 0.02 * back);
  const y = d.y * (d.y < 0 ? 0.92 : 0.98);
  const z = d.z * (d.z > 0 ? 0.93 + 0.04 * cheek : 1.0 + 0.04 * back) + 0.02 * cheek;
  return out.set(x, y, z).multiplyScalar(R * grow);
}

/** A unit direction: `theta` down from the crown, `phi` round from the
 * face (0) toward the child's left (+x). */
const dir = (theta: number, phi: number, out: V3) =>
  out.set(Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi));

/** Smoothly through (x, y) keys, x ascending. */
function keyed(keys: readonly (readonly [number, number])[], x: number) {
  if (x <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [x1, y1] = keys[i]!;
    const [x0, y0] = keys[i - 1]!;
    if (x <= x1) return lerp(y0, y1, ss(x, x0, x1));
  }
  return keys[keys.length - 1]![1];
}

/** A hairline: how far down from the crown hair reaches, by |phi|
 * (front 0, temple, over the ear, nape π). */
const hairline = (front: number, temple: number, side: number, back: number) => (phi: number) =>
  keyed([[0, front], [0.62, temple], [Math.PI / 2, side], [Math.PI, back]], Math.abs(phi));

/**
 * A surface from a grid: `at(i, j)` for i in 0..nu (round, closed) and
 * j in 0..nv. Welded and smooth; turned so its normals face away from
 * `inside`.
 */
function grid(nu: number, nv: number, at: (i: number, j: number, out: V3) => void, inside: V3) {
  const positions = new Float32Array((nu + 1) * (nv + 1) * 3);
  const p = new THREE.Vector3();
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      at(i, j, p);
      positions.set([p.x, p.y, p.z], (j * (nu + 1) + i) * 3);
    }
  const index: number[] = [];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const c = a + nu + 1;
      index.push(a, c, a + 1, a + 1, c, c + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setIndex(index);
  const s = soft(g);
  // Outward, whichever way the grid ran.
  const pos = s.attributes.position as THREE.BufferAttribute;
  const nrm = s.attributes.normal as THREE.BufferAttribute;
  let facing = 0;
  for (let i = 0; i < pos.count; i++)
    facing +=
      (pos.getX(i) - inside.x) * nrm.getX(i) + (pos.getY(i) - inside.y) * nrm.getY(i) + (pos.getZ(i) - inside.z) * nrm.getZ(i);
  if (facing < 0) {
    const idx = s.index!;
    for (let i = 0; i < idx.count; i += 3) {
      const b = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, b);
    }
    s.computeVertexNormals();
  }
  return s;
}

/** Lumps at random places on the head (curl clusters, loc roots): round
 * caps, the tallest under a direction winning, so each keeps a crisp
 * valley round it and curls read as curls. */
function lumps(count: number, seed: number, size: number, minY = -0.6) {
  const random = seeded(seed);
  const centres: { c: V3; a: number; s: number }[] = [];
  while (centres.length < count) {
    const c = new THREE.Vector3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    const l = c.length();
    if (l > 1 || l < 0.2) continue;
    c.divideScalar(l);
    if (c.y < minY) continue;
    centres.push({ c, a: 0.7 + random() * 0.3, s: size * (0.75 + random() * 0.5) });
  }
  return (d: V3) => {
    let best = 0;
    for (const { c, a, s } of centres) {
      const t = Math.acos(Math.min(1, d.dot(c))) / s;
      if (t >= 1) continue;
      const v = a * Math.sqrt(1 - t * t);
      if (v > best) best = v;
    }
    return best;
  };
}

type CapOptions = {
  edge: (phi: number) => number;
  /** How far out from the head, by direction, by v (0 crown, 1 edge)
   * and by `gap`, the angle left to the edge. */
  grow: (d: V3, v: number, phi: number, gap: number) => number;
  nu: number;
  nv: number;
};

/** How far a direction reaches to a sphere of radius `r` round `c`, in
 * head radii: a round volume of hair, whatever the head's shape. */
function toSphere(d: V3, c: V3, r: number, R: number) {
  const b = d.dot(c);
  return (b + Math.sqrt(Math.max(0, b * b - c.lengthSq() + r * r))) / R;
}

/** Hair grown from the head out to a hairline, its edge rolled under. */
function cap(R: number, o: CapOptions) {
  const d = new THREE.Vector3();
  const rows = o.nv + 2;
  return grid(
    o.nu,
    rows,
    (i, j, out) => {
      const phi = (i / o.nu) * TAU - Math.PI;
      const edge = o.edge(phi);
      if (j <= o.nv) {
        const v = j / o.nv;
        dir(v * edge, phi, d);
        headPoint(d, R, o.grow(d, v, phi, (1 - v) * edge), out);
      } else {
        // The lip: the edge curls under, toward the head.
        const k = j - o.nv;
        dir(edge, phi, d);
        const g1 = o.grow(d, 1, phi, 0);
        dir(edge + 0.025 * k, phi, d);
        headPoint(d, R, lerp(g1, 1.0, k / 2), out);
      }
    },
    new THREE.Vector3(0, 0, 0),
  );
}

/** A round clump (a puff, a bun), lumpy or wrapped. */
function clump(f: number, r: number, shape: (d: V3) => number) {
  const d = new THREE.Vector3();
  const nu = Math.max(10, Math.round(f * 1.6));
  const nv = Math.max(6, Math.round(f * 0.8));
  return grid(
    nu,
    nv,
    (i, j, out) => {
      dir((j / nv) * Math.PI, (i / nu) * TAU, d);
      out.copy(d).multiplyScalar(r * shape(d));
    },
    new THREE.Vector3(),
  );
}

/**
 * A rope along a curve: locs, braids, a ponytail. `radius(u)` sets its
 * thickness from root (0) to tip (1); `ridge(u, a)` modulates it round
 * (a) and along, for plaits and clumps. The tip is closed.
 */
function rope(
  points: V3[],
  radius: (u: number) => number,
  segments: number,
  radial: number,
  ridge: (u: number, a: number) => number = () => 1,
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let s = 0; s <= segments; s++) {
    const u = s / segments;
    curve.getPointAt(u, p);
    const r = radius(u);
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * TAU;
      n.copy(frames.normals[s]!).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[s]!, Math.sin(a));
      const q = p.clone().addScaledVector(n, r * ridge(u, a));
      positions.push(q.x, q.y, q.z);
    }
  }
  // The tip: one point past the end, so it closes round.
  const end = curve.getPointAt(1);
  const tangent = curve.getTangentAt(1);
  const tip = end.clone().addScaledVector(tangent, radius(1) * 0.9);
  positions.push(tip.x, tip.y, tip.z);
  const tipIndex = positions.length / 3 - 1;
  const index: number[] = [];
  for (let s = 0; s < segments; s++)
    for (let k = 0; k < radial; k++) {
      const a = s * (radial + 1) + k;
      const c = a + radial + 1;
      index.push(a, a + 1, c, a + 1, c + 1, c);
    }
  const last = segments * (radial + 1);
  for (let k = 0; k < radial; k++) index.push(last + k, last + k + 1, tipIndex);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  return soft(g);
}

/**
 * A strand's path: from a root on the head, over the head's curve, then
 * falling straight to `endY`, clear of the face and the shoulders.
 */
function fall(R: number, theta: number, phi: number, endY: number, lift: number, sway: number) {
  const d = new THREE.Vector3();
  const points: V3[] = [];
  const over = Math.max(theta, Math.PI / 2 + 0.15);
  for (let k = 0; k <= 3; k++) {
    const t = lerp(theta, over, k / 3);
    points.push(headPoint(dir(t, phi, d), R, lift + 0.02 * k, new THREE.Vector3()));
  }
  const start = points[points.length - 1]!;
  const out = Math.max(Math.hypot(start.x, start.z), R * 1.2);
  const a = Math.atan2(start.x, start.z);
  // Keep the front strands behind the cheeks.
  const z0 = Math.min(Math.cos(a) * out, R * 0.3);
  for (let k = 1; k <= 4; k++) {
    const u = k / 4;
    const flare = 1 + 0.12 * u;
    points.push(
      new THREE.Vector3(Math.sin(a) * out * flare + sway * u * u, lerp(start.y, endY, u), z0 * flare - 0.02 * R * u),
    );
  }
  return points;
}

/**
 * A curtain of hair: over the head from the crown, then (where `drop`
 * says, by phi) falling to `endY`, its ends curled under. Open at the
 * face. `wave` and `clumps` shape it.
 */
function mane(
  R: number,
  o: {
    edge: (phi: number) => number;
    grow: (d: V3, v: number, phi: number) => number;
    /** 0..1: how much of the fall this phi has (0 at the face). */
    drop: (phi: number) => number;
    endY: (phi: number) => number;
    /** Radial ripple along the fall, by height. */
    wave?: (y: number, phi: number) => number;
    /** Curl the ends under (bob) or out. */
    curl?: number;
    nu: number;
    nv: number;
    nf: number;
  },
) {
  const d = new THREE.Vector3();
  const p = new THREE.Vector3();
  const rows = o.nv + o.nf + 2;
  const build = (fromRow: number, toRow: number) =>
    grid(
      o.nu,
      toRow - fromRow,
      (i, jj, out) => {
        const j = jj + fromRow;
        const phi = (i / o.nu) * TAU - Math.PI;
        const edge = o.edge(phi);
        const amount = o.drop(phi);
        // Down the head to the edge; with a fall, round the side to the
        // equator first.
        const over = lerp(edge, Math.max(edge, Math.PI / 2 + 0.2), amount);
        if (j <= o.nv) {
          const v = j / o.nv;
          dir(v * over, phi, d);
          headPoint(d, R, o.grow(d, v, phi), out);
          return;
        }
        dir(over, phi, d);
        headPoint(d, R, o.grow(d, 1, phi), p);
        const k = j - o.nv;
        if (k <= o.nf && amount > 0.001) {
          const u = k / o.nf;
          const r0 = Math.hypot(p.x, p.z);
          const r = Math.max(r0, R * 1.18) * (1 + 0.1 * u) + (o.wave ? o.wave(lerp(p.y, o.endY(phi), u), phi) : 0);
          const a = Math.atan2(p.x, p.z);
          const y = lerp(p.y, o.endY(phi), u * amount) ;
          out.set(Math.sin(a) * lerp(r0, r, ss(u, 0, 0.35)), y, Math.cos(a) * lerp(r0, r, ss(u, 0, 0.35)));
          if (amount < 1) out.lerp(p, 1 - amount);
          return;
        }
        // The rolled end: under and in.
        const kk = Math.max(0, k - o.nf);
        const base = new THREE.Vector3();
        if (amount > 0.001) {
          const r0 = Math.hypot(p.x, p.z);
          const r = Math.max(r0, R * 1.18) * 1.1 + (o.wave ? o.wave(o.endY(phi), phi) : 0);
          const a = Math.atan2(p.x, p.z);
          base.set(Math.sin(a) * r, lerp(p.y, o.endY(phi), amount), Math.cos(a) * r);
          if (amount < 1) base.lerp(p, 1 - amount);
        } else base.copy(p);
        const inward = base.clone().setY(0).normalize();
        const roll = (o.curl ?? 0.5) * R * 0.08 * (kk / 2);
        out.copy(base).addScaledVector(inward, -roll * 1.4).add(new THREE.Vector3(0, roll * (amount > 0.001 ? 1 : 0.2), 0));
        if (amount <= 0.001) {
          dir(edge + 0.025 * kk, phi, d);
          headPoint(d, R, lerp(o.grow(d, 1, phi), 1.0, kk / 2), out);
        }
      },
      new THREE.Vector3(0, -R * 0.4, 0),
    );
  // The head part, and the fall (overlapping a row so a swing opens no
  // gap).
  return { top: build(0, o.nv), fall: build(o.nv - 1, rows) };
}

export function buildHair(context: LookContext, rig: Rig, hair: ItemFor<"hair">) {
  const R = rig.dims.headR;
  const k = R / 0.172;
  const f = facets(context, "hair").seg;
  const tier = context.tier;
  const lots = tier === "high" ? 1 : tier === "medium" ? 0.7 : 0.4;
  const { skull } = rig;
  const art = hair.art;
  const color = art.colors.main;
  const accent = art.colors.accent ?? "#f2c14e";
  const glowing = art.glow > 0;
  const H = mat(context, { color, stuff: "hair" });
  const Hboth = mat(context, { color, stuff: "hair", side: THREE.DoubleSide });
  const A = mat(
    context,
    glowing ? { color: accent, emissive: accent, glow: 1 + art.glow * 0.5, stuff: "plastic" } : { color: accent, stuff: "gloss", rough: 0.3 },
  );
  const group = new THREE.Group();
  skull.add(group);
  const add = (g: THREE.BufferGeometry, m: THREE.Material = H, into: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(g, m);
    into.add(mesh);
    return mesh;
  };
  let hanging = 0;
  /** A pivot that swings on a spring: long hair lags a turn and hangs
   * toward the ground as the head tips. */
  const swing = (at: V3, opts: { stiffness?: number; damping?: number; gain?: number; hang?: number; limit?: number } = {}) => {
    const pivot = new THREE.Group();
    pivot.name = `dangle:hair:${hanging++}`;
    pivot.position.copy(at);
    group.add(pivot);
    rig.keep.add(pivot);
    rig.dangles.push({
      node: pivot,
      kind: "swing",
      stiffness: opts.stiffness ?? 60,
      damping: opts.damping ?? 7,
      gain: opts.gain ?? 0.5,
      hang: opts.hang ?? 0.35,
      limit: opts.limit ?? 0.3,
    });
    return pivot;
  };
  /** Geometry built in skull space, hung from a pivot. */
  const hung = (pivot: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material = H) => {
    g.translate(-pivot.position.x, -pivot.position.y, -pivot.position.z);
    return add(g, m, pivot);
  };
  const crown = (y: number, scale = 1) => {
    rig.crown = { y: R * y, scale };
  };
  /** Hair drawn only when a hat hides the top (wear.ts `coverHair`). */
  const underHat = <T extends THREE.Object3D>(o: T) => {
    o.visible = false;
    o.userData.underHat = true;
    return o;
  };
  const hideEars = () => {
    for (const ear of rig.ears) ear.visible = false;
  };
  const nu = Math.round(f * 2);
  const nv = Math.round(f * 0.9);
  // A short, close cap under textured styles.
  const scalp = (grow: number, texture?: (d: V3) => number, edge = hairline(0.98, 1.24, 1.5, 2.05), density = 1) =>
    cap(R, {
      edge,
      grow: (d, v) => grow + (texture ? texture(d) : 0) * (1 - ss(v, 0.8, 1)),
      nu: Math.round(nu * density),
      nv: Math.round(nv * density),
    });
  /** Strand roots over the top, sides and back, never the face: rows
   * down from the crown, each round from one temple, behind, to the
   * other, as many in a row as its length holds. */
  const roots = (count: number, seed: number) => {
    const random = seeded(seed);
    const rows = [
      { theta: 0.38, open: 1.15 },
      { theta: 0.8, open: 1.0 },
      { theta: 1.2, open: 0.95 },
      { theta: 1.55, open: 0.95 },
    ];
    const weights = rows.map((r) => Math.sin(r.theta) * (TAU - 2 * r.open));
    const total = weights.reduce((a, b) => a + b, 0);
    const list: { theta: number; phi: number }[] = [];
    for (const [i, row] of rows.entries()) {
      const n = Math.max(2, Math.round((count * weights[i]!) / total));
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5 + (random() - 0.5) * 0.5) / n;
        const phi = row.open + u * (TAU - 2 * row.open);
        list.push({ theta: row.theta + (random() - 0.5) * 0.12, phi: phi > Math.PI ? phi - TAU : phi });
      }
    }
    return list;
  };
  /** Which pivot a strand at phi hangs from: left, back or right. */
  const sideOf = (phi: number) => (Math.abs(phi) > 2.25 ? 1 : phi < 0 ? 0 : 2);
  /** A small bead or curl tip: a few dozen triangles, twenty on low. */
  const bead = (r: number, scale: readonly [number, number, number] = [1, 1, 1]) => {
    const g = tier === "low" ? new THREE.IcosahedronGeometry(r, 0) : new THREE.SphereGeometry(r, tier === "high" ? 7 : 6, tier === "high" ? 5 : 4);
    g.scale(...scale);
    return soft(g);
  };
  /** A five-pointed star, just thick enough to catch the light. */
  const starPiece = (outer: number, inner: number, depth: number) => {
    const shape = new THREE.Shape();
    for (let i = 0; i <= 10; i++) {
      const ang = (i / 10) * TAU + Math.PI / 2;
      const rr = i % 2 === 0 ? outer : inner;
      if (i === 0) shape.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else shape.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.6,
      bevelSize: depth * 0.5,
      bevelSegments: tier === "high" ? 2 : 1,
      curveSegments: 1,
    });
    g.translate(0, 0, -depth / 2);
    g.computeVertexNormals();
    return g;
  };

  switch (art.shape) {
    case "buzz": {
      add(cap(R, { edge: hairline(0.98, 1.22, 1.42, 1.95), grow: () => 1.02, nu: Math.round(nu * 0.8), nv: Math.round(nv * 0.8) }));
      crown(1.02, 1.0);
      break;
    }
    case "crop": {
      const tousle = lumps(Math.round(26 * lots) + 6, 5, 0.42, -0.2);
      add(cap(R, { edge: hairline(0.96, 1.22, 1.45, 1.98), grow: (d, v) => 1.05 + 0.05 * tousle(d) * (1 - ss(v, 0.75, 1)) + 0.03 * ss(d.y, 0.3, 0.9), nu, nv }));
      // A soft swoop at the front, above the brows.
      const swoop = clump(f * 0.7, R * 0.42, (d) => 1 + 0.06 * Math.sin(d.x * 9 + d.y * 4));
      const m = add(swoop);
      m.scale.set(1.25, 0.5, 0.85);
      m.position.set(R * 0.12, R * 0.78, R * 0.48);
      m.rotation.set(-0.35, 0.1, -0.25);
      crown(1.1, 1.04);
      break;
    }
    case "coils": {
      // Short, defined coils: a round volume of clustered curls.
      const clusters = lumps(Math.round(110 * lots) + 20, 3, 0.16, -0.45);
      const tipCount = Math.round(16 * lots) + (tier === "low" ? 0 : 4);
      const fine = lumps(Math.round(60 * lots) + 8, 9, 0.1, -0.45);
      const centre = new THREE.Vector3(0, R * 0.12, -R * 0.04);
      const volume = (d: V3, _v: number, _phi: number, gap: number) => {
        const rise = ss(gap, 0, 0.32);
        const round = toSphere(d, centre, R * 1.14, R);
        return lerp(1.04, round + 0.15 * clusters(d) + 0.03 * fine(d), rise);
      };
      add(cap(R, { edge: hairline(0.97, 1.22, 1.5, 2.02), grow: volume, nu: Math.round(f * 2.3), nv: Math.round(f * 1.15) }));
      if (art.trim === "tips") {
        // Coloured ends: small curls of the accent among the top.
        const random = seeded(21);
        const d = new THREE.Vector3();
        const tips: THREE.BufferGeometry[] = [];
        for (let i = 0; i < tipCount; i++) {
          dir(random() * 0.95, random() * TAU, d);
          const p = headPoint(d, R, volume(d, 0.2, 0, 1) + 0.01, new THREE.Vector3());
          const g = bead(R * (0.07 + random() * 0.03));
          g.translate(p.x, p.y, p.z);
          tips.push(g);
        }
        add(merge(tips), A);
      }
      crown(1.3, 1.22);
      break;
    }
    case "afro": {
      // Big and round, from clustered curls; it rounds in to its edge
      // round the back and sides, as a soft cloud does.
      const clusters = lumps(Math.round(130 * lots) + 24, 4, 0.17, -0.7);
      const centre = new THREE.Vector3(0, R * 0.42, -R * 0.12);
      add(
        cap(R, {
          edge: hairline(0.95, 1.25, 1.62, 2.1),
          grow: (d, _v, _phi, gap) => {
            const rise = ss(gap, 0, 0.5);
            const round = toSphere(d, centre, R * 1.5, R);
            return lerp(1.04, round + 0.15 * clusters(d), rise);
          },
          nu: Math.round(f * 2.8),
          nv: Math.round(f * 1.4),
        }),
      );
      hideEars();
      crown(1.72, 1.45);
      break;
    }
    case "puffs": {
      const texture = lumps(Math.round(40 * lots) + 8, 6, 0.24, -0.4);
      // A centre part; each side pulled up into a puff.
      add(
        cap(R, {
          edge: hairline(0.98, 1.22, 1.5, 2.0),
          grow: (d, v, phi) => 1.04 + 0.025 * texture(d) * (1 - ss(v, 0.8, 1)) - 0.02 * Math.exp(-((phi / 0.05) ** 2)) * (1 - ss(v, 0.2, 0.9)),
          nu,
          nv,
        }),
      );
      for (const side of [-1, 1]) {
        const curls = lumps(Math.round(40 * lots) + 8, 30 + side, 0.34, -1.1);
        const puff = add(clump(f * 0.85, R * 0.5, (d) => 1 + 0.12 * curls(d) + 0.03 * Math.sin(d.x * 17) * Math.sin(d.z * 15)));
        puff.position.set(side * R * 0.66, R * 0.74, -R * 0.12);
        rig.hairTop.push(puff);
        const tie = add(ring({ seg: Math.max(8, f / 2), flat: false }, R * 0.3, R * 0.05), A);
        tie.position.set(side * R * 0.52, R * 0.6, -R * 0.1);
        tie.lookAt(new THREE.Vector3(side * R * 1.4, R * 1.4, -R * 0.2));
        tie.rotateX(Math.PI / 2);
        rig.hairTop.push(tie);
        // Under a beanie, cap or wizard's hat the puffs sit low at the
        // sides, below the band, and peek out under it.
        const low = underHat(add(clump(f * 0.75, R * 0.42, (d) => 1 + 0.12 * curls(d))));
        low.position.set(side * R * 1.0, -R * 0.06, -R * 0.24);
        const lowTie = underHat(add(ring({ seg: Math.max(8, f / 2), flat: false }, R * 0.21, R * 0.045), A));
        lowTie.position.set(side * R * 0.78, R * 0.04, -R * 0.18);
        lowTie.lookAt(new THREE.Vector3(side * R * 1.6, R * 0.1, -R * 0.4));
        lowTie.rotateX(Math.PI / 2);
      }
      crown(1.08, 1.06);
      break;
    }
    case "bun": {
      const pulled = (d: V3, v: number, phi: number) => 1.045 + 0.012 * Math.sin(phi * 26) * ss(v, 0.15, 0.6) * (1 - ss(v, 0.85, 1));
      add(cap(R, { edge: hairline(0.97, 1.22, 1.48, 2.02), grow: pulled, nu, nv }));
      // A wrapped bun high at the back.
      const bun = add(clump(f * 1.1, R * 0.42, (d) => 1 + 0.06 * Math.sin(Math.atan2(d.x, d.z) * 2 + Math.acos(Math.max(-1, Math.min(1, d.y))) * 7)));
      bun.position.set(0, R * 1.0, -R * 0.36);
      bun.rotation.x = -0.5;
      const tie = add(ring({ seg: Math.max(8, f / 2), flat: false }, R * 0.27, R * 0.045), A);
      tie.position.set(0, R * 0.8, -R * 0.26);
      tie.rotation.x = -0.5;
      rig.hairTop.push(bun, tie);
      // Under a beanie, cap or wizard's hat: a low bun at the nape.
      const nape = underHat(add(clump(f, R * 0.4, (d) => 1 + 0.06 * Math.sin(Math.atan2(d.x, d.z) * 2 + Math.acos(Math.max(-1, Math.min(1, d.y))) * 7))));
      nape.position.set(0, -R * 0.56, -R * 0.8);
      nape.rotation.x = 0.4;
      const napeTie = underHat(add(ring({ seg: Math.max(8, f / 2), flat: false }, R * 0.24, R * 0.045), A));
      napeTie.position.set(0, -R * 0.44, -R * 0.62);
      napeTie.rotation.x = Math.PI / 2 - 0.9;
      crown(1.06, 1.06);
      break;
    }
    case "ponytail": {
      const pulled = (d: V3, v: number, phi: number) => 1.045 + 0.01 * Math.sin(phi * 24) * ss(v, 0.2, 0.7) * (1 - ss(v, 0.85, 1));
      add(cap(R, { edge: hairline(0.97, 1.22, 1.48, 2.0), grow: pulled, nu, nv }));
      // High at the back, the tie just over the crown; the tail arcs out
      // and falls to one side, wide of the jaw and neck, so it shows from
      // the front, then down behind the shoulder.
      const tieAt = new THREE.Vector3(0, R * 0.96, -R * 0.66);
      const tie = add(ring({ seg: Math.max(8, f / 2), flat: false }, R * 0.19, R * 0.06), A);
      tie.position.copy(tieAt);
      tie.rotation.x = Math.PI / 2 - 0.5;
      const pivot = swing(tieAt, { stiffness: 50, damping: 6, gain: 0.8, hang: 0.4, limit: 0.3 });
      const path = [
        tieAt.clone().add(new THREE.Vector3(0, 0.02 * R, 0.04 * R)),
        new THREE.Vector3(0, R * 1.16, -R * 0.92),
        new THREE.Vector3(-R * 0.4, R * 0.86, -R * 1.26),
        new THREE.Vector3(-R * 1.0, R * 0.32, -R * 1.08),
        new THREE.Vector3(-R * 1.34, -R * 0.25, -R * 0.74),
        new THREE.Vector3(-R * 1.44, -R * 0.8, -R * 0.56),
        new THREE.Vector3(-R * 1.34, -R * 1.3, -R * 0.5),
      ];
      const thick = (u: number) => R * (0.22 + 0.16 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.75) * (1 - u * 0.4)) * (1 - ss(u, 0.65, 1) * 0.82);
      const clumps = (u: number, a: number) => 1 + 0.09 * Math.sin(a * 4 + u * 5) * ss(u, 0.05, 0.3);
      const segs = Math.round(f * 1.1);
      const radial = Math.max(6, Math.round(f * 0.6));
      const second = art.colors.second;
      if (second) {
        // Two colours: the tail fades into the second toward its tip.
        hung(pivot, rope(path, thick, segs, radial, clumps));
        const tip = path.slice(3);
        hung(pivot, rope([path[2]!.clone().lerp(path[3]!, 0.6), ...tip], (u) => thick(0.55 + 0.45 * u) * 1.06, Math.round(segs * 0.6), radial, (u, a) => clumps(0.55 + 0.45 * u, a)), mat(context, glowing ? { color: second, emissive: second, glow: 0.6 + art.glow * 0.3, stuff: "hair" } : { color: second, stuff: "hair" }));
      } else hung(pivot, rope(path, thick, segs, radial, clumps));
      if (art.trim === "sparkle" || art.glow >= 2) {
        const sp = sparkles({
          count: 18 * context.settings.particles,
          radius: R * 0.5,
          height: R * 1.6,
          colors: [accent, "#ffffff"],
          size: 0.035,
          speed: 0.18,
          shape: "star",
          seed: 23,
          time: context.time,
          pixelRatio: context.pixelRatio,
        });
        sp.position.set(-R * 1.2, -R * 0.6 - tieAt.y, -R * 0.75 - tieAt.z);
        pivot.add(sp);
      }
      crown(1.06, 1.04);
      break;
    }
    case "locs":
    case "braids": {
      const locs = art.shape === "locs";
      // The scalp: loc roots, or the neat parted sections of box braids.
      if (locs) {
        const rootsLumps = lumps(Math.round(46 * lots) + 8, 8, 0.2, -0.5);
        // Mostly under the locs: a coarser cap does.
        add(scalp(1.04, (d) => 0.06 * rootsLumps(d), undefined, 0.75));
      } else {
        add(
          cap(R, {
            edge: hairline(0.98, 1.24, 1.5, 2.05),
            grow: (d, v, phi) => {
              const t = v * 7;
              const across = Math.abs(Math.sin(phi * 6));
              const down = Math.abs(Math.sin(t * Math.PI * 0.5));
              const part = Math.min(ss(across, 0, 0.18), ss(down, 0, 0.3));
              return 1.035 + 0.02 * part * (1 - ss(v, 0.85, 1));
            },
            nu: Math.round(nu * 0.85),
            nv: Math.round(nv * 0.75),
          }),
        );
      }
      const count = Math.round((locs ? 20 : 15) * lots) + (locs ? 6 : 4);
      const list = roots(count, locs ? 14 : 15);
      const random = seeded(locs ? 31 : 32);
      const per: THREE.BufferGeometry[][] = [[], [], []];
      const ends: THREE.BufferGeometry[][] = [[], [], []];
      const segs = locs ? Math.round(f * 0.5) : Math.round(f * 0.7);
      const radial = Math.max(4, Math.round(f * 0.2));
      for (const [k, { theta, phi }] of list.entries()) {
        const endY = -R * (locs ? 1.55 : 1.85) - random() * R * 0.25;
        const path = fall(R, theta, phi, endY, 1.06 + random() * 0.03, (random() - 0.5) * R * 0.1);
        const r0 = R * (locs ? 0.075 + random() * 0.015 : 0.06);
        const g = locs
          ? rope(path, (u) => r0 * (1 - 0.25 * ss(u, 0.7, 1)), segs, radial, (u, a) => 1 + 0.08 * Math.sin(u * 30 + a * 2))
          : rope(path, (u) => r0 * (1 - 0.3 * ss(u, 0.8, 1)), segs, radial, (u) => 0.8 + 0.3 * Math.abs(Math.sin(u * 13 * Math.PI)));
        per[sideOf(phi)]!.push(g);
        const end = path[path.length - 1]!;
        // A star on every third loc; a bead or a tip on each.
        const ending = art.trim === "beads" || art.trim === "tips" || (art.trim === "stars" && k % 3 === 0);
        if (ending) {
          let piece: THREE.BufferGeometry;
          if (art.trim === "stars") {
            piece = starPiece(R * 0.09, R * 0.04, R * 0.02);
            piece.rotateY(Math.atan2(end.x, end.z));
          } else if (art.trim === "beads") piece = bead(R * 0.085, [1, 1.2, 1]);
          else piece = bead(r0 * 1.05, [1, 2.2, 1]);
          piece.translate(end.x, end.y - (art.trim === "tips" ? R * 0.02 : R * 0.06), end.z);
          ends[sideOf(phi)]!.push(piece);
        }
      }
      const pivots = [
        new THREE.Vector3(-R * 0.7, R * 0.05, -R * 0.2),
        new THREE.Vector3(0, R * 0.05, -R * 0.75),
        new THREE.Vector3(R * 0.7, R * 0.05, -R * 0.2),
      ];
      for (let i = 0; i < 3; i++) {
        if (!per[i]!.length) continue;
        const pivot = swing(pivots[i]!, { stiffness: locs ? 55 : 60, damping: 7, gain: 0.5, hang: 0.3, limit: 0.28 });
        hung(pivot, merge(per[i]!));
        if (ends[i]!.length) hung(pivot, merge(ends[i]!), A);
      }
      hideEars();
      crown(1.1, 1.1);
      break;
    }
    case "straight":
    case "wavy":
    case "bob": {
      const shape = art.shape;
      const bob = shape === "bob";
      const wavy = shape === "wavy";
      const part = 0.42;
      const clumps = (phi: number, v: number) => 0.012 * Math.sin(phi * 22 + Math.sin(phi * 5) * 2) * ss(v, 0.15, 0.6);
      const grow = (d: V3, v: number, phi: number) => {
        // The part: a soft line from the crown to the front.
        const parting = Math.exp(-(((phi - part) / 0.07) ** 2)) * (1 - ss(v, 0.5, 0.95));
        const volume = bob ? 0.09 + 0.05 * ss(-d.y, -0.2, 0.4) : wavy ? 0.085 : 0.065;
        return 1.03 + volume * ss(v, 0.0, 0.5) + clumps(phi, v) - 0.03 * parting;
      };
      // Bangs on the bob, a hairline above the brows on the others.
      const edge = bob ? (phi: number) => keyed([[0, 1.1], [0.7, 1.15], [1.0, 1.35], [Math.PI / 2, 1.5], [Math.PI, 2.0]], Math.abs(phi)) : hairline(0.95, 1.2, 1.45, 2.0);
      const drop = (phi: number) => ss(Math.abs(phi), bob ? 0.95 : 0.9, bob ? 1.35 : 1.3);
      const endY = (phi: number) =>
        bob ? -R * 0.88 : -R * (wavy ? 1.55 : 1.8) + Math.cos(phi) * R * 0.08;
      const wave = wavy
        ? (y: number, phi: number) => R * 0.06 * Math.sin((y / R) * 5.5 + phi * 2) * ss(-y, 0.0, R * 0.5)
        : undefined;
      const { top, fall: hang } = mane(R, {
        edge,
        grow,
        drop,
        endY,
        wave,
        curl: bob ? 1.4 : wavy ? 0.8 : 0.5,
        nu: Math.round(f * 2.4),
        nv,
        nf: Math.round(f * (bob ? 0.4 : 0.6)),
      });
      add(top, Hboth);
      const pivot = swing(new THREE.Vector3(0, -R * 0.05, -R * 0.4), { stiffness: bob ? 90 : 55, damping: bob ? 9 : 6.5, gain: bob ? 0.3 : 0.5, hang: bob ? 0.15 : 0.35, limit: bob ? 0.12 : 0.22 });
      hung(pivot, hang, Hboth);
      if (art.trim === "tips" || art.glow > 0) {
        // Glowing or coloured ends: a band at the bottom of the fall.
        const bandY = endY(Math.PI) + R * 0.12;
        const band = turned(
          { seg: Math.round(f * 1.6), flat: false },
          [[R * 1.25, bandY + R * 0.12], [R * 1.33, bandY], [R * 1.28, bandY - R * 0.12]],
          0.9,
        );
        hung(pivot, band, A);
      }
      hideEars();
      crown(bob ? 1.16 : 1.12, bob ? 1.14 : 1.1);
      break;
    }
    case "headscarf": {
      headscarf(context, rig, hair, group);
      hideEars();
      crown(1.12, 1.14);
      break;
    }
  }
  if (glowing && art.shape !== "ponytail" && art.trim === "none") {
    const halo = sparkles({
      count: 12 * context.settings.particles,
      radius: R * 1.2,
      height: R * 1.2,
      colors: [accent, "#ffffff"],
      size: 0.03,
      speed: 0.1,
      shape: "dot",
      seed: 29,
      time: context.time,
      pixelRatio: context.pixelRatio,
    });
    halo.position.y = R * 0.4;
    group.add(halo);
  }
  void k;
}

/**
 * A hijab: soft fabric round the head and under the chin, an oval opening
 * for the face, falling onto the shoulders. No hair shows. A thin inner
 * band frames the face in a deeper tone.
 */
function headscarf(context: LookContext, rig: Rig, hair: ItemFor<"hair">, group: THREE.Group) {
  const R = rig.dims.headR;
  const f = facets(context, "hair").seg;
  const main = hair.art.colors.main;
  // Both sides: the inside shows at the face's edge.
  const cloth = mat(context, { color: main, stuff: "cloth", side: THREE.DoubleSide });
  const band = mat(context, { color: hair.art.colors.second ?? shade(main, 0.14), stuff: "cloth" });
  // Directions round the face's own axis: theta from the face, psi round
  // it (0 up to the forehead, π down to the chin).
  const axis = new THREE.Vector3(0, -0.12, 1).normalize();
  const e1 = new THREE.Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
  const e2 = new THREE.Vector3().crossVectors(axis, e1);
  const around = (theta: number, psi: number, out: V3) =>
    out
      .copy(axis)
      .multiplyScalar(Math.cos(theta))
      .addScaledVector(e1, Math.sin(theta) * Math.cos(psi))
      .addScaledVector(e2, Math.sin(theta) * Math.sin(psi));
  const opening = (psi: number) => keyed([[0, 0.78], [Math.PI / 2, 1.0], [Math.PI, 1.2]], Math.abs(((psi + Math.PI) % TAU) - Math.PI));
  const d = new THREE.Vector3();
  const nu = Math.round(f * 2.2);
  const nv = Math.round(f * 1.0);
  const hood = grid(
    nu,
    nv + 2,
    (i, j, out) => {
      const psi = (i / nu) * TAU;
      const a = opening(psi);
      if (j < 2) {
        // The rolled edge round the face.
        around(a + 0.02 * j, psi, d);
        headPoint(d, R, lerp(1.0, 1.1, j / 2), out);
      } else {
        const v = (j - 2) / nv;
        around(lerp(a + 0.04, Math.PI, v), psi, d);
        // Soft folds, deeper toward the back.
        const folds = 0.014 * Math.sin(psi * 7 + v * 3) * ss(v, 0.2, 0.8);
        headPoint(d, R, 1.11 + 0.04 * ss(v, 0.3, 1) + folds, out);
      }
    },
    new THREE.Vector3(0, -R * 0.2, -R * 0.1),
  );
  group.add(new THREE.Mesh(hood, cloth));
  // The inner band.
  const pts: V3[] = [];
  for (let i = 0; i < 24; i++) {
    const psi = (i / 24) * TAU;
    around(opening(psi) + 0.015, psi, d);
    pts.push(headPoint(d, R, 1.03, new THREE.Vector3()));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const tube = new THREE.TubeGeometry(curve, Math.round(f * 2), R * 0.035, Math.max(5, Math.round(f / 4)), true);
  group.add(new THREE.Mesh(soft(tube), band));
  // Below the head: cloth from under the chin and behind the jaw, round
  // the neck and over the shoulders. It is on the torso so it stays put
  // as the head turns; its top tucks up under the hood.
  const dm = rig.dims;
  const b = dm.b;
  const sy = dm.shoulderY;
  const yC = dm.neckY + 0.015 + dm.headY;
  // Over the shoulders it rides an arc round the widest sleeve any top
  // has (a puffer's: the arm's top, its padding and quilting) with room
  // to spare, so no sleeve shows through it on any build.
  const sx = dm.shoulderX;
  const T = dm.armTop * 1.06 + 0.046;
  const arc = (deg: number): [number, number] => [sx + T * Math.cos((deg * Math.PI) / 180), sy + T * Math.sin((deg * Math.PI) / 180)];
  // Each row: [radius, height] by angle round (0 the front). At the sides
  // the arc; under the chin and down the chest a soft fall; one smooth
  // bell, longer at the front and back.
  const front = (a: number) => Math.abs(Math.cos(a));
  const chin = (a: number) => ss(Math.cos(a), 0.3, 0.95);
  const blend = (side: [number, number], fore: [number, number], a: number): [number, number] => [
    lerp(side[0], fore[0], chin(a)),
    lerp(side[1], fore[1], chin(a)),
  ];
  const top: [number, number] = [Math.min(0.8 * R, sx - 0.3 * T), Math.max(yC - 0.62 * R, arc(100)[1] + 0.012)];
  const rows: ((a: number) => [number, number])[] = [
    // In front it stands off the neck enough to cover any collar.
    (a) => blend(top, [0.62 * R, yC - 0.76 * R], a),
    (a) => blend(arc(100), [0.86 * R, yC - 0.88 * R], a),
    (a) => blend(arc(62), [0.98 * R, yC - 1.02 * R], a),
    (a) => blend(arc(28), [arc(28)[0], Math.min(arc(28)[1], yC - 1.14 * R)], a),
    () => arc(-6),
    (a) => [sx + T + 0.008, sy - 0.035 - 0.04 * front(a)],
    (a) => [sx + T + 0.012, sy - 0.065 - 0.12 * front(a) ** 1.5],
    (a) => [sx + T - 0.002, sy - 0.08 - 0.13 * front(a) ** 1.5],
  ];
  const du = Math.round(f * 1.8);
  const drape = grid(
    du,
    rows.length - 1,
    (i, j, out) => {
      const a = (i / du) * TAU;
      const [r, y] = rows[j]!(a);
      // Soft folds where it falls past the shoulders; flatter front to back.
      const fold = 1 + 0.035 * Math.sin(a * 9 + 0.6) * ss(j, 3, 6);
      const squash = lerp(1, 0.8, ss(j, 1, 4));
      out.set(Math.sin(a) * r * fold, y, Math.cos(a) * r * squash * fold);
    },
    new THREE.Vector3(0, sy, 0),
  );
  rig.torso.add(new THREE.Mesh(drape, cloth));
  void turned;
}
