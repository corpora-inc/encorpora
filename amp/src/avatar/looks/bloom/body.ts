/**
 * Bloom's child: the body, the head and the face.
 *
 * Proportions of a child drawn for animation: a big head, round cheeks, a
 * small round tummy, and arms long enough to reach a hat's brim and a
 * temple. Height reads as age (the audience is 6 to 14): the small build is
 * the youngest, with the biggest head for its size; the tall build reads
 * older, its legs and torso longer and its head smaller for its height. Every part is a
 * smooth form (forms.ts) on a pivot the motion system turns (look.ts,
 * `BoneName`); round joints sit where the parts meet, so a bent elbow or
 * knee stays one soft shape.
 *
 * Contract for the rest of the look (hair.ts, wear.ts, extras.ts):
 * - The skull group is at the head's centre; the face looks along +z;
 *   `dims.headR` is the head's radius at the eyes. Hair sits on the skull
 *   and sets `crown` (where a hat sits) and `hairTop` (what a hat hides).
 * - Clothes go on the bone groups (torso, arms' and legs' root, mid, end)
 *   and follow `dims` and `inflate` so every build fits.
 * - Parts that move on their own go in `keep` and `tick`; parts on springs
 *   in `dangles`.
 */
import * as THREE from "three";
import type { ItemFor } from "../../../rewards/catalog";
import type { Dangle, FaceRig, LookContext } from "../../look";
import { neutralFace, type FaceState } from "../../motion/types";
import { bakeStatic } from "../../kit/shapes";
import { ball, faceZ, headForm, limb, puffed, spot, stroke, turned } from "./forms";
import { facets, mat, P, shade, type MatSpec } from "./materials";

export type Dims = {
  b: number;
  h: number;
  /** How old the build reads: -1 the small build, 0 most, 1 the tall one. */
  age: number;
  /** The torso's length, as a scale: every height on the torso uses it. */
  t: number;
  hipY: number;
  kneeDrop: number;
  ankleDrop: number;
  /** From the ankle pivot down to the sole. */
  ground: number;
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
  /** The palm's half-length. */
  palm: number;
  neckY: number;
  headR: number;
  headY: number;
  /** The torso's profile, (radius, height above the pelvis). */
  torso: [number, number][];
  torsoZ: number;
  waist: number;
};

export function dims(build: number, height: number): Dims {
  const h = height;
  // The catalog's heights run 0.92 (small) to 1.08 (tall).
  const age = THREE.MathUtils.clamp((h - 1) / 0.08, -1, 1);
  const older = Math.max(0, age);
  const younger = Math.max(0, -age);
  // Older reads leaner: the baby roundness goes first.
  const b = Math.max(0, build - 0.15 * older);
  // Legs grow most with age, the torso some, the head least.
  const legs = h * (1 + 0.18 * older - 0.04 * younger);
  const t = Math.sqrt(h) * (1 + 0.09 * older - 0.02 * younger);
  const head = 1 - 0.14 * older + 0.03 * younger;
  const hipY = 0.5 * legs;
  const kneeDrop = 0.22 * legs;
  const ankleDrop = 0.2 * legs;
  return {
    b,
    h,
    age,
    t,
    hipY,
    kneeDrop,
    ankleDrop,
    ground: hipY - kneeDrop - ankleDrop,
    legX: 0.064 + 0.03 * b,
    thigh: 0.064 + 0.03 * b,
    knee: 0.049 + 0.02 * b,
    ankle: 0.04 + 0.012 * b,
    shoulderX: 0.148 + 0.055 * b + 0.012 * older,
    shoulderY: 0.305 * t,
    upperArm: 0.19 * t,
    forearm: 0.165 * t,
    armTop: 0.048 + 0.018 * b,
    elbow: 0.04 + 0.014 * b,
    wrist: 0.034 + 0.01 * b,
    palm: 0.042 + 0.006 * b,
    neckY: 0.355 * t,
    headR: 0.19 * head,
    headY: 0.15 * head,
    torso: [
      [0.0, -0.07],
      [0.1 + 0.04 * b, -0.064],
      [0.13 + 0.052 * b, -0.02],
      [0.142 + 0.062 * b, 0.06 * t],
      [0.138 + 0.058 * b, 0.15 * t],
      [0.142 + 0.052 * b, 0.23 * t],
      [0.134 + 0.046 * b, 0.29 * t],
      [0.095 + 0.024 * b, 0.335 * t],
      [0.05, 0.358 * t],
      [0.0, 0.364 * t],
    ],
    torsoZ: 0.8,
    waist: 0.134 + 0.056 * b,
  };
}

