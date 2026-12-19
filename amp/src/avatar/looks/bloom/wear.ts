/**
 * Bloom's clothes and things worn: tops, bottoms, shoes, headwear and
 * accessories, hung on the rig's bones (body.ts) and sized from its `dims`,
 * so one item fits every build.
 *
 * Cloth reads as cloth: soft shells a little off the body, ribbed collars
 * and cuffs, rolled hems, a hood that lies on the back, a kangaroo pocket,
 * drawstrings. Each sleeve and trouser leg is a closed soft form at the
 * shoulder, elbow, hip and knee, so a bent limb stays one cloth shape. Shoes
 * are chunky, with rubber soles, toe caps and laces.
 *
 * Glow follows the item's `glow`: a glowing trim (1), glowing parts that
 * pulse with a halo (2), radiant with particles (3). The low tier leaves
 * out the small details (laces, stitches, scattered stars) and its forms
 * have fewer segments (materials.ts `facets`).
 */
import * as THREE from "three";
import type { ItemFor, RewardItem } from "../../../rewards/catalog";
import type { LookContext } from "../../look";
import { glowSprite, sparkles } from "../../kit/fx";
import { box, lumpy, merge, seeded, type Facets } from "../../kit/shapes";
import { front, thinLine, type Dims, type Rig } from "./body";
import { ball, faceZ, limb, puffed, soft, stroke, turned } from "./forms";
import { facets, mat, shade } from "./materials";

type Ctx = LookContext;
type Tick = (t: number, dt: number) => void;
type Colors = { main: string; second?: string; accent?: string };

const lowTier = (context: Ctx) => context.tier === "low";

/** A trim line: a round stroke, or on the low tier a thin four-sided tube
 * (a fifth of the cost) when it is thin enough that nobody sees the sides. */
const trace = (context: Ctx, f: Facets, points: THREE.Vector3[], radius: number, closed = false) =>
  lowTier(context) && radius < 0.008 ? thinLine(points, radius, closed) : stroke(f, points, radius, closed);

/* ---------- materials ---------- */

/** Light that breathes: an emissive material's intensity rises and falls. */
function pulse(m: THREE.Material, speed: number, lo: number, hi: number): Tick {
  const target = m as THREE.MeshStandardMaterial;
  const base = target.emissiveIntensity ?? 1;
  return (t) => {
    if ("emissiveIntensity" in target) target.emissiveIntensity = base * (lo + (hi - lo) * (0.5 + 0.5 * Math.sin(t * speed)));
  };
}

const cloth = (context: Ctx, color: THREE.ColorRepresentation) => mat(context, { color, stuff: "cloth" });

/** A trim's material: cloth, glowing, or glowing and pulsing. */
function trimMat(context: Ctx, ticks: Tick[], color: THREE.ColorRepresentation, glow: number) {
  if (glow <= 0) return cloth(context, color);
  const m = mat(context, { color, stuff: "plastic", emissive: color, glow: 0.7 + glow * 0.45 });
  if (glow >= 2) ticks.push(pulse(m, 0.9 + glow * 0.3, 0.8, 1.25));
  return m;
}

/** The body of a garment: radiant items carry a little of their light. */
function bodyMat(context: Ctx, art: { colors: Colors; glow: number }) {
  if (art.glow >= 3)
    return mat(context, { color: art.colors.main, stuff: "cloth", emissive: art.colors.second ?? art.colors.main, glow: 0.14 });
  return cloth(context, art.colors.main);
}

/* ---------- geometry helpers ---------- */

/** The torso's radius at a height above the pelvis. */
const rAt = (d: Dims, y: number) => front(d, y) / d.torsoZ;

/** Dense (r, y) points along a smooth curve through control points,
 * listed bottom to top (so the lathe faces outward). */
function dense(points: readonly (readonly [number, number])[], n = 40) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return curve.getPoints(n).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
}

/** A lathe through dense points, only between two heights: one band of a
 * striped or quilted garment. Bands of one profile meet without a seam. */
function band(f: Facets, pts: THREE.Vector2[], zScale: number, y0: number, y1: number) {
  const slice: THREE.Vector2[] = [];
  const at = (y: number) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      if ((y >= a.y && y <= b.y) || (y <= a.y && y >= b.y)) {
        const u = (y - a.y) / (b.y - a.y || 1);
        return new THREE.Vector2(a.x + (b.x - a.x) * u, y);
      }
    }
    return null;
  };
  const start = at(y0);
  if (start) slice.push(start);
  // Coarse facets (the low tier) take every third point of the profile:
  // the silhouette stays, the rows go.
  const step = f.seg <= 8 ? 3 : 1;
  const inside = pts.filter((p) => p.y > y0 && p.y < y1);
  inside.forEach((p, i) => {
    if (i % step === 0 || i === inside.length - 1) slice.push(p.clone());
  });
  const end = at(y1);
  if (end) slice.push(end);
  const segments = Math.max(10, Math.round(f.seg * 1.1));
  const g = new THREE.LatheGeometry(slice, segments);
  // A coarse lathe's flat sides cut inside its round; on the low tier it is
  // drawn round its round instead, so nothing worn under it shows through.
  const out = f.seg <= 8 ? 1 / Math.cos(Math.PI / segments) : 1;
  g.scale(out, 1, zScale * out);
  return soft(g);
}

/** A whole lathe from dense points. */
const shell = (f: Facets, pts: THREE.Vector2[], zScale: number) => band(f, pts, zScale, -Infinity, Infinity);

/** A ring with knitted ribs: collars, cuffs, hems, a beanie's fold. */
function rib(f: Facets, r: number, tube: number, scale: readonly [number, number, number] = [1, 1, 1], ribs = 0) {
  // Coarse facets (the low tier) take a four-sided tube.
  const g = new THREE.TorusGeometry(r, tube, f.seg <= 8 ? 4 : Math.max(5, Math.round(f.seg / 3)), Math.max(12, Math.round(f.seg * 1.6)));
  g.rotateX(Math.PI / 2);
  const welded = soft(g);
  if (ribs > 0) {
    const p = welded.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const k = 1 + 0.18 * (tube / r) * Math.sin(a * ribs);
      p.setXYZ(i, x * k, p.getY(i), z * k);
    }
    welded.computeVertexNormals();
  }
  welded.scale(...scale);
  return welded;
}

/** Bend a flat part (made facing +z) round a surface of radius `r`, so a
 * pocket or a patch lies on a round belly. */
function bendTo(g: THREE.BufferGeometry, r: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - (p.getX(i) * p.getX(i)) / (2 * r));
  g.computeVertexNormals();
  return g;
}

/** A rounded rectangle outline, centred. */
function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A five-pointed star, puffed. */
function starGeo(f: Facets, outer: number, depth = outer * 0.3) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outer : outer * 0.45;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  // Coarse facets (the low tier): a flat star, ten triangles.
  if (f.seg <= 6) return new THREE.ShapeGeometry(s);
  return puffed(f, s, depth * 0.5, depth * 0.35);
}

/** Small things scattered over a lathe's surface (stars on a hoodie). */
function scatter(
  pts: THREE.Vector2[],
  zScale: number,
  count: number,
  make: () => THREE.BufferGeometry,
  options: { from: number; to: number; seed: number; front?: boolean; lift?: number },
) {
  const random = seeded(options.seed);
  const radius = (y: number) => {
    let best = pts[0]!;
    for (const p of pts) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
    return best.x;
  };
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const y = options.from + random() * (options.to - options.from);
    const a = options.front ? (random() - 0.5) * 2.0 : random() * Math.PI * 2;
    const r = radius(y) + (options.lift ?? 0.003);
    const g = make();
    g.rotateZ(random() * Math.PI);
    g.rotateY(a);
    g.translate(Math.sin(a) * r, y, Math.cos(a) * r * zScale);
    parts.push(g);
  }
  return merge(parts);
}

/** A line along the torso's front surface (a zip, piping), at x. */
function downFront(d: Dims, x: number, y0: number, y1: number, pad: number) {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) {
    const y = y0 + ((y1 - y0) * i) / 6;
    const r = rAt(d, y) + pad;
    const z = Math.sqrt(Math.max(0, r * r - x * x)) * d.torsoZ;
    points.push(new THREE.Vector3(x, y, z));
  }
  return points;
}

/* ---------- tops ---------- */

/** The top's shell: from the hem to the neckline, a little off the body. */
function topProfile(d: Dims, pad: number, hemY: number, flare: number, quilt = 0) {
  const t = d.t;
  const ys = [hemY, hemY + 0.025, 0.06 * t, 0.15 * t, 0.23 * t, 0.29 * t, 0.322 * t, 0.343 * t];
  const control = ys.map((y, i) => [rAt(d, y) + pad + (i === 0 ? flare : i === 1 ? flare * 0.35 : 0), y] as [number, number]);
  const pts = dense(control, 48);
  if (quilt > 0) {
    // Puffed rows: the shell swells between stitched lines.
    const top = 0.29 * t;
    const rows = 5;
    for (const p of pts) {
      if (p.y > top) continue;
      const u = (p.y - hemY) / (top - hemY);
      p.x += quilt * Math.pow(Math.abs(Math.sin(u * rows * Math.PI)), 0.6);
    }
  }
  return pts;
}

type SleeveStyle = {
  long: boolean;
  pad: number;
  /** Rows of puffs (a puffer's sleeve). */
  quilt?: number;
  cuff?: THREE.Material;
  hem?: THREE.Material;
};

