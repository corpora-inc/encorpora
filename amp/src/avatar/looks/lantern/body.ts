/**
 * Lantern Night's child: a cut-gem figure about three and a half heads tall
 * with a real silhouette (shoulders wider than the waist, tapered limbs, a
 * bend at elbow and knee), hands with a thumb and big readable eyes, so it
 * reads from a 48 px badge to a full-height studio.
 *
 * The rig is a tree of pivots. Clothes and items hang from named anchors
 * (`Rig`), so an item is written once and fits every build.
 */
import * as THREE from "three";
import type { ItemFor } from "../../../rewards/catalog";
import type { Dangle, FaceRig, LookContext } from "../../look";
import { neutralFace, type FaceState } from "../../motion/types";
import {
  capsule,
  cyl,
  lathe,
  sphere,
  taper,
  torus,
  type Facets,
} from "../../kit/shapes";
import { mat, shade, type MatSpec } from "./materials";

export const BODY: Facets = { seg: 9, flat: true };
export const HEAD: Facets = { seg: 12, flat: true };
export const FINE: Facets = { seg: 7, flat: true };

export type Dims = {
  b: number;
  h: number;
  hipY: number;
  kneeDrop: number;
  ankleDrop: number;
  legX: number;
  thigh: number;
  knee: number;
  ankle: number;
  shoulderX: number;
  shoulderY: number;
  upperArm: number;
  forearm: number;
  armTop: number;
  elbow: number;
  wrist: number;
  neckY: number;
  headR: number;
  headY: number;
  /** The torso's profile (radius, y above the hip pivot), and its depth. */
  torso: [number, number][];
  torsoZ: number;
  /** The waist and the pelvis band, for bottoms. */
  waist: number;
};

export function dims(build: number, height: number): Dims {
  const b = build;
  const h = height;
  const t = Math.sqrt(h);
  const hipY = 0.54 * h;
  return {
    b,
    h,
    hipY,
    kneeDrop: 0.235 * h,
    ankleDrop: 0.215 * h,
    legX: 0.07 + 0.034 * b,
    thigh: 0.066 + 0.032 * b,
    knee: 0.052 + 0.022 * b,
    ankle: 0.043 + 0.014 * b,
    shoulderX: 0.162 + 0.06 * b,
    shoulderY: 0.37 * t,
    upperArm: 0.19 * t,
    forearm: 0.165 * t,
    armTop: 0.05 + 0.02 * b,
    elbow: 0.041 + 0.016 * b,
    wrist: 0.036 + 0.012 * b,
    neckY: 0.425 * t,
    headR: 0.205,
    headY: 0.19,
    torso: [
      [0.0, -0.06],
      [0.118 + 0.045 * b, -0.05],
      [0.142 + 0.055 * b, 0.02],
      [0.136 + 0.07 * b, 0.12 * t],
      [0.146 + 0.065 * b, 0.23 * t],
      [0.158 + 0.06 * b, 0.32 * t],
      [0.142 + 0.05 * b, 0.37 * t],
      [0.085 + 0.02 * b, 0.41 * t],
      [0.05, 0.43 * t],
      [0.0, 0.435 * t],
    ],
    torsoZ: 0.74,
    waist: 0.136 + 0.07 * b,
  };
}

/** Grow a profile outward by `by`, keeping the points between two heights. */
export function inflate(
  profile: readonly [number, number][],
  by: number,
  from = -1,
  to = 2,
): [number, number][] {
  return profile
    .filter(([, y]) => y >= from && y <= to)
    .map(([r, y]) => [r === 0 ? 0 : r + by, y]);
}

export type Limb = { root: THREE.Group; mid: THREE.Group; end: THREE.Group };