/** Grow a profile outward by `by`, keeping the points between two heights. */
export function inflate(profile: readonly [number, number][], by: number, from = -1, to = 2): [number, number][] {
  return profile.filter(([, y]) => y >= from && y <= to).map(([r, y]) => [r === 0 ? 0 : r + by, y]);
}

/** The torso's half-depth (front surface) at a height above the pelvis. */
export function front(d: Dims, y: number, by = 0) {
  const profile = d.torso;
  let r = profile[0]![0];
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1]!;
    const [r1, y1] = profile[i]!;
    if (y >= y0 && y <= y1) {
      r = r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0);
      break;
    }
  }
  return (r + by) * d.torsoZ;
}

export type Limb = {
  root: THREE.Group;
  mid: THREE.Group;
  end: THREE.Group;
  /** The bare skin of the limb's two segments and its joints: what a long
   * sleeve or trouser leg hides (wear.ts). */
  skin: THREE.Mesh[];
};

export type Rig = {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  /** At the head's centre: hair, hats, glasses. */
  skull: THREE.Group;
  face: { idle: THREE.Group; rig: FaceRig };
  armL: Limb;
  armR: Limb;
  legL: Limb;
  legR: Limb;
  /** On the back's surface at the shoulder blades: packs and wings. */
  back: THREE.Group;
  /** Floats beside the child: companions and auras. */
  world: THREE.Group;
  dims: Dims;
  skin: THREE.Color;
  keep: Set<THREE.Object3D>;
  tick: ((t: number, dt: number) => void)[];
  dangles: Dangle[];
  hairTop: THREE.Object3D[];
  /** Where a hat sits: height above the head's centre, and how much wider
   * than the head it must be for this hair. */
  crown: { y: number; scale: number };
  /** Ears, hidden by hair that covers them. */
  ears: THREE.Object3D[];
  /** Bare skin a worn item covers whole, hidden by it (wear.ts): never
   * drawn, never baked. */
  bare: { trunk: THREE.Mesh; seat: THREE.Mesh; caps: THREE.Mesh[] };
};

export function skinSpec(skin: THREE.ColorRepresentation, l = 0): MatSpec {
  return { color: l ? shade(skin, l) : skin, stuff: "skin" };
}

