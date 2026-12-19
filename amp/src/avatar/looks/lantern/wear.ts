/**
 * Lantern Night's clothes and things worn: tops, bottoms, shoes, headwear
 * and accessories, each hung on the rig's anchors (body.ts) so one item
 * fits every build. Glow is literal and tiered by the item's `glow`: an
 * emissive trim (1), glowing parts that pulse with halos (2), light that
 * flows across the surface and particles (3).
 */
import * as THREE from "three";
import type { ItemFor } from "../../../rewards/catalog";
import type { LookContext } from "../../look";
import {
  box,
  capsule,
  cyl,
  finish,
  lathe,
  lumpy,
  merge,
  seeded,
  shell,
  sphere,
  star,
  taper,
  torus,
  tube,
} from "../../kit/shapes";
import { glowSprite, sparkles } from "../../kit/fx";
import { BODY, FINE, HEAD, inflate, onFace, type Rig } from "./body";
import { flowMat, mat, prismMat, pulse, shade, type MatSpec } from "./materials";

type Ctx = LookContext;

/** The trim's material: plain, glowing, or glowing and pulsing. */
function trimMat(context: Ctx, rig: Rig, color: THREE.ColorRepresentation, glow: number) {
  if (glow <= 0) return mat(context, { color, rough: 0.5 });
  const m = mat(context, { color, emissive: color, glow: 0.9 + glow * 0.5 });
  if (glow >= 2) rig.tick.push(pulse(m, 0.8 + glow * 0.3, 0.9, 2.2));
  return m;
}

function clothSpec(color: THREE.ColorRepresentation): MatSpec {
  return { color, rough: 0.86 };
}

/** The cloth's material: flowing light for a radiant item. */
function clothMat(context: Ctx, art: { colors: { main: string; second?: string; accent?: string }; glow: number }) {
  if (art.glow >= 3)
    return flowMat(context, art.colors.main, art.colors.main, art.colors.second ?? art.colors.main, art.colors.accent ?? "#ffffff", 0.42, 10);
  return mat(context, clothSpec(art.colors.main));
}

/** Small things scattered over a lathed surface (stars on a hoodie). */
function scatterOn(
  profile: readonly [number, number][],
  zScale: number,
  count: number,
  make: () => THREE.BufferGeometry,
  options: { from: number; to: number; seed: number; front?: boolean },
) {
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const points = curve.getPoints(40);
  const radiusAt = (y: number) => {
    let best = points[0]!;
    for (const p of points) if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
    return best.x;
  };
  const random = seeded(options.seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const y = options.from + random() * (options.to - options.from);
    const a = options.front ? (random() - 0.5) * 2.2 : random() * Math.PI * 2;
    const r = radiusAt(y) + 0.004;
    const g = make();
    g.rotateZ(random() * Math.PI);
    g.rotateY(a);
    g.translate(Math.sin(a) * r, y, Math.cos(a) * r * zScale);
    parts.push(g);
  }
  return merge(parts);
}

/* ---------- tops ---------- */