export type Rig = {
  root: THREE.Group;
  /** The pelvis: moves for weight shift and hops. */
  pelvis: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  /** At the head's centre: hair, hats, glasses. */
  skull: THREE.Group;
  /** The face's moving features (eyes, brows, mouths), and how to move
   * them. */
  face: { idle: THREE.Group; rig: FaceRig };
  /** Shoulder, elbow, hand. */
  armL: Limb;
  armR: Limb;
  /** Hip, knee, ankle. */
  legL: Limb;
  legR: Limb;
  /** On the back's surface: packs and wings. */
  back: THREE.Group;
  /** Floats beside the child: companions and auras live here. */
  world: THREE.Group;
  dims: Dims;
  skin: THREE.Color;
  /** Objects that move on their own: never merged. */
  keep: Set<THREE.Object3D>;
  /** Per-frame behaviours of items (spin, pulse). */
  tick: ((t: number, dt: number) => void)[];
  /** Things that swing on springs when the body moves. */
  dangles: Dangle[];
  /** Things that hide when a hat covers the head's top. */
  hairTop: THREE.Object3D[];
  /** Where a hat sits on this hair: height above the head's centre, and
   * how much wider than the head it must be. */
  crown: { y: number; scale: number };
};

export function skinSpec(skin: THREE.Color, l = 0): MatSpec {
  return { color: l ? shade(skin, l) : skin, rough: 0.72 };
}

