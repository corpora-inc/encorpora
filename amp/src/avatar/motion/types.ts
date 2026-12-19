/**
 * The avatar's motion vocabulary (docs/avatar.md, "Motion"): the channels a
 * pose moves, the face's controls, the named places on a body a hand can
 * reach or an eye can look at, and what happened to start a reaction.
 *
 * Pure data, no three.js: the reaction library, the chooser and their tests
 * run anywhere. `performer.ts` turns these numbers into bones.
 *
 * Sides are as the viewer sees them: `L` is the screen's left (-x), `R` the
 * screen's right (+x). A body faces +z, toward the camera.
 */
import type { Rarity, Slot } from "../../rewards/catalog";

export type Side = "L" | "R";
export const sides: readonly Side[] = ["L", "R"];
export const other = (side: Side): Side => (side === "L" ? "R" : "L");
/** -1 for the screen's left, +1 for its right. */
export const sign = (side: Side) => (side === "L" ? -1 : 1);

/**
 * Every channel a pose can move. Angles are radians, distances metres (a
 * child is about 1.3 m tall). All are offsets from the rest pose, and add.
 *
 * - `root.*`: the whole child. `squash` stretches (+) or squashes (-).
 * - `hips.*`: the pelvis moves and turns; the legs follow by IK, so the
 *   feet stay where they are. `hips.y` below 0 is a crouch.
 * - `spine.bend` forward (+), `twist` turns the chest to the screen's right
 *   (+), `lean` leans to the screen's right (+).
 * - `head.nod` down (+), `turn` to the screen's right (+), `tilt` the top
 *   to the screen's right (+).
 * - `arm*.out` raises the arm away from the side (π/2 straight out),
 *   `fwd` swings it forward (π/2 pointing ahead), `twist` turns it.
 * - `elbow*.bend` bends the forearm forward. `hand*.bend` flexes the wrist.
 * - `foot*.x` outward, `y` up, `z` forward from where the foot stands;
 *   `pitch` raises the toes (+) or the heel (-).
 */
export const channels = [
  "root.x",
  "root.y",
  "root.z",
  "root.yaw",
  "root.squash",
  "hips.x",
  "hips.y",
  "hips.z",
  "hips.roll",
  "hips.turn",
  "hips.pitch",
  "spine.bend",
  "spine.twist",
  "spine.lean",
  "head.nod",
  "head.turn",
  "head.tilt",
  "armL.out",
  "armL.fwd",
  "armL.twist",
  "elbowL.bend",
  "handL.bend",
  "handL.side",
  "armR.out",
  "armR.fwd",
  "armR.twist",
  "elbowR.bend",
  "handR.bend",
  "handR.side",
  "footL.x",
  "footL.y",
  "footL.z",
  "footL.pitch",
  "footR.x",
  "footR.y",
  "footR.z",
  "footR.pitch",
] as const;
export type Channel = (typeof channels)[number];
export type Pose = Partial<Record<Channel, number>>;

/**
 * The face, as numbers a look draws however it draws faces. Neutral is the
 * face item's own expression (`neutralFace`).
 *
 * - `gazeX`/`gazeY`: where the eyes point, -1..1 (right, up).
 * - `cross`: both eyes toward the nose (a boop).
 * - `blinkL`/`blinkR`: 0 open, 1 shut. `squint`: the happy closed-arc eyes.
 * - `browL`/`browR`: raised (+) or lowered (-). `browKnit`: worried (+) or
 *   determined (-).
 * - The mouth: `smile` (0 flat, 1 a big smile), `open`, `round` (an "o"),
 *   `wide` (a grin with teeth), `side` (a smirk to the right, +), `tongue`.
 * - `blush`: the cheeks warm up.
 */