/** Skin a worn item covers whole: not drawn and not baked (`bakeStatic`
 * leaves what is hidden), so it costs nothing. */
function cover(skin: THREE.Object3D[]) {
  for (const o of skin) o.visible = false;
}

/** The bit of a covered limb that shows past a sleeve or a hem: an open
 * round from the opening (at the origin) down `length`, its ends inside the
 * garment and the hand or shoe. */
function stub(f: Facets, r: number, length: number) {
  const g = new THREE.CylinderGeometry(r * 1.02, r, length, Math.max(8, f.seg), 1, true);
  g.translate(0, -length / 2, 0);
  return g;
}

/** Sleeves: short to mid upper arm with a hem, or long to the wrist with a
 * cuff, closed and round at the shoulder and the elbow. */
function sleeves(context: Ctx, rig: Rig, m: THREE.Material, style: SleeveStyle) {
  const d = rig.dims;
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  const pad = style.pad;
  // Every top covers the trunk and the shoulders' rounds.
  cover([rig.bare.trunk, ...rig.bare.caps]);
  for (const arm of [rig.armL, rig.armR]) {
    const top = d.armTop * 1.06 + pad;
    if (!style.long) {
      const len = d.upperArm * 0.5;
      const end = (d.armTop + d.elbow) / 2 + pad + 0.008;
      const pts = dense(
        [
          [end, -len],
          [d.armTop + pad, -len * 0.5],
          [top, -0.004],
          [top * Math.cos(0.7), top * Math.sin(0.7)],
          [top * 0.45, top * 0.9],
          [0, top],
        ],
        24,
      );
      arm.root.add(new THREE.Mesh(shell(BODY, pts, 1), m));
      const hem = new THREE.Mesh(rib(FINE, end - 0.002, 0.0075), style.hem ?? m);
      hem.position.y = -len + 0.004;
      arm.root.add(hem);
      continue;
    }
    // The arm under the sleeve is never seen: only the wrist below the
    // open cuff stays, as a short round of the arm's own skin.
    cover(arm.skin);
    const wrist = new THREE.Mesh(stub(FINE, d.wrist, d.forearm * 0.26), arm.skin[2]!.material);
    wrist.position.y = -d.forearm * 0.87;
    arm.mid.add(wrist);
    // Upper sleeve: shoulder to elbow, closed at both ends.
    const upper = new THREE.Mesh(limb(BODY, d.elbow + pad, top, d.upperArm), m);
    upper.position.y = -d.upperArm;
    arm.root.add(upper);
    if (!lowTier(context)) arm.mid.add(new THREE.Mesh(ball(FINE, d.elbow + pad * 1.05), m));
    // Forearm: round over the elbow, open at the wrist.
    const e = d.elbow + pad;
    const w = d.wrist + pad;
    const pts = dense(
      [
        [w + 0.004, -d.forearm * 0.86],
        [w, -d.forearm * 0.76],
        [(w + e) / 2, -d.forearm * 0.42],
        [e, -0.01],
        [e * 0.72, e * 0.7],
        [0, e],
      ],
      24,
    );
    if (style.quilt) {
      for (const p of pts) if (p.y < 0 && p.y > -d.forearm * 0.8) p.x += style.quilt * Math.pow(Math.abs(Math.sin((p.y / (d.forearm * 0.8)) * 3 * Math.PI)), 0.6);
      for (let i = 1; i <= (lowTier(context) ? 0 : 2); i++) {
        const puff = new THREE.Mesh(rib(FINE, (e + top) / 2 + style.quilt * 0.4, style.quilt * 0.9), m);
        puff.position.y = -d.upperArm * (i / 3);
        arm.root.add(puff);
      }
    }
    arm.mid.add(new THREE.Mesh(shell(BODY, pts, 1), m));
    const cuff = new THREE.Mesh(rib(FINE, w + 0.002, 0.011, [1, 1.3, 1], lowTier(context) ? 0 : 18), style.cuff ?? m);
    cuff.position.y = -d.forearm * 0.84;
    arm.mid.add(cuff);
  }
}