/** The bare child: body, hands, head. Hair and face are added after. */
export function buildRig(context: LookContext, skin: ItemFor<"skin">, build: ItemFor<"build">): Rig {
  const d = dims(build.art.build ?? 0.45, build.art.height ?? 1);
  const skinColor = new THREE.Color(skin.art.colors.main);
  const S = mat(context, skinSpec(skinColor));
  const BODY = facets(context, "body");
  const FINE = facets(context, "fine");
  const low = context.tier === "low";
  const keep = new Set<THREE.Object3D>();

  const root = new THREE.Group();
  root.name = "avatar";
  const world = new THREE.Group();
  root.add(world);
  const pelvis = new THREE.Group();
  pelvis.position.y = d.hipY;
  root.add(pelvis);
  // The seat: a soft round between the legs and the tummy.
  const seat = new THREE.Mesh(ball(BODY, d.waist * 0.98, [1, 0.62, d.torsoZ]), S);
  seat.position.y = -0.03;
  pelvis.add(seat);

  const leg = (side: -1 | 1): Limb => {
    const hip = new THREE.Group();
    hip.position.set(side * d.legX, 0, 0);
    pelvis.add(hip);
    const thigh = new THREE.Mesh(limb(BODY, d.knee, d.thigh, d.kneeDrop), S);
    thigh.position.y = -d.kneeDrop;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -d.kneeDrop;
    hip.add(knee);
    // The joint's round; on the low tier the two limbs' domed ends, both
    // centred on the joint, make it alone.
    const kneeBall = new THREE.Mesh(ball(FINE, d.knee * 1.02), S);
    kneeBall.visible = !low;
    knee.add(kneeBall);
    const shin = new THREE.Mesh(limb(BODY, d.ankle, d.knee, d.ankleDrop), S);
    shin.position.y = -d.ankleDrop;
    knee.add(shin);
    const legSkin = [thigh, kneeBall, shin];
    const ankle = new THREE.Group();
    ankle.position.y = -d.ankleDrop;
    knee.add(ankle);
    // A bare foot, for a view with no shoes.
    const foot = new THREE.Mesh(ball(FINE, d.ankle * 1.15, [1, 0.62, 1.6]), S);
    foot.position.set(0, -d.ground * 0.55, d.ankle * 0.5);
    ankle.add(foot);
    return { root: hip, mid: knee, end: ankle, skin: legSkin };
  };
  const legL = leg(-1);
  const legR = leg(1);

  const torso = new THREE.Group();
  pelvis.add(torso);
  const trunk = new THREE.Mesh(turned(BODY, d.torso, d.torsoZ, 1.1), S);
  torso.add(trunk);

  const caps: THREE.Mesh[] = [];
  const arm = (side: -1 | 1): Limb => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * d.shoulderX, d.shoulderY, 0);
    shoulder.rotation.z = side * (0.09 + 0.07 * d.b);
    torso.add(shoulder);
    const cap = new THREE.Mesh(ball(BODY, d.armTop * 1.06, [1, 1, 0.96]), S);
    shoulder.add(cap);
    const upper = new THREE.Mesh(limb(BODY, d.elbow, d.armTop, d.upperArm), S);
    upper.position.y = -d.upperArm;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -d.upperArm;
    elbow.rotation.x = -0.12;
    shoulder.add(elbow);
    const elbowBall = new THREE.Mesh(ball(FINE, d.elbow * 1.02), S);
    elbowBall.visible = !low;
    elbow.add(elbowBall);
    const fore = new THREE.Mesh(limb(BODY, d.wrist, d.elbow, d.forearm), S);
    fore.position.y = -d.forearm;
    elbow.add(fore);
    caps.push(cap);
    const hand = new THREE.Group();
    hand.position.y = -d.forearm - d.wrist * 0.5;
    elbow.add(hand);
    // Turned part way to the front, so the mitten's face reads from the
    // viewer at rest, waving and on a hip, never only its edge.
    const mitt = new THREE.Group();
    mitt.rotation.y = side * 0.5;
    mitt.add(...mitten(context, S, d.palm, side));
    hand.add(mitt);
    return { root: shoulder, mid: elbow, end: hand, skin: [upper, elbowBall, fore] };
  };
  const armL = arm(-1);
  const armR = arm(1);

  // Neck and head.
  const neckMesh = new THREE.Mesh(limb(BODY, 0.05 + 0.008 * d.b, 0.044 + 0.006 * d.b, 0.07), S);
  neckMesh.position.y = d.neckY - 0.045;
  torso.add(neckMesh);
  const neck = new THREE.Group();
  neck.position.y = d.neckY + 0.015;
  torso.add(neck);
  const head = new THREE.Group();
  neck.add(head);
  const skull = new THREE.Group();
  skull.position.y = d.headY;
  head.add(skull);
  const R = d.headR;
  skull.add(new THREE.Mesh(headForm(facets(context, "head"), R), S));
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(ball(FINE, 0.036 * (R / 0.19), [0.55, 1, 0.8]), S);
    ear.position.set(side * R * 1.02, -0.02 * (R / 0.19), -0.01);
    ear.rotation.y = side * 0.3;
    skull.add(ear);
    ears.push(ear);
  }

  const back = new THREE.Group();
  back.position.set(0, d.torso[5]![1], -front(d, d.torso[5]![1]));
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
    ears,
    bare: { trunk, seat, caps },
  };
}

