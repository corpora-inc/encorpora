/**
 * The performer: one per avatar view. It turns the motion vocabulary into
 * bones every frame (docs/avatar.md, "Motion"):
 *
 * 1. the rest pose;
 * 2. the idle layer (breathing, weight shift, moods) under whatever
 *    reaction is playing, and the one fading out before it;
 * 3. forward kinematics for the spine, head and arms;
 * 4. IK: the feet stay planted wherever the hips go, and hands reach the
 *    places a gesture names;
 * 5. the eyes: the pointer, a gesture's target, the viewer or a wander,
 *    with the head following part of the way; blinks;
 * 6. secondary motion: hair, hats, wings and companions on springs.
 *
 * Reactions come from `cue` (chooser.ts). Unprompted idle moments come on
 * their own. Under reduced motion the body holds still and only the face
 * changes. Seeded: the same seed plays the same thing.
 */
import * as THREE from "three";
import type { Dangle, Puppet } from "../look";
import { Draw, slotAnchor, type Accent } from "./library";
import { choose, evaluate, knobsOf, soundsOf, type Reaction } from "./chooser";
import { clamp, follow, lerp, random } from "./curves";
import { Blinker, IdleClock, idlePose } from "./idle";
import { reach } from "./ik";
import {
  emptyFrame,
  faceKeys,
  neutralFace,
  sides,
  sign,
  type AnchorName,
  type Cue,
  type FaceState,
  type Focus,
  type Frame,
  type Side,
  type SoundCue,
} from "./types";

type Rest = { q: THREE.Quaternion; p: THREE.Vector3; s: THREE.Vector3 };
type Spring = {
  rest: THREE.Euler;
  restP: THREE.Vector3;
  x: number;
  z: number;
  vx: number;
  vz: number;
  o: THREE.Vector3;
  vo: THREE.Vector3;
  prev: THREE.Vector3;
  prevV: THREE.Vector3;
  ready: boolean;
  phase: number;
};

const HISTORY = 24;
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

export type Shot = { focus: Focus; orbit: number; push: number; active: boolean };

function mergeFrame(dst: Frame, src: Frame, scale: number) {
  if (scale <= 0) return;
  for (const [k, v] of Object.entries(src.pose) as [keyof Frame["pose"], number][])
    dst.pose[k] = (dst.pose[k] ?? 0) + v * scale;
  for (const side of sides) {
    const h = src.hands[side];
    if (!h) continue;
    const w = h.weight * scale;
    const before = dst.hands[side];
    if (!before || before.weight < w) dst.hands[side] = { ...h, weight: w };
  }
  if (src.faceWeight * scale > dst.faceWeight) {
    dst.face = { ...src.face };
    dst.faceWeight = src.faceWeight * scale;
  }
  if (src.gaze && (!dst.gaze || dst.gaze.weight < src.gaze.weight * scale))
    dst.gaze = { ...src.gaze, weight: src.gaze.weight * scale } as Frame["gaze"];
}

function clearFrame(f: Frame) {
  f.pose = {};
  f.hands = {};
  f.face = {};
  f.faceWeight = 0;
  f.gaze = undefined;
}

export class Performer {
  /** Under reduced motion: still, the face only. */
  reduced = false;
  /** Unprompted idle moments (off for still pictures). */
  moments = true;
  /** Hooks: a sound a reaction asks for; an accent to draw. */
  onSound: ((cue: SoundCue, reaction: Reaction) => void) | null = null;
  onAccent: ((accent: Accent, reaction: Reaction) => void) | null = null;
  readonly history: string[] = [];
  readonly flourishHistory: string[] = [];
  private puppet: Puppet | null = null;
  private readonly rest = new Map<THREE.Object3D, Rest>();
  private playing: { r: Reaction; start: number; last: number } | null = null;
  private fading: { r: Reaction; start: number; from: number } | null = null;
  private readonly clock: IdleClock;
  private readonly blinker: Blinker;
  private readonly seedBase: number;
  private count = 0;
  private start: number | null = null;
  private recent: { anchor: AnchorName; at: number } | null = null;
  private pointer: { at: THREE.Vector3; t: number } | null = null;
  private readonly wander = { at: new THREE.Vector3(), until: 0, viewer: true, r: random(1) };
  private headYaw = 0;
  private headPitch = 0;
  private eyeX = 0;
  private eyeY = 0;
  private readonly springs = new Map<Dangle, Spring>();
  private readonly footRest: Record<Side, THREE.Vector3> = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  private readonly frame = emptyFrame();
  private readonly layer = emptyFrame();
  private draw = new Draw(this.layer, { s: "L", o: "R", energy: 0, v: 0, friend: "L", recent: null });
  private readonly face: FaceState = { ...neutralFace };
  private lastT = 0;
  /** How high the child is off the floor this frame (a hop). */
  hop = 0;
  /** How far each hand is from where it reaches, this frame (metres;
   * tests). */
  readonly reachError: Record<Side, number> = { L: 0, R: 0 };