export function wearTop(context: Ctx, rig: Rig, item: ItemFor<"top">) {
  const d = rig.dims;
  const t = d.t;
  const art = item.art;
  const shape = art.shape;
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  const low = lowTier(context);
  const main = art.colors.main;
  const second = art.colors.second ?? shade(main, -0.08).getStyle();
  const accent = art.colors.accent ?? second;
  const m = bodyMat(context, art);
  const ribMat = cloth(context, shade(main, -0.06));
  const trim = trimMat(context, rig.tick, accent, art.glow);
  const loose = shape === "puffer" ? 0.032 : shape === "tee" ? 0.018 : 0.022;
  const hemY = shape === "tee" ? -0.035 : -0.05;
  const pts = topProfile(d, loose, hemY, shape === "tee" ? 0.006 : 0.002, shape === "puffer" ? 0.012 : 0);
  const neckY = pts[pts.length - 1]!.y;
  const neckR = pts[pts.length - 1]!.x;

  // The body, striped in bands for a striped tee.
  if (art.trim === "stripes" && shape === "tee") {
    const stripe = cloth(context, second);
    const rows = 6;
    const y0 = hemY;
    const y1 = 0.3 * t;
    const step = (y1 - y0) / (rows * 2);
    for (let i = 0; i < rows * 2; i++) rig.torso.add(new THREE.Mesh(band(BODY, pts, d.torsoZ, y0 + i * step, y0 + (i + 1) * step), i % 2 ? stripe : m));
    rig.torso.add(new THREE.Mesh(band(BODY, pts, d.torsoZ, y1, Infinity), m));
  } else rig.torso.add(new THREE.Mesh(shell(BODY, pts, d.torsoZ), m));

  // Hem: a soft rolled edge.
  const hemR = pts[0]!.x;
  const hem = new THREE.Mesh(rib(FINE, hemR - 0.002, shape === "tee" ? 0.008 : 0.014, [1, shape === "tee" ? 1 : 1.5, d.torsoZ], shape === "tee" || low ? 0 : 40), shape === "tee" ? m : shape === "varsity" ? cloth(context, accent) : ribMat);
  hem.position.y = hemY + 0.004;
  rig.torso.add(hem);

  const sleeveMat = shape === "varsity" ? cloth(context, second) : m;
  const cuffMat = shape === "varsity" ? cloth(context, accent) : shape === "jacket" && art.trim === "piping" ? trim : ribMat;
  sleeves(context, rig, sleeveMat, {
    long: shape !== "tee",
    pad: loose - 0.002,
    quilt: shape === "puffer" ? 0.009 : 0,
    cuff: cuffMat,
    hem: art.trim === "stripes" && shape === "tee" ? cloth(context, second) : m,
  });

  switch (shape) {
    case "tee": {
      const collar = new THREE.Mesh(rib(FINE, neckR - 0.004, 0.009, [1, 1, d.torsoZ * 1.02], low ? 0 : 40), ribMat);
      collar.position.y = neckY - 0.002;
      rig.torso.add(collar);
      break;
    }
    case "hoodie": {
      // A fat collar roll, the hood lying on the back, drawstrings, a pocket.
      const roll = new THREE.Mesh(rib(FINE, neckR - 0.004, 0.02, [1, 1, d.torsoZ * 1.05]), m);
      roll.position.y = neckY - 0.004;
      rig.torso.add(roll);
      const backY = 0.3 * t;
      const hood = new THREE.Mesh(ball(BODY, 1, [0.12 + 0.02 * d.b, 0.1, 0.06]), m);
      hood.position.set(0, backY, -front(d, backY, loose) - 0.018);
      hood.rotation.x = -0.35;
      rig.torso.add(hood);
      const lining = new THREE.Mesh(ball(FINE, 1, [0.085 + 0.015 * d.b, 0.07, 0.03]), cloth(context, shade(main, -0.14)));
      lining.position.set(0, backY + 0.02, -front(d, backY, loose) - 0.05);
      lining.rotation.x = -0.35;
      rig.torso.add(lining);
      const string = cloth(context, art.trim === "stars" ? accent : second);
      if (!low) {
        for (const s of [-1, 1]) {
          const y0 = neckY - 0.012;
          const x = s * 0.03;
          const z0 = front(d, y0, loose) + 0.012;
          const line = [new THREE.Vector3(x, y0, z0), new THREE.Vector3(x + s * 0.004, y0 - 0.05, front(d, y0 - 0.05, loose) + 0.008), new THREE.Vector3(x + s * 0.006, y0 - 0.095, front(d, y0 - 0.095, loose) + 0.008)];
          rig.torso.add(new THREE.Mesh(trace(context, FINE, line, 0.0045), string));
          const tip = new THREE.Mesh(ball(FINE, 1, [0.006, 0.011, 0.006]), mat(context, { color: shade(second, -0.1), stuff: "plastic" }));
          tip.position.copy(line[2]!).add(new THREE.Vector3(0, -0.008, 0));
          rig.torso.add(tip);
        }
      }
      // The kangaroo pocket: a padded trapezoid, wider at the hem, with
      // slanted openings at its sides that show their shadow.
      const pocketY = 0.075 * t;
      const pr = rAt(d, pocketY) + loose;
      const wide = 0.1 + 0.025 * d.b;
      const narrow = wide * 0.66;
      const tall = 0.045;
      const pocketShape = new THREE.Shape();
      pocketShape.moveTo(-wide + 0.01, -tall);
      pocketShape.lineTo(wide - 0.01, -tall);
      pocketShape.quadraticCurveTo(wide, -tall, wide, -tall + 0.01);
      pocketShape.lineTo(narrow, tall - 0.004);
      pocketShape.quadraticCurveTo(narrow - 0.002, tall, narrow - 0.01, tall);
      pocketShape.lineTo(-narrow + 0.01, tall);
      pocketShape.quadraticCurveTo(-narrow + 0.002, tall, -narrow, tall - 0.004);
      pocketShape.lineTo(-wide, -tall + 0.01);
      pocketShape.quadraticCurveTo(-wide, -tall, -wide + 0.01, -tall);
      const pocketZ = front(d, pocketY, loose);
      const pocketGeo = low ? new THREE.ShapeGeometry(pocketShape, 1) : puffed(FINE, pocketShape, 0.008, 0.005);
      const pocket = new THREE.Mesh(bendTo(pocketGeo, pr / d.torsoZ), cloth(context, shade(main, -0.02)));
      pocket.position.set(0, pocketY, pocketZ + 0.002);
      rig.torso.add(pocket);
      const opening = cloth(context, shade(main, -0.22));
      for (const sx of low ? [] : [-1, 1]) {
        const a = new THREE.Vector3(sx * (wide - 0.004), -tall + 0.016, 0);
        const b = new THREE.Vector3(sx * (narrow + 0.002), tall - 0.008, 0);
        const lip = [a, a.clone().lerp(b, 0.5), b].map((v) => v.set(v.x, v.y + pocketY, pocketZ + 0.011 - (v.x * v.x) / (2 * (pr / d.torsoZ))));
        rig.torso.add(new THREE.Mesh(trace(context, FINE, lip, 0.0032), opening));
      }
      if (art.trim === "stars") {
        const stars = scatter(pts, d.torsoZ, low ? 5 : 11, () => starGeo(FINE, 0.016, 0.004), { from: 0.04 * t, to: 0.28 * t, seed: 9, lift: 0.004 });
        rig.torso.add(new THREE.Mesh(stars, trim));
        if (art.glow >= 2) {
          const halo = glowSprite(accent, 0.5, 0.25);
          halo.position.set(0, 0.18 * t, front(d, 0.18 * t, loose) + 0.04);
          rig.torso.add(halo);
        }
      }
      break;
    }
    case "jacket":
    case "varsity":
    case "puffer": {
      // A stand-up collar, a zip or buttons down the front.
      const collar = new THREE.Mesh(
        rib(FINE, neckR - 0.002, shape === "puffer" ? 0.022 : 0.016, [1, shape === "jacket" ? 1.8 : 1.2, d.torsoZ * 1.05], shape === "varsity" && !low ? 40 : 0),
        shape === "varsity" ? cloth(context, accent) : shape === "puffer" ? m : cloth(context, second),
      );
      collar.position.y = neckY + 0.004;
      rig.torso.add(collar);
      if (shape === "varsity") {
        // A second rib stripe, buttons, a star patch on the chest.
        const band2 = new THREE.Mesh(rib(FINE, hemR + 0.002, 0.006, [1, 1, d.torsoZ]), cloth(context, second));
        band2.position.y = hemY + 0.02;
        rig.torso.add(band2);
        const button = mat(context, { color: second, stuff: "plastic" });
        for (let i = 0; i < 4; i++) {
          const y = hemY + 0.05 + i * 0.065 * t;
          const b = new THREE.Mesh(ball(FINE, 0.008, [1, 1, 0.5]), button);
          b.position.set(0, y, front(d, y, loose) + 0.003);
          rig.torso.add(b);
        }
        const py = 0.22 * t;
        const patch = new THREE.Mesh(starGeo(FINE, 0.03, 0.008), cloth(context, accent));
        const px = 0.065;
        patch.position.set(px, py, Math.sqrt(Math.max(0, (rAt(d, py) + loose) ** 2 - px * px)) * d.torsoZ + 0.003);
        patch.rotation.y = Math.atan2(px, 0.12);
        rig.torso.add(patch);
      } else {
        const zip = new THREE.Mesh(trace(context, FINE, downFront(d, 0, hemY + 0.01, neckY - 0.004, loose + 0.002), 0.0045), shape === "puffer" ? trim : cloth(context, second));
        rig.torso.add(zip);
        const pull = new THREE.Mesh(ball(FINE, 1, [0.008, 0.016, 0.004]), mat(context, { color: second, stuff: "metal" }));
        pull.position.set(0, neckY - 0.03, front(d, neckY - 0.03, loose) + 0.006);
        rig.torso.add(pull);
      }
      if (art.trim === "piping") {
        // Glowing seams down the front and across the shoulders.
        for (const s of [-1, 1]) {
          rig.torso.add(new THREE.Mesh(trace(context, FINE, downFront(d, s * 0.06, hemY + 0.01, 0.3 * t, loose + 0.002), 0.004), trim));
        }
        for (const arm of [rig.armL, rig.armR]) {
          const line = [0, 0.3, 0.6, 0.95].map((u) => new THREE.Vector3(0, -d.forearm * 0.84 * u, d.elbow + loose + 0.001 - (d.elbow - d.wrist) * u));
          arm.mid.add(new THREE.Mesh(trace(context, FINE, line, 0.0035), trim));
        }
      }
      // The quilted shell carries the rows on the low tier; the seams are extra.
      if (shape === "puffer" && !low) {
        for (let i = 1; i <= 4; i++) {
          const y = hemY + ((0.29 * t - hemY) * i) / 5;
          const seam = new THREE.Mesh(rib(FINE, rAt(d, y) + loose + 0.001, 0.0035, [1, 1, d.torsoZ]), art.glow ? trim : ribMat);
          seam.position.y = y;
          rig.torso.add(seam);
        }
      }
      break;
    }
  }
  if (art.trim === "sparkle" || art.glow >= 3) {
    rig.torso.add(
      sparkles({
        count: 18 * context.settings.particles,
        radius: rAt(d, 0.15 * t) + 0.06,
        height: 0.36 * t,
        colors: [accent, second, "#ffffff"],
        size: 0.04,
        speed: 0.18,
        swirl: 0.3,
        shape: "star",
        seed: 23,
        time: context.time,
        pixelRatio: context.pixelRatio,
      }),
    );
  }
}

/* ---------- bottoms ---------- */

/** Shorts, trousers and leggings share the seat: a soft round from the
 * waistband down over the hips. */
function seat(context: Ctx, rig: Rig, m: THREE.Material, pad: number, waistMat: THREE.Material) {
  const d = rig.dims;
  cover([rig.bare.seat]);
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  // Under the top's hem the seat stays close to the body, so every top
  // (at least 0.018 off it) covers it cleanly.
  const close = Math.min(pad, 0.01);
  // Flatter in front than behind would be: no bulge below the hem.
  const round = new THREE.Mesh(ball(BODY, d.waist * 0.98 + close, [1, 0.62, d.torsoZ * 0.94]), m);
  round.position.y = -0.035;
  rig.pelvis.add(round);
  const pts = dense([[rAt(d, -0.06) + close, -0.06], [rAt(d, -0.02) + close * 0.8, -0.02], [rAt(d, 0.03) + 0.006, 0.03]], 12);
  rig.pelvis.add(new THREE.Mesh(shell(BODY, pts, d.torsoZ), m));
  // The waistband: hidden under a top, seen when the bottom is alone.
  const waist = new THREE.Mesh(rib(FINE, rAt(d, 0) + 0.006, 0.007, [1, 1.2, d.torsoZ]), waistMat);
  rig.pelvis.add(waist);
}

type LegStyle = {
  /** How far the leg goes: shorts to mid-thigh, else to the ankle. */
  short: boolean;
  pad: number;
  /** A gathered cuff at the ankle (joggers). */
  gathered?: boolean;
  /** A rolled cuff (denim) or a plain hem. */
  roll?: THREE.Material;
};

function legs(context: Ctx, rig: Rig, m: THREE.Material, style: LegStyle) {
  const d = rig.dims;
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  const pad = style.pad;
  for (const leg of [rig.legL, rig.legR]) {
    const top = d.thigh + pad;
    if (style.short) {
      const len = d.kneeDrop * 0.52;
      const end = d.thigh * 0.92 + pad + 0.01;
      const pts = dense(
        [
          [end, -len],
          [d.thigh + pad, -len * 0.4],
          [top, 0],
          [top * 0.7, top * 0.7],
          [0, top],
        ],
        20,
      );
      leg.root.add(new THREE.Mesh(shell(BODY, pts, 1), m));
      const hem = new THREE.Mesh(rib(FINE, end + 0.001, style.roll ? 0.012 : 0.007, [1, style.roll ? 1.4 : 1, 1]), style.roll ?? m);
      hem.position.y = -len + 0.006;
      leg.root.add(hem);
      continue;
    }
    // The leg under the trouser is never seen: only the ankle below the
    // open hem stays, as a short round of the leg's own skin.
    cover(leg.skin);
    const ankle = new THREE.Mesh(stub(FINE, d.ankle, d.ankleDrop * 0.24), leg.skin[2]!.material);
    ankle.position.y = -d.ankleDrop * 0.88;
    leg.mid.add(ankle);
    const thigh = new THREE.Mesh(limb(BODY, d.knee + pad, top, d.kneeDrop), m);
    thigh.position.y = -d.kneeDrop;
    leg.root.add(thigh);
    // As fine as the legs it joins, so the seam where they cross is smooth.
    if (!lowTier(context)) leg.mid.add(new THREE.Mesh(ball(BODY, d.knee + pad * 0.98), m));
    const k = d.knee + pad;
    const a = d.ankle + pad;
    const flare = style.gathered ? -0.002 : pad > 0.01 ? 0.008 : 0.002;
    const bottom = -d.ankleDrop * (style.gathered ? 0.93 : 0.95);
    const pts = dense(
      [
        [a + flare, bottom],
        [a + flare * 0.4, bottom + 0.03],
        [(a + k) / 2, -d.ankleDrop * 0.5],
        [k, -0.01],
        [k * 0.72, k * 0.7],
        [0, k],
      ],
      22,
    );
    leg.mid.add(new THREE.Mesh(shell(BODY, pts, 1), m));
    if (style.gathered || style.roll) {
      const cuff = new THREE.Mesh(rib(FINE, a + flare + 0.002, style.gathered ? 0.012 : 0.011, [1, style.gathered ? 1.5 : 1.3, 1], style.gathered && !lowTier(context) ? 18 : 0), style.roll ?? m);
      cuff.position.y = bottom + 0.008;
      leg.mid.add(cuff);
    }
  }
}