/**
 * A soft mitten hand: one rounded paddle for the palm and fingers, gently
 * cupped toward the body, and a clear thumb set forward and in. It reads at
 * rest, waving (the paddle's flat face shows) and on a hip (the paddle
 * wraps), with no fingers to tangle. Hangs from the wrist, down -y, flat
 * across x: at rest the palm faces the thigh and the thumb looks forward
 * (+z); a wave turns the palm to the viewer.
 */
function mitten(context: LookContext, S: THREE.Material, pr: number, side: -1 | 1) {
  const FINE = facets(context, "fine");
  const low = context.tier === "low";
  // The paddle: a flattened round, longer than wide, a little wider at the
  // fingers than at the wrist; its tip curls a touch toward the palm.
  // limb() runs up from its bottom round (the fingertips) to its top (the
  // wrist end), which sits just below the wrist.
  const paddle = new THREE.Mesh(limb(FINE, pr * 0.74, pr * 0.62, pr * 0.82), S);
  paddle.geometry.scale(0.68, 1, 1);
  paddle.position.y = -pr * 1.62;
  // Cupped a touch toward the palm.
  paddle.rotation.z = side * 0.08;
  // The heel of the hand joins the wrist in one soft shape.
  const heel = new THREE.Mesh(ball(FINE, pr * 0.66, [0.62, 0.8, 1]), S);
  heel.position.y = -pr * 0.38;
  // The thumb: a short round off the front edge, pointing down and
  // forward, leaning in over the palm.
  const thumbGeo = low ? ball(FINE, 1, [pr * 0.3, pr * 0.62, pr * 0.3]) : limb(FINE, pr * 0.25, pr * 0.3, pr * 0.6);
  if (low) thumbGeo.translate(0, pr * 0.45, 0);
  const thumb = new THREE.Mesh(thumbGeo, S);
  thumb.position.set(-side * pr * 0.12, -pr * 0.6, pr * 0.42);
  thumb.rotation.set(2.6, 0, side * 0.35);
  // The paddle reaches the wrist on its own; the low tier leaves the heel.
  return low ? [paddle, thumb] : [heel, paddle, thumb];
}

/** Where a feature sits on the face: on the surface, turned to face out. */
function onFace(m: THREE.Object3D, R: number, x: number, y: number, lift = 0) {
  m.position.set(x, y, faceZ(R, x, y) + lift);
  m.rotation.set(-Math.atan2(y, R * 1.05), Math.atan2(x, R * 1.1), 0, "YXZ");
  return m;
}

/** Brows follow the hair; a headscarf leaves its own. */
export function browColor(hair: ItemFor<"hair">) {
  if (hair.art.shape === "headscarf") return "#2e1c16";
  const c = new THREE.Color(hair.art.colors.main);
  return shade(c, c.getHSL({ h: 0, s: 0, l: 0 }).l > 0.45 ? -0.18 : -0.04);
}

/**
 * Eyes, brows, nose, mouth and cheeks, from the face item, and the
 * controls that move them (`FaceState`, motion/types.ts). Big eyes with a
 * white, a coloured iris, a pupil and two glints, framed by a lash line,
 * so they read on every skin tone; brows that lift and knit; seven mouths;
 * cheeks that warm. The item's shape is the resting personality.
 */
/** A line for the low tier: a four-sided tube in eight steps, open at the
 * ends (too thin for an end to show). A stroke's round, capped tube costs
 * five times as much. */
export function thinLine(points: THREE.Vector3[], radius: number, closed = false) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), closed ? 12 : 8, radius, 4, closed);
}

