/**
 * The reaction library (docs/avatar.md, "Motion"). A reaction is composed
 * from layers that multiply:
 *
 * - a **gesture**: what the body does, aware of what changed (new shoes are
 *   looked at and tapped, a hat is tipped, hair is shaken out, a friend is
 *   greeted, a place is looked round, a new face gets a mirror moment);
 * - a **flourish**: a bob, a hop, a spin, a jump, more as rarity rises;
 * - an **expression** held on the face;
 * - **accents**: light and particles;
 * - a **camera** move: what it frames, an orbit, a push in;
 * - **sound cues**: hook points, no audio here.
 *
 * Gestures are written as curves over their own progress `p` (0..1) into a
 * `Frame` (types.ts). Hands reach named places on the body by IK, so a hat
 * is adjusted wherever this hair puts it. Pure: no three.js.
 */
import type { Slot } from "../../rewards/catalog";
import { arc, bump, env, ramp, taps, waves } from "./curves";
import { expressions, type Expression } from "./faces";
import {
  other,
  sign,
  type AccentKind,
  type AnchorName,
  type Channel,
  type FaceState,
  type Focus,
  type Frame,
  type Side,
  type SoundCue,
} from "./types";

/** Where a gesture belongs: a slot, `any` (anything new), a tap, a spin
 * let go, or an idle moment. */
export type Pool = Slot | "any" | "tap" | "spin" | "idle";

export type Knobs = {
  /** The leading hand and foot, and the other. */
  s: Side;
  o: Side;
  /** Energy 0 (a common try-on) to 5 (a legendary purchase). */
  energy: number;
  /** 0..1, fixed per play: small differences between two plays. */
  v: number;
  /** The side a companion floats on. */
  friend: Side;
  /** The place on the body of the newest item, for a glance. */
  recent: AnchorName | null;
};

export type Gesture = {
  readonly id: string;
  readonly name: string;
  readonly pools: readonly Pool[];
  /** The energies it suits, inclusive. */
  readonly energy: readonly [number, number];
  /** Seconds. */
  readonly dur: number;
  readonly weight?: number;
  readonly focus?: Focus;
  readonly faces?: readonly Expression[];
  /** Only for items of these shapes (accessories worn differently). */
  readonly shapes?: readonly string[];
  /** Idle moments: not before this many seconds into a visit. */
  readonly after?: number;
  /** Needs a companion, or a recent item to glance at. */
  readonly needs?: "friend" | "recent";
  readonly cues?: readonly (readonly [number, SoundCue])[];
  play(x: Draw): void;
};

/** What a gesture writes with. */
export class Draw {
  p = 0;
  constructor(
    public f: Frame,
    public k: Knobs,
  ) {}
  get s() {
    return this.k.s;
  }
  get o() {
    return this.k.o;
  }
  /** -1 or +1 for the leading side. */
  get sg() {
    return sign(this.k.s);
  }
  add(channel: Channel, value: number) {
    this.f.pose[channel] = (this.f.pose[channel] ?? 0) + value;
  }
  arm(side: Side, a: { out?: number; fwd?: number; twist?: number; bend?: number; hand?: number }, w = 1) {
    if (a.out) this.add(`arm${side}.out`, a.out * w);
    if (a.fwd) this.add(`arm${side}.fwd`, a.fwd * w);
    if (a.twist) this.add(`arm${side}.twist`, a.twist * w);
    if (a.bend) this.add(`elbow${side}.bend`, a.bend * w);
    if (a.hand) this.add(`hand${side}.bend`, a.hand * w);
  }
  foot(side: Side, a: { x?: number; y?: number; z?: number; pitch?: number }, w = 1) {
    if (a.x) this.add(`foot${side}.x`, a.x * w);
    if (a.y) this.add(`foot${side}.y`, a.y * w);
    if (a.z) this.add(`foot${side}.z`, a.z * w);
    if (a.pitch) this.add(`foot${side}.pitch`, a.pitch * w);
  }
  /** A hand to a place, `offset` in that place's bone space. */
  reach(side: Side, anchor: AnchorName, w: number, offset?: readonly [number, number, number], air = false) {
    if (w <= 0.001) return;
    const before = this.f.hands[side];
    if (before && before.weight >= w) return;
    this.f.hands[side] = { anchor, weight: Math.min(1, w), offset, air };
  }
  look(target: AnchorName | "viewer", w: number) {
    if (w <= 0.001 || (this.f.gaze && this.f.gaze.weight >= w)) return;
    this.f.gaze = target === "viewer" ? { viewer: true, weight: w } : { anchor: target, weight: w };
  }
  lookHand(side: Side, w: number) {
    if (w <= 0.001 || (this.f.gaze && this.f.gaze.weight >= w)) return;
    this.f.gaze = { hand: side, weight: w };
  }
  dir(x: number, y: number, w: number) {
    if (w <= 0.001 || (this.f.gaze && this.f.gaze.weight >= w)) return;
    this.f.gaze = { dir: [x, y], weight: w };
  }
  face(e: Expression | Partial<FaceState>, w: number) {
    if (w <= 0.001) return;
    const values = typeof e === "string" ? expressions[e] : e;
    Object.assign(this.f.face, values);
    this.f.faceWeight = Math.max(this.f.faceWeight, Math.min(1, w));
  }
  /** A crouch: the hips drop and the knees bend by IK. */
  crouch(d: number) {
    this.add("hips.y", -d);
  }
  hop(h: number) {
    this.add("root.y", h);
  }
}

const L: Side = "L";
const R: Side = "R";
const both = (fn: (side: Side, sg: number) => void) => {
  fn(L, -1);
  fn(R, 1);
};
const anchor = (prefix: "temple" | "ear" | "cheek" | "collar" | "hem" | "hip" | "knee" | "foot", side: Side) =>
  `${prefix}${side}` as AnchorName;

/** A held weight: in over the first part, out over the last. */
const held = (p: number, a = 0.08, b = 0.25, c = 0.75, d = 0.95) => env(p, a, b, c, d);

/* ---------- gestures ---------- */