/** The bare child: body, hands, head. Hair and face are added after. */
export function buildRig(
  context: LookContext,
  skin: ItemFor<"skin">,
  build: ItemFor<"build">,
): Rig {
  const d = dims(build.art.build ?? 0.45, build.art.height ?? 1);
  const skinColor = new THREE.Color(skin.art.colors.main);
  const S = mat(context, skinSpec(skinColor));
  const Sdeep = mat(context, skinSpec(skinColor, -0.05));
  const keep = new Set<THREE.Object3D>();

  const root = new THREE.Group();
  root.name = "avatar";
  const world = new THREE.Group();
  root.add(world);
  const pelvis = new THREE.Group();
  pelvis.position.y = d.hipY;
  root.add(pelvis);

  // Legs: hip → knee → ankle, each a pivot, tapered toward the ankle.
  const leg = (side: -1 | 1): Limb => {
    const hip = new THREE.Group();
    hip.position.set(side * d.legX, 0, 0);
    pelvis.add(hip);
    const thigh = new THREE.Mesh(taper(BODY, d.thigh, d.knee, d.kneeDrop), S);
    thigh.rotation.x = Math.PI;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -d.kneeDrop;
    hip.add(knee);
    const shin = new THREE.Mesh(taper(BODY, d.knee, d.ankle, d.ankleDrop), S);
    shin.rotation.x = Math.PI;
    knee.add(shin);
    const ankle = new THREE.Group();
    ankle.position.y = -d.ankleDrop;
    knee.add(ankle);
    return { root: hip, mid: knee, end: ankle };
  };
  const legL = leg(-1);
  const legR = leg(1);

  // Torso: a lathe with a chest, a waist and real shoulders.
  const torso = new THREE.Group();
  pelvis.add(torso);
  const trunk = new THREE.Mesh(lathe(BODY, d.torso, d.torsoZ, 1, 9), S);
  torso.add(trunk);

  // Arms hang from shoulder pivots, bend at the elbow, end in a hand.
  const arm = (side: -1 | 1): Limb => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * d.shoulderX, d.shoulderY, 0);
    shoulder.rotation.z = side * (0.1 + 0.07 * d.b);
    torso.add(shoulder);
    const cap = new THREE.Mesh(sphere(BODY, d.armTop * 1.08, [1, 1, 0.95]), S);
    shoulder.add(cap);
    const upper = new THREE.Mesh(taper(BODY, d.armTop, d.elbow, d.upperArm), S);
    upper.rotation.x = Math.PI;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -d.upperArm;
    elbow.rotation.x = -0.12;
    shoulder.add(elbow);
    const fore = new THREE.Mesh(taper(BODY, d.elbow, d.wrist, d.forearm), S);
    fore.rotation.x = Math.PI;
    elbow.add(fore);
    const hand = new THREE.Group();
    hand.position.y = -d.forearm - d.wrist * 0.6;
    elbow.add(hand);
    // A mitten palm and a thumb that points forward: a hand at any size.
    const pr = d.wrist * 1.38;
    const palm = new THREE.Mesh(sphere(BODY, pr, [0.78, 1.12, 0.66]), S);
    palm.position.y = -pr * 0.5;
    hand.add(palm);
    const fingers = new THREE.Mesh(sphere(FINE, pr * 0.74, [0.82, 0.8, 0.62]), S);
    fingers.position.set(0, -pr * 1.28, pr * 0.1);
    fingers.rotation.x = 0.3;
    hand.add(fingers);
    const thumb = new THREE.Mesh(capsule(FINE, pr * 0.27, pr * 0.62), S);
    thumb.position.set(-side * pr * 0.42, -pr * 0.42, pr * 0.42);
    thumb.rotation.set(0.75, 0, side * 0.55);
    hand.add(thumb);
    return { root: shoulder, mid: elbow, end: hand };
  };
  const armL = arm(-1);
  const armR = arm(1);

  // Neck and head.
  const neckMesh = new THREE.Mesh(cyl(BODY, 0.046 + 0.006 * d.b, 0.054 + 0.008 * d.b, 0.1), Sdeep);
  neckMesh.position.y = d.neckY - 0.01;
  torso.add(neckMesh);
  const neck = new THREE.Group();
  neck.position.y = d.neckY + 0.02;
  torso.add(neck);
  const head = new THREE.Group();
  neck.add(head);
  const skull = new THREE.Group();
  skull.position.y = d.headY;
  head.add(skull);
  const R = d.headR;
  const cranium = new THREE.Mesh(sphere(HEAD, R, [1, 0.96, 0.95]), S);
  skull.add(cranium);
  // Cheeks and a soft chin: a rounder jaw than a ball.
  const jaw = new THREE.Mesh(sphere(HEAD, R * 0.82, [1.06, 0.78, 0.98]), S);
  jaw.position.set(0, -0.058, 0.014);
  skull.add(jaw);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(sphere(FINE, 0.04, [0.5, 1, 0.78]), S);
    ear.position.set(side * R * 0.96, -0.012, -0.006);
    skull.add(ear);
  }

  // Back anchor, on the back's surface at the shoulder blades.
  const back = new THREE.Group();
  const bladeR = d.torso[5]![0];
  back.position.set(0, d.torso[4]![1], -bladeR * d.torsoZ);
  torso.add(back);

  return {
    root,
    pelvis,
    torso,
    neck,
    head,
    skull,
    face: { idle: new THREE.Group(), rig: { set() {} } },
    armL,
    armR,
    legL,
    legR,
    back,
    world,
    dims: d,
    skin: skinColor,
    keep,
    tick: [],
    dangles: [],
    hairTop: [],
    crown: { y: R * 0.98, scale: 1 },
  };
}

/** A point on the face's surface, in skull space. */
export function onFace(R: number, x: number, y: number, inset = 0) {
  return 0.95 * Math.sqrt(Math.max(0, R * R - x * x - y * y)) - inset;
}

/**
 * Eyes, brows, nose, mouth and cheeks, from the face item, and the controls
 * that move them (`FaceState`, motion/types.ts): eyes that look and blink,
 * brows that rise and knit, a mouth with seven shapes, cheeks that warm.
 * The item's shape is the resting personality.
 */