export function buildFace(context: LookContext, rig: Rig, face: ItemFor<"face">, brows: THREE.ColorRepresentation) {
  // The face is drawn for a head of radius 0.172 and scaled to this one.
  const R = 0.172;
  const FINE = facets(context, "fine");
  const art = face.art;
  const shape = art.shape;
  const accent = art.colors.accent ?? "#ff6f86";
  const features = rig.face.idle;
  features.scale.setScalar(rig.dims.headR / R);
  rig.skull.add(features);
  rig.keep.add(features);

  const white = mat(context, { color: P.white, stuff: "gloss", rough: 0.25 });
  const irisColor = new THREE.Color(art.colors.main);
  const iris = mat(context, { color: irisColor, stuff: "gloss", rough: 0.2 });
  const irisDeep = mat(context, { color: shade(irisColor, -0.16), stuff: "gloss", rough: 0.2 });
  const pupil = mat(context, { color: "#120a14", stuff: "gloss", rough: 0.15 });
  const shine = mat(context, { color: "#ffffff", stuff: "flat" });
  const ink = mat(context, { color: P.ink, stuff: "plastic", rough: 0.6 });
  const brow = mat(context, { color: brows, stuff: "hair" });
  const mouthInside = mat(context, { color: P.mouth, stuff: "plastic", rough: 0.7 });
  const tongue = mat(context, { color: P.tongue, stuff: "plastic", rough: 0.55 });
  const teeth = mat(context, { color: P.teeth, stuff: "plastic", rough: 0.35 });

  // The low tier draws lines as thin tubes, one iris and one glint.
  const low = context.tier === "low";
  const line = (pts: THREE.Vector3[], radius: number) => (low ? thinLine(pts, radius) : stroke(FINE, pts, radius));

  const sleepy = shape === "sleepy";
  const gentle = shape === "gentle";
  const starEyes = shape === "star-eyes";
  const cheeky = shape === "cheeky";
  const eyeX = 0.064;
  const eyeY = -0.012;
  const ew = 0.034;
  const eh = sleepy ? 0.034 : gentle ? 0.04 : 0.044;

  type Eye = { group: THREE.Group; look: THREE.Group; closed: THREE.Object3D; side: -1 | 1 };
  const eyes: Eye[] = [];
  for (const side of [-1, 1] as const) {
    const ex = side * eyeX;
    const eye = new THREE.Group();
    onFace(eye, R, ex, eyeY, -0.008);
    // The white: a shallow lens set into the face.
    const sclera = new THREE.Mesh(ball(FINE, 1, [ew, eh, 0.014], 1.4), white);
    eye.add(sclera);
    const look = new THREE.Group();
    look.position.z = 0.009;
    eye.add(look);
    const irisR = ew * 0.8;
    if (!low) {
      const outer = new THREE.Mesh(ball(FINE, 1, [irisR, Math.min(eh * 0.86, irisR * 1.18), 0.006], 1.2), irisDeep);
      outer.position.z = 0.002;
      look.add(outer);
    }
    const k = low ? 1 : 0.8;
    const inner = new THREE.Mesh(ball(FINE, 1, [irisR * k, Math.min(eh * 0.86, irisR * 1.18) * k, 0.006], 1.2), iris);
    inner.position.set(0, low ? 0 : -0.003, 0.0035);
    look.add(inner);
    const hole = new THREE.Mesh(ball(FINE, 1, [irisR * 0.46, irisR * 0.54, 0.005], 1), pupil);
    hole.position.set(0, 0.001, 0.006);
    look.add(hole);
    // Two glints, the big one up and to the light.
    if (starEyes) {
      const s = new THREE.Shape();
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 2;
        const r = i % 2 === 0 ? 0.013 : 0.005;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const star = new THREE.Mesh(puffed(FINE, s, 0.001, 0.0008), mat(context, { color: accent, stuff: "flat" }));
      star.position.set(0.004, 0.006, 0.011);
      look.add(star);
    } else {
      const glint = new THREE.Mesh(ball(FINE, 1, [0.0085, 0.0095, 0.002], 0.8), shine);
      glint.position.set(side < 0 ? 0.009 : 0.008, 0.012, 0.011);
      look.add(glint);
    }
    if (!low) {
      const small = new THREE.Mesh(ball(FINE, 1, [0.0042, 0.0042, 0.002], 0.6), shine);
      small.position.set(-0.008, -0.011, 0.011);
      look.add(small);
    }
    // The lash line along the top of the eye, flicked at the outer corner.
    const lash: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (0.06 + 0.88 * (i / 8));
      lash.push(new THREE.Vector3(Math.cos(a) * ew * 1.06, Math.sin(a) * eh * 1.04, 0.008 - Math.abs(Math.cos(a)) * 0.004));
    }
    const flick = lash[side < 0 ? 0 : lash.length - 1]!.clone();
    lash.splice(side < 0 ? 0 : lash.length, 0, flick.clone().add(new THREE.Vector3(side * 0.007, 0.005, -0.002)));
    if (side < 0) lash.reverse();
    eye.add(new THREE.Mesh(line(side < 0 ? lash.reverse() : lash, 0.0032), ink));
    if (sleepy || gentle) {
      // A resting lid: skin over the top of the eye.
      const lid = new THREE.Mesh(ball(FINE, 1, [ew * 1.12, eh * (sleepy ? 0.62 : 0.4), 0.016], 1.2), mat(context, skinSpec(rig.skin, -0.02)));
      lid.position.set(0, eh * (sleepy ? 0.62 : 0.78), 0.003);
      eye.add(lid);
    }
    features.add(eye);
    // Shut or squeezed happy: a dark arc.
    const arcPoints: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (0.1 + 0.8 * (i / 8));
      arcPoints.push(new THREE.Vector3(Math.cos(a) * ew * 1.0, Math.sin(a) * eh * 0.5, 0));
    }
    const closed = new THREE.Group();
    closed.add(new THREE.Mesh(line(arcPoints, 0.0042), ink));
    onFace(closed, R, ex, eyeY - 0.004, 0.002);
    closed.visible = false;
    features.add(closed);
    eyes.push({ group: eye, look, closed, side });
  }

  // Brows: soft, hair-coloured, a little curved.
  type Brow = { holder: THREE.Group; turn: THREE.Group; y: number; z: number; side: -1 | 1 };
  const browList: Brow[] = [];
  for (const side of [-1, 1] as const) {
    const raise = cheeky && side === 1 ? 0.012 : 0;
    const by = eyeY + eh + 0.022 + raise;
    const holder = new THREE.Group();
    onFace(holder, R, side * 0.068, by, 0.002);
    const turn = new THREE.Group();
    turn.rotation.z = side * (sleepy ? -0.08 : gentle ? 0.06 : 0.1) - (raise ? 0.18 : 0);
    const pts = [-1, -0.33, 0.33, 1].map((u) => new THREE.Vector3(u * 0.02, -u * u * 0.004 + 0.002, 0));
    const b = new THREE.Mesh(line(pts, 0.0055), brow);
    b.scale.y = 1.25;
    turn.add(b);
    holder.add(turn);
    features.add(holder);
    browList.push({ holder, turn, y: holder.position.y, z: turn.rotation.z, side });
  }

  // Cheeks: a soft warmth that every tone shows, warmer when happy.
  const blushColor = new THREE.Color(rig.skin).lerp(new THREE.Color("#ff4f74"), 0.62);
  const blushMat = new THREE.MeshBasicMaterial({ color: blushColor, map: spot(), transparent: true, opacity: 0.5, depthWrite: false });
  blushMat.userData.own = true;
  const blushes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), blushMat);
    onFace(b, R, side * 0.1, -0.058, 0.004);
    b.renderOrder = 2;
    features.add(b);
    blushes.push(b);
  }

  if (art.trim === "freckles") {
    const dot = mat(context, art.glow ? { color: accent, emissive: accent, glow: 1.4, stuff: "plastic" } : { color: shade(rig.skin, -0.12), stuff: "skin" });
    const spots: [number, number][] = [
      [-0.11, -0.04], [-0.092, -0.052], [-0.118, -0.062], [-0.08, -0.036], [-0.1, -0.03],
      [0.11, -0.04], [0.092, -0.052], [0.118, -0.062], [0.08, -0.036], [0.1, -0.03],
    ];
    for (const [x, y] of spots) features.add(onFace(new THREE.Mesh(ball(FINE, 1, [0.0042, 0.0042, 0.0015], 0.5), dot), R, x, y, 0.0005));
  }
  if (art.trim === "paint") {
    for (const side of [-1, 1]) {
      for (const [i, color] of [art.colors.second ?? accent, accent].entries()) {
        const x = side * 0.112;
        const y = -0.034 - i * 0.02;
        const pts = [-1, 0, 1].map((u) => new THREE.Vector3(u * 0.016, 0, 0));
        const m = onFace(new THREE.Mesh(line(pts, 0.0045), mat(context, { color, stuff: "plastic", rough: 0.4 })), R, x, y, 0.001);
        m.rotateZ(side * 0.25);
        features.add(m);
      }
    }
  }

  // A small button nose.
  const nose = new THREE.Mesh(ball(FINE, 0.013, [1.25, 0.85, 0.9]), mat(context, skinSpec(rig.skin, 0.015)));
  onFace(nose, R, 0, -0.036, -0.004);
  features.add(nose);

  // The mouths: one shows at a time.
  const my = -0.074;
  const mouthAt = (m: THREE.Object3D, x = 0, y = my, lift = 0.0005) => {
    onFace(m, R, x, y, lift);
    m.visible = false;
    features.add(m);
    return m;
  };
  const arc = (w: number, sag: number, n = 8) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const u = (i / n) * 2 - 1;
      return new THREE.Vector3(u * w, -sag * (1 - u * u), 0);
    });
  const smileW = gentle || sleepy ? 0.019 : 0.023;
  const smile = mouthAt(new THREE.Mesh(line(arc(smileW, 0.011), 0.0035), ink));
  const openShape = (w: number, top: number, bottom: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w, 0);
    s.quadraticCurveTo(0, -top, w, 0);
    s.bezierCurveTo(w * 0.9, -bottom * 0.9, -w * 0.9, -bottom * 0.9, -w, 0);
    return s;
  };
  const grin = new THREE.Group();
  {
    const inside = new THREE.Mesh(puffed(FINE, openShape(0.026, 0.006, 0.03), 0.002, 0.0015), mouthInside);
    const upper = new THREE.Mesh(puffed(FINE, openShape(0.018, 0.004, 0.007), 0.001, 0.0008), teeth);
    upper.position.set(0, -0.003, 0.0022);
    const t = new THREE.Mesh(ball(FINE, 1, [0.012, 0.007, 0.003]), tongue);
    t.position.set(0, -0.017, 0.0018);
    grin.add(inside, upper, t);
    grin.rotation.z = cheeky ? -0.1 : 0;
  }
  mouthAt(grin, cheeky ? 0.004 : 0, my + 0.006);
  const open = new THREE.Group();
  {
    const inside = new THREE.Mesh(puffed(FINE, openShape(0.024, 0.004, 0.044), 0.002, 0.0015), mouthInside);
    const upper = new THREE.Mesh(puffed(FINE, openShape(0.017, 0.003, 0.006), 0.001, 0.0008), teeth);
    upper.position.set(0, -0.003, 0.0022);
    const t = new THREE.Mesh(ball(FINE, 1, [0.013, 0.009, 0.003]), tongue);
    t.position.set(0, -0.028, 0.0018);
    open.add(inside, upper, t);
  }
  mouthAt(open, 0, my + 0.008);
  const round = new THREE.Group();
  {
    const o = new THREE.Shape();
    o.absellipse(0, 0, 0.011, 0.014, 0, Math.PI * 2, false, 0);
    round.add(new THREE.Mesh(puffed(FINE, o, 0.002, 0.0016), mouthInside));
  }
  mouthAt(round, 0, my - 0.004);
  const flat = mouthAt(new THREE.Mesh(line(arc(0.016, 0.002, 4), 0.0034), ink), 0, my);
  const smirkPts = Array.from({ length: 9 }, (_, i) => {
    const u = i / 8;
    return new THREE.Vector3(-0.016 + u * 0.034, -0.008 * Math.sin(u * Math.PI * 0.9) + u * u * 0.008, 0);
  });
  const smirk = mouthAt(new THREE.Mesh(line(smirkPts, 0.0034), ink));
  const tongueOut = new THREE.Group();
  {
    const inside = new THREE.Mesh(puffed(FINE, openShape(0.022, 0.004, 0.022), 0.002, 0.0015), mouthInside);
    const t = new THREE.Mesh(ball(FINE, 1, [0.012, 0.016, 0.006]), tongue);
    t.position.set(0.003, -0.02, 0.006);
    tongueOut.add(inside, t);
  }
  mouthAt(tongueOut, 0, my + 0.006);
  const mouths = [smile, grin, open, round, flat, smirk, tongueOut];
  // Open mouths a size up: a cheer or a gasp reads across the room.
  for (const m of [grin, open, round, tongueOut]) m.scale.multiplyScalar(1.3);

  // Each moving piece of the face becomes one draw per material.
  for (const e of eyes) {
    bakeStatic(e.look);
    bakeStatic(e.group, new Set([e.look]));
  }
  for (const m of [grin, open, round, tongueOut]) bakeStatic(m);

  rig.face.rig = {
    set(f: Readonly<FaceState>) {
      const arcs = f.squint > 0.55;
      for (const e of eyes) {
        const blink = e.side < 0 ? f.blinkL : f.blinkR;
        const shut = Math.max(0, Math.min(1, blink));
        const wide = blink < 0 ? -blink * 0.6 : 0;
        const show = !arcs && shut < 0.9;
        e.group.visible = show;
        e.group.scale.set(1 + wide * 0.22, Math.max(0.1, (1 - shut) * (1 - 0.3 * f.squint)) * (1 + wide * 0.8), 1);
        e.closed.visible = !show;
        // Happy squeeze: the arc bows up; a blink: it bows down.
        e.closed.scale.y = arcs ? 1 : -0.7;
        e.look.position.set(Math.max(-1, Math.min(1, f.gazeX - e.side * f.cross)) * 0.0085, f.gazeY * 0.009, 0.009);
      }
      for (const b of browList) {
        const raise = b.side < 0 ? f.browL : f.browR;
        b.holder.position.y = b.y + raise * 0.014 - Math.max(0, -f.browKnit) * 0.005;
        b.turn.rotation.z = b.z - b.side * f.browKnit * 0.3;
      }
      for (const m of mouths) m.visible = false;
      let shown: THREE.Object3D;
      if (f.tongue > 0.5) shown = tongueOut;
      else if (f.round > 0.5) {
        shown = round;
        round.scale.setScalar(0.7 + 0.6 * f.open);
      } else if (f.open > 0.3 || f.wide > 0.5) {
        shown = open;
        open.scale.set(0.85 + 0.25 * f.wide, 0.5 + 0.7 * Math.max(f.open, f.wide * 0.6), 1);
      } else if (Math.abs(f.side) > 0.4) {
        shown = smirk;
        smirk.scale.x = f.side < 0 ? -1 : 1;
      } else if (f.smile < 0.2) shown = flat;
      else if ((cheeky || starEyes) && f.smile < 0.95) shown = grin;
      else if (f.smile > 0.85) {
        shown = grin;
      } else {
        shown = smile;
        smile.scale.set(0.8 + 0.35 * f.smile, 0.6 + 0.7 * f.smile, 1);
      }
      shown.visible = true;
      blushMat.opacity = 0.42 + 0.3 * Math.max(0, f.blush);
      for (const b of blushes) b.scale.setScalar(1 + 0.3 * Math.max(0, f.blush));
    },
  };
  rig.face.rig.set(neutralFace);
}