export function wearBottom(context: Ctx, rig: Rig, item: ItemFor<"bottom">) {
  const d = rig.dims;
  const art = item.art;
  const shape = art.shape;
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  const low = lowTier(context);
  const main = art.colors.main;
  const second = art.colors.second ?? shade(main, -0.07).getStyle();
  const accent = art.colors.accent ?? second;
  const m = bodyMat(context, art);
  const trim = trimMat(context, rig.tick, accent, art.glow);
  const bandMat = cloth(context, shade(main, -0.06));
  const denim = art.colors.main.toLowerCase() === "#41659a";
  switch (shape) {
    case "trousers":
    case "joggers":
    case "leggings": {
      const pad = shape === "leggings" ? 0.006 : shape === "joggers" ? 0.016 : 0.013;
      seat(context, rig, m, pad, shape === "leggings" ? cloth(context, second) : bandMat);
      legs(context, rig, m, {
        short: false,
        pad,
        gathered: shape === "joggers",
        roll: denim ? cloth(context, shade(main, 0.08)) : undefined,
      });
      if (art.trim === "piping") {
        // A glowing stripe down the outside of each leg.
        for (const [i, leg] of [rig.legL, rig.legR].entries()) {
          const s = i === 0 ? -1 : 1;
          const thighLine = [0, 0.5, 1].map((u) => new THREE.Vector3(s * (d.thigh + pad - (d.thigh - d.knee) * u + 0.001), -d.kneeDrop * u, 0));
          leg.root.add(new THREE.Mesh(trace(context, FINE, thighLine, 0.004), trim));
          const shinLine = [0, 0.5, 0.88].map((u) => new THREE.Vector3(s * (d.knee + pad - (d.knee - d.ankle) * u + 0.001), -d.ankleDrop * u, 0));
          leg.mid.add(new THREE.Mesh(trace(context, FINE, shinLine, 0.004), trim));
        }
      }
      if (art.trim === "stars") {
        for (const leg of [rig.legL, rig.legR]) {
          const thighPts = dense([[d.knee + pad, -d.kneeDrop], [d.thigh + pad, 0]], 8);
          leg.root.add(new THREE.Mesh(scatter(thighPts, 1, low ? 3 : 7, () => starGeo(FINE, 0.013, 0.003), { from: -d.kneeDrop * 0.9, to: -0.03, seed: 4, lift: 0.003 }), trim));
          const shinPts = dense([[d.ankle + pad, -d.ankleDrop], [d.knee + pad, 0]], 8);
          leg.mid.add(new THREE.Mesh(scatter(shinPts, 1, low ? 3 : 6, () => starGeo(FINE, 0.012, 0.003), { from: -d.ankleDrop * 0.85, to: -0.03, seed: 8, lift: 0.003 }), trim));
        }
      }
      if (denim && !low) {
        // Stitched seams down the outside, a shade lighter.
        const stitch = cloth(context, "#c9a86a");
        for (const [i, leg] of [rig.legL, rig.legR].entries()) {
          const s = i === 0 ? -1 : 1;
          const line = [0.05, 0.5, 0.95].map((u) => new THREE.Vector3(s * (d.thigh + pad - (d.thigh - d.knee) * u + 0.0005), -d.kneeDrop * u, 0));
          leg.root.add(new THREE.Mesh(trace(context, FINE, line, 0.0018), stitch));
        }
      }
      break;
    }
    case "shorts": {
      const pad = 0.014;
      seat(context, rig, m, pad, bandMat);
      legs(context, rig, m, { short: true, pad, roll: denim ? cloth(context, shade(main, 0.08)) : cloth(context, shade(main, -0.04)) });
      break;
    }
    case "skirt": {
      // Briefs under it, then an A-line skirt with soft pleats.
      seat(context, rig, m, 0.008, bandMat);
      // To just above the knee, flaring in one even line from the hips:
      // a skirt, never a ring round the middle.
      const drop = d.kneeDrop * 0.92;
      const top = 0.035;
      // Wide enough at the hips to hold both thighs inside its oval.
      const hip = Math.max(rAt(d, -0.07) + 0.028, Math.hypot(d.legX, d.thigh * 1.15 / d.torsoZ) + 0.012);
      const wide = Math.max(hip + 0.05, d.waist * 1.3 + 0.02);
      const control: [number, number][] = [
        [wide, -drop],
        [hip + (wide - hip) * 0.6, -drop * 0.6],
        [hip + (wide - hip) * 0.22, -0.055 - (drop - 0.055) * 0.25],
        [hip, -0.055],
        // Close to the body down to every top's hem (-0.035 at the
        // shortest), then straight out over the thighs below it.
        // The low tier's coarse top cuts inside its own round between
        // corners; the hidden part of the skirt keeps clear of that.
        [rAt(d, -0.03) + (low ? 0.006 : 0.012), -0.03],
        [rAt(d, -0.01) + (low ? 0.003 : 0.008), -0.01],
        [rAt(d, top) + (low ? 0.003 : 0.008), top],
      ];
      // The low tier: fewer rows, but two steps to a pleat so they show.
      const pts = dense(control, low ? 9 : 26);
      const g = new THREE.LatheGeometry(pts, low ? 24 : Math.max(16, Math.round(BODY.seg * 1.6)));
      const p = g.attributes.position as THREE.BufferAttribute;
      const pleats = 12;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const a = Math.atan2(z, x);
        const fall = THREE.MathUtils.smoothstep(-y, 0.06, drop);
        const k = 1 + 0.045 * fall * Math.sin(a * pleats);
        // Oval at the waist like the body, rounder toward the hem, so it
        // clears the thighs in front.
        p.setXYZ(i, x * k, y, z * k * THREE.MathUtils.lerp(d.torsoZ, 1, fall));
      }
      const skirt = new THREE.Mesh(soft(g), mat(context, { color: main, stuff: "cloth", side: THREE.DoubleSide }));
      rig.pelvis.add(skirt);
      // Inside any top's hem (tops sit at least 0.018 off the body).
      const waist = new THREE.Mesh(rib(FINE, rAt(d, top) + 0.008, 0.008, [1, 1.3, d.torsoZ]), bandMat);
      waist.position.y = top - 0.004;
      rig.pelvis.add(waist);
      if (art.trim === "stars") {
        const stars = scatter(pts, d.torsoZ * 1.06, low ? 6 : 14, () => starGeo(FINE, 0.015, 0.004), { from: -drop * 0.9, to: -0.04, seed: 21, lift: 0.006 });
        rig.pelvis.add(new THREE.Mesh(stars, trim));
      }
      break;
    }
  }
  if (art.glow >= 2) {
    const motes = sparkles({
      count: 14 * context.settings.particles,
      radius: d.waist + 0.08,
      height: d.hipY,
      colors: [accent, second, "#ffffff"],
      size: 0.04,
      speed: 0.16,
      swirl: 0.25,
      shape: "star",
      seed: 31,
      time: context.time,
      pixelRatio: context.pixelRatio,
    });
    motes.position.y = -d.hipY;
    rig.pelvis.add(motes);
  }
}

/* ---------- shoes ---------- */

/** A foot's outline from above, toe at +y: rounder and wider at the toe. */
function footprint(len: number, wide: number) {
  const heel = -len * 0.32;
  const toe = len * 0.68;
  const s = new THREE.Shape();
  s.moveTo(0, heel);
  s.bezierCurveTo(wide * 0.42, heel, wide * 0.48, heel + len * 0.25, wide * 0.5, toe - len * 0.32);
  s.bezierCurveTo(wide * 0.53, toe - len * 0.06, wide * 0.22, toe, 0, toe);
  s.bezierCurveTo(-wide * 0.22, toe, -wide * 0.53, toe - len * 0.06, -wide * 0.5, toe - len * 0.32);
  s.bezierCurveTo(-wide * 0.48, heel + len * 0.25, -wide * 0.42, heel, 0, heel);
  return s;
}

/**
 * One shoe in the ankle's space: the sole is `ground` below the ankle
 * pivot, the toe toward +z.
 */