export function buildFace(
  context: LookContext,
  rig: Rig,
  face: ItemFor<"face">,
  browColor: THREE.ColorRepresentation,
) {
  const R = rig.dims.headR;
  const { skull } = rig;
  const art = face.art;
  const shape = art.shape;
  const glow = art.glow;
  const accent = art.colors.accent ?? "#ff6f86";
  const features = rig.face.idle;
  skull.add(features);
  rig.keep.add(features);

  const white = mat(context, { color: "#fbf6ef", rough: 0.4, smooth: true });
  const iris = mat(context, { color: art.colors.main, rough: 0.25, shiny: true, smooth: true });
  const shine = mat(context, { color: "#ffffff", emissive: "#ffffff", glow: 0.8, smooth: true });
  const ink = mat(context, { color: "#3a1a22", rough: 0.6 });
  const brow = mat(context, { color: browColor, rough: 0.9 });
  const lidColor = mat(context, skinSpec(rig.skin, -0.04));
  const tongueMat = mat(context, { color: "#ff7d8c", rough: 0.6 });
  const teeth = mat(context, { color: "#fffaf2", rough: 0.4 });

  const eyeX = 0.074;
  const eyeY = -0.004;
  const sleepy = shape === "sleepy";
  const gentle = shape === "gentle";
  const starEyes = shape === "star-eyes";
  const grinning = shape === "cheeky" || shape === "star-eyes";
  const tall = sleepy ? 0.7 : gentle ? 0.88 : 1;
  type Eye = { group: THREE.Group; look: THREE.Group; arc: THREE.Mesh; side: -1 | 1 };
  const eyes: Eye[] = [];
  type Brow = { holder: THREE.Group; turn: THREE.Group; y: number; z: number; side: -1 | 1 };
  const brows: Brow[] = [];
  const blushes: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const ex = side * eyeX;
    const eye = new THREE.Group();
    eye.position.set(ex, eyeY, onFace(R, ex, eyeY, 0.012));
    eye.rotation.y = Math.atan2(ex, 0.2);
    const sclera = new THREE.Mesh(sphere(FINE, 1, [0.036, 0.045 * tall, 0.018], 1.2), white);
    eye.add(sclera);
    // The iris and its glints move together inside the white.
    const look = new THREE.Group();
    eye.add(look);
    const pupil = new THREE.Mesh(sphere(FINE, 1, [0.03, 0.039 * tall, 0.02], 1.2), iris);
    pupil.position.set(0, -0.003, 0.004);
    look.add(pupil);
    if (starEyes) {
      const sparkle = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.016, 0),
        mat(context, { color: accent, emissive: accent, glow: 1.6 }),
      );
      sparkle.scale.set(1, 1.3, 0.4);
      sparkle.position.set(0.006, 0.008, 0.02);
      look.add(sparkle);
    } else {
      const glint = new THREE.Mesh(sphere(FINE, 0.0105, [1, 1, 0.5]), shine);
      glint.position.set(0.01, 0.014, 0.019);
      look.add(glint);
    }
    const glint2 = new THREE.Mesh(sphere(FINE, 0.005, [1, 1, 0.5]), shine);
    glint2.position.set(-0.01, -0.013, 0.02);
    look.add(glint2);
    if (sleepy) {
      // A heavy, contented lid.
      const lid = new THREE.Mesh(sphere(FINE, 1, [0.039, 0.024, 0.022], 1.2), lidColor);
      lid.position.set(0, 0.022, 0.004);
      eye.add(lid);
    }
    features.add(eye);
    // The happy face: eyes squeezed into arcs.
    const arc = new THREE.Mesh(torus(FINE, 0.026, 0.0075, Math.PI, 1.2), mat(context, { color: art.colors.main, rough: 0.4 }));
    arc.position.set(ex, eyeY - 0.006, onFace(R, ex, eyeY, 0.002));
    arc.rotation.set(0, Math.atan2(ex, 0.2), 0);
    arc.visible = false;
    features.add(arc);
    eyes.push({ group: eye, look, arc, side });

    // Brows: hair-coloured, set by the face's mood, and they move.
    const raise = shape === "cheeky" && side === 1 ? 0.016 : 0;
    const by = 0.07 + raise;
    const holder = new THREE.Group();
    holder.position.set(side * 0.078, by, onFace(R, side * 0.078, by, 0.002));
    holder.rotation.set(0, Math.atan2(side * 0.078, 0.2), 0);
    const turn = new THREE.Group();
    turn.rotation.z = side * (sleepy ? -0.1 : gentle ? 0.05 : 0.14) - (raise ? 0.2 : 0);
    const b = new THREE.Mesh(capsule(FINE, 0.0085, 0.036, 0.6), brow);
    b.rotation.z = Math.PI / 2;
    turn.add(b);
    holder.add(turn);
    features.add(holder);
    brows.push({ holder, turn, y: by, z: turn.rotation.z, side });

    // Cheeks: a warm blush every tone shows, warmer when happy.
    const bx = side * 0.112;
    const byc = -0.05;
    const blush = new THREE.Mesh(
      sphere(FINE, 0.029, [1, 0.6, 0.22]),
      mat(context, { color: shade(rig.skin, 0.03), emissive: accent, glow: 0.16, opacity: 0.6, rough: 1 }),
    );
    blush.position.set(bx, byc, onFace(R, bx, byc, 0.006));
    blush.rotation.y = Math.atan2(bx, 0.16);
    features.add(blush);
    blushes.push(blush);
  }

  // Freckles and face paint.
  if (art.trim === "freckles") {
    const dot = mat(context, glow
      ? { color: accent, emissive: accent, glow: 1.4 }
      : { color: accent, rough: 0.9 });
    const spots: [number, number][] = [
      [-0.12, -0.03], [-0.098, -0.045], [-0.125, -0.058], [-0.085, -0.028],
      [0.12, -0.03], [0.098, -0.045], [0.125, -0.058], [0.085, -0.028],
      [-0.018, -0.022], [0.018, -0.022],
    ];
    for (const [x, y] of spots) {
      const f = new THREE.Mesh(sphere(FINE, glow ? 0.0075 : 0.0062, [1, 1, 0.4], 0.6), dot);
      f.position.set(x, y, onFace(R, x, y, 0.0005));
      f.rotation.y = Math.atan2(x, 0.2);
      skull.add(f);
    }
  }
  if (art.trim === "paint") {
    for (const side of [-1, 1]) {
      for (const [i, color] of [art.colors.second ?? accent, accent].entries()) {
        const x = side * (0.118 + i * 0.002);
        const y = -0.026 - i * 0.026;
        const stripe = new THREE.Mesh(capsule(FINE, 0.007, 0.034, 0.6), mat(context, { color, rough: 0.5 }));
        stripe.position.set(x, y, onFace(R, x, y, 0.001));
        stripe.rotation.set(0, Math.atan2(x, 0.2), Math.PI / 2 + side * 0.25);
        skull.add(stripe);
      }
    }
  }

  // Nose.
  const nose = new THREE.Mesh(sphere(FINE, 0.019, [1.1, 0.8, 0.85]), mat(context, skinSpec(rig.skin, -0.03)));
  nose.position.set(0, -0.032, onFace(R, 0, -0.032, -0.006));
  skull.add(nose);

  // The mouths: one shows at a time.
  const my = -0.082;
  const mouthAt = (m: THREE.Object3D, x: number, y: number, inset: number) => {
    m.position.set(x, y, onFace(R, x, my, inset));
    features.add(m);
    m.visible = false;
    return m;
  };
  const smileWidth = gentle || sleepy ? 0.022 : 0.029;
  const smile = new THREE.Mesh(torus(FINE, smileWidth, 0.0068, Math.PI, 1.2), ink);
  smile.rotation.set(-0.3, 0, Math.PI);
  mouthAt(smile, 0, my + 0.012, 0.003);
  const grin = new THREE.Group();
  {
    const g = new THREE.Mesh(new THREE.CircleGeometry(0.028, 10, Math.PI, Math.PI), ink);
    const t = new THREE.Mesh(new THREE.CircleGeometry(0.015, 8, 0, Math.PI), tongueMat);
    t.position.set(0, -0.026, -0.002);
    grin.add(g, t);
    grin.rotation.z = shape === "cheeky" ? -0.12 : 0;
    mouthAt(grin, 0.008, my + 0.01, -0.002);
  }
  const open = new THREE.Group();
  {
    const o = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12, Math.PI, Math.PI), ink);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.007), teeth);
    top.position.set(0, -0.004, 0.0005);
    const t = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10, 0, Math.PI), tongueMat);
    t.position.set(0, -0.038, 0.0004);
    open.add(o, top, t);
    mouthAt(open, 0, my + 0.012, -0.003);
  }
  const round = new THREE.Group();
  {
    const o = new THREE.Mesh(new THREE.CircleGeometry(0.017, 14), ink);
    o.scale.y = 1.25;
    round.add(o);
    mouthAt(round, 0, my - 0.002, -0.003);
  }
  const flat = new THREE.Mesh(capsule(FINE, 0.0062, 0.026, 0.6), ink);
  flat.rotation.z = Math.PI / 2;
  mouthAt(flat, 0, my, 0.002);
  const smirk = new THREE.Mesh(torus(FINE, 0.024, 0.0066, Math.PI * 0.75, 1.2), ink);
  smirk.rotation.set(-0.3, 0, Math.PI * 1.1);
  mouthAt(smirk, 0.01, my + 0.008, 0.003);
  const tongueOut = new THREE.Group();
  {
    const o = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12, Math.PI, Math.PI), ink);
    const t = new THREE.Mesh(sphere(FINE, 0.017, [1, 1.3, 0.5]), tongueMat);
    t.position.set(0.004, -0.03, 0.006);
    tongueOut.add(o, t);
    mouthAt(tongueOut, 0, my + 0.01, -0.003);
  }
  const mouths = [smile, grin, open, round, flat, smirk, tongueOut];

  rig.face.rig = {
    set(f: Readonly<FaceState>) {
      const arcs = f.squint > 0.55;
      for (const e of eyes) {
        const blink = e.side < 0 ? f.blinkL : f.blinkR;
        const shut = Math.max(0, Math.min(1, blink));
        const wide = blink < 0 ? -blink * 0.6 : 0;
        e.group.visible = !arcs && shut < 0.92;
        e.group.scale.set(1 + wide * 0.3, Math.max(0.08, (1 - shut) * (1 - 0.35 * f.squint)) * (1 + wide), 1);
        e.arc.visible = arcs || shut >= 0.92;
        e.arc.scale.y = arcs ? 1 : -0.6;
        // Inward for a cross-eyed boop: the left eye looks right.
        e.look.position.set(
          Math.max(-1, Math.min(1, f.gazeX - e.side * f.cross)) * 0.008,
          f.gazeY * 0.009,
          0,
        );
      }
      for (const b of brows) {
        const raise = b.side < 0 ? f.browL : f.browR;
        b.holder.position.y = b.y + raise * 0.016 - Math.max(0, -f.browKnit) * 0.006;
        b.turn.rotation.z = b.z - b.side * f.browKnit * 0.32;
      }
      for (const m of mouths) m.visible = false;
      let shown: THREE.Object3D;
      if (f.tongue > 0.5) shown = tongueOut;
      else if (f.round > 0.5) {
        shown = round;
        round.scale.setScalar(0.7 + 0.6 * f.open);
      } else if (f.open > 0.3 || f.wide > 0.5) {
        shown = open;
        open.scale.set(0.85 + 0.25 * f.wide, 0.55 + 0.75 * Math.max(f.open, f.wide * 0.6), 1);
      } else if (Math.abs(f.side) > 0.4) {
        shown = smirk;
        smirk.scale.x = f.side < 0 ? -1 : 1;
        smirk.position.x = 0.01 * Math.sign(f.side);
      } else if (f.smile < 0.2) shown = flat;
      else if (grinning && f.smile < 0.95) shown = grin;
      else {
        shown = smile;
        smile.scale.set(0.8 + 0.35 * f.smile, 0.7 + 0.5 * f.smile, 1);
      }
      shown.visible = true;
      for (const b of blushes) b.scale.setScalar(1 + 0.55 * Math.max(0, f.blush));
    },
  };
  rig.face.rig.set(neutralFace);
}