  constructor(seed = Math.floor(Math.random() * 2 ** 31)) {
    this.seedBase = seed >>> 0;
    this.clock = new IdleClock(this.seedBase);
    this.blinker = new Blinker(this.seedBase);
    this.wander.r = random(this.seedBase ^ 0x77a);
  }

  /** Move a new character (an outfit changed): the motion carries on. */
  attach(puppet: Puppet) {
    this.puppet = puppet;
    this.rest.clear();
    for (const bone of Object.values(puppet.bones))
      this.rest.set(bone, { q: bone.quaternion.clone(), p: bone.position.clone(), s: bone.scale.clone() });
    const root = puppet.bones.root;
    root.updateWorldMatrix(true, true);
    for (const side of sides) {
      const ankle = puppet.bones[`ankle${side}`];
      ankle.getWorldPosition(this.footRest[side]);
      root.worldToLocal(this.footRest[side]);
    }
    const old = new Map(this.springs);
    this.springs.clear();
    puppet.dangles.forEach((d, i) => {
      const before = [...old.entries()].find(([k]) => k.node.name && k.node.name === d.node.name)?.[1];
      this.springs.set(d, {
        rest: d.node.rotation.clone(),
        restP: d.node.position.clone(),
        x: before?.x ?? 0,
        z: before?.z ?? 0,
        vx: before?.vx ?? 0,
        vz: before?.vz ?? 0,
        o: before?.o.clone() ?? new THREE.Vector3(),
        vo: before?.vo.clone() ?? new THREE.Vector3(),
        prev: new THREE.Vector3(),
        prevV: new THREE.Vector3(),
        ready: false,
        phase: i * 1.7,
      });
    });
  }

  get current(): Reaction | null {
    return this.playing?.r ?? null;
  }

  /** Something happened: choose a reaction and play it. */
  cue(cue: Cue, t: number): Reaction {
    const seed = cue.seed ?? (Math.imul(this.seedBase ^ 0x9e3779b9, ++this.count) >>> 0);
    if (cue.slot && cue.kind !== "idle") this.recent = { anchor: slotAnchor(cue.slot, cue.shape), at: t };
    const visit = t - (this.start ?? t);
    const r = choose(
      { ...cue, seed },
      {
        history: this.history,
        flourishes: this.flourishHistory,
        reduced: this.reduced,
        friend: this.puppet?.friend ?? false,
        visit,
        recent: !!this.recent && t - this.recent.at < 40,
      },
    );
    this.play(r, t);
    return r;
  }

  play(r: Reaction, t: number) {
    if (this.playing && !this.playing.r.calm) this.fading = { r: this.playing.r, start: this.playing.start, from: t };
    this.playing = { r, start: t, last: -1e-6 };
    if (!r.calm) {
      this.history.push(r.gesture.id);
      this.flourishHistory.push(r.flourish.id);
      if (this.history.length > HISTORY) this.history.splice(0, this.history.length - HISTORY);
      if (this.flourishHistory.length > HISTORY) this.flourishHistory.splice(0, this.flourishHistory.length - HISTORY);
    }
    this.clock.hold(t + r.dur);
  }

  /** The pointer over the avatar, in world space (null: gone). */
  point(at: THREE.Vector3 | null, t: number) {
    if (!at) this.pointer = null;
    else if (this.pointer) {
      this.pointer.at.copy(at);
      this.pointer.t = t;
    } else this.pointer = { at: at.clone(), t };
  }