function shoe(context: Ctx, item: RewardItem, ground: number, ankle: number, side: -1 | 1, ticks: Tick[]) {
  const art = item.art;
  const shape = art.shape;
  const FINE = facets(context, "fine");
  const low = lowTier(context);
  const g = new THREE.Group();
  const main = art.colors.main;
  const second = art.colors.second ?? "#efeae0";
  const accent = art.colors.accent ?? second;
  const boot = shape === "boots";
  const sneakerish = shape === "sneakers" || shape === "high-tops";
  const len = 0.19;
  const wide = 0.098;
  const soleD = boot ? 0.016 : 0.012;
  const bevel = 0.007;
  const soleColor = boot || shape === "runners" ? second : sneakerish ? "#f6f2ea" : second;
  // On the low tier the sole is one soft round, not a bevelled footprint.
  const soleGeo = low ? ball(FINE, 1, [wide * 0.54, (soleD + bevel * 2) * 0.6, len * 0.54]) : puffed(FINE, footprint(len, wide), soleD, bevel);
  if (!low) soleGeo.rotateX(Math.PI / 2);
  const sole = new THREE.Mesh(soleGeo, mat(context, { color: soleColor, stuff: "plastic", rough: 0.62 }));
  const soleTop = -ground + soleD + bevel * 2;
  sole.position.set(0, -ground + soleD / 2 + bevel, 0.02);
  g.add(sole);
  const upperMat = boot ? mat(context, { color: main, stuff: "plastic", rough: 0.42 }) : cloth(context, main);
  // The upper: a soft dome over the foot, a rounded heel, a collar.
  const upper = new THREE.Mesh(ball(FINE, 1, [wide * 0.5, shape === "runners" ? 0.036 : 0.042, len * 0.46], 1.2), upperMat);
  upper.position.set(0, soleTop + 0.004, 0.034);
  g.add(upper);
  // A boot's shaft covers the heel's round; the low tier leaves it out.
  if (!(low && boot)) {
    const heel = new THREE.Mesh(ball(FINE, 1, [wide * 0.47, 0.05, 0.05]), upperMat);
    heel.position.set(0, soleTop + 0.016, -0.018);
    g.add(heel);
  }
  if (!low && (sneakerish || shape === "runners")) {
    const cap = new THREE.Mesh(ball(FINE, 1, [wide * 0.49, 0.026, 0.05]), mat(context, { color: shape === "runners" ? main : "#f6f2ea", stuff: "plastic", rough: 0.5 }));
    cap.position.set(0, soleTop + 0.004, 0.105);
    g.add(cap);
  }
  // A shaft up the ankle for boots and high-tops; a padded collar for the rest.
  if (boot || shape === "high-tops") {
    const top = boot ? 0.045 : 0.03;
    // On the low tier an open round: its ends sit in the shoe and the fold.
    const shaftLength = ground + top - 0.01;
    const shaftGeo = low ? new THREE.CylinderGeometry(ankle + 0.018, ankle + 0.022, shaftLength, 10, 1, true).translate(0, shaftLength / 2, 0) : limb(FINE, ankle + 0.022, ankle + 0.018, shaftLength);
    const shaft = new THREE.Mesh(shaftGeo, upperMat);
    shaft.position.set(0, -ground + 0.02, -0.004);
    g.add(shaft);
    // Boots fold over to a soft fleece cuff.
    const fold = new THREE.Mesh(rib(FINE, ankle + 0.02, boot ? 0.013 : 0.009, [1, 1.3, 1], boot && !low ? 24 : 0), cloth(context, boot ? "#f1e4cf" : "#f6f2ea"));
    fold.position.y = top + 0.004;
    g.add(fold);
  } else if (!low) {
    const collar = new THREE.Mesh(rib(FINE, ankle + 0.012, 0.011, [1, 1, 1.15]), cloth(context, shade(main, -0.05)));
    collar.position.set(0, soleTop + 0.045, -0.012);
    collar.rotation.x = -0.15;
    g.add(collar);
  }
  // Laces across the instep.
  if (!low && (sneakerish || boot)) {
    const lace = cloth(context, boot ? shade(second, 0.3) : "#fbf8f2");
    for (let i = 0; i < 3; i++) {
      const z = 0.03 + i * 0.02;
      const u = (z - 0.034) / (len * 0.46);
      const y = soleTop + 0.004 + 0.042 * Math.sqrt(Math.max(0, 1 - u * u)) + 0.0025;
      const pts = [-1, 0, 1].map((x) => new THREE.Vector3(x * 0.02, y - Math.abs(x) * 0.006, z + (x === 0 ? 0.003 : 0)));
      g.add(new THREE.Mesh(trace(context, FINE, pts, 0.003), lace));
    }
  }
  // A round patch on the outside of a high-top; a glowing stripe on runners.
  if (shape === "high-tops") {
    const patch = new THREE.Mesh(starGeo(FINE, 0.018, 0.004), cloth(context, accent));
    patch.position.set(side * (ankle + 0.026), 0.0, -0.004);
    patch.rotation.y = side * Math.PI / 2;
    g.add(patch);
  }
  if (art.trim === "piping" || art.trim === "sparkle" || art.glow > 0) {
    const t = trimMat(context, ticks, accent, Math.max(1, art.glow));
    const line = [-0.04, 0.0, 0.05, 0.1].map((z) => new THREE.Vector3(side * (wide * 0.5 + 0.002), soleTop + 0.012 + Math.sin(((z + 0.04) / 0.14) * Math.PI) * 0.01, z));
    g.add(new THREE.Mesh(trace(context, FINE, line, 0.0035), t));
    if (art.glow >= 2) {
      if (!low) {
        const ringGlow = new THREE.Mesh(rib(FINE, ankle + 0.024, 0.005), t);
        ringGlow.position.y = boot ? 0.05 : 0.035;
        g.add(ringGlow);
      }
      const halo = glowSprite(accent, 0.22, 0.4);
      halo.position.set(0, -ground + 0.03, 0.02);
      g.add(halo);
      const trail = sparkles({
        count: 8 * context.settings.particles,
        radius: 0.08,
        height: 0.12,
        colors: [accent, "#ffffff"],
        size: 0.035,
        speed: 0.3,
        shape: "star",
        seed: side > 0 ? 3 : 5,
        time: context.time,
        pixelRatio: context.pixelRatio,
      });
      trail.position.y = -ground;
      g.add(trail);
    }
  }
  return g;
}

export function wearShoes(context: Ctx, rig: Rig, item: ItemFor<"shoes">) {
  const d = rig.dims;
  for (const [i, leg] of [rig.legL, rig.legR].entries()) {
    // The shoe takes the bare foot's place, so no toe pokes through.
    for (const o of leg.end.children) o.visible = false;
    leg.end.add(shoe(context, item, d.ground, d.ankle, i === 0 ? -1 : 1, rig.tick));
  }
}

export function shoePair(context: Ctx, item: RewardItem) {
  const g = new THREE.Group();
  const ground = 0.08;
  for (const s of [-1, 1] as const) {
    const one = shoe(context, item, ground, 0.045, s, []);
    one.position.set(s * 0.065, ground, s * 0.02);
    one.rotation.y = -s * 0.12;
    g.add(one);
  }
  return g;
}

/* ---------- headwear ---------- */

/**
 * A hat in the skull's space, made for a bare head of radius `R` centred at
 * the origin: its band sits above the brows in front and lower behind.
 * `wearHeadwear` lifts and widens it to the hair it sits on.
 */