function sleeve(
  context: Ctx,
  rig: Rig,
  side: -1 | 1,
  m: THREE.Material,
  trim: THREE.Material | null,
  long: boolean,
  puff = 0,
) {
  const d = rig.dims;
  const arm = side < 0 ? rig.armL : rig.armR;
  const pad = 0.016 + puff;
  const cap = new THREE.Mesh(sphere(BODY, d.armTop + pad * 0.8, [1, 0.92, 0.94]), m);
  arm.root.add(cap);
  const upperLength = long ? d.upperArm : d.upperArm * 0.48;
  const upper = new THREE.Mesh(
    taper(BODY, d.armTop + pad, (long ? d.elbow : (d.armTop + d.elbow) / 2) + pad, upperLength),
    m,
  );
  upper.rotation.x = Math.PI;
  arm.root.add(upper);
  if (!long) {
    if (trim) {
      const hem = new THREE.Mesh(torus(FINE, (d.armTop + d.elbow) / 2 + pad * 0.9, 0.009), trim);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = -upperLength;
      arm.root.add(hem);
    }
    return;
  }
  const fore = new THREE.Mesh(taper(BODY, d.elbow + pad, d.wrist + pad * 0.9, d.forearm * 0.92), m);
  fore.rotation.x = Math.PI;
  arm.mid.add(fore);
  const cuff = new THREE.Mesh(
    torus(FINE, d.wrist + pad * 0.8, trim ? 0.011 : 0.014),
    trim ?? m,
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = -d.forearm * 0.9;
  arm.mid.add(cuff);
}

export function wearTop(context: Ctx, rig: Rig, top: ItemFor<"top">) {
  const d = rig.dims;
  const art = top.art;
  const shape = art.shape;
  const cloth = clothMat(context, art);
  const second = art.colors.second ?? shade(art.colors.main, 0.15).getStyle();
  const accent = art.colors.accent ?? second;
  const trim =
    art.trim === "piping" || art.trim === "stripes" || art.glow > 0
      ? trimMat(context, rig, accent, art.glow)
      : null;
  const puffy = shape === "puffer";
  const long = shape !== "tee";
  const grow = puffy ? 0.034 : shape === "tee" ? 0.014 : 0.02;
  const neckTop = d.torso[7]![1];
  const profile = inflate(d.torso, grow, -0.035, neckTop + 0.001);
  profile[0] = [profile[0]![0] * 0.98, -0.04];
  const body = new THREE.Mesh(lathe(BODY, profile, d.torsoZ, 1, 9), mat(context, { ...clothSpec(art.colors.main), side: THREE.DoubleSide }));
  if (art.glow >= 3) body.material = cloth;
  rig.torso.add(body);

  // Hem and collar.
  const hemR = profile[0]![0];
  const hem = new THREE.Mesh(torus(BODY, hemR, 0.016), trim ?? mat(context, clothSpec(shade(art.colors.main, -0.06))));
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1, d.torsoZ, 1);
  hem.position.y = -0.035;
  rig.torso.add(hem);
  const collarColor = shape === "jacket" || shape === "varsity" ? second : shade(art.colors.main, -0.08);
  const collar = new THREE.Mesh(
    torus(FINE, 0.07 + d.b * 0.02, shape === "jacket" ? 0.03 : 0.018, Math.PI * 2, 1.2),
    mat(context, clothSpec(collarColor)),
  );
  collar.rotation.x = Math.PI / 2 - 0.2;
  collar.scale.set(1.18, 0.95, 1);
  collar.position.set(0, neckTop - 0.012, -0.004);
  rig.torso.add(collar);

  // Sleeves: short for a tee, long otherwise; a varsity's are the second colour.
  const sleeveMat = shape === "varsity" ? mat(context, clothSpec(second)) : art.glow >= 3 ? cloth : mat(context, clothSpec(art.colors.main));
  for (const side of [-1, 1] as const)
    sleeve(context, rig, side, sleeveMat, trim, long, puffy ? 0.02 : 0);

  // Stripes round the body.
  if (art.trim === "stripes" && shape === "tee") {
    const stripe = mat(context, clothSpec(second));
    for (const y of [0.06, 0.14, 0.22, 0.3].map((v) => v * Math.sqrt(d.h))) {
      const r = radiusAt(profile, y) + 0.002;
      const band = new THREE.Mesh(torus(BODY, r, 0.018, Math.PI * 2, 1.1), stripe);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1, d.torsoZ, 1);
      band.position.y = y;
      rig.torso.add(band);
    }
  }
  if (shape === "varsity") {
    const patch = new THREE.Mesh(star(FINE, 5, 0.04, 0.018, 0.012), mat(context, clothSpec(accent)));
    const y = 0.25 * Math.sqrt(d.h);
    patch.position.set(-0.07, y, radiusAt(profile, y) * d.torsoZ + 0.006);
    rig.torso.add(patch);
  }

  // Front piping that follows the chest: a zip line in light.
  if (shape === "jacket" || art.trim === "piping") {
    const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const p = curve.getPoint(i / 18);
      if (p.y > neckTop - 0.03) break;
      pts.push(new THREE.Vector3(0, p.y, p.x * d.torsoZ + 0.004));
    }
    rig.torso.add(new THREE.Mesh(tube(FINE, pts, 0.011), trim ?? mat(context, clothSpec(accent))));
    if (art.glow >= 1) {
      const halo = glowSprite(accent, 0.22, 0.35);
      halo.position.set(0, 0.2, radiusAt(profile, 0.2) * d.torsoZ + 0.04);
      rig.torso.add(halo);
    }
  }

  // Puffer bands.
  if (puffy)
    for (const y of [0.08, 0.18, 0.28].map((v) => v * Math.sqrt(d.h))) {
      const band = new THREE.Mesh(torus(BODY, radiusAt(profile, y) - 0.004, 0.026, Math.PI * 2, 1.2), body.material as THREE.Material);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1, d.torsoZ, 1);
      band.position.y = y;
      rig.torso.add(band);
    }

  // A hoodie's hood, pocket and strings.
  if (shape === "hoodie") {
    const hood = new THREE.Mesh(
      sphere(BODY, 1, [0.15 + d.b * 0.03, 0.085, 0.09]),
      mat(context, clothSpec(art.colors.main)),
    );
    hood.position.set(0, neckTop - 0.01, -0.1);
    hood.rotation.x = 0.35;
    rig.torso.add(hood);
    const y = 0.07 * Math.sqrt(d.h);
    const pocket = new THREE.Mesh(
      box(FINE, 0.16 + d.b * 0.05, 0.06, 0.012),
      mat(context, clothSpec(shade(art.colors.main, 0.06))),
    );
    pocket.position.set(0, y, radiusAt(profile, y) * d.torsoZ - 0.002);
    rig.torso.add(pocket);
    const string = mat(context, clothSpec(second));
    for (const side of [-1, 1]) {
      const s = new THREE.Mesh(capsule(FINE, 0.007, 0.07, 0.5), string);
      const sy = neckTop - 0.07;
      s.position.set(side * 0.035, sy, radiusAt(profile, sy) * d.torsoZ + 0.008);
      rig.torso.add(s);
    }
  }

  // Stars across the cloth, twinkling for a glowing item.
  if (art.trim === "stars") {
    const starMat = trimMat(context, rig, accent, art.glow);
    const g = scatterOn(profile, d.torsoZ, 22, () => star(FINE, 4, 0.016, 0.006, 0.004), {
      from: 0.02,
      to: neckTop - 0.06,
      seed: 3,
    });
    rig.torso.add(new THREE.Mesh(g, starMat));
  }
}