  /** What the camera should frame. */
  shot(t: number): Shot {
    const p = this.playing;
    if (!p || p.r.calm) return { focus: "full", orbit: 0, push: 0, active: false };
    const local = t - p.start;
    // Feet and legs are framed as the item lands, then the camera pulls
    // back to see the whole child act.
    const close = p.r.focus === "feet" || p.r.focus === "legs" ? Math.max(1.1, 0.45 * p.r.dur) : p.r.dur;
    return {
      focus: local < close ? p.r.focus : "full",
      orbit: p.r.orbit * Math.sin(Math.min(1, local / p.r.dur) * Math.PI),
      push: p.r.push,
      active: local < p.r.dur + 0.4,
    };
  }

  /** Pose the character for time `t`. */
  update(t: number, dt: number, camera: THREE.Camera) {
    const puppet = this.puppet;
    if (!puppet) return;
    this.start ??= t;
    this.resetBones();
    const f = this.frame;
    clearFrame(f);

    // Unprompted moments, now and then.
    if (!this.reduced && this.moments && !this.playing && t >= this.clock.next) {
      this.cue({ kind: "idle" }, t);
      this.clock.schedule(t + (this.playing ? (this.playing as { r: Reaction }).r.dur : 0));
    }

    let held = 0;
    const friendSide: Side = this.anchorSide("friend");
    const recent = this.recent && t - this.recent.at < 40 ? this.recent.anchor : null;
    if (this.playing) {
      const { r, start } = this.playing;
      const local = t - start;
      if (local > r.dur) {
        this.playing = null;
        this.clock.hold(t);
      } else {
        clearFrame(this.layer);
        held = evaluate(r, local, this.layer, knobsOf(r, friendSide, recent), this.draw);
        mergeFrame(f, this.layer, 1);
        this.emit(r, this.playing.last, local);
        this.playing.last = local;
      }
    }
    if (this.fading) {
      const { r, start, from } = this.fading;
      const out = 1 - Math.min(1, (t - from) / 0.28);
      if (out <= 0) this.fading = null;
      else {
        clearFrame(this.layer);
        const h = evaluate(r, t - start, this.layer, knobsOf(r, friendSide, recent), this.draw);
        mergeFrame(f, this.layer, out);
        held = Math.max(held, h * out);
      }
    }

    if (this.reduced) {
      // Still: the rest pose; the face says it.
      this.applyFace(puppet, f, t, 0, camera, true);
      puppet.bones.root.updateWorldMatrix(true, true);
      this.lastT = t;
      return;
    }

    idlePose(this.clock, t, f, 1 - 0.75 * held);
    this.applyBody(puppet, f, dt);
    this.applyFace(puppet, f, t, dt, camera, false);
    this.applyDangles(puppet, t, dt);
    this.lastT = t;
  }

  private emit(r: Reaction, from: number, to: number) {
    if (this.onSound) for (const [at, cue] of soundsOf(r)) if (at > from && at <= to) this.onSound(cue, r);
    if (this.onAccent) for (const a of r.accents) if (a.at * r.dur > from && a.at * r.dur <= to) this.onAccent(a, r);
  }

  private onHead(bone: THREE.Object3D) {
    const head = this.puppet?.bones.head;
    for (let node: THREE.Object3D | null = bone; node; node = node.parent) if (node === head) return true;
    return false;
  }

  private anchorSide(name: AnchorName): Side {
    const a = this.puppet?.anchors[name];
    if (!a || !this.puppet) return "L";
    tmpV.copy(a.at);
    let node: THREE.Object3D | null = a.bone;
    // Only the x of the anchor in the root's space matters.
    const root = this.puppet.bones.root;
    while (node && node !== root) {
      tmpV.applyMatrix4(node.matrix);
      node = node.parent;
    }
    return tmpV.x < 0 ? "L" : "R";
  }

  private resetBones() {
    for (const [bone, r] of this.rest) {
      bone.quaternion.copy(r.q);
      bone.position.copy(r.p);
      bone.scale.copy(r.s);
    }
  }

  private rot(bone: THREE.Object3D, x: number, y: number, z: number, order: THREE.EulerOrder = "XYZ") {
    if (!x && !y && !z) return;
    tmpE.set(x, y, z, order);
    bone.quaternion.multiply(tmpQ.setFromEuler(tmpE));
  }