export function buildHeadwear(context: Ctx, item: RewardItem, R: number, ticks: Tick[]) {
  const art = item.art;
  const FINE = facets(context, "fine");
  const BODY = facets(context, "body");
  const low = lowTier(context);
  const g = new THREE.Group();
  const main = art.colors.main;
  const second = art.colors.second ?? shade(main, -0.1).getStyle();
  const accent = art.colors.accent ?? second;
  const A = trimMat(context, ticks, accent, art.glow);
  const tilted = new THREE.Group();
  tilted.rotation.x = TILT;
  g.add(tilted);
  /** A dome over the head down to `reach` (radians from the top). */
  const dome = (r: number, reach: number, yScale = 1) => {
    const s = new THREE.SphereGeometry(r, Math.max(14, Math.round(BODY.seg * 1.4)), Math.max(8, Math.round(BODY.seg * 0.7)), 0, Math.PI * 2, 0, reach);
    s.scale(1.04, yScale, 1);
    return soft(s);
  };
  const edge = (r: number, reach: number, yScale = 1) => ({ y: r * Math.cos(reach) * yScale, r: r * Math.sin(reach) });
  switch (art.shape) {
    case "beanie": {
      const reach = Math.PI * 0.43;
      const r = R * 1.06;
      let geo = dome(r, reach, 1.16);
      if (!low) geo = lumpy(geo, 0.0025, 90, 3);
      tilted.add(new THREE.Mesh(geo, mat(context, { color: main, stuff: "cloth", side: THREE.DoubleSide })));
      const e = edge(r, reach, 1.16);
      // The folded cuff hugs the crown: just proud of it, taller than thick.
      const fold = new THREE.Mesh(rib(FINE, e.r * 0.975, 0.016, [1.04, 2.1, 1], low ? 0 : 36), cloth(context, shade(main, -0.04)));
      fold.position.y = e.y + 0.02;
      tilted.add(fold);
      const pom = new THREE.Mesh(lumpy(new THREE.IcosahedronGeometry(0.06, low ? 1 : 3), 0.008, 70, 2), cloth(context, second));
      pom.position.set(0, r * 1.16 + 0.03, -0.01);
      tilted.add(pom);
      break;
    }
    case "cap": {
      const reach = CAP.reach;
      const r = R * CAP.r;
      tilted.add(new THREE.Mesh(dome(r, reach, CAP.tall), mat(context, { color: main, stuff: "cloth", side: THREE.DoubleSide })));
      const e = edge(r, reach, CAP.tall);
      const band2 = new THREE.Mesh(rib(FINE, e.r * 1.01, 0.008, [1.04, 1, 1]), cloth(context, second));
      band2.position.y = e.y + 0.004;
      tilted.add(band2);
      const button = new THREE.Mesh(ball(FINE, 0.014, [1, 0.6, 1]), cloth(context, second));
      button.position.y = r * CAP.tall;
      tilted.add(button);
      // The brim: a soft curved bill.
      const bill = new THREE.Shape();
      // Narrower than the crown and reaching forward.
      bill.absellipse(0, 0, R * 0.64, R * 0.78, 0, Math.PI, false, 0);
      const brimGeo = puffed(FINE, bill, 0.006, 0.004);
      brimGeo.rotateX(Math.PI / 2);
      const p = brimGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - p.getX(i) * p.getX(i) * 0.9);
      brimGeo.computeVertexNormals();
      const brim = new THREE.Mesh(brimGeo, cloth(context, second));
      brim.position.set(0, e.y + 0.004, e.r * 0.8);
      brim.rotation.x = 0.16;
      tilted.add(brim);
      if (art.trim === "stars" || art.glow > 0) {
        const pin = new THREE.Mesh(starGeo(FINE, 0.03, 0.008), A);
        const a = 0.75;
        pin.position.set(0, r * Math.cos(a) * CAP.tall, r * Math.sin(a) + 0.006);
        pin.rotation.x = a - Math.PI / 2;
        tilted.add(pin);
        if (art.glow) {
          const halo = glowSprite(accent, 0.22, 0.5);
          halo.position.copy(pin.position);
          tilted.add(halo);
        }
      }
      break;
    }
    case "headphones": {
      // Over the top and onto the ears.
      const arc: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        arc.push(new THREE.Vector3(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12, 0));
      }
      g.add(new THREE.Mesh(trace(context, FINE, arc, 0.014), mat(context, { color: main, stuff: "gloss" })));
      const pad = new THREE.Mesh(trace(context, FINE, arc.slice(3, 8).map((v) => v.clone().multiplyScalar(0.985)), 0.016), cloth(context, second));
      g.add(pad);
      for (const s of [-1, 1]) {
        const cup = new THREE.Mesh(limb(FINE, 0.064, 0.058, 0.04), mat(context, { color: main, stuff: "gloss" }));
        cup.rotation.z = -s * Math.PI / 2;
        cup.position.set(s * (R * 1.04), -0.015, 0);
        g.add(cup);
        const cushion = new THREE.Mesh(rib(FINE, 0.05, 0.014), cloth(context, second));
        cushion.rotation.z = Math.PI / 2;
        cushion.position.set(s * R * 1.03, -0.015, 0);
        g.add(cushion);
        const glowRing = new THREE.Mesh(rib(FINE, 0.042, 0.006), art.trim === "piping" ? mat(context, { color: accent, stuff: "plastic", emissive: accent, glow: 1.4 }) : A);
        glowRing.rotation.z = Math.PI / 2;
        glowRing.position.set(s * (R * 1.04 + 0.08), -0.015, 0);
        g.add(glowRing);
        if (art.trim === "piping") {
          const halo = glowSprite(accent, 0.18, 0.45);
          halo.position.copy(glowRing.position);
          g.add(halo);
        }
      }
      break;
    }
    case "flower-crown": {
      // Round the head at the hairline, the biggest blooms in front.
      const y = R * 0.52;
      const r = R * 0.92;
      const holder = new THREE.Group();
      holder.position.y = y;
      tilted.add(holder);
      const vine = new THREE.Mesh(rib(FINE, r, 0.01, [1.05, 1, 1]), cloth(context, shade(main, -0.08)));
      holder.add(vine);
      const petal = mat(context, { color: second, stuff: "plastic", rough: 0.65 });
      const heart = mat(context, { color: accent, stuff: "plastic", rough: 0.55 });
      const leaf = mat(context, { color: main, stuff: "plastic", rough: 0.7 });
      const count = low ? 6 : 9;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const x = Math.sin(a) * r * 1.05;
        const z = Math.cos(a) * r;
        const flower = new THREE.Group();
        const big = i % 3 === 0 || Math.cos(a) > 0.6;
        for (let k = 0; k < 5; k++) {
          const p = new THREE.Mesh(ball(FINE, big ? 0.022 : 0.018, [1, 0.42, 0.7]), i % 3 === 1 ? heart : petal);
          const pa = (k / 5) * Math.PI * 2;
          p.position.set(Math.cos(pa) * 0.02, 0, Math.sin(pa) * 0.02);
          p.rotation.y = -pa;
          flower.add(p);
        }
        const c = new THREE.Mesh(ball(FINE, 0.012), i % 3 === 1 ? petal : heart);
        c.position.y = 0.007;
        flower.add(c);
        flower.position.set(x, 0.012, z);
        flower.lookAt(x * 3, 0.6, z * 3);
        flower.rotateX(Math.PI / 2);
        holder.add(flower);
        const la = a + 0.35;
        const l = new THREE.Mesh(ball(FINE, 0.024, [0.45, 0.16, 1]), leaf);
        l.position.set(Math.sin(la) * r * 1.07, 0, Math.cos(la) * r * 1.02);
        l.rotation.y = la;
        holder.add(l);
      }
      break;
    }
    case "wizard": {
      // Low on the head, the brim just over the brows.
      const y = R * 0.4;
      const hat = new THREE.Group();
      hat.position.y = y;
      tilted.add(hat);
      const brim = new THREE.Mesh(
        turned(BODY, [[R * 1.5, -0.008], [R * 1.46, 0.006], [R * 1.15, 0.016], [R * 0.9, 0.022]], 1, 1.4, 14),
        mat(context, { color: second, stuff: "cloth", side: THREE.DoubleSide }),
      );
      hat.add(brim);
      const coneGeo = turned(BODY, [[R * 0.97, 0], [R * 0.86, R * 0.45], [R * 0.54, R * 1.05], [R * 0.22, R * 1.6], [0.01, R * 1.9]], 1, 1.1, 22);
      // A soft droop toward the tip.
      const p = coneGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const yy = p.getY(i);
        const k = Math.max(0, yy - R * 0.8);
        p.setX(i, p.getX(i) - k * k * 1.4);
        p.setY(i, yy - k * k * 0.5);
      }
      coneGeo.computeVertexNormals();
      hat.add(new THREE.Mesh(coneGeo, cloth(context, main)));
      const bandM = new THREE.Mesh(rib(FINE, R * 0.95, 0.016, [1, 1.4, 1]), A);
      bandM.position.y = 0.028;
      hat.add(bandM);
      for (const [x, yy, s] of [[0.07, 0.09, 1], [-0.06, 0.18, 0.8], [0.012, 0.27, 0.65]] as const) {
        const st = new THREE.Mesh(starGeo(FINE, 0.026 * s, 0.007), A);
        const rr = R * 1.0 * (1 - (yy / (R * 1.9)) * 0.85);
        st.position.set(x, yy, Math.sqrt(Math.max(0.0001, rr * rr - x * x)) + 0.004);
        st.rotation.y = Math.atan2(x, rr);
        hat.add(st);
      }
      const tipGlow = glowSprite(accent, 0.28, 0.7);
      tipGlow.position.set(-R * 1.05, R * 1.55, 0);
      hat.add(tipGlow);
      break;
    }
    case "tiara": {
      const holder = new THREE.Group();
      holder.position.y = R * 0.58;
      tilted.add(holder);
      const r = R * 0.9;
      holder.add(new THREE.Mesh(rib(FINE, r, 0.009, [1.05, 1, 1]), mat(context, { color: main, stuff: "metal" })));
      const gem = mat(context, { color: accent, stuff: "gloss", emissive: accent, glow: 0.6 + art.glow * 0.25 });
      if (art.glow >= 2) ticks.push(pulse(gem, 1.6, 0.8, 1.3));
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.3;
        const big = i === 3;
        const peak = new THREE.Mesh(ball(FINE, 1, big ? [0.026, 0.05, 0.016] : [0.017, 0.032, 0.012]), mat(context, { color: main, stuff: "metal" }));
        peak.position.set(Math.sin(a) * r * 1.05, (big ? 0.03 : 0.018) - Math.abs(i - 3) * 0.003, Math.cos(a) * r);
        peak.rotation.y = a;
        holder.add(peak);
        const stone = new THREE.Mesh(ball(FINE, 1, big ? [0.016, 0.022, 0.01] : [0.01, 0.014, 0.008]), gem);
        stone.position.copy(peak.position).add(new THREE.Vector3(Math.sin(a) * 0.012, 0.004, Math.cos(a) * 0.012));
        stone.rotation.y = a;
        holder.add(stone);
      }
      const halo = glowSprite(accent, 0.5, 0.45);
      halo.position.set(0, 0.06, r);
      holder.add(halo);
      if (art.glow >= 3)
        holder.add(
          sparkles({
            count: 16 * context.settings.particles,
            radius: R * 1.1,
            height: 0.3,
            colors: [accent, "#ffe7a0", "#ffffff"],
            size: 0.05,
            speed: 0.25,
            shape: "star",
            seed: 12,
            time: context.time,
            pixelRatio: context.pixelRatio,
          }),
        );
      break;
    }
  }
  return g;
}

/** How high a dome hat's crown stands over its band, in head radii,
 * tilt included (`buildHeadwear`). */
const DOME_TOP: Record<string, number> = { beanie: 1.18 };