function radiusAt(profile: readonly [number, number][], y: number) {
  const curve = new THREE.SplineCurve(profile.map(([r, py]) => new THREE.Vector2(r, py)));
  let best = curve.getPoint(0);
  for (let i = 0; i <= 40; i++) {
    const p = curve.getPoint(i / 40);
    if (Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
  }
  return best.x;
}

/* ---------- bottoms ---------- */

export function wearBottom(context: Ctx, rig: Rig, bottom: ItemFor<"bottom">) {
  const d = rig.dims;
  const art = bottom.art;
  const shape = art.shape;
  const cloth = clothMat(context, art);
  const accent = art.colors.accent ?? shade(art.colors.main, 0.2).getStyle();
  const trim = art.trim === "piping" || art.glow > 0 ? trimMat(context, rig, accent, art.glow) : null;
  const w = d.waist + 0.012;
  // The seat: from the waist down between the legs.
  const seat = new THREE.Mesh(
    lathe(BODY, [[0, -0.11], [w * 0.62, -0.1], [w * 0.95, -0.04], [w, 0.02], [w * 0.99, 0.055], [0, 0.056]], d.torsoZ * 1.04, 1, 7),
    cloth,
  );
  rig.pelvis.add(seat);
  const band = new THREE.Mesh(torus(BODY, w * 0.99, 0.014), mat(context, clothSpec(shade(art.colors.main, -0.08))));
  band.rotation.x = Math.PI / 2;
  band.scale.set(1, d.torsoZ * 1.04, 1);
  band.position.y = 0.045;
  rig.pelvis.add(band);

  if (shape === "skirt") {
    const flare = 0.24 + 0.05 * d.b;
    const skirt = new THREE.Mesh(
      lathe(BODY, [[w, 0.05], [w + 0.02, -0.02], [flare * 0.85, -0.13], [flare, -0.21], [flare * 1.01, -0.215]], 0.86, 1.2, 7),
      mat(context, { ...clothSpec(art.colors.main), side: THREE.DoubleSide }),
    );
    rig.pelvis.add(skirt);
    const hem = new THREE.Mesh(torus(BODY, flare * 1.005, 0.012, Math.PI * 2, 1.2), trim ?? mat(context, clothSpec(shade(art.colors.main, -0.1))));
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1, 0.86, 1);
    hem.position.y = -0.215;
    rig.pelvis.add(hem);
    if (art.trim === "stars") {
      const profile: [number, number][] = [[w + 0.02, -0.02], [flare * 0.85, -0.13], [flare, -0.21]];
      const g = scatterOn(profile, 0.86, 16, () => star(FINE, 5, 0.018, 0.008, 0.004), { from: -0.19, to: -0.04, seed: 9 });
      rig.pelvis.add(new THREE.Mesh(g, trimMat(context, rig, accent, Math.max(1, art.glow))));
    }
    return;
  }
  const full = shape !== "shorts";
  const tight = shape === "leggings";
  const pad = tight ? 0.006 : shape === "joggers" ? 0.016 : 0.013;
  for (const leg of [rig.legL, rig.legR]) {
    const thighLength = full ? d.kneeDrop : d.kneeDrop * 0.62;
    const thigh = new THREE.Mesh(
      taper(BODY, d.thigh + pad + 0.004, (full ? d.knee : (d.thigh + d.knee) / 2) + pad, thighLength),
      cloth,
    );
    thigh.rotation.x = Math.PI;
    thigh.position.y = 0.02;
    leg.root.add(thigh);
    if (!full) {
      const hem = new THREE.Mesh(torus(FINE, (d.thigh + d.knee) / 2 + pad, 0.011), mat(context, clothSpec(shade(art.colors.main, -0.1))));
      hem.rotation.x = Math.PI / 2;
      hem.position.y = -thighLength + 0.02;
      leg.root.add(hem);
      continue;
    }
    const kneeCap = new THREE.Mesh(sphere(BODY, d.knee + pad, [1, 1, 1]), cloth);
    leg.mid.add(kneeCap);
    const shin = new THREE.Mesh(taper(BODY, d.knee + pad, d.ankle + pad * (shape === "joggers" ? 0.6 : 1.1), d.ankleDrop * 0.93), cloth);
    shin.rotation.x = Math.PI;
    leg.mid.add(shin);
    const cuff = new THREE.Mesh(
      torus(FINE, d.ankle + pad * 0.9, shape === "joggers" ? 0.012 : 0.009),
      shape === "joggers" ? mat(context, clothSpec(shade(art.colors.main, -0.08))) : cloth,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -d.ankleDrop * 0.9;
    leg.mid.add(cuff);
    // A side seam of light.
    if (art.trim === "piping") {
      const side = Math.sign(leg.root.position.x);
      for (const [group, top, bottom, length] of [
        [leg.root, d.thigh + pad, d.knee + pad, d.kneeDrop],
        [leg.mid, d.knee + pad, d.ankle + pad * 0.6, d.ankleDrop * 0.88],
      ] as const) {
        const seam = new THREE.Mesh(capsule(FINE, 0.007, length * 0.86, 0.5), trim ?? cloth);
        seam.position.set(side * ((top + bottom) / 2 - 0.001), -length / 2, 0);
        seam.rotation.z = side * Math.atan2(top - bottom, length);
        group.add(seam);
      }
    }
  }
  if (art.trim === "stars" && tight) {
    const starMat = trimMat(context, rig, accent, art.glow);
    for (const leg of [rig.legL, rig.legR]) {
      const profile: [number, number][] = [[d.thigh + pad, 0], [d.knee + pad, -d.kneeDrop]];
      const g = scatterOn(profile, 1, 8, () => star(FINE, 4, 0.014, 0.005, 0.004), { from: -d.kneeDrop * 0.9, to: -0.03, seed: leg === rig.legL ? 2 : 6 });
      leg.root.add(new THREE.Mesh(g, starMat));
    }
  }
}

/* ---------- shoes ---------- */

function shoe(context: Ctx, rig: Rig | null, item: ItemFor<"shoes">, scale: number) {
  const art = item.art;
  const shape = art.shape;
  const g = new THREE.Group();
  const upperC = art.colors.main;
  const soleC = art.colors.second ?? "#efeae0";
  const accent = art.colors.accent ?? upperC;
  const glowMat = art.glow > 0 && rig ? trimMat(context, rig, accent, art.glow) : art.glow > 0 ? mat(context, { color: accent, emissive: accent, glow: 1.4 }) : null;
  const boot = shape === "boots";
  const high = shape === "high-tops" || boot;
  const upper = new THREE.Mesh(sphere(BODY, 1, [0.08, boot ? 0.08 : 0.072, 0.13]), mat(context, { color: upperC, rough: boot ? 0.55 : 0.62 }));
  upper.position.set(0, 0.075, 0.028);
  const toe = new THREE.Mesh(sphere(BODY, 1, [0.077, 0.052, 0.07]), mat(context, { color: shape === "high-tops" ? accent : boot ? shade(upperC, -0.05) : soleC, rough: 0.45, shiny: true }));
  toe.position.set(0, 0.052, 0.115);
  const sole = new THREE.Mesh(box(BODY, 0.168, 0.042, 0.29), mat(context, { color: boot ? soleC : soleC, rough: 0.7 }));
  sole.position.set(0, 0.021, 0.033);
  g.add(upper, toe, sole);
  // The stripe round the sole: plain, or a ring of light.
  const strip = new THREE.Mesh(box(FINE, 0.174, 0.012, 0.296), glowMat ?? mat(context, { color: shape === "runners" ? accent : shade(soleC, -0.12), rough: 0.6 }));
  strip.position.set(0, 0.03, 0.033);
  g.add(strip);
  if (high) {
    const collar = new THREE.Mesh(cyl(BODY, 0.084, 0.092, boot ? 0.15 : 0.11), mat(context, { color: upperC, rough: 0.6 }));
    collar.position.set(0, boot ? 0.16 : 0.14, -0.005);
    g.add(collar);
    const rim = new THREE.Mesh(torus(FINE, 0.085, 0.013), glowMat ?? mat(context, { color: boot ? soleC : soleC, rough: 0.6 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = boot ? 0.235 : 0.196;
    g.add(rim);
  }
  if (shape === "sneakers" || shape === "runners" || shape === "high-tops") {
    // Laces across the top.
    const lace = mat(context, { color: shape === "sneakers" ? soleC : "#ffffff", rough: 0.6 });
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(capsule(FINE, 0.006, 0.05, 0.5), lace);
      l.rotation.z = Math.PI / 2;
      l.position.set(0, 0.128 - i * 0.012, 0.04 + i * 0.03);
      l.rotation.x = -0.5;
      g.add(l);
    }
  }
  if (shape === "high-tops" || art.trim === "sparkle") {
    for (const side of [-1, 1]) {
      const em = new THREE.Mesh(star(FINE, 4, 0.032, 0.012, 0.008), glowMat ?? mat(context, { color: accent, rough: 0.4 }));
      em.position.set(side * 0.079, 0.085, 0.01);
      em.rotation.y = (side * Math.PI) / 2;
      g.add(em);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

export function wearShoes(context: Ctx, rig: Rig, shoes: ItemFor<"shoes">) {
  const d = rig.dims;
  const ground = -(d.hipY - d.kneeDrop - d.ankleDrop);
  const scale = 1.02 + d.b * 0.18;
  for (const [leg, side] of [[rig.legL, -1], [rig.legR, 1]] as const) {
    const s = shoe(context, rig, shoes, scale);
    s.position.y = ground;
    s.rotation.y = side * 0.1;
    leg.end.add(s);
    if (shoes.art.glow >= 2) {
      const trail = sparkles({
        count: 10 * context.settings.particles,
        radius: 0.09,
        height: 0.22,
        colors: [shoes.art.colors.accent ?? "#ffffff", "#ffffff"],
        size: 0.045,
        speed: 0.5,
        shape: "diamond",
        seed: side > 0 ? 3 : 8,
        time: context.time,
        pixelRatio: context.pixelRatio,
      });
      trail.position.set(0, ground, -0.06);
      leg.end.add(trail);
    }
  }
}

/** A pair of shoes on their own, for a tile or a stand. */
export function shoePair(context: Ctx, item: ItemFor<"shoes">) {
  const g = new THREE.Group();
  const a = shoe(context, null, item, 1.25);
  a.position.set(-0.11, 0, 0);
  a.rotation.y = 0.35;
  const b = shoe(context, null, item, 1.25);
  b.position.set(0.12, 0, -0.05);
  b.rotation.y = 0.15;
  g.add(a, b);
  return g;
}

/* ---------- headwear ---------- */

/**
 * A hat in the skull's space, made for a bare head whose crown is at `R`:
 * its band sits above the brows in front and lower behind, like the hair's
 * scalp. `wearHeadwear` lifts and widens it to the hair it sits on.
 */
export function buildHeadwear(context: Ctx, item: ItemFor<"headwear">, R: number, tick: Rig["tick"]) {
  const art = item.art;
  const g = new THREE.Group();
  const main = art.colors.main;
  const second = art.colors.second ?? shade(main, -0.1).getStyle();
  const accent = art.colors.accent ?? second;
  const glow = art.glow;
  const A = glow > 0
    ? mat(context, { color: accent, emissive: accent, glow: 1 + glow * 0.5 })
    : mat(context, { color: accent, rough: 0.5 });
  if (glow >= 2 && "emissiveIntensity" in A) tick.push(pulse(A, 1.2, 1, 2.4));
  /** A band round the head, tilted back: front edge at about 0.62 R. */
  const TILT = -0.32;
  const bandAt = (r: number, y: number, tube: number, m: THREE.Material) => {
    const ring = new THREE.Mesh(torus(HEAD, r, tube, Math.PI * 2, 1.2), m);
    ring.rotation.x = Math.PI / 2 + TILT;
    ring.position.y = y;
    return ring;
  };
  switch (art.shape) {
    case "beanie": {
      const shellGeo = shell(HEAD, R * 1.13, 0, Math.PI * 2, 0, Math.PI * 0.4);
      shellGeo.scale(1, 1.12, 1);
      shellGeo.rotateX(TILT);
      const dome = new THREE.Mesh(finish(HEAD, lumpy(shellGeo, 0.004, 60)), mat(context, { color: main, rough: 0.9, side: THREE.DoubleSide }));
      const rib = bandAt(R * 0.95, R * 0.42, 0.032, mat(context, { color: second, rough: 0.9 }));
      rib.scale.set(1, 1, 1);
      const pom = new THREE.Mesh(finish(HEAD, lumpy(new THREE.IcosahedronGeometry(0.058, 1), 0.01, 60, 2)), mat(context, { color: second, rough: 0.95 }));
      pom.position.set(0, R * 1.24, -R * 0.3);
      g.add(dome, rib, pom);
      break;
    }
    case "cap": {
      const crownGeo = shell(HEAD, R * 1.1, 0, Math.PI * 2, 0, Math.PI * 0.4);
      crownGeo.rotateX(TILT);
      const crown = new THREE.Mesh(crownGeo, mat(context, { color: main, rough: 0.6, side: THREE.DoubleSide }));
      const brim = new THREE.Mesh(cyl(HEAD, R * 0.72, R * 0.76, 0.018, 0.9), mat(context, { color: second, rough: 0.6 }));
      brim.scale.set(1, 1, 1.1);
      brim.position.set(0, R * 0.6, R * 0.7);
      brim.rotation.x = 0.22;
      const button = new THREE.Mesh(sphere(FINE, 0.02), mat(context, { color: second }));
      button.position.set(0, R * 1.04, -R * 0.33);
      const pin = new THREE.Mesh(star(FINE, 5, 0.048, 0.021, 0.014), A);
      pin.position.set(0, R * 0.92, R * 0.55);
      pin.rotation.x = -0.75;
      g.add(crown, brim, button, pin);
      if (glow) {
        const halo = glowSprite(accent, 0.24, 0.5);
        halo.position.copy(pin.position);
        g.add(halo);
      }
      break;
    }
    case "headphones": {
      // Over the top and onto the ears.
      const band = new THREE.Mesh(torus(FINE, R * 1.14, 0.022, Math.PI, 1.6), mat(context, { color: main, rough: 0.4, shiny: true }));
      g.add(band);
      for (const side of [-1, 1]) {
        const cup = new THREE.Mesh(cyl(BODY, 0.075, 0.085, 0.07), mat(context, { color: second, rough: 0.45 }));
        cup.rotation.z = Math.PI / 2;
        cup.position.set(side * R * 1.08, -0.01, 0);
        const ring = new THREE.Mesh(torus(FINE, 0.068, 0.013), mat(context, { color: accent, emissive: accent, glow: 2 }));
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * (R * 1.08 + 0.038), -0.01, 0);
        const halo = glowSprite(accent, 0.26, 0.55);
        halo.position.set(side * (R * 1.08 + 0.06), -0.01, 0);
        g.add(cup, ring, halo);
      }
      break;
    }
    case "flower-crown": {
      const y = R * 0.62;
      const r = R * 0.86;
      const vine = bandAt(r, y, 0.014, mat(context, { color: main, rough: 0.7 }));
      g.add(vine);
      const petal = mat(context, { color: second, rough: 0.6 });
      const heart = mat(context, { color: accent, rough: 0.5 });
      const leaf = mat(context, { color: shade(main, 0.08), rough: 0.7 });
      const ring = new THREE.Group();
      ring.rotation.x = TILT;
      ring.position.y = y;
      g.add(ring);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        const flower = new THREE.Group();
        for (let k = 0; k < 5; k++) {
          const p = new THREE.Mesh(sphere(FINE, 0.021, [1, 0.5, 1]), i % 3 === 1 ? heart : petal);
          const pa = (k / 5) * Math.PI * 2;
          p.position.set(Math.cos(pa) * 0.023, 0, Math.sin(pa) * 0.023);
          flower.add(p);
        }
        const c = new THREE.Mesh(sphere(FINE, 0.014), i % 3 === 1 ? petal : heart);
        c.position.y = 0.008;
        flower.add(c);
        flower.position.set(x, 0.012, z);
        flower.lookAt(x * 3, 0.5, z * 3);
        flower.rotateX(Math.PI / 2);
        ring.add(flower);
        const la = a + 0.33;
        const l = new THREE.Mesh(sphere(FINE, 0.024, [0.5, 0.2, 1]), leaf);
        l.position.set(Math.sin(la) * r * 1.02, 0, Math.cos(la) * r * 1.02);
        l.rotation.y = la;
        ring.add(l);
      }
      break;
    }
    case "wizard": {
      const y = R * 0.55;
      const brim = new THREE.Mesh(cyl(HEAD, R * 1.5, R * 1.55, 0.02, 1), mat(context, { color: second, rough: 0.7 }));
      const cone = new THREE.Mesh(lathe(HEAD, [[R * 1.0, 0], [R * 0.82, R * 0.55], [R * 0.45, R * 1.2], [R * 0.12, R * 1.75], [0, R * 1.9]], 1, 1, 8), mat(context, { color: main, rough: 0.7 }));
      cone.rotation.z = -0.14;
      const bandM = new THREE.Mesh(torus(HEAD, R * 0.99, 0.022), A);
      bandM.rotation.x = Math.PI / 2;
      bandM.position.y = 0.03;
      const hat = new THREE.Group();
      hat.add(brim, cone, bandM);
      for (const [x, yy, s] of [[0.08, 0.1, 1], [-0.07, 0.2, 0.8], [0.025, 0.3, 0.65]] as const) {
        const st = new THREE.Mesh(star(FINE, 5, 0.032 * s, 0.014 * s, 0.008), A);
        const rr = R * (0.95 - (yy / (R * 1.9)) * 0.9);
        st.position.set(x, yy, Math.sqrt(Math.max(0.0001, rr * rr - x * x)) + 0.006);
        st.rotation.z = -0.14;
        hat.add(st);
      }
      const tipGlow = glowSprite(accent, 0.3, 0.7);
      tipGlow.position.set(-0.05, R * 1.85, 0);
      hat.add(tipGlow);
      hat.position.y = y;
      hat.rotation.x = TILT * 0.6;
      g.add(hat);
      break;
    }
    case "tiara": {
      const y = R * 0.58;
      const r = R * 0.9;
      const holder = new THREE.Group();
      holder.position.y = y;
      holder.rotation.x = TILT;
      g.add(holder);
      const band = new THREE.Mesh(torus(FINE, r, 0.016, Math.PI * 2, 1.5), mat(context, { color: main, metal: 0.8, rough: 0.28 }));
      band.rotation.x = Math.PI / 2;
      holder.add(band);
      const prism = prismMat(context);
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) * 0.32;
        const big = i === 3;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(big ? 0.066 : i % 2 ? 0.038 : 0.048, 0), prism);
        gem.scale.set(0.7, 1.5, 0.7);
        gem.position.set(Math.sin(a) * r, (big ? 0.085 : 0.05) - Math.abs(i - 3) * 0.006, Math.cos(a) * r);
        holder.add(gem);
      }
      const halo = glowSprite(accent, 0.6, 0.5);
      halo.position.set(0, 0.08, r);
      holder.add(halo);
      const sp = sparkles({
        count: 16 * context.settings.particles,
        radius: R * 1.1,
        height: 0.3,
        colors: [accent, "#ffe7a0", "#ffffff"],
        size: 0.06,
        speed: 0.25,
        shape: "star",
        seed: 12,
        time: context.time,
        pixelRatio: context.pixelRatio,
      });
      holder.add(sp);
      break;
    }
  }
  return g;
}

export function wearHeadwear(context: Ctx, rig: Rig, item: ItemFor<"headwear">) {
  const R = rig.dims.headR;
  const g = buildHeadwear(context, item, R, rig.tick);
  const { y, scale } = rig.crown;
  if (item.art.shape === "headphones") {
    // Cups stay on the ears; the band rises over the hair.
    g.scale.set(Math.max(1, scale * 0.97), Math.max(1, y / (R * 0.98)), Math.max(1, scale * 0.97));
  } else {
    g.scale.setScalar(scale);
    g.position.y = y - R * scale;
  }
  rig.skull.add(g);
  rig.keep.add(g);
  // A hat settles after a hop.
  g.name = "dangle:hat";
  rig.dangles.push({ node: g, kind: "swing", stiffness: 240, damping: 13, gain: 0.16, limit: 0.07 });
}

/* ---------- accessories ---------- */

function glasses(context: Ctx, item: ItemFor<"accessory">, R: number) {
  const g = new THREE.Group();
  const frame = mat(context, { color: item.art.colors.main, rough: 0.35, shiny: true });
  const lens = mat(context, { color: "#dff6ff", opacity: 0.18, rough: 0.1, smooth: true });
  const round = item.art.shape === "glasses-round";
  const ex = 0.074;
  const ey = -0.004;
  for (const side of [-1, 1]) {
    const x = side * ex;
    const z = onFace(R, x, ey, -0.026);
    const rim = round
      ? new THREE.Mesh(torus(FINE, 0.046, 0.0065, Math.PI * 2, 1.6), frame)
      : new THREE.Mesh(roundedSquare(0.092, 0.078, 0.0065), frame);
    rim.position.set(x, ey, z);
    rim.rotation.y = Math.atan2(x, 0.24);
    g.add(rim);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(round ? 0.044 : 0.042, 12), lens);
    glass.position.copy(rim.position);
    glass.rotation.copy(rim.rotation);
    if (!round) glass.scale.set(1.05, 0.88, 1);
    g.add(glass);
    const arm = new THREE.Mesh(capsule(FINE, 0.005, R * 0.88, 0.5), frame);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(side * R * 0.93, ey + 0.012, z - R * 0.5);
    arm.userData.temple = true;
    g.add(arm);
  }
  const bridge = new THREE.Mesh(torus(FINE, 0.02, 0.005, Math.PI, 1), frame);
  bridge.position.set(0, ey + 0.012, onFace(R, 0, ey, -0.034));
  g.add(bridge);
  return g;
}