  private applyBody(puppet: Puppet, f: Frame, _dt: number) {
    const P = f.pose;
    const g = (k: keyof typeof P) => P[k] ?? 0;
    const B = puppet.bones;
    // The whole child.
    B.root.position.x += g("root.x");
    B.root.position.y += g("root.y");
    this.hop = Math.max(0, g("root.y"));
    B.root.position.z += g("root.z");
    this.rot(B.root, 0, g("root.yaw"), 0);
    const sq = clamp(g("root.squash"), -0.2, 0.2);
    B.root.scale.multiply(tmpV.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5));
    // Hips, then a chest that keeps upright against a hip's roll.
    B.pelvis.position.x += g("hips.x");
    B.pelvis.position.y += g("hips.y");
    B.pelvis.position.z += g("hips.z");
    const roll = g("hips.roll");
    const turn = g("hips.turn");
    this.rot(B.pelvis, g("hips.pitch"), turn, -roll);
    this.rot(B.spine, g("spine.bend"), g("spine.twist") - 0.5 * turn, -g("spine.lean") + 0.75 * roll);
    // The head: the gaze's follow, then split over the neck and head.
    const nod = g("head.nod") - this.headPitch;
    const hturn = g("head.turn") + this.headYaw;
    const tilt = g("head.tilt");
    this.rot(B.neck, 0.4 * nod, 0.4 * hturn, -0.4 * tilt);
    this.rot(B.head, 0.6 * nod, 0.6 * hturn, -0.6 * tilt);
    // Arms.
    for (const side of sides) {
      const s = sign(side);
      this.rot(B[`shoulder${side}`], -g(`arm${side}.fwd`), s * g(`arm${side}.twist`), s * g(`arm${side}.out`), "ZXY");
      this.rot(B[`elbow${side}`], -g(`elbow${side}.bend`), 0, 0);
      this.rot(B[`hand${side}`], -g(`hand${side}.bend`), 0, s * g(`hand${side}.side`));
    }
    B.root.updateWorldMatrix(true, true);
    // Feet stay planted: IK from the hips to where each foot stands.
    B.root.getWorldQuaternion(tmpQ2);
    const forward = tmpV2.set(0, 0, 1).applyQuaternion(tmpQ2);
    for (const side of sides) {
      const s = sign(side);
      const pitch = g(`foot${side}.pitch`);
      const heel = pitch < 0 ? Math.sin(-pitch) * puppet.leg.foot * 0.55 : 0;
      const target = tmpV
        .copy(this.footRest[side])
        .add(tmpV3.set(s * g(`foot${side}.x`), g(`foot${side}.y`) + heel, g(`foot${side}.z`)))
        .applyMatrix4(B.root.matrixWorld);
      const pole = tmpV3.copy(forward).addScaledVector(X.clone().applyQuaternion(tmpQ2), s * 0.12);
      reach(B[`hip${side}`], B[`knee${side}`], puppet.leg.upper, puppet.leg.lower, target, pole, 1);
      // The foot lies flat, turned as the body is, toes up or down.
      const ankle = B[`ankle${side}`];
      ankle.parent!.updateWorldMatrix(true, false);
      ankle.parent!.getWorldQuaternion(tmpQ).invert();
      ankle.quaternion
        .copy(tmpQ)
        .multiply(tmpQ2)
        .multiply(new THREE.Quaternion().setFromAxisAngle(X, -pitch));
    }
    // Hands to the places a gesture names.
    this.reachError.L = this.reachError.R = 0;
    const hands = f.hands;
    if (hands.L || hands.R) {
      B.root.updateWorldMatrix(true, true);
      const targets: Partial<Record<Side, THREE.Vector3>> = {};
      // A big head is out of a short arm's reach: the head leans into the
      // hand and the shoulder lifts, as a child's do.
      let tilt = 0;
      let nod = 0;
      for (const side of sides) {
        const goal = hands[side];
        if (!goal || goal.weight <= 0.001) continue;
        const anchor = puppet.anchors[goal.anchor];
        const target = new THREE.Vector3().copy(anchor.at);
        if (goal.offset) target.add(tmpV3.set(goal.offset[0], goal.offset[1], goal.offset[2]));
        targets[side] = anchor.bone.localToWorld(target);
        if (goal.air || !this.onHead(anchor.bone)) continue;
        const shoulder = B[`shoulder${side}`].getWorldPosition(tmpV);
        const short = target.distanceTo(shoulder) - 0.96 * (puppet.arm.upper + puppet.arm.reach);
        if (short <= 0) continue;
        const k = Math.min(1, short / 0.12) * goal.weight;
        tilt += sign(side) * 0.4 * k;
        nod = Math.max(nod, 0.22 * k);
        B[`shoulder${side}`].position.y += 0.05 * k;
      }
      if (tilt || nod) {
        this.rot(B.neck, 0.4 * nod, 0, 0.4 * tilt);
        this.rot(B.head, 0.6 * nod, 0, 0.6 * tilt);
        B.root.updateWorldMatrix(true, true);
        // The head moved: so did the places on it.
        for (const side of sides) {
          const goal = hands[side];
          if (!goal || !targets[side]) continue;
          const anchor = puppet.anchors[goal.anchor];
          const target = targets[side]!.copy(anchor.at);
          if (goal.offset) target.add(tmpV3.set(goal.offset[0], goal.offset[1], goal.offset[2]));
          anchor.bone.localToWorld(target);
        }
      }
      B.spine.getWorldQuaternion(tmpQ);
      for (const side of sides) {
        const goal = hands[side];
        const target = targets[side];
        if (!goal || !target) continue;
        const s = sign(side);
        if (goal.air) {
          // Most of the way, elbow still bent.
          const shoulder = B[`shoulder${side}`].getWorldPosition(tmpV);
          const most = 0.9 * (puppet.arm.upper + puppet.arm.reach);
          if (target.distanceTo(shoulder) > most) target.sub(shoulder).setLength(most).add(shoulder);
        }
        const pole = tmpV2.set(s * 0.8, -0.55, -0.6).applyQuaternion(tmpQ);
        reach(B[`shoulder${side}`], B[`elbow${side}`], puppet.arm.upper, puppet.arm.reach, target, pole, -1, goal.weight);
        if (goal.weight > 0.995 && !goal.air) {
          B[`shoulder${side}`].updateWorldMatrix(false, true);
          this.reachError[side] = B[`elbow${side}`].localToWorld(tmpV.set(0, -puppet.arm.reach, 0)).distanceTo(target);
        }
      }
    }
    B.root.updateWorldMatrix(true, true);
  }

  /** Where the eyes look this frame, in world space. */
  private gazeTarget(puppet: Puppet, f: Frame, t: number, camera: THREE.Camera, out: THREE.Vector3) {
    const eyes = puppet.anchors.eyes;
    // The wander: mostly the viewer, sometimes somewhere near.
    if (t >= this.wander.until) {
      const r = this.wander.r;
      this.wander.viewer = r() < 0.55;
      this.wander.until = t + 0.7 + r() * 2.6;
      camera.updateMatrixWorld();
      this.wander.at.set((r() - 0.5) * 1.4, (r() - 0.4) * 0.8, 0).applyQuaternion(camera.quaternion);
      if (this.wander.viewer) this.wander.at.set(0, 0, 0);
    }
    camera.getWorldPosition(out).add(this.wander.at);
    if (this.pointer && t - this.pointer.t < 1.6) out.copy(this.pointer.at);
    const goal = f.gaze;
    if (goal && goal.weight > 0.001) {
      const g = tmpV3;
      if ("anchor" in goal) {
        const a = puppet.anchors[goal.anchor];
        a.bone.localToWorld(g.copy(a.at));
      } else if ("viewer" in goal) camera.getWorldPosition(g);
      else if ("hand" in goal) puppet.bones[`hand${goal.hand}`].getWorldPosition(g);
      else {
        eyes.bone.localToWorld(g.copy(eyes.at));
        puppet.bones.root.getWorldQuaternion(tmpQ);
        g.add(tmpV2.set(goal.dir[0] * 1.6, goal.dir[1] * 1.2, 1.4).applyQuaternion(tmpQ));
      }
      out.lerp(g, Math.min(1, goal.weight));
    }
    return out;
  }

  private applyFace(puppet: Puppet, f: Frame, t: number, dt: number, camera: THREE.Camera, still: boolean) {
    const face = this.face;
    Object.assign(face, neutralFace);
    const w = Math.min(1, f.faceWeight);
    if (w > 0) for (const k of faceKeys) if (f.face[k] !== undefined) face[k] = lerp(neutralFace[k], f.face[k]!, w);
    if (!still) {
      const eyes = puppet.anchors.eyes;
      const target = this.gazeTarget(puppet, f, t, camera, new THREE.Vector3());
      const from = eyes.bone.localToWorld(tmpV.copy(eyes.at));
      const dir = tmpV2.copy(target).sub(from);
      // The head follows part of the way (next frame: no fight with IK).
      const neck = puppet.bones.neck;
      neck.getWorldQuaternion(tmpQ).invert();
      const inNeck = tmpV3.copy(dir).applyQuaternion(tmpQ);
      const yaw = clamp(Math.atan2(inNeck.x, Math.max(0.05, inNeck.z)), -1.2, 1.2);
      const pitch = Math.atan2(inNeck.y, Math.hypot(inNeck.x, inNeck.z));
      this.headYaw = follow(this.headYaw, clamp(yaw * 0.5, -0.55, 0.55), 0.2, dt);
      this.headPitch = follow(this.headPitch, clamp(pitch * 0.4, -0.3, 0.3), 0.22, dt);
      // The eyes do the rest, fast.
      eyes.bone.getWorldQuaternion(tmpQ).invert();
      const inHead = dir.applyQuaternion(tmpQ);
      const ex = clamp(Math.atan2(inHead.x, Math.max(0.05, inHead.z)) / 0.5, -1, 1);
      const ey = clamp(Math.atan2(inHead.y, Math.hypot(inHead.x, inHead.z)) / 0.42, -1, 1);
      if (Math.hypot(ex - this.eyeX, ey - this.eyeY) > 0.7) this.blinker.trigger(t);
      this.eyeX = follow(this.eyeX, ex, 0.03, dt);
      this.eyeY = follow(this.eyeY, ey, 0.03, dt);
      face.gazeX = clamp(face.gazeX + this.eyeX, -1, 1);
      face.gazeY = clamp(face.gazeY + this.eyeY, -1, 1);
      // A little life in the face between reactions.
      face.smile = clamp(face.smile + 0.06 * Math.sin(t * 0.37 + this.clock.phase[7]!) * (1 - w), 0, 1);
      const blink = this.blinker.at(t);
      face.blinkL = Math.max(face.blinkL, blink);
      face.blinkR = Math.max(face.blinkR, blink);
    }
    puppet.face.set(face);
  }

  private applyDangles(puppet: Puppet, t: number, dt: number) {
    if (dt <= 0) return;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (const d of puppet.dangles) {
      const s = this.springs.get(d);
      const parent = d.node.parent;
      if (!s || !parent) continue;
      parent.updateWorldMatrix(true, false);
      const pw = parent.localToWorld(tmpV.copy(s.restP));
      if (!s.ready) {
        s.prev.copy(pw);
        s.prevV.set(0, 0, 0);
        s.ready = true;
      }
      const v = tmpV2.copy(pw).sub(s.prev).divideScalar(dt);
      const a = tmpV3.copy(v).sub(s.prevV).divideScalar(dt);
      if (a.length() > 30) a.setLength(30);
      s.prev.copy(pw);
      s.prevV.copy(v);
      parent.getWorldQuaternion(tmpQ).invert();
      a.applyQuaternion(tmpQ);
      const k = d.stiffness;
      const c = d.damping;
      if (d.kind === "swing") {
        const g = tmpV.set(0, -1, 0).applyQuaternion(tmpQ);
        const hang = d.hang ?? 0;
        const breeze = 0.025 * Math.sin(t * 1.3 + s.phase);
        const tx = -hang * Math.atan2(g.z, -g.y) + breeze;
        const tz = hang * Math.atan2(g.x, -g.y) + 0.6 * breeze * Math.cos(t * 0.9 + s.phase);
        for (let i = 0; i < steps; i++) {
          s.vx += (-k * (s.x - tx) - c * s.vx + d.gain * a.z) * h;
          s.vz += (-k * (s.z - tz) - c * s.vz - d.gain * a.x) * h;
          s.x += s.vx * h;
          s.z += s.vz * h;
        }
        const limit = d.limit ?? 0.6;
        s.x = clamp(s.x, -limit, limit);
        s.z = clamp(s.z, -limit, limit);
        d.node.rotation.set(s.rest.x + s.x, s.rest.y, s.rest.z + s.z);
      } else {
        for (let i = 0; i < steps; i++) {
          s.vo.addScaledVector(s.o, -k * h).addScaledVector(s.vo, -c * h).addScaledVector(a, -d.gain * h);
          s.o.addScaledVector(s.vo, h);
        }
        const limit = d.limit ?? 0.2;
        if (s.o.length() > limit) s.o.setLength(limit);
        d.node.position.copy(s.restP).add(s.o);
      }
    }
    void Y;
  }
}