export const gestures: readonly Gesture[] = [
  /* Shoes: looked at, tapped, shown off. */
  {
    id: "shoes.admire",
    name: "Bends to admire the new shoes",
    pools: ["shoes"],
    energy: [0, 5],
    dur: 2.5,
    focus: "feet",
    faces: ["delight", "wow", "proud"],
    play(x) {
      const w = held(x.p, 0.05, 0.28, 0.72, 0.95);
      x.add("spine.bend", 0.32 * w);
      x.add("head.nod", 0.32 * w);
      x.crouch(0.035 * w);
      x.add("hips.z", -0.035 * w);
      both((s, sg) => x.reach(s, anchor("knee", s), 0.85 * w, [sg * 0.01, 0.05, 0.07]));
      x.look(anchor("foot", x.s), w);
      x.foot(x.s, { pitch: 0.35 * bump(x.p, 0.42, 0.72), z: 0.03 * w });
    },
  },
  {
    id: "shoes.toe-tap",
    name: "Taps a toe, hand on hip",
    pools: ["shoes"],
    energy: [0, 4],
    dur: 2.2,
    focus: "feet",
    faces: ["proud", "cool", "delight"],
    cues: [[0.3, "tap"], [0.5, "tap"], [0.7, "tap"]],
    play(x) {
      const w = held(x.p);
      x.reach(x.o, anchor("hip", x.o), w, [sign(x.o) * 0.02, 0.02, 0]);
      x.foot(x.s, { z: 0.06, x: 0.03 }, w);
      x.foot(x.s, { pitch: 0.5 * taps(x.p, 0.2, 0.8, 3) });
      x.add("hips.x", -x.sg * 0.025 * w);
      x.add("hips.roll", x.sg * 0.05 * w);
      x.add("spine.bend", 0.12 * w);
      x.add("head.nod", 0.2 * w);
      x.look(anchor("foot", x.s), w);
    },
  },
  {
    id: "shoes.heel-click",
    name: "Jumps and clicks the heels",
    pools: ["shoes"],
    energy: [2, 5],
    dur: 1.9,
    focus: "feet",
    faces: ["beam", "delight"],
    cues: [[0.28, "hop"], [0.45, "tap"], [0.64, "land"]],
    play(x) {
      const p = x.p;
      x.crouch(0.07 * bump(p, 0.04, 0.3) + 0.05 * bump(p, 0.6, 0.8));
      x.hop(0.2 * arc(p, 0.28, 0.64));
      const tuck = bump(p, 0.32, 0.6);
      both((s) => x.foot(s, { x: -0.05 * tuck, y: 0.05 * tuck, z: -0.03 * tuck }));
      x.add("root.squash", 0.05 * bump(p, 0.28, 0.4) - 0.07 * bump(p, 0.62, 0.76));
      both((s) => x.arm(s, { out: 0.8, fwd: 0.3 }, bump(p, 0.22, 0.7)));
      x.look("viewer", held(p));
    },
  },
  {
    id: "shoes.stomp",
    name: "Stomps to test the new soles",
    pools: ["shoes"],
    energy: [1, 5],
    dur: 2.1,
    focus: "feet",
    faces: ["determined", "beam"],
    cues: [[0.25, "tap"], [0.45, "tap"], [0.65, "tap"], [0.85, "tap"]],
    play(x) {
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? x.o : x.s;
        const lift = bump(x.p, 0.08 + i * 0.2, 0.27 + i * 0.2);
        x.foot(side, { y: 0.09 * lift, z: 0.02 * lift });
        x.add("hips.x", sign(other(side)) * 0.022 * lift);
        x.arm(side, { fwd: -0.35 }, lift);
        x.arm(other(side), { fwd: 0.35, bend: 0.4 }, lift);
        x.add("root.squash", -0.03 * bump(x.p, 0.2 + i * 0.2, 0.3 + i * 0.2));
      }
      const w = held(x.p);
      x.add("spine.bend", 0.12 * w);
      x.add("head.nod", 0.2 * w);
      x.look(anchor("foot", x.s), w);
    },
  },
  {
    id: "shoes.kick-back",
    name: "Kicks a heel up behind and looks back at it",
    pools: ["shoes"],
    energy: [0, 5],
    dur: 2.3,
    focus: "feet",
    faces: ["cool", "wink", "proud"],
    play(x) {
      const w = held(x.p, 0.1, 0.32, 0.72, 0.94);
      x.foot(x.s, { y: 0.15, z: -0.12, pitch: -0.6 }, w);
      x.add("hips.x", -x.sg * 0.035 * w);
      x.reach(x.o, anchor("hip", x.o), w, [sign(x.o) * 0.02, 0.02, 0]);
      x.arm(x.s, { out: 0.7, fwd: -0.2 }, w);
      x.add("spine.twist", x.sg * 0.25 * w);
      x.add("head.turn", x.sg * 0.35 * w);
      x.look(anchor("foot", x.s), w);
    },
  },
  {
    id: "shoes.jog",
    name: "Jogs on the spot",
    pools: ["shoes"],
    energy: [1, 5],
    dur: 2.1,
    focus: "feet",
    faces: ["determined", "beam"],
    cues: [[0.2, "tap"], [0.35, "tap"], [0.5, "tap"], [0.65, "tap"]],
    play(x) {
      const w = held(x.p, 0.05, 0.18, 0.82, 0.95);
      const ph = x.p * Math.PI * 9;
      const a = Math.sin(ph);
      x.foot(L, { y: 0.08 * Math.max(0, a), z: 0.03 * Math.max(0, a) }, w);
      x.foot(R, { y: 0.08 * Math.max(0, -a), z: 0.03 * Math.max(0, -a) }, w);
      x.hop(0.018 * Math.abs(a) * w);
      x.arm(L, { fwd: 0.7 * a, bend: 1.3 }, w);
      x.arm(R, { fwd: -0.7 * a, bend: 1.3 }, w);
      x.add("spine.twist", 0.08 * a * w);
      x.look("viewer", w);
    },
  },
  {
    id: "shoes.tiptoe",
    name: "Rises on tiptoe, arms out for balance",
    pools: ["shoes"],
    energy: [0, 4],
    dur: 2.5,
    focus: "feet",
    faces: ["curious", "delight"],
    play(x) {
      const w = held(x.p);
      both((s) => x.foot(s, { pitch: -0.55 }, w));
      x.hop(0.04 * w);
      const wob = waves(x.p, 0.25, 0.85, 2);
      both((s) => x.arm(s, { out: 0.95 + 0.18 * wob * sign(s) }, w));
      x.add("spine.lean", 0.07 * wob * w);
      x.look(anchor("foot", x.s), w * (1 - ramp(x.p, 0.45, 0.6)));
      x.look("viewer", w * 0.8);
    },
  },
  {
    id: "shoes.glide",
    name: "Glides side to side on the new soles",
    pools: ["shoes"],
    energy: [2, 5],
    dur: 2.5,
    focus: "feet",
    faces: ["cool", "smug"],
    cues: [[0.25, "swish"], [0.5, "swish"], [0.75, "swish"]],
    play(x) {
      const w = held(x.p, 0.05, 0.15, 0.85, 0.97);
      const slide = waves(x.p, 0.08, 0.92, 2);
      x.add("root.x", 0.1 * slide * w);
      x.add("hips.roll", -0.06 * slide * w);
      both((s) => x.foot(s, { pitch: 0.3 * Math.max(0, slide * sign(s)) }, w));
      both((s) => x.arm(s, { out: 0.45 + 0.2 * slide * sign(s), bend: 0.6 }, w));
      x.add("head.tilt", 0.1 * slide * w);
      x.look("viewer", w);
    },
  },

  /* Hats: adjusted, tipped, patted. */
  {
    id: "hat.adjust",
    name: "Adjusts the hat with both hands",
    pools: ["headwear"],
    energy: [0, 4],
    dur: 2.2,
    focus: "head",
    faces: ["proud", "cool", "delight"],
    cues: [[0.35, "pat"]],
    play(x) {
      const w = held(x.p, 0.08, 0.3, 0.72, 0.94);
      const wig = waves(x.p, 0.3, 0.68, 2);
      both((s, sg) => x.reach(s, anchor("temple", s), w, [sg * 0.03, 0.01 + 0.015 * wig * sg, 0.02]));
      x.add("head.tilt", 0.1 * wig * w);
      x.add("head.nod", -0.06 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "hat.tip",
    name: "Tips the hat with a little bow",
    pools: ["headwear"],
    energy: [0, 5],
    dur: 2.1,
    focus: "head",
    faces: ["wink", "proud"],
    cues: [[0.4, "swish"]],
    play(x) {
      const w = held(x.p, 0.05, 0.25, 0.7, 0.9);
      const bow = bump(x.p, 0.3, 0.65);
      x.reach(x.s, anchor("temple", x.s), w, [-x.sg * 0.01, 0.0 + 0.02 * bow, 0.07]);
      x.add("head.nod", 0.25 * bow);
      x.add("spine.bend", 0.14 * bow);
      x.face({ blinkR: 1, side: 0.6 }, bump(x.p, 0.45, 0.8));
      x.look("viewer", w);
    },
  },
  {
    id: "hat.pat",
    name: "Pats the top of the hat",
    pools: ["headwear"],
    energy: [0, 3],
    dur: 1.9,
    focus: "head",
    faces: ["delight", "giggle"],
    cues: [[0.42, "pat"], [0.62, "pat"]],
    play(x) {
      const w = held(x.p);
      const pat = taps(x.p, 0.3, 0.75, 2);
      x.reach(x.s, anchor("temple", x.s), w, [0, 0.02 + 0.03 * pat, -0.01]);
      x.add("head.nod", 0.06 * pat);
      x.add("head.tilt", -x.sg * 0.08 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "hat.peek",
    name: "Hides under the brim, then pops up",
    pools: ["headwear"],
    energy: [1, 5],
    dur: 2.4,
    focus: "head",
    faces: ["beam", "tongue"],
    cues: [[0.58, "pop"]],
    play(x) {
      const hide = env(x.p, 0.05, 0.22, 0.45, 0.58);
      x.add("head.nod", 0.5 * hide - 0.15 * bump(x.p, 0.55, 0.82));
      x.add("spine.bend", 0.2 * hide);
      both((s, sg) => x.reach(s, anchor("temple", s), hide, [sg * 0.03, 0.03, 0.03]));
      x.hop(0.05 * arc(x.p, 0.55, 0.75));
      x.face({ blinkL: 1, blinkR: 1, smile: 0.4 }, hide);
      x.look("viewer", ramp(x.p, 0.5, 0.6));
    },
  },
  {
    id: "hat.salute",
    name: "A crisp salute, chin up",
    pools: ["headwear"],
    energy: [0, 4],
    dur: 1.9,
    focus: "head",
    faces: ["proud", "determined"],
    cues: [[0.15, "tap"]],
    play(x) {
      const w = held(x.p, 0.04, 0.14, 0.75, 0.95);
      x.reach(x.s, anchor("temple", x.s), w, [-x.sg * 0.01, -0.01, 0.06]);
      x.add("spine.bend", -0.08 * w);
      x.add("head.nod", -0.1 * w);
      both((s) => x.foot(s, { x: -0.025 }, w));
      x.look("viewer", w);
    },
  },
  {
    id: "hat.model",
    name: "Hands on the hat, turns to show each side",
    pools: ["headwear", "hair"],
    energy: [0, 5],
    dur: 2.7,
    focus: "head",
    faces: ["cool", "proud", "smug"],
    play(x) {
      const w = held(x.p);
      both((s, sg) => x.reach(s, anchor("temple", s), w * 0.9, [sg * 0.03, 0.02, 0.01]));
      const turn = 0.42 * (ramp(x.p, 0.15, 0.32) - 2 * ramp(x.p, 0.45, 0.62) + ramp(x.p, 0.75, 0.9)) * x.sg;
      x.add("head.turn", turn);
      x.add("spine.twist", turn * 0.6);
      x.look("viewer", w);
    },
  },

  /* Hair: shaken out, patted, flipped. */
  {
    id: "hair.shake",
    name: "Shakes the hair out",
    pools: ["hair"],
    energy: [0, 5],
    dur: 1.9,
    focus: "head",
    faces: ["giggle", "beam"],
    cues: [[0.2, "swish"]],
    play(x) {
      const w = held(x.p, 0.05, 0.15, 0.65, 0.8);
      x.add("head.turn", 0.45 * waves(x.p, 0.12, 0.68, 3) * w);
      x.add("head.tilt", 0.18 * waves(x.p, 0.12, 0.68, 3, 1.2) * w);
      x.add("spine.twist", 0.08 * waves(x.p, 0.12, 0.68, 3) * w);
      x.face({ blinkL: 1, blinkR: 1 }, w);
      x.add("head.nod", -0.1 * bump(x.p, 0.68, 0.98));
      x.look("viewer", ramp(x.p, 0.65, 0.75));
    },
  },
  {
    id: "hair.pat",
    name: "Pats the side of the new hair",
    pools: ["hair"],
    energy: [0, 3],
    dur: 2.0,
    focus: "head",
    faces: ["delight", "proud"],
    cues: [[0.42, "pat"], [0.62, "pat"]],
    play(x) {
      const w = held(x.p);
      const pat = taps(x.p, 0.3, 0.75, 2);
      x.reach(x.s, anchor("ear", x.s), w, [x.sg * (0.03 + 0.03 * pat), 0.05, 0]);
      x.add("head.tilt", -x.sg * 0.12 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "hair.flip",
    name: "Tosses the head and sweeps the hair back",
    pools: ["hair"],
    energy: [1, 5],
    dur: 2.1,
    focus: "head",
    faces: ["smug", "cool"],
    cues: [[0.35, "swish"]],
    play(x) {
      const toss = bump(x.p, 0.25, 0.6);
      x.add("head.nod", -0.28 * toss);
      x.add("head.tilt", x.sg * 0.25 * toss);
      x.reach(x.s, anchor("ear", x.s), env(x.p, 0.05, 0.2, 0.32, 0.5), [x.sg * 0.03, 0.03, 0.02]);
      x.arm(x.s, { out: 1.2, fwd: 0.3 }, bump(x.p, 0.33, 0.8));
      x.face({ blinkL: 1, blinkR: 1 }, toss);
      x.look("viewer", ramp(x.p, 0.6, 0.7));
    },
  },
  {
    id: "hair.tuck",
    name: "Tucks a strand behind the ear, a little shy",
    pools: ["hair"],
    energy: [0, 2],
    dur: 2.3,
    focus: "head",
    faces: ["shy"],
    play(x) {
      const w = held(x.p);
      const z = 0.05 - 0.08 * ramp(x.p, 0.3, 0.6);
      x.reach(x.s, anchor("ear", x.s), w, [x.sg * 0.02, 0.01, z]);
      x.add("head.tilt", x.sg * 0.12 * w);
      x.add("head.nod", 0.1 * w);
      x.dir(-x.sg * 0.4, -0.5, w * (1 - ramp(x.p, 0.7, 0.85)));
      x.look("viewer", w * 0.7);
    },
  },
  {
    id: "hair.fluff",
    name: "Fluffs the hair up with both hands",
    pools: ["hair"],
    energy: [0, 4],
    dur: 2.2,
    focus: "head",
    faces: ["beam", "giggle"],
    cues: [[0.35, "pat"], [0.5, "pat"], [0.65, "pat"]],
    play(x) {
      const w = held(x.p);
      const up = taps(x.p, 0.25, 0.75, 3);
      both((s, sg) => x.reach(s, anchor("ear", s), w, [sg * 0.04, 0.07 + 0.04 * up, -0.01]));
      x.add("head.nod", 0.05 * up);
      x.add("root.squash", 0.02 * up);
      x.look("viewer", w);
    },
  },
  {
    id: "hair.wonder",
    name: "Touches the new hair and looks up at it",
    pools: ["hair", "headwear"],
    energy: [0, 5],
    dur: 2.4,
    focus: "head",
    faces: ["wow", "delight"],
    cues: [[0.3, "wow"]],
    play(x) {
      const w = held(x.p);
      x.reach(x.s, "crown", w * 0.85, [x.sg * 0.07, 0.02, 0.02]);
      x.dir(x.sg * 0.3, 1, w * (1 - ramp(x.p, 0.7, 0.82)));
      x.add("head.nod", -0.14 * w);
      x.look("viewer", w * 0.6);
    },
  },

  /* Tops: tugged proudly, brushed off, twirled in. */
  {
    id: "top.tug",
    name: "A proud tug at the hem, chest out",
    pools: ["top"],
    energy: [0, 4],
    dur: 2.2,
    focus: "torso",
    faces: ["proud", "determined", "cool"],
    cues: [[0.45, "swish"]],
    play(x) {
      const w = held(x.p);
      const tug = bump(x.p, 0.35, 0.7);
      both((s, sg) => x.reach(s, anchor("hem", s), w, [sg * 0.015, -0.01 - 0.03 * tug, 0.04]));
      x.add("spine.bend", -0.14 * tug);
      x.add("head.nod", -0.12 * tug);
      x.add("root.squash", 0.03 * tug);
      x.look("viewer", w);
    },
  },
  {
    id: "top.brush",
    name: "Brushes off a shoulder",
    pools: ["top"],
    energy: [0, 4],
    dur: 2.1,
    focus: "torso",
    faces: ["cool", "smug"],
    cues: [[0.4, "swish"], [0.62, "swish"]],
    play(x) {
      const w = held(x.p);
      const so = sign(x.o);
      x.reach(x.s, anchor("collar", x.o), w, [so * 0.07 * taps(x.p, 0.25, 0.75, 2), 0.01, 0.05]);
      x.add("head.turn", so * 0.3 * w);
      x.add("head.nod", 0.12 * w);
      x.look(anchor("collar", x.o), w * (1 - ramp(x.p, 0.7, 0.85)));
      x.look("viewer", w * 0.7);
    },
  },
  {
    id: "top.twirl",
    name: "Twirls to show the whole top",
    pools: ["top", "bottom"],
    energy: [1, 5],
    dur: 2.1,
    focus: "torso",
    faces: ["beam", "bliss"],
    cues: [[0.2, "whoosh"]],
    play(x) {
      const p = x.p;
      x.add("root.yaw", x.sg * Math.PI * 2 * ramp(p, 0.12, 0.78));
      both((s) => x.arm(s, { out: 0.95, fwd: 0.15 }, bump(p, 0.08, 0.88)));
      x.crouch(0.035 * bump(p, 0.02, 0.14) + 0.03 * bump(p, 0.76, 0.9));
      x.hop(0.035 * bump(p, 0.14, 0.76));
      x.look("viewer", ramp(p, 0.75, 0.85));
    },
  },
  {
    id: "top.present",
    name: "Opens the arms and looks down at the new top",
    pools: ["top", "build"],
    energy: [0, 5],
    dur: 2.4,
    focus: "torso",
    faces: ["wow", "beam"],
    play(x) {
      const w = held(x.p);
      both((s) => x.arm(s, { out: 1.0, fwd: 0.4, twist: 0.25 }, w));
      x.look("chest", w * (1 - ramp(x.p, 0.5, 0.62)));
      x.add("head.nod", 0.25 * w * (1 - ramp(x.p, 0.5, 0.62)));
      x.add("spine.bend", -0.1 * ramp(x.p, 0.55, 0.7) * w);
      x.look("viewer", w * 0.8);
    },
  },
  {
    id: "top.chest-pat",
    name: "Pats the chest, proud",
    pools: ["top", "any"],
    energy: [0, 3],
    dur: 2.0,
    focus: "torso",
    faces: ["proud", "delight"],
    cues: [[0.4, "pat"], [0.6, "pat"]],
    play(x) {
      const w = held(x.p);
      x.reach(x.s, "heart", w, [0, 0, 0.02 + 0.04 * taps(x.p, 0.3, 0.7, 2)]);
      x.add("spine.bend", -0.08 * w);
      x.add("head.nod", -0.1 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "top.collar-pop",
    name: "Pops the collar",
    pools: ["top"],
    energy: [1, 5],
    dur: 2.0,
    focus: "torso",
    faces: ["smug", "cool"],
    cues: [[0.5, "swish"]],
    play(x) {
      const w = held(x.p);
      const flick = bump(x.p, 0.42, 0.62);
      both((s, sg) => x.reach(s, anchor("collar", s), w, [sg * 0.02, 0.02 + 0.05 * flick, 0.03]));
      x.add("head.nod", -0.15 * flick);
      x.add("head.tilt", x.sg * 0.08 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "top.shimmy",
    name: "A shoulder shimmy",
    pools: ["top", "any"],
    energy: [1, 5],
    dur: 2.0,
    focus: "torso",
    faces: ["giggle", "beam"],
    cues: [[0.3, "giggle"]],
    play(x) {
      const w = held(x.p, 0.05, 0.15, 0.85, 0.95);
      const sh = waves(x.p, 0.12, 0.88, 4);
      x.add("spine.twist", 0.22 * sh * w);
      both((s) => x.arm(s, { out: 0.3, bend: 1.1 }, w));
      x.crouch(0.03 * w);
      x.add("head.tilt", -0.06 * sh * w);
      x.look("viewer", w);
    },
  },

  /* Bottoms. */
  {
    id: "bottom.hands-hips",
    name: "Hands on hips, a nod of approval at the legs",
    pools: ["bottom"],
    energy: [0, 4],
    dur: 2.3,
    focus: "legs",
    faces: ["proud", "delight"],
    play(x) {
      const w = held(x.p);
      both((s, sg) => x.reach(s, anchor("hip", s), w, [sg * 0.02, 0.02, 0]));
      const down = 1 - ramp(x.p, 0.65, 0.8);
      x.add("head.nod", (0.3 + 0.08 * taps(x.p, 0.35, 0.65, 2)) * w * down);
      x.add("spine.bend", 0.12 * w * down);
      x.look(anchor("knee", x.s), w * down);
      x.look("viewer", w * 0.8);
    },
  },
  {
    id: "bottom.knee-bounce",
    name: "Bounces at the knees",
    pools: ["bottom", "any"],
    energy: [0, 4],
    dur: 2.0,
    focus: "legs",
    faces: ["delight", "beam"],
    cues: [[0.3, "hop"], [0.5, "hop"], [0.7, "hop"]],
    play(x) {
      const w = held(x.p, 0.05, 0.15, 0.85, 0.95);
      const b = taps(x.p, 0.1, 0.9, 4);
      x.crouch(0.055 * b * w);
      both((s) => x.arm(s, { fwd: 0.25 * waves(x.p, 0.1, 0.9, 4), bend: 0.5 }, w));
      x.add("head.nod", 0.04 * b);
      x.look("viewer", w);
    },
  },
  {
    id: "bottom.hip-sway",
    name: "Sways the hips side to side",
    pools: ["bottom"],
    energy: [0, 5],
    dur: 2.4,
    focus: "legs",
    faces: ["cool", "bliss"],
    cues: [[0.3, "swish"], [0.7, "swish"]],
    play(x) {
      const w = held(x.p);
      const sw = waves(x.p, 0.08, 0.92, 2);
      x.add("hips.x", 0.045 * sw * w);
      x.add("hips.roll", 0.1 * sw * w);
      x.add("spine.lean", -0.08 * sw * w);
      both((s) => x.arm(s, { out: 0.45, bend: 0.4 }, w));
      x.add("head.tilt", 0.08 * sw * w);
      x.look("viewer", w);
    },
  },
  {
    id: "bottom.lunge",
    name: "Steps into a lunge to show the fit",
    pools: ["bottom", "shoes"],
    energy: [2, 5],
    dur: 2.3,
    focus: "legs",
    faces: ["determined", "proud"],
    cues: [[0.25, "tap"]],
    play(x) {
      const w = held(x.p, 0.08, 0.3, 0.7, 0.92);
      x.foot(x.s, { z: 0.2, x: 0.02 }, w);
      x.foot(x.o, { z: -0.05 }, w);
      x.crouch(0.1 * w);
      x.add("hips.z", 0.07 * w);
      x.reach(x.s, anchor("hip", x.s), w, [-sign(x.s) * 0.02, -0.07, 0.1]);
      x.reach(x.o, anchor("hip", x.o), w, [sign(x.o) * 0.02, 0.02, 0]);
      x.add("spine.bend", 0.08 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "bottom.twist",
    name: "Twists at the hips, arms out",
    pools: ["bottom"],
    energy: [0, 5],
    dur: 2.2,
    focus: "legs",
    faces: ["bliss", "beam"],
    cues: [[0.3, "swish"], [0.6, "swish"]],
    play(x) {
      const w = held(x.p);
      const tw = waves(x.p, 0.1, 0.9, 2);
      x.add("hips.turn", 0.38 * tw * w);
      x.add("spine.twist", -0.22 * tw * w);
      both((s) => x.arm(s, { out: 0.75 }, w));
      x.look("viewer", w);
    },
  },

  /* Extras, worn differently: glasses on the face, packs and wings on the
   * back, a scarf at the neck. */
  {
    id: "extra.glasses-push",
    name: "Pushes the glasses up, very smart",
    pools: ["accessory"],
    shapes: ["glasses-round", "glasses-square", "visor"],
    energy: [0, 4],
    dur: 2.0,
    focus: "head",
    faces: ["cool", "proud"],
    cues: [[0.5, "tap"]],
    play(x) {
      const w = held(x.p, 0.08, 0.3, 0.68, 0.9);
      x.reach(x.s, "eyes", w, [x.sg * 0.06, 0.02 * bump(x.p, 0.38, 0.62), 0.03]);
      x.add("head.nod", -0.06 * bump(x.p, 0.4, 0.7));
      x.look("viewer", w);
    },
  },
  {
    id: "extra.peek-over",
    name: "Peers over the glasses",
    pools: ["accessory"],
    shapes: ["glasses-round", "glasses-square"],
    energy: [0, 3],
    dur: 2.3,
    focus: "head",
    faces: ["curious", "smug"],
    play(x) {
      const w = held(x.p);
      x.add("head.nod", 0.24 * w);
      x.dir(0, 0.85, w);
      x.reach(x.s, "eyes", w * 0.8, [x.sg * 0.07, -0.02, 0.06]);
      x.face({ browL: 1, browR: 1 }, w);
    },
  },
  {
    id: "extra.straps",
    name: "Thumbs in the straps, rocking on the heels",
    pools: ["accessory"],
    shapes: ["backpack"],
    energy: [0, 4],
    dur: 2.3,
    focus: "torso",
    faces: ["proud", "delight"],
    play(x) {
      const w = held(x.p);
      both((s, sg) => x.reach(s, anchor("collar", s), w, [sg * 0.05, -0.06, 0.03]));
      const rock = waves(x.p, 0.2, 0.85, 2);
      both((s) => x.foot(s, { pitch: 0.28 * rock }, w));
      x.hop(0.012 * Math.abs(rock) * w);
      x.look("viewer", w);
    },
  },
  {
    id: "extra.show-back",
    name: "Turns round to show what's on the back",
    pools: ["accessory"],
    shapes: ["backpack", "wings"],
    energy: [0, 5],
    dur: 3.0,
    focus: "torso",
    faces: ["proud", "wink"],
    cues: [[0.12, "whoosh"], [0.66, "whoosh"]],
    play(x) {
      const turn = env(x.p, 0.08, 0.35, 0.62, 0.9);
      x.add("root.yaw", x.sg * Math.PI * turn);
      x.add("head.turn", -x.sg * 0.7 * bump(x.p, 0.3, 0.68));
      x.add("spine.twist", -x.sg * 0.25 * bump(x.p, 0.3, 0.68));
      x.look("viewer", ramp(x.p, 0.3, 0.4));
    },
  },
  {
    id: "extra.flutter",
    name: "Shrugs and hops to flutter the wings",
    pools: ["accessory"],
    shapes: ["wings"],
    energy: [1, 5],
    dur: 2.3,
    focus: "torso",
    faces: ["wow", "bliss"],
    cues: [[0.25, "sparkle"], [0.55, "sparkle"]],
    play(x) {
      const w = held(x.p);
      const f = waves(x.p, 0.1, 0.9, 4);
      both((s) => x.arm(s, { out: 0.35 + 0.25 * f, fwd: -0.15 }, w));
      x.hop(0.05 * taps(x.p, 0.15, 0.85, 3));
      x.dir(0, 0.6, w * 0.5);
    },
  },
  {
    id: "extra.snuggle",
    name: "Snuggles into the scarf",
    pools: ["accessory"],
    shapes: ["scarf"],
    energy: [0, 4],
    dur: 2.4,
    focus: "head",
    faces: ["bliss", "love"],
    cues: [[0.3, "hum"]],
    play(x) {
      const w = held(x.p);
      x.add("head.nod", 0.25 * w);
      both((s, sg) => x.reach(s, anchor("collar", s), w, [sg * 0.02, 0.04, 0.04]));
      x.add("hips.roll", 0.05 * waves(x.p, 0.2, 0.9, 1.5) * w);
      x.add("head.tilt", 0.1 * waves(x.p, 0.2, 0.9, 1.5) * w);
    },
  },

  /* Friends: greeted. */
  {
    id: "friend.wave",
    name: "Waves hello to the new friend",
    pools: ["companion"],
    energy: [0, 5],
    dur: 2.3,
    focus: "friend",
    faces: ["beam", "delight"],
    needs: "friend",
    play(x) {
      const w = held(x.p);
      const f = x.k.friend;
      const sf = sign(f);
      x.reach(f, anchor("temple", f), w, [sf * (0.2 + 0.06 * waves(x.p, 0.25, 0.85, 3)), 0.1, 0.08], true);
      x.add("spine.twist", sf * 0.15 * w);
      x.look("friend", w);
    },
  },
  {
    id: "friend.offer",
    name: "Holds out a hand for the friend",
    pools: ["companion"],
    energy: [0, 4],
    dur: 2.5,
    focus: "friend",
    faces: ["delight", "love"],
    needs: "friend",
    play(x) {
      const w = held(x.p, 0.1, 0.35, 0.72, 0.95);
      const f = x.k.friend;
      x.arm(f, { out: 0.85, fwd: 0.6, bend: 0.5, hand: -0.4, twist: -0.6 }, w);
      x.add("spine.twist", sign(f) * 0.12 * w);
      x.look("friend", w);
    },
  },
  {
    id: "friend.giggle",
    name: "Giggles with the friend",
    pools: ["companion"],
    energy: [0, 4],
    dur: 2.2,
    focus: "friend",
    faces: ["giggle"],
    needs: "friend",
    cues: [[0.3, "giggle"]],
    play(x) {
      const w = held(x.p);
      both((s, sg) => x.reach(s, "mouth", w, [sg * 0.03, -0.025, 0.04]));
      x.add("spine.bend", (0.06 + 0.035 * waves(x.p, 0.2, 0.85, 6)) * w);
      x.add("head.turn", sign(x.k.friend) * 0.3 * w);
      x.look("friend", w);
    },
  },
  {
    id: "friend.high-five",
    name: "A jumping high five with the friend",
    pools: ["companion"],
    energy: [1, 5],
    dur: 1.9,
    focus: "friend",
    faces: ["beam"],
    needs: "friend",
    cues: [[0.38, "clap"]],
    play(x) {
      const f = x.k.friend;
      const w = env(x.p, 0.05, 0.28, 0.48, 0.66);
      x.reach(f, "friend", w, [-sign(f) * 0.08, 0.02, 0.05], true);
      x.crouch(0.05 * bump(x.p, 0.05, 0.25));
      x.hop(0.07 * arc(x.p, 0.22, 0.48));
      x.look("friend", held(x.p));
    },
  },

  /* Auras: awe. */
  {
    id: "aura.awe",
    name: "Lifts the arms in awe of the glow",
    pools: ["aura"],
    energy: [0, 5],
    dur: 3.0,
    focus: "wide",
    faces: ["wow", "bliss"],
    cues: [[0.25, "wow"]],
    play(x) {
      const w = ramp(x.p, 0.08, 0.55) * (1 - ramp(x.p, 0.85, 1));
      both((s) => x.arm(s, { out: 1.3, fwd: 0.35 }, w));
      x.dir(0, 1, w);
      x.add("head.nod", -0.3 * w);
      x.add("spine.bend", -0.1 * w);
    },
  },
  {
    id: "aura.power",
    name: "A power pose, then arms high",
    pools: ["aura", "build"],
    energy: [2, 5],
    dur: 2.6,
    focus: "wide",
    faces: ["determined", "beam"],
    cues: [[0.5, "pop"]],
    play(x) {
      const w = held(x.p);
      both((s) => x.foot(s, { x: 0.07 }, w));
      x.crouch(0.05 * w);
      const up = ramp(x.p, 0.45, 0.62);
      both((s) => x.arm(s, { out: 0.5 + 2.0 * up, fwd: 0.2 * up, bend: 1.5 * (1 - up) }, w));
      x.add("root.squash", 0.04 * up * w);
      x.look("viewer", w);
    },
  },
  {
    id: "aura.float",
    name: "Rises on tiptoe, eyes closed, arms floating",
    pools: ["aura", "background"],
    energy: [0, 5],
    dur: 3.0,
    focus: "wide",
    faces: ["bliss"],
    cues: [[0.3, "hum"]],
    play(x) {
      const w = held(x.p, 0.05, 0.3, 0.75, 0.95);
      both((s) => x.foot(s, { pitch: -0.5 }, w));
      x.hop((0.05 + 0.015 * Math.sin(x.p * 12)) * w);
      both((s, sg) => x.arm(s, { out: 0.8 + 0.15 * waves(x.p, 0.1, 0.9, 1.5, sg), fwd: 0.15 }, w));
      x.add("head.nod", -0.12 * w);
    },
  },

  /* Places: a look round. */
  {
    id: "place.look-around",
    name: "Looks all round the new place",
    pools: ["background"],
    energy: [0, 5],
    dur: 3.0,
    focus: "wide",
    faces: ["curious", "wow", "delight"],
    play(x) {
      const w = held(x.p);
      const turn = Math.sin(x.p * Math.PI * 2) * x.sg;
      x.add("head.turn", 0.6 * turn * w);
      x.add("spine.twist", 0.25 * turn * w);
      x.add("head.nod", -0.15 * bump(x.p, 0.4, 0.6));
      x.dir(turn, 0.25 + 0.4 * bump(x.p, 0.4, 0.6), w);
    },
  },
  {
    id: "place.shade-eyes",
    name: "Shades the eyes and scans the horizon",
    pools: ["background"],
    energy: [0, 5],
    dur: 2.8,
    focus: "wide",
    faces: ["curious", "delight"],
    play(x) {
      const w = held(x.p);
      x.reach(x.s, "brow", w, [x.sg * 0.02, 0.03, 0.1], true);
      const turn = waves(x.p, 0.2, 0.85, 1) * x.sg;
      x.add("head.turn", 0.45 * turn * w);
      x.add("spine.twist", 0.25 * turn * w);
      x.dir(turn * 0.8, 0.1, w);
    },
  },
  {
    id: "place.point",
    name: "Points at something far off",
    pools: ["background", "aura"],
    energy: [1, 5],
    dur: 2.4,
    focus: "wide",
    faces: ["wow", "beam"],
    cues: [[0.3, "wow"]],
    play(x) {
      const w = held(x.p, 0.1, 0.28, 0.72, 0.92);
      x.arm(x.s, { fwd: 1.25, out: 0.45, bend: -0.1 }, w);
      x.add("spine.twist", x.sg * 0.22 * w);
      x.add("head.turn", x.sg * 0.3 * w);
      x.dir(x.sg * 0.7, 0.25, w);
      x.hop(0.03 * arc(x.p, 0.25, 0.4));
    },
  },
  {
    id: "place.breathe",
    name: "Takes in the air with a deep breath",
    pools: ["background"],
    energy: [0, 3],
    dur: 3.0,
    focus: "wide",
    faces: ["bliss"],
    cues: [[0.25, "hum"]],
    play(x) {
      const w = held(x.p);
      const breath = bump(x.p, 0.15, 0.8);
      both((s) => x.arm(s, { out: 0.65, fwd: 0.25 }, w));
      x.add("spine.bend", -0.13 * breath);
      x.add("root.squash", 0.03 * breath);
      x.add("head.nod", -0.15 * breath);
    },
  },

  /* A mirror moment: the face, the skin, the body. */
  {
    id: "mirror.hand-mirror",
    name: "Holds up a hand like a mirror and checks each side",
    pools: ["face", "skin", "hair"],
    energy: [0, 5],
    dur: 2.6,
    focus: "head",
    faces: ["delight", "proud"],
    play(x) {
      const w = held(x.p);
      x.reach(x.s, "eyes", w, [x.sg * 0.06, -0.02, 0.27], true);
      x.arm(x.s, { hand: 0.6 }, w);
      x.add("head.turn", 0.25 * waves(x.p, 0.3, 0.85, 1.5) * w);
      x.lookHand(x.s, w);
    },
  },
  {
    id: "mirror.cheeks",
    name: "Hands to the cheeks, delighted",
    pools: ["face", "skin"],
    energy: [0, 5],
    dur: 2.2,
    focus: "head",
    faces: ["love", "beam"],
    cues: [[0.3, "giggle"]],
    play(x) {
      const w = held(x.p);
      const squish = taps(x.p, 0.3, 0.7, 2);
      both((s, sg) => x.reach(s, anchor("cheek", s), w, [sg * (0.01 - 0.012 * squish), -0.01, 0.0]));
      x.add("head.tilt", 0.1 * waves(x.p, 0.2, 0.9, 1) * w);
      x.look("viewer", w);
    },
  },
  {
    id: "mirror.frame",
    name: "Frames the face with both hands and winks",
    pools: ["face"],
    energy: [0, 5],
    dur: 2.2,
    focus: "head",
    faces: ["wink", "beam"],
    cues: [[0.45, "pop"]],
    play(x) {
      const w = held(x.p, 0.08, 0.28, 0.75, 0.94);
      both((s, sg) => x.reach(s, anchor("cheek", s), w, [sg * 0.12, 0.05, 0.12], true));
      x.add("head.tilt", x.sg * 0.15 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "mirror.flex",
    name: "Flexes both arms",
    pools: ["build", "any"],
    energy: [0, 5],
    dur: 2.2,
    focus: "torso",
    faces: ["determined", "beam"],
    cues: [[0.35, "pop"]],
    play(x) {
      const w = held(x.p, 0.05, 0.25, 0.75, 0.95);
      const pump = taps(x.p, 0.3, 0.75, 2);
      both((s) => x.arm(s, { out: 1.35, twist: 1.45, bend: 1.8 + 0.3 * pump }, w));
      x.add("root.squash", 0.03 * w);
      x.add("head.turn", x.sg * 0.25 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "mirror.arm-look",
    name: "Holds an arm up and turns the hand over to look",
    pools: ["skin"],
    energy: [0, 5],
    dur: 2.5,
    focus: "torso",
    faces: ["wow", "delight"],
    play(x) {
      const w = held(x.p);
      x.arm(x.s, { fwd: 1.05, out: 0.2, bend: 0.9, twist: 0.9 * waves(x.p, 0.25, 0.85, 1.5) }, w);
      x.lookHand(x.s, w);
    },
  },
  {
    id: "mirror.turn",
    name: "Turns a little each way to see the new look",
    pools: ["build", "skin", "any"],
    energy: [0, 5],
    dur: 2.5,
    focus: "full",
    faces: ["proud", "delight"],
    play(x) {
      const w = held(x.p);
      x.add("root.yaw", 0.65 * waves(x.p, 0.1, 0.9, 1) * x.sg);
      x.reach(x.o, anchor("hip", x.o), w * 0.8, [sign(x.o) * 0.02, 0.02, 0]);
      x.look("viewer", w);
    },
  },

  /* Anything new. */
  {
    id: "any.clap",
    name: "Claps",
    pools: ["any", "tap"],
    energy: [0, 5],
    dur: 2.0,
    focus: "full",
    faces: ["beam", "delight"],
    cues: [[0.35, "clap"], [0.5, "clap"], [0.65, "clap"]],
    play(x) {
      const w = held(x.p, 0.05, 0.2, 0.8, 0.95);
      const shut = taps(x.p, 0.25, 0.8, 3);
      both((s, sg) => x.reach(s, "chest", w, [sg * (0.025 + 0.06 * (1 - shut)), 0.07, 0.17]));
      x.crouch(0.015 * shut * w);
      x.look("viewer", w);
    },
  },
  {
    id: "any.fist-pump",
    name: "A fist pump",
    pools: ["any"],
    energy: [1, 5],
    dur: 1.9,
    focus: "full",
    faces: ["determined", "beam"],
    cues: [[0.45, "pop"]],
    play(x) {
      const w = held(x.p, 0.05, 0.2, 0.75, 0.92);
      const pump = taps(x.p, 0.25, 0.75, 2);
      x.arm(x.s, { out: 0.35, fwd: 0.4 + 0.5 * pump, bend: 1.8 - 0.4 * pump }, w);
      x.crouch(0.03 * pump);
      x.add("head.nod", 0.08 * pump);
      x.look("viewer", w);
    },
  },
  {
    id: "any.thumbs-up",
    name: "Thumbs up and a wink",
    pools: ["any"],
    energy: [0, 4],
    dur: 1.9,
    focus: "full",
    faces: ["wink", "proud"],
    cues: [[0.3, "pop"]],
    play(x) {
      const w = held(x.p, 0.05, 0.22, 0.75, 0.94);
      x.arm(x.s, { fwd: 0.95, out: 0.25, bend: 1.1, twist: 1.2 }, w);
      x.add("head.tilt", x.sg * 0.12 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "any.nod",
    name: "Happy little nods",
    pools: ["any", "idle"],
    energy: [0, 2],
    dur: 1.6,
    focus: "full",
    faces: ["delight"],
    play(x) {
      x.add("head.nod", 0.16 * taps(x.p, 0.1, 0.75, 3));
      x.crouch(0.01 * taps(x.p, 0.1, 0.75, 3));
      x.look("viewer", held(x.p));
    },
  },
  {
    id: "any.victory",
    name: "Both arms up in a V",
    pools: ["any"],
    energy: [2, 5],
    dur: 2.0,
    focus: "full",
    faces: ["beam"],
    cues: [[0.3, "hop"]],
    play(x) {
      const w = held(x.p, 0.05, 0.25, 0.75, 0.95);
      both((s) => x.arm(s, { out: 2.45, fwd: 0.25 }, w));
      x.hop(0.07 * arc(x.p, 0.2, 0.5));
      x.add("head.nod", -0.15 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "any.dance",
    name: "A little side-step dance",
    pools: ["any", "tap"],
    energy: [1, 5],
    dur: 2.8,
    focus: "full",
    faces: ["beam", "bliss"],
    cues: [[0.25, "hum"]],
    play(x) {
      const w = held(x.p, 0.05, 0.15, 0.85, 0.95);
      const step = waves(x.p, 0.05, 0.95, 2);
      const beat = waves(x.p, 0.05, 0.95, 4);
      x.add("hips.x", 0.05 * step * w);
      x.foot(L, { y: 0.04 * Math.max(0, beat) }, w);
      x.foot(R, { y: 0.04 * Math.max(0, -beat) }, w);
      both((s, sg) => x.arm(s, { out: 0.55 + 0.3 * beat * sg, bend: 0.9 }, w));
      x.add("head.tilt", 0.12 * beat * w);
      x.look("viewer", w);
    },
  },
  {
    id: "any.bow",
    name: "A bow, hand to heart",
    pools: ["any"],
    energy: [0, 5],
    dur: 2.3,
    focus: "full",
    faces: ["delight", "proud"],
    cues: [[0.4, "swish"]],
    play(x) {
      const bow = bump(x.p, 0.22, 0.78);
      x.reach(x.s, "heart", held(x.p), [0, 0, 0.03]);
      x.add("spine.bend", 0.55 * bow);
      x.add("head.nod", 0.3 * bow);
      x.add("hips.z", -0.04 * bow);
      x.arm(x.o, { out: 0.55, fwd: -0.2 }, bow);
      x.look("viewer", 1 - bow);
    },
  },
  {
    id: "any.giggle",
    name: "Giggles behind both hands",
    pools: ["any", "tap"],
    energy: [0, 4],
    dur: 2.1,
    focus: "head",
    faces: ["giggle"],
    cues: [[0.3, "giggle"]],
    play(x) {
      const w = held(x.p);
      both((s, sg) => x.reach(s, "mouth", w, [sg * 0.035, -0.02, 0.055]));
      x.add("spine.bend", (0.08 + 0.04 * waves(x.p, 0.2, 0.85, 6)) * w);
      x.hop(0.01 * taps(x.p, 0.2, 0.85, 5));
      x.look("viewer", w);
    },
  },

  /* A tap on the avatar. */
  {
    id: "tap.wave",
    name: "Waves at the viewer",
    pools: ["tap"],
    energy: [0, 5],
    dur: 2.0,
    focus: "full",
    faces: ["beam", "delight"],
    play(x) {
      const w = held(x.p, 0.05, 0.22, 0.78, 0.95);
      x.reach(x.s, anchor("temple", x.s), w, [x.sg * (0.17 + 0.06 * waves(x.p, 0.2, 0.85, 3)), 0.12, 0.1], true);
      x.add("head.tilt", -x.sg * 0.1 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "tap.ticklish",
    name: "Ticklish: wriggles and giggles",
    pools: ["tap"],
    energy: [0, 5],
    dur: 1.9,
    focus: "full",
    faces: ["giggle"],
    cues: [[0.1, "giggle"]],
    play(x) {
      const w = held(x.p, 0.02, 0.12, 0.8, 0.95);
      x.add("hips.roll", 0.1 * waves(x.p, 0.05, 0.85, 6) * w);
      x.add("spine.twist", 0.16 * waves(x.p, 0.05, 0.85, 5) * w);
      both((s, sg) => x.reach(s, "belly", w, [sg * 0.05, 0, 0.05]));
      x.crouch(0.03 * w);
    },
  },
  {
    id: "tap.startle",
    name: "Startled, then laughs",
    pools: ["tap"],
    energy: [0, 5],
    dur: 2.0,
    focus: "full",
    faces: ["giggle"],
    cues: [[0.02, "hop"], [0.4, "giggle"]],
    play(x) {
      const jump = arc(x.p, 0, 0.22);
      x.hop(0.07 * jump);
      both((s) => x.arm(s, { out: 1.1, bend: 0.8 }, bump(x.p, 0, 0.4)));
      x.face("startle", 1 - ramp(x.p, 0.25, 0.35));
      x.look("viewer", held(x.p));
    },
  },
  {
    id: "tap.peekaboo",
    name: "Peekaboo",
    pools: ["tap"],
    energy: [0, 5],
    dur: 2.3,
    focus: "head",
    faces: ["beam"],
    cues: [[0.56, "pop"]],
    play(x) {
      const hide = env(x.p, 0.04, 0.2, 0.46, 0.56);
      both((s, sg) => x.reach(s, "eyes", hide, [sg * 0.04, 0, 0.09]));
      both((s) => x.arm(s, { out: 1.25, fwd: 0.3 }, bump(x.p, 0.52, 0.9)));
      x.add("head.nod", 0.12 * hide);
      x.face({ blinkL: 1, blinkR: 1, smile: 0.9 }, hide);
      x.hop(0.03 * arc(x.p, 0.54, 0.7));
      x.look("viewer", 1);
    },
  },
  {
    id: "tap.pose",
    name: "Strikes a pose",
    pools: ["tap", "any"],
    energy: [0, 5],
    dur: 2.1,
    focus: "full",
    faces: ["wink", "smug"],
    cues: [[0.2, "pop"]],
    play(x) {
      const w = held(x.p, 0.05, 0.18, 0.78, 0.95);
      x.reach(x.o, anchor("hip", x.o), w, [sign(x.o) * 0.02, 0.02, 0]);
      x.arm(x.s, { out: 2.3, fwd: 0.3, bend: 0.3 }, w);
      x.add("hips.x", x.sg * 0.035 * w);
      x.add("hips.roll", x.sg * 0.08 * w);
      x.add("head.tilt", -x.sg * 0.14 * w);
      x.look("viewer", w);
    },
  },
  {
    id: "tap.boop",
    name: "Booped: goes cross-eyed, then laughs",
    pools: ["tap"],
    energy: [0, 5],
    dur: 1.8,
    focus: "head",
    faces: ["giggle"],
    cues: [[0.02, "pop"], [0.5, "giggle"]],
    play(x) {
      x.add("head.nod", -0.22 * bump(x.p, 0, 0.3));
      x.add("spine.bend", -0.06 * bump(x.p, 0, 0.3));
      x.face({ cross: 1, round: 0.6, open: 0.3, smile: 0, browL: 0.8, browR: 0.8 }, env(x.p, 0.02, 0.08, 0.38, 0.48));
      x.look("viewer", held(x.p));
    },
  },
  {
    id: "tap.spin",
    name: "A quick happy spin",
    pools: ["tap"],
    energy: [1, 5],
    dur: 1.6,
    focus: "full",
    faces: ["beam"],
    cues: [[0.05, "whoosh"]],
    play(x) {
      x.add("root.yaw", x.sg * Math.PI * 2 * ramp(x.p, 0.05, 0.72));
      x.hop(0.08 * arc(x.p, 0.08, 0.6));
      both((s) => x.arm(s, { out: 0.9 }, bump(x.p, 0.05, 0.8)));
      x.look("viewer", ramp(x.p, 0.7, 0.8));
    },
  },
  {
    id: "tap.shy",
    name: "Shy: hands behind the back, toe in the ground",
    pools: ["tap", "idle"],
    energy: [0, 2],
    dur: 2.4,
    focus: "full",
    faces: ["shy"],
    cues: [[0.2, "giggle"]],
    play(x) {
      const w = held(x.p);
      both((s) => x.arm(s, { fwd: -0.45, out: 0.12, bend: 0.5 }, w));
      x.foot(x.s, { pitch: -0.35, z: 0.03 }, w);
      x.add("hips.roll", 0.05 * waves(x.p, 0.1, 0.9, 1.5) * w);
      x.add("head.nod", 0.16 * w);
      x.dir(x.sg * 0.3, -0.45, w * (1 - bump(x.p, 0.55, 0.75)));
      x.look("viewer", w * 0.7);
    },
  },
  {
    id: "tap.hello",
    name: "Hops and waves with both hands",
    pools: ["tap"],
    energy: [1, 5],
    dur: 1.9,
    focus: "full",
    faces: ["beam"],
    cues: [[0.1, "hop"]],
    play(x) {
      const w = held(x.p, 0.02, 0.15, 0.75, 0.92);
      both((s, sg) => x.reach(s, anchor("temple", s), w, [sg * (0.14 + 0.05 * waves(x.p, 0.15, 0.8, 3, sg)), 0.14, 0.12], true));
      x.hop(0.06 * arc(x.p, 0.05, 0.3));
      x.look("viewer", w);
    },
  },

  /* A fast spin let go. */
  {
    id: "spin.dizzy",
    name: "Dizzy after a spin",
    pools: ["spin"],
    energy: [0, 5],
    dur: 2.4,
    focus: "full",
    faces: ["tongue"],
    cues: [[0.1, "giggle"]],
    play(x) {
      const fade = 1 - ramp(x.p, 0.55, 0.95);
      const sway = waves(x.p, 0, 0.95, 2.5);
      x.add("head.tilt", 0.28 * sway * fade);
      x.add("spine.lean", 0.1 * sway * fade);
      x.add("hips.x", 0.03 * sway * fade);
      both((s) => x.arm(s, { out: 0.7 }, fade));
      both((s) => x.foot(s, { x: 0.04 }, fade));
      x.face({ cross: 0.7, gazeY: 0.3 }, fade);
    },
  },
  {
    id: "spin.whee",
    name: "Arms out, enjoying the spin",
    pools: ["spin"],
    energy: [0, 5],
    dur: 2.0,
    focus: "full",
    faces: ["beam", "bliss"],
    cues: [[0.05, "wow"]],
    play(x) {
      const w = held(x.p, 0, 0.15, 0.7, 0.95);
      both((s) => x.arm(s, { out: 1.25, fwd: 0.1 }, w));
      x.add("head.nod", -0.2 * w);
      x.add("spine.lean", 0.08 * waves(x.p, 0.5, 0.95, 1.5));
    },
  },

  /* Idle moments: unprompted, spaced irregularly (idle.ts). */
  {
    id: "idle.stretch",
    name: "A big stretch",
    pools: ["idle"],
    energy: [0, 5],
    dur: 3.0,
    focus: "full",
    after: 20,
    cues: [[0.3, "yawn"]],
    play(x) {
      const up = env(x.p, 0.1, 0.38, 0.62, 0.86);
      both((s) => x.arm(s, { out: 2.65, fwd: 0.25 }, up));
      both((s) => x.foot(s, { pitch: -0.3 }, up));
      x.add("root.squash", 0.04 * up);
      x.hop(0.02 * up);
      x.add("spine.bend", -0.1 * up);
      x.face({ blinkL: 1, blinkR: 1, round: 0.5, open: 0.5, smile: 0.3 }, up);
    },
  },
  {
    id: "idle.yawn",
    name: "A yawn, late in a long visit",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.8,
    focus: "full",
    after: 75,
    weight: 0.7,
    cues: [[0.3, "yawn"]],
    play(x) {
      const w = env(x.p, 0.15, 0.35, 0.65, 0.82);
      x.reach(x.s, "mouth", w, [x.sg * 0.01, -0.015, 0.04]);
      x.face("yawn", bump(x.p, 0.1, 0.8));
      x.add("head.nod", -0.18 * bump(x.p, 0.1, 0.6));
      x.add("spine.bend", -0.06 * bump(x.p, 0.1, 0.6));
    },
  },
  {
    id: "idle.foot-tap",
    name: "Taps a foot to a tune",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.6,
    focus: "full",
    cues: [[0.2, "tap"], [0.4, "tap"], [0.6, "tap"], [0.8, "tap"]],
    play(x) {
      x.foot(x.s, { pitch: 0.28 * taps(x.p, 0.1, 0.9, 5) });
      x.add("head.tilt", 0.06 * waves(x.p, 0.1, 0.9, 2.5));
      x.face({ smile: 0.75 }, held(x.p));
    },
  },
  {
    id: "idle.glance-new",
    name: "Glances at the newest thing worn",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.2,
    focus: "full",
    needs: "recent",
    weight: 2,
    play(x) {
      const w = held(x.p, 0.05, 0.22, 0.68, 0.9);
      if (x.k.recent) x.look(x.k.recent, w);
      x.face({ smile: 0.9, squint: 0.35 }, w);
      x.add("head.nod", 0.05 * bump(x.p, 0.6, 0.85));
    },
  },
  {
    id: "idle.look-around",
    name: "A curious look round",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.8,
    focus: "full",
    play(x) {
      const w = held(x.p);
      const turn = waves(x.p, 0.1, 0.9, 1) * x.sg;
      x.add("head.turn", 0.4 * turn * w);
      x.dir(turn * 0.9, 0.15, w);
    },
  },
  {
    id: "idle.rock",
    name: "Rocks from heels to toes",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.6,
    focus: "full",
    play(x) {
      const w = held(x.p);
      const r = waves(x.p, 0.1, 0.9, 2);
      both((s) => x.foot(s, { pitch: 0.22 * r }, w));
      x.hop(0.012 * Math.abs(r) * w);
      both((s) => x.arm(s, { fwd: -0.3, bend: 0.3 }, w));
    },
  },
  {
    id: "idle.scratch",
    name: "Scratches the head, thinking",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.3,
    focus: "full",
    faces: ["curious"],
    play(x) {
      const w = held(x.p);
      x.reach(x.s, anchor("temple", x.s), w, [-x.sg * 0.02, -0.025 + 0.015 * waves(x.p, 0.25, 0.75, 4), -0.02]);
      x.add("head.tilt", -x.sg * 0.12 * w);
      x.dir(-x.sg * 0.4, 0.6, w);
      x.face("curious", w);
    },
  },
  {
    id: "idle.hands",
    name: "Looks at their hands",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.4,
    focus: "full",
    play(x) {
      const w = held(x.p);
      both((s) => x.arm(s, { fwd: 0.75, bend: 1.0, twist: 0.4 }, w));
      x.arm(x.s, { hand: 0.4 * waves(x.p, 0.2, 0.8, 2) }, w);
      x.lookHand(x.s, w);
      x.add("head.nod", 0.12 * w);
    },
  },
  {
    id: "idle.hum",
    name: "Hums, swaying, eyes closed",
    pools: ["idle"],
    energy: [0, 5],
    dur: 3.2,
    focus: "full",
    cues: [[0.15, "hum"]],
    play(x) {
      const w = held(x.p);
      const sw = waves(x.p, 0.05, 0.95, 2);
      x.add("hips.x", 0.02 * sw * w);
      x.add("head.tilt", 0.1 * sw * w);
      x.face("bliss", w);
    },
  },
  {
    id: "idle.wave",
    name: "A small wave at the viewer",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.0,
    focus: "full",
    faces: ["delight"],
    play(x) {
      const w = held(x.p, 0.05, 0.25, 0.7, 0.92);
      x.reach(x.s, anchor("collar", x.s), w, [x.sg * (0.1 + 0.04 * waves(x.p, 0.25, 0.75, 3)), 0.12, 0.12]);
      x.look("viewer", w);
      x.face("delight", w);
    },
  },
  {
    id: "idle.shift",
    name: "Shifts the weight, a hand on a hip",
    pools: ["idle"],
    energy: [0, 5],
    dur: 3.0,
    focus: "full",
    play(x) {
      const w = held(x.p, 0.1, 0.3, 0.75, 0.95);
      x.add("hips.x", x.sg * 0.04 * w);
      x.add("hips.roll", x.sg * 0.07 * w);
      x.reach(x.s, anchor("hip", x.s), w, [x.sg * 0.02, 0.02, 0]);
      x.add("head.tilt", -x.sg * 0.06 * w);
    },
  },
  {
    id: "idle.friend",
    name: "Smiles at the friend",
    pools: ["idle"],
    energy: [0, 5],
    dur: 2.4,
    focus: "full",
    needs: "friend",
    play(x) {
      const w = held(x.p);
      x.look("friend", w);
      x.face({ smile: 1, squint: 0.5 }, w);
      x.add("head.tilt", -sign(x.k.friend) * 0.1 * w);
    },
  },
  /* Reduced motion: only the face changes. */
  {
    id: "calm.smile",
    name: "A happy face, held still",
    pools: [],
    energy: [0, 5],
    dur: 1.3,
    focus: "full",
    faces: ["calm"],
    play() {},
  },
];

export const gestureById = new Map(gestures.map((g) => [g.id, g]));

/* ---------- flourishes ---------- */

export type Flourish = {
  readonly id: string;
  /** Lowest energy it suits. */
  readonly from: number;
  readonly dur: number;
  /** `lead` plays first and the gesture follows; `finish` caps the end. */
  readonly at: "lead" | "finish";
  readonly cues?: readonly (readonly [number, SoundCue])[];
  play(x: Draw): void;
};

export const flourishes: readonly Flourish[] = [
  { id: "none", from: 0, dur: 0, at: "finish", play() {} },
  {
    id: "bob",
    from: 0,
    dur: 0.55,
    at: "lead",
    play(x) {
      x.crouch(0.025 * bump(x.p, 0, 1));
      x.add("root.squash", -0.02 * bump(x.p, 0, 0.6));
    },
  },
  {
    id: "bounce",
    from: 1,
    dur: 0.8,
    at: "lead",
    cues: [[0.3, "hop"]],
    play(x) {
      x.crouch(0.03 * taps(x.p, 0, 1, 2));
      x.hop(0.025 * arc(x.p, 0.2, 0.5));
    },
  },
  {
    id: "hop",
    from: 2,
    dur: 0.8,
    at: "lead",
    cues: [[0.3, "hop"], [0.7, "land"]],
    play(x) {
      x.crouch(0.06 * bump(x.p, 0, 0.3) + 0.04 * bump(x.p, 0.68, 0.95));
      x.hop(0.13 * arc(x.p, 0.28, 0.7));
      x.add("root.squash", 0.05 * bump(x.p, 0.28, 0.42) - 0.06 * bump(x.p, 0.68, 0.86));
      both((s) => x.arm(s, { out: 0.6 }, bump(x.p, 0.2, 0.8)));
    },
  },
  {
    id: "double-hop",
    from: 2,
    dur: 1.1,
    at: "finish",
    cues: [[0.2, "hop"], [0.6, "hop"]],
    play(x) {
      x.crouch(0.04 * bump(x.p, 0, 0.18) + 0.03 * bump(x.p, 0.42, 0.55) + 0.03 * bump(x.p, 0.85, 1));
      x.hop(0.08 * arc(x.p, 0.16, 0.45) + 0.08 * arc(x.p, 0.55, 0.85));
    },
  },
  {
    id: "lean-back",
    from: 1,
    dur: 0.9,
    at: "finish",
    play(x) {
      const w = bump(x.p, 0, 1);
      x.add("spine.bend", -0.12 * w);
      x.add("head.nod", -0.12 * w);
      x.add("root.squash", 0.02 * w);
    },
  },
  {
    id: "wiggle",
    from: 1,
    dur: 0.9,
    at: "finish",
    cues: [[0.2, "giggle"]],
    play(x) {
      x.add("hips.roll", 0.09 * waves(x.p, 0, 1, 3));
      x.add("head.tilt", -0.07 * waves(x.p, 0, 1, 3));
    },
  },
  {
    id: "spin",
    from: 3,
    dur: 1.1,
    at: "finish",
    cues: [[0.1, "whoosh"]],
    play(x) {
      x.add("root.yaw", x.sg * Math.PI * 2 * ramp(x.p, 0.05, 0.85));
      x.hop(0.05 * arc(x.p, 0.05, 0.85));
      both((s) => x.arm(s, { out: 0.8 }, bump(x.p, 0, 0.95)));
    },
  },
  {
    id: "jump",
    from: 3,
    dur: 1.1,
    at: "finish",
    cues: [[0.3, "hop"], [0.75, "land"]],
    play(x) {
      x.crouch(0.08 * bump(x.p, 0, 0.28) + 0.06 * bump(x.p, 0.72, 0.95));
      x.hop(0.24 * arc(x.p, 0.26, 0.74));
      x.add("root.squash", 0.07 * bump(x.p, 0.26, 0.4) - 0.08 * bump(x.p, 0.72, 0.88));
      both((s) => x.arm(s, { out: 2.4, fwd: 0.2 }, bump(x.p, 0.18, 0.8)));
    },
  },
  {
    id: "jump-spin",
    from: 4,
    dur: 1.4,
    at: "finish",
    cues: [[0.25, "hop"], [0.3, "whoosh"], [0.78, "land"]],
    play(x) {
      x.crouch(0.08 * bump(x.p, 0, 0.24) + 0.06 * bump(x.p, 0.76, 0.95));
      x.hop(0.27 * arc(x.p, 0.22, 0.78));
      x.add("root.yaw", x.sg * Math.PI * 2 * ramp(x.p, 0.24, 0.76));
      x.add("root.squash", 0.07 * bump(x.p, 0.22, 0.36) - 0.08 * bump(x.p, 0.76, 0.9));
      both((s) => x.arm(s, { out: 1.2 }, bump(x.p, 0.15, 0.85)));
    },
  },
  {
    id: "show",
    from: 5,
    dur: 2.2,
    at: "finish",
    cues: [[0.1, "fanfare"], [0.2, "hop"], [0.25, "whoosh"], [0.6, "land"]],
    play(x) {
      const p = x.p;
      x.crouch(0.1 * bump(p, 0, 0.18) + 0.07 * bump(p, 0.58, 0.72));
      x.hop(0.32 * arc(p, 0.16, 0.6));
      x.add("root.yaw", x.sg * Math.PI * 2 * ramp(p, 0.18, 0.58));
      x.add("root.squash", 0.08 * bump(p, 0.16, 0.3) - 0.09 * bump(p, 0.58, 0.72));
      const v = env(p, 0.6, 0.72, 0.9, 1);
      both((s) => x.arm(s, { out: 2.45, fwd: 0.25 }, Math.max(bump(p, 0.1, 0.62) * 0.6, v)));
      x.add("head.nod", -0.15 * v);
      x.face("beam", v);
    },
  },
];

export const flourishById = new Map(flourishes.map((f) => [f.id, f]));

/* ---------- accents and the camera ---------- */

export type Accent = { kind: AccentKind; at: number };

/** Each slot's framing while it changes. */
export function slotFocus(slot: Slot | undefined, shape?: string): Focus {
  switch (slot) {
    case "shoes":
      return "feet";
    case "bottom":
      return "legs";
    case "top":
    case "build":
      return "torso";
    case "hair":
    case "headwear":
    case "face":
      return "head";
    case "accessory":
      return shape === "backpack" || shape === "wings" || shape === "scarf" ? "torso" : "head";
    case "companion":
      return "friend";
    case "aura":
    case "background":
      return "wide";
    default:
      return "full";
  }
}

/** Where on the body a slot's item is: for accents and the eyes. */
export function slotAnchor(slot: Slot | undefined, shape?: string): AnchorName {
  switch (slot) {
    case "shoes":
      return "footR";
    case "bottom":
      return "kneeR";
    case "top":
    case "skin":
    case "build":
    case "aura":
    case "background":
      return "chest";
    case "hair":
    case "headwear":
      return "crown";
    case "face":
      return "eyes";
    case "accessory":
      return shape === "backpack" || shape === "wings" ? "back" : shape === "scarf" ? "collar" : "eyes";
    case "companion":
      return "friend";
    default:
      return "chest";
  }
}