/** Tilted back: the front of a band rides higher than the back. */
const TILT = -0.3;
/** The cap's crown: a deep dome (radius `r` × head radius, down to `reach`
 * from the top, `tall` times as high as wide), so it can sit into big hair. */
const CAP = { r: 1.07, reach: Math.PI * 0.46, tall: 1.1 };

/** Where a cap sits, in the skull's space, and the hair under it settled.
 * On a short cut the cap rests on the head. On big hair it sits a little
 * into it, as a real cap does: the hair's own form is squashed, evenly,
 * down to a soft ring under the band (so it keeps its round, curly shape),
 * and whatever is still under the crown lies on the inside of the dome,
 * where nobody sees it. The cap never rides on top like a bowl. */
function seatCap(rig: Rig, R: number, scale: number, crownY: number) {
  const r = R * CAP.r * scale;
  const tall = CAP.tall * r;
  const bandY = r * Math.cos(CAP.reach) * CAP.tall;
  const bandR = r * Math.sin(CAP.reach);
  const shrink = 1 - 0.03;
  rig.root.updateMatrixWorld(true);
  const toSkull = rig.skull.matrixWorld.clone().invert();
  // Its top a little into the hair.
  const y = Math.max(R * 0.02, crownY - 0.2 * Math.max(0, crownY - R) - tall);
  // Skull space to the cap's own (untilted) space.
  const toCap = new THREE.Matrix4().makeRotationX(-TILT).multiply(new THREE.Matrix4().makeTranslation(0, -y, 0));
  const q = new THREE.Vector3();
  const meshes: { mesh: THREE.Mesh; m: THREE.Matrix4 }[] = [];
  rig.skull.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.slot !== "hair" || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    meshes.push({ mesh, m: new THREE.Matrix4().multiplyMatrices(toCap, toSkull).multiply(mesh.matrixWorld) });
  });
  // The highest hair beside the crown.
  let side = -Infinity;
  for (const { mesh, m } of meshes) {
    const p = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i).applyMatrix4(m);
      if (Math.hypot(q.x, q.z) > bandR && q.y > side) side = q.y;
    }
  }
  // Squash everything above `from` so that hair tops out at the band
  // beside the cap and rises up to `rise` over it further out: big hair
  // stays a soft cloud round the cap, not a flat ring, and never covers
  // the cap's own crown.
  const from = bandY - R * 0.5;
  const rise = R * 0.3;
  const squashAt = (x: number, z: number) => {
    const u = Math.min(1, Math.max(0, (Math.hypot(x, z) - bandR * 1.08) / (bandR * 0.4)));
    const top = bandY + R * 0.02 + rise * u * u * (3 - 2 * u);
    return side > top ? (top - from) / (side - from) : 1;
  };
  for (const { mesh, m } of meshes) {
    const back = m.clone().invert();
    let geometry = mesh.geometry;
    let p = geometry.attributes.position as THREE.BufferAttribute;
    let moved = false;
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i).applyMatrix4(m);
      let change = false;
      const squash = q.y > from ? squashAt(q.x, q.z) : 1;
      if (squash < 1) {
        q.y = from + (q.y - from) * squash;
        change = true;
      }
      if (q.y > bandY && Math.hypot(q.x, q.z) <= bandR) {
        const k = Math.sqrt((q.x / (1.04 * r)) ** 2 + (q.y / tall) ** 2 + (q.z / r) ** 2);
        if (k > shrink) {
          q.multiplyScalar(shrink / k);
          change = true;
        }
      }
      if (!change) continue;
      if (!moved) {
        // Its own copy: the shape may be shared.
        geometry = mesh.geometry = geometry.clone();
        p = geometry.attributes.position as THREE.BufferAttribute;
        moved = true;
      }
      q.applyMatrix4(back);
      p.setXYZ(i, q.x, q.y, q.z);
    }
    if (moved) geometry.computeVertexNormals();
  }
  return y;
}

/** The highest hair (still shown) within `within` of the head's axis, in
 * the skull's space. */
function hairHeight(rig: Rig, within: number) {
  rig.root.updateMatrixWorld(true);
  const toSkull = rig.skull.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  let top = -Infinity;
  rig.skull.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.slot !== "hair") return;
    m.multiplyMatrices(toSkull, mesh.matrixWorld);
    const p = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      if (v.x * v.x + v.z * v.z < within * within && v.y > top) top = v.y;
    }
  });
  return top;
}

/** A hat that covers the top of the head hides the hair there; hair made
 * for under a hat (hair.ts: puffs low at the sides, a bun at the nape)
 * shows instead. */
function coverHair(rig: Rig) {
  for (const o of rig.hairTop) o.visible = false;
  rig.skull.traverse((o) => {
    if (o.userData.underHat) o.visible = true;
  });
}

/** Circlets sit on the hair and hide nothing. */
const CIRCLET = new Set(["tiara", "flower-crown"]);

export function wearHeadwear(context: Ctx, rig: Rig, item: ItemFor<"headwear">) {
  const R = rig.dims.headR;
  const g = buildHeadwear(context, item, R, rig.tick);
  const { y, scale } = rig.crown;
  if (item.art.shape === "headphones") {
    // Cups stay on the ears; the band rises over the hair.
    g.scale.set(Math.max(1, scale * 0.98), Math.max(1, y / (R * 0.98)), Math.max(1, scale * 0.98));
  } else if (item.art.shape === "cap") {
    // A cap grows only part of the way with big hair and sits into it.
    coverHair(rig);
    const capScale = 1 + (scale - 1) * 0.65;
    g.scale.setScalar(capScale);
    g.position.y = seatCap(rig, R, capScale, y);
  } else {
    g.scale.setScalar(scale);
    g.position.y = y - R * 0.98 * scale;
    // Hair that a hat covers goes; hair that falls below it stays. A
    // circlet hides nothing.
    if (!CIRCLET.has(item.art.shape)) coverHair(rig);
    // A dome hat rides on top of big, curly hair rather than through it:
    // its crown clears the highest hair under it.
    const dome = DOME_TOP[item.art.shape];
    if (dome) {
      const top = hairHeight(rig, R * 0.75 * scale);
      const lift = top + 0.004 - (g.position.y + dome * R * scale);
      if (lift > 0) g.position.y += lift;
    }
  }
  rig.skull.add(g);
  rig.keep.add(g);
  // A hat settles after a hop.
  g.name = "dangle:hat";
  rig.dangles.push({ node: g, kind: "swing", stiffness: 240, damping: 13, gain: 0.16, limit: 0.07 });
}

/* ---------- accessories ---------- */

/** The face is drawn for a head of radius 0.172 (body.ts `buildFace`);
 * glasses are too, and scale with the head. */
const FACE_R = 0.172;
const EYE_X = 0.064;
const EYE_Y = -0.012;

function glasses(context: Ctx, item: RewardItem, temples: boolean) {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const frame = mat(context, { color: item.art.colors.main, stuff: "gloss", rough: 0.25 });
  const lens = mat(context, { color: "#e6f6ff", stuff: "gloss", opacity: 0.16 });
  const round = item.art.shape === "glasses-round";
  // Rims round the eyes, clear of the whites.
  const rw = round ? 0.05 : 0.054;
  const rh = round ? 0.05 : 0.046;
  for (const side of [-1, 1]) {
    const x = side * EYE_X;
    const z = faceZ(FACE_R, x, EYE_Y) + 0.016;
    const holder = new THREE.Group();
    holder.position.set(x, EYE_Y, z);
    holder.rotation.y = Math.atan2(x, FACE_R * 1.3);
    g.add(holder);
    if (round) holder.add(new THREE.Mesh(soft(new THREE.TorusGeometry(rw, 0.0055, Math.max(5, Math.round(FINE.seg / 2)), Math.max(16, FINE.seg * 2))), frame));
    else {
      const pts: THREE.Vector3[] = [];
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        // A squircle: square with soft corners.
        const c = Math.cos(a);
        const s = Math.sin(a);
        pts.push(new THREE.Vector3(Math.sign(c) * Math.pow(Math.abs(c), 0.45) * rw, Math.sign(s) * Math.pow(Math.abs(s), 0.45) * rh, 0));
      }
      holder.add(new THREE.Mesh(trace(context, FINE, pts, 0.0062, true), frame));
    }
    const glassShape = new THREE.Shape();
    glassShape.absellipse(0, 0, rw * 0.98, rh * 0.98, 0, Math.PI * 2, false, 0);
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(glassShape, 16), lens);
    glass.position.z = -0.001;
    holder.add(glass);
    if (temples) {
      const ox = side * (EYE_X + rw * 0.96);
      const arm = [
        new THREE.Vector3(ox, EYE_Y + 0.008, z - 0.006),
        new THREE.Vector3(side * FACE_R * 1.1, EYE_Y + 0.012, z - 0.06),
        new THREE.Vector3(side * FACE_R * 1.08, EYE_Y + 0.008, -0.03),
      ];
      g.add(new THREE.Mesh(trace(context, FINE, arm, 0.0045), frame));
    }
  }
  // The bridge over the nose.
  const zb = faceZ(FACE_R, 0, EYE_Y) + 0.02;
  const bridge = [
    new THREE.Vector3(-(EYE_X - rw), EYE_Y + 0.006, zb - 0.004),
    new THREE.Vector3(0, EYE_Y + 0.016, zb),
    new THREE.Vector3(EYE_X - rw, EYE_Y + 0.006, zb - 0.004),
  ];
  g.add(new THREE.Mesh(trace(context, FINE, bridge, 0.005), frame));
  return g;
}