function roundedSquare(w: number, h: number, t: number) {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, y, len, rot] of [
    [0, h / 2, w - 0.02, Math.PI / 2],
    [0, -h / 2, w - 0.02, Math.PI / 2],
    [w / 2, 0, h - 0.02, 0],
    [-w / 2, 0, h - 0.02, 0],
  ] as const) {
    const c = new THREE.CapsuleGeometry(t, len, 2, 6);
    c.rotateZ(rot);
    c.translate(x, y, 0);
    parts.push(c);
  }
  return finish(FINE, merge(parts));
}

export function backpack(context: Ctx, item: ItemFor<"accessory">) {
  const g = new THREE.Group();
  const c = item.art.colors;
  const main = mat(context, { color: c.main, rough: 0.8 });
  const body = new THREE.Mesh(box(BODY, 0.27, 0.31, 0.13), main);
  body.position.set(0, 0, -0.07);
  const lid = new THREE.Mesh(sphere(BODY, 1, [0.14, 0.06, 0.075]), main);
  lid.position.set(0, 0.155, -0.075);
  const pocket = new THREE.Mesh(box(BODY, 0.2, 0.13, 0.055), mat(context, { color: c.second ?? c.main, rough: 0.8 }));
  pocket.position.set(0, -0.06, -0.145);
  const badge = new THREE.Mesh(star(FINE, 5, 0.045, 0.02, 0.012), mat(context, { color: c.accent ?? "#ffffff", rough: 0.5 }));
  badge.position.set(0, -0.055, -0.178);
  badge.rotation.y = Math.PI;
  g.add(body, lid, pocket, badge);
  return g;
}