export type FaceState = {
  gazeX: number;
  gazeY: number;
  cross: number;
  blinkL: number;
  blinkR: number;
  squint: number;
  browL: number;
  browR: number;
  browKnit: number;
  smile: number;
  open: number;
  round: number;
  wide: number;
  side: number;
  tongue: number;
  blush: number;
};
export const neutralFace: Readonly<FaceState> = Object.freeze({
  gazeX: 0,
  gazeY: 0,
  cross: 0,
  blinkL: 0,
  blinkR: 0,
  squint: 0,
  browL: 0,
  browR: 0,
  browKnit: 0,
  smile: 0.5,
  open: 0,
  round: 0,
  wide: 0,
  side: 0,
  tongue: 0,
  blush: 0,
});
export const faceKeys = Object.keys(neutralFace) as (keyof FaceState)[];

/**
 * Places on the body, each fixed to a bone, so a gesture says "the hand to
 * the hat's brim" and it works on every build, hairstyle and hat. A look
 * names where each one is (look.ts `Puppet.anchors`).
 */
export const anchors = [
  "crown",
  "brow",
  "eyes",
  "mouth",
  "chin",
  "nape",
  "templeL",
  "templeR",
  "earL",
  "earR",
  "cheekL",
  "cheekR",
  "collar",
  "collarL",
  "collarR",
  "chest",
  "heart",
  "belly",
  "hemL",
  "hemR",
  "hipL",
  "hipR",
  "kneeL",
  "kneeR",
  "footL",
  "footR",
  "back",
  "friend",
] as const;
export type AnchorName = (typeof anchors)[number];

/** A hand reaching for a place: `offset` is in the anchor bone's space. */
export type HandGoal = {
  anchor: AnchorName;
  offset?: readonly [number, number, number];
  weight: number;
  /** A place in the air near the anchor (a wave), not a touch: out of
   * reach, the arm goes most of the way and keeps its bend. */
  air?: boolean;
};

/** Where the eyes go: a place on the body, the viewer, or a direction
 * (`dir`: -1..1 right and up, from the face). */
export type GazeGoal =
  | { anchor: AnchorName; weight: number }
  | { viewer: true; weight: number }
  | { hand: Side; weight: number }
  | { dir: readonly [number, number]; weight: number };

/** One layer's say in a frame. */
export type Frame = {
  pose: Pose;
  hands: Partial<Record<Side, HandGoal>>;
  face: Partial<FaceState>;
  /** How strongly `face` replaces neutral, 0..1. */
  faceWeight: number;
  gaze?: GazeGoal;
};
export const emptyFrame = (): Frame => ({ pose: {}, hands: {}, face: {}, faceWeight: 0 });

/** What happened. `try` is a free try-on, `wear` putting on something
 * owned, `buy` a purchase; `tap` a touch on the avatar; `spin` a fast
 * drag let go; `idle` an unprompted moment. */
export type CueKind = "try" | "wear" | "buy" | "tap" | "spin" | "idle";
export type Cue = {
  kind: CueKind;
  slot?: Slot;
  rarity?: Rarity;
  /** The item's shape family, for slots whose items are held differently
   * (glasses on the face, a backpack on the back). */
  shape?: string;
  /** Where a tap landed. */
  zone?: "head" | "body" | "feet";
  /** Replay exactly: the same seed picks the same reaction. */
  seed?: number;
  /** Play this gesture, whatever the chooser would pick (development). */
  gesture?: string;
};

/** Where the camera looks while a reaction plays. */
export type Focus = "full" | "head" | "torso" | "legs" | "feet" | "friend" | "wide";

/** A sound a reaction asks for at a moment. Hooks only: the app decides
 * whether and what to play. */
export type SoundCue =
  | "pop"
  | "whoosh"
  | "tap"
  | "clap"
  | "giggle"
  | "hop"
  | "land"
  | "sparkle"
  | "fanfare"
  | "wow"
  | "pat"
  | "swish"
  | "yawn"
  | "hum";

/** Light and particles a reaction adds. */
export type AccentKind = "puff" | "burst" | "sweep" | "confetti" | "rise" | "flash" | "spotlight" | "hearts";