function backpack(context: Ctx, item: RewardItem) {
  const FINE = facets(context, "fine");
  const BODY = facets(context, "body");
  const g = new THREE.Group();
  const c = item.art.colors;
  const main = cloth(context, c.main);
  const body = new THREE.Mesh(box({ seg: BODY.seg, flat: false }, 0.24, 0.27, 0.12, 0.05), main);
  body.position.set(0, -0.03, -0.07);
  g.add(body);
  const lid = new THREE.Mesh(ball(BODY, 1, [0.122, 0.06, 0.068]), main);
  lid.position.set(0, 0.1, -0.072);
  g.add(lid);
  const pocket = new THREE.Mesh(box({ seg: FINE.seg, flat: false }, 0.18, 0.11, 0.05, 0.022), cloth(context, c.second ?? c.main));
  pocket.position.set(0, -0.08, -0.13);
  g.add(pocket);
  const badge = new THREE.Mesh(starGeo(FINE, 0.03, 0.008), cloth(context, c.accent ?? "#ffffff"));
  badge.position.set(0, -0.075, -0.158);
  badge.rotation.y = Math.PI;
  g.add(badge);
  if (!lowTier(context)) {
    const handle = [new THREE.Vector3(-0.035, 0.14, -0.06), new THREE.Vector3(0, 0.17, -0.06), new THREE.Vector3(0.035, 0.14, -0.06)];
    g.add(new THREE.Mesh(trace(context, FINE, handle, 0.008), cloth(context, shade(c.main, -0.15))));
  }
  return g;
}

function wings(context: Ctx, item: RewardItem) {
  const FINE = facets(context, "fine");
  const g = new THREE.Group();
  const c = item.art.colors;
  const glass = mat(context, { color: c.main, stuff: "gloss", emissive: c.second ?? c.main, glow: 0.5 + item.art.glow * 0.2, opacity: 0.72 });
  const pair: THREE.Group[] = [];
  const feather = (len: number, w: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(w, len * 0.25, w * 0.8, len * 0.85, 0, len);
    s.bezierCurveTo(-w * 0.5, len * 0.8, -w * 0.4, len * 0.25, 0, 0);
    return puffed(FINE, s, 0.006, 0.004);
  };
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    for (const [len, w, a] of [[0.3, 0.09, 0.85], [0.25, 0.075, 1.3], [0.19, 0.06, 1.75]] as const) {
      const m = new THREE.Mesh(feather(len, w), glass);
      m.rotation.z = -side * a;
      wing.add(m);
    }
    const halo = glowSprite(c.second ?? c.main, 0.55, 0.3);
    halo.position.set(side * 0.2, 0.1, 0);
    wing.add(halo);
    wing.position.set(side * 0.04, 0, -0.02);
    g.add(wing);
    pair.push(wing);
  }
  return { group: g, pair };
}

export function wearAccessory(context: Ctx, rig: Rig, item: ItemFor<"accessory">) {
  const d = rig.dims;
  const R = d.headR;
  const k = R / FACE_R;
  const art = item.art;
  const FINE = facets(context, "fine");
  const BODY = facets(context, "body");
  const t = d.t;
  switch (art.shape) {
    case "glasses-round":
    case "glasses-square": {
      const g = glasses(context, item, true);
      g.scale.setScalar(k);
      rig.skull.add(g);
      break;
    }
    case "visor": {
      const accent = art.colors.accent ?? "#43f0ff";
      const glassMat = mat(context, { color: accent, stuff: "gloss", emissive: accent, glow: 1.2, opacity: 0.75 });
      rig.tick.push(pulse(glassMat, 1.2, 0.85, 1.2));
      // SphereGeometry measures phi from -x: the front (+z) is phi = π/2.
      const r = FACE_R * 1.14;
      const thetaMid = Math.PI / 2 + 0.07;
      const frame = new THREE.SphereGeometry(r, 32, 6, Math.PI / 2 - 1.05, 2.1, thetaMid - 0.17, 0.34);
      frame.scale(1.06, 1, 1);
      const glassGeo = new THREE.SphereGeometry(r * 1.01, 28, 4, Math.PI / 2 - 0.9, 1.8, thetaMid - 0.12, 0.24);
      glassGeo.scale(1.06, 1, 1);
      const holder = new THREE.Group();
      holder.add(new THREE.Mesh(soft(frame), mat(context, { color: art.colors.main, stuff: "gloss", side: THREE.DoubleSide })));
      holder.add(new THREE.Mesh(glassGeo, glassMat));
      const halo = glowSprite(accent, 0.45, 0.35);
      halo.position.set(0, -0.012, r * 1.05);
      holder.add(halo);
      holder.scale.setScalar(k);
      rig.skull.add(holder);
      break;
    }
    case "backpack": {
      rig.back.add(backpack(context, item));
      const strap = cloth(context, shade(art.colors.main, -0.15));
      const pad = 0.022;
      for (const s of [-1, 1]) {
        const x = s * (d.shoulderX * 0.62);
        const yTop = d.shoulderY + 0.035;
        const yFront = 0.13 * t;
        const pts = [
          new THREE.Vector3(x, d.torso[5]![1] - 0.01, -front(d, d.torso[5]![1], pad)),
          new THREE.Vector3(x, yTop, -0.02),
          new THREE.Vector3(x, yTop - 0.01, 0.045),
          new THREE.Vector3(x * 1.05, 0.25 * t, front(d, 0.25 * t, pad)),
          new THREE.Vector3(x * 1.15, yFront, front(d, yFront, pad)),
        ];
        const m = new THREE.Mesh(trace(context, FINE, pts, 0.012), strap);
        m.scale.set(1.25, 1, 1);
        m.position.x = -x * 0.25;
        rig.torso.add(m);
      }
      break;
    }
    case "scarf": {
      const main = cloth(context, art.colors.main);
      const stripe = cloth(context, art.colors.second ?? "#ffffff");
      const neckY = d.neckY - 0.02;
      const wrap = new THREE.Mesh(rib(BODY, 0.074 + d.b * 0.02, 0.034, [1.15, 1.05, 1.02], lowTier(context) ? 0 : 30), main);
      wrap.position.set(0, neckY, 0.004);
      wrap.rotation.x = -0.12;
      rig.torso.add(wrap);
      if (art.trim === "stripes") {
        for (const dy of [-0.016, 0.016]) {
          const s = new THREE.Mesh(rib(FINE, 0.074 + d.b * 0.02 + 0.02, 0.008, [1.17, 1, 1.04]), stripe);
          s.position.set(0, neckY + dy, 0.004);
          s.rotation.x = -0.12;
          rig.torso.add(s);
        }
      }
      // Two tails that swing as the child moves.
      const tails = new THREE.Group();
      tails.name = "dangle:scarf";
      tails.position.set(0.035, neckY - 0.02, front(d, neckY - 0.04, 0.02) + 0.01);
      rig.torso.add(tails);
      rig.keep.add(tails);
      rig.dangles.push({ node: tails, kind: "swing", stiffness: 70, damping: 7, gain: 0.6, hang: 0.5, limit: 0.45 });
      for (const [i, x] of [-0.012, 0.022].entries()) {
        const len = 0.17 - i * 0.035;
        const tail = new THREE.Mesh(bendTo(puffed(FINE, roundedRect(0.056, len, 0.016), 0.012, 0.006), 0.2), main);
        tail.position.set(x, -len / 2, i * 0.01);
        tail.rotation.z = (i ? -1 : 1) * 0.1;
        tails.add(tail);
        if (art.trim === "stripes")
          for (let s = 0; s < 2; s++) {
            const st = new THREE.Mesh(bendTo(puffed(FINE, roundedRect(0.058, 0.016, 0.006), 0.013, 0.006), 0.2), stripe);
            st.position.set(x - Math.sin(tail.rotation.z) * (len * 0.25 + s * 0.035), -len * 0.75 + s * 0.035, i * 0.01 + 0.001);
            st.rotation.z = tail.rotation.z;
            tails.add(st);
          }
      }
      break;
    }
    case "wings": {
      const { group, pair } = wings(context, item);
      group.position.z = -0.03;
      rig.back.add(group);
      rig.keep.add(group);
      rig.tick.push((time) => {
        const flap = Math.sin(time * 2.2) * 0.14;
        pair[0]!.rotation.y = 0.35 + flap;
        pair[1]!.rotation.y = -0.35 - flap;
      });
      const sp = sparkles({
        count: 14 * context.settings.particles,
        radius: 0.3,
        height: 0.6,
        colors: [art.colors.main, art.colors.second ?? "#ffffff", "#ffffff"],
        size: 0.045,
        speed: 0.22,
        shape: "diamond",
        seed: 17,
        time: context.time,
        pixelRatio: context.pixelRatio,
      });
      sp.position.set(0, -0.3, -0.1);
      rig.back.add(sp);
      break;
    }
  }
}

/** An accessory on its own: frames, a pack, wings; null shows it worn. */
export function accessoryAlone(context: Ctx, item: RewardItem, headR: number): THREE.Group | null {
  switch (item.art.shape) {
    case "glasses-round":
    case "glasses-square": {
      const g = glasses(context, item, false);
      g.scale.setScalar(headR / FACE_R);
      g.rotation.y = -0.25;
      return g;
    }
    case "backpack": {
      const g = backpack(context, item);
      g.rotation.y = Math.PI * 0.85;
      return g;
    }
    case "wings":
      return wings(context, item).group;
    default:
      return null;
  }
}