function wings(context: Ctx, item: ItemFor<"accessory">) {
  const g = new THREE.Group();
  const c = item.art.colors;
  const prism = prismMat(context, 0.78);
  const pair: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    const shard = (len: number, angle: number, width: number) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), prism);
      m.scale.set(width, len, 0.015);
      m.position.set(side * Math.sin(angle) * len * 0.9, Math.cos(angle) * len * 0.9, 0);
      m.rotation.z = -side * angle;
      wing.add(m);
    };
    shard(0.3, 0.9, 0.07);
    shard(0.24, 1.35, 0.06);
    shard(0.18, 1.75, 0.05);
    const halo = glowSprite(c.second ?? c.main, 0.6, 0.35);
    halo.position.set(side * 0.22, 0.12, 0);
    wing.add(halo);
    wing.position.set(side * 0.04, 0, -0.02);
    g.add(wing);
    pair.push(wing);
  }
  return { group: g, pair };
}

export function wearAccessory(context: Ctx, rig: Rig, item: ItemFor<"accessory">) {
  const R = rig.dims.headR;
  const art = item.art;
  switch (art.shape) {
    case "glasses-round":
    case "glasses-square": {
      const g = glasses(context, item, R);
      rig.skull.add(g);
      break;
    }
    case "visor": {
      const accent = art.colors.accent ?? "#43f0ff";
      const m = mat(context, { color: accent, emissive: accent, glow: 1.6, opacity: 0.85 });
      rig.tick.push(pulse(m, 1.2, 0.9, 2));
      const band = new THREE.Mesh(shell(HEAD, R * 1.08, Math.PI * 0.5 - 0.95, 1.9, Math.PI * 0.43, Math.PI * 0.16), mat(context, { color: art.colors.main, rough: 0.35, shiny: true, side: THREE.DoubleSide }));
      const glass = new THREE.Mesh(shell(HEAD, R * 1.1, Math.PI * 0.5 - 0.75, 1.5, Math.PI * 0.45, Math.PI * 0.1), m);
      // SphereGeometry measures phi from -x; turn so the visor faces +z.
      const holder = new THREE.Group();
      holder.add(band, glass);
      holder.rotation.y = -Math.PI / 2;
      rig.skull.add(holder);
      const halo = glowSprite(accent, 0.5, 0.4);
      halo.position.set(0, 0, R * 1.05);
      rig.skull.add(halo);
      break;
    }
    case "backpack": {
      const p = backpack(context, item);
      rig.back.add(p);
      const d = rig.dims;
      const strap = mat(context, { color: shade(art.colors.main, -0.15), rough: 0.8 });
      for (const side of [-1, 1]) {
        const s = new THREE.Mesh(torus(FINE, 0.11, 0.015, Math.PI * 1.05), strap);
        s.rotation.set(0, Math.PI / 2, Math.PI * 0.5);
        s.scale.set(1.3, 1, 1);
        s.position.set(side * d.shoulderX * 0.6, d.torso[5]![1] - 0.02, -0.01);
        rig.torso.add(s);
      }
      break;
    }
    case "scarf": {
      const d = rig.dims;
      const main = mat(context, { color: art.colors.main, rough: 0.9 });
      const stripe = mat(context, { color: art.colors.second ?? "#ffffff", rough: 0.9 });
      const wrap = new THREE.Mesh(torus(BODY, 0.078 + d.b * 0.02, 0.036, Math.PI * 2, 1.2), main);
      wrap.rotation.x = Math.PI / 2 - 0.15;
      wrap.scale.set(1.2, 1, 1);
      wrap.position.set(0, d.neckY - 0.03, 0);
      rig.torso.add(wrap);
      for (const [i, x] of [-0.05, 0.03].entries()) {
        const tail = new THREE.Mesh(box(FINE, 0.06, 0.2 - i * 0.04, 0.025), main);
        const y = d.neckY - 0.14 + i * 0.02;
        tail.position.set(x, y, radiusAt(d.torso, y) * d.torsoZ + 0.03);
        tail.rotation.z = (i ? -1 : 1) * 0.08;
        rig.torso.add(tail);
        for (let k = 0; k < 2; k++) {
          const s = new THREE.Mesh(box(FINE, 0.062, 0.016, 0.027), stripe);
          s.position.set(x, y - 0.05 + k * 0.04, tail.position.z);
          s.rotation.z = tail.rotation.z;
          rig.torso.add(s);
        }
      }
      break;
    }
    case "wings": {
      const { group, pair } = wings(context, item);
      group.position.z = -0.02;
      rig.back.add(group);
      rig.keep.add(group);
      rig.tick.push((t) => {
        const flap = Math.sin(t * 2.2) * 0.12;
        pair[0]!.rotation.y = 0.35 + flap;
        pair[1]!.rotation.y = -0.35 - flap;
      });
      const sp = sparkles({
        count: 14 * context.settings.particles,
        radius: 0.3,
        height: 0.6,
        colors: [art.colors.main, art.colors.second ?? "#ffffff", "#ffffff"],
        size: 0.05,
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

/** An accessory on its own: glasses on a face-shaped stand, the rest as is. */
export function accessoryAlone(context: Ctx, item: ItemFor<"accessory">, R: number) {
  switch (item.art.shape) {
    case "glasses-round":
    case "glasses-square": {
      // Alone, the frames are the picture: no temples to the sides.
      const g = glasses(context, item, R);
      for (const temple of g.children.filter((c) => c.userData.temple)) temple.removeFromParent();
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

