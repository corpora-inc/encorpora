/**
 * The seam between the avatar system and an art direction (docs/avatar.md).
 *
 * A look is one module that knows how to draw the catalog's style-free item
 * descriptions (src/rewards/catalog.ts) in its own style. Everything else
 * (the catalog, the wearing rules, the shared renderer, the studio, the
 * practice badge) is written against this interface and names no look.
 *
 * A look has two halves, loaded separately so a device without WebGL never
 * downloads three.js:
 *
 * - `AvatarLook` (three.js): a character from an outfit, one item on its
 *   own for display, the stage (lighting and environment from the
 *   background item), framing, and its quality tiers.
 * - `FlatLook` (canvas 2D, no three.js): the same avatar and items drawn
 *   flat. It paints first, while the 3D half loads, and stays where WebGL
 *   is missing or lost, so an avatar is never blank.
 *
 * This file imports three.js for types only.
 */
import type * as THREE from "three";
import type { RewardItem, Slot } from "../rewards/catalog";
import type { Outfit } from "../rewards/outfit";
import type { AnchorName, FaceState } from "./motion/types";

/** Quality tiers, from a frame-time probe (engine.ts). */
export type Tier = "high" | "medium" | "low";

/** Where an avatar is shown: a 48 px badge to a full-height studio. */
export type ViewKind = "badge" | "portrait" | "studio";

export type TierSettings = {
  /** The largest device pixel ratio rendered. */
  readonly pixelRatio: number;
  /** Multiplies every particle count. */
  readonly particles: number;
  /** Lit, physically based materials (else a cheaper lambert). */
  readonly pbr: boolean;
  /** Real point lights from lanterns and glows. */
  readonly pointLights: boolean;
  /** Multisampling for the WebGL context. */
  readonly antialias: boolean;
};

/** What the look's builders share for one renderer. */
export type LookContext = {
  readonly tier: Tier;
  readonly settings: TierSettings;
  /** Seconds, advanced by the engine; frozen under reduced motion. */
  readonly time: { value: number };
  /** The device pixel ratio rendered, for particle sizes. */
  readonly pixelRatio: { value: number };
};

/**
 * The bones a character is moved by (motion/performer.ts). Every look
 * builds its child on the same plan, so every reaction plays on every look:
 *
 * - y is up and the child faces +z. `L` is the screen's left (-x).
 * - `root` stands on the floor; `pelvis` is its child at the hips; `spine`
 *   (the chest) hangs from the pelvis; `neck` and `head` above it.
 * - An arm hangs along -y from its `shoulder`; the `elbow` is at
 *   `arm.upper` below it and bends the forearm forward about its local x
 *   (negative angles); the palm's centre is `arm.reach` below the elbow.
 * - A leg hangs along -y from its `hip`; the `knee` is `leg.upper` below
 *   and bends the shin back about local x (positive); the `ankle` is
 *   `leg.lower` below the knee and carries the shoe.
 */
export type BoneName =
  | "root"
  | "pelvis"
  | "spine"
  | "neck"
  | "head"
  | "shoulderL"
  | "elbowL"
  | "handL"
  | "shoulderR"
  | "elbowR"
  | "handR"
  | "hipL"
  | "kneeL"
  | "ankleL"
  | "hipR"
  | "kneeR"
  | "ankleR";

/** The face's controls: the look draws `FaceState` however it draws a face. */
export interface FaceRig {
  set(face: Readonly<FaceState>): void;
}

/**
 * Something that moves on its own when the body does (secondary motion):
 * hair, a ponytail, a hat's brim, wings swing on springs; a companion
 * trails behind as the child hops.
 */
export type Dangle = {
  readonly node: THREE.Object3D;
  readonly kind: "swing" | "follow";
  /** Spring stiffness (per second squared) and damping (per second). */
  readonly stiffness: number;
  readonly damping: number;
  /** How strongly motion pushes it. */
  readonly gain: number;
  /** How far it hangs toward the ground as its parent tilts, 0..1. */
  readonly hang?: number;
  /** Radians (swing) or metres (follow) it may move. */
  readonly limit?: number;
};

export interface Puppet {
  readonly bones: Readonly<Record<BoneName, THREE.Object3D>>;
  readonly arm: { readonly upper: number; readonly reach: number };
  readonly leg: { readonly upper: number; readonly lower: number; readonly foot: number };
  /** Places on the body, each in a bone's space: where a palm's centre
   * goes to touch it, or where the eyes look. */
  readonly anchors: Readonly<Record<AnchorName, { readonly bone: THREE.Object3D; readonly at: THREE.Vector3 }>>;
  readonly face: FaceRig;
  readonly dangles: readonly Dangle[];
  /** A companion is worn (the `friend` anchor is where it floats). */
  readonly friend: boolean;
  /** The meshes that draw one slot's item, for its arrival. */
  parts(slot: Slot): THREE.Object3D[];
}

/** A built character, ready to add to a scene. */
export interface CharacterHandle {
  readonly root: THREE.Object3D;
  /** Height of the top of the head, for framing. */
  readonly height: number;
  /** What the motion system moves. */
  readonly puppet: Puppet;
  /** Advance items' own motion (glows, wings, companions); the body is
   * moved by the performer. */
  update(t: number, dt: number): void;
  dispose(): void;
}

/** One item on its own, for a tile or a market stand. */
export interface ItemHandle {
  readonly root: THREE.Object3D;
  /** The box the camera should frame. */
  readonly bounds: THREE.Box3;
  update(t: number, dt: number): void;
  dispose(): void;
}

/** The place around the avatar: environment, lighting, the floor. */
export interface StageHandle {
  readonly scene: THREE.Scene;
  update(t: number, dt: number): void;
  dispose(): void;
}

export interface AvatarLook {
  readonly id: string;
  readonly name: string;
  readonly tiers: Readonly<Record<Tier, TierSettings>>;
  /** Tone mapping, exposure, clear colour. */
  setupRenderer(renderer: THREE.WebGLRenderer): void;
  /** `kind` lets a look leave out what would crowd a small view (a badge
   * is a face: no companion, no aura in front of it). */
  buildCharacter(outfit: Outfit, context: LookContext, kind?: ViewKind): CharacterHandle;
  /** One item alone. `skin` dresses items that sit on a head or a hand. */
  buildItem(item: RewardItem, skin: RewardItem, context: LookContext): ItemHandle;
  buildStage(
    kind: ViewKind | "item",
    background: RewardItem | undefined,
    context: LookContext,
  ): StageHandle;
  /** Place the camera for a view at an aspect ratio. */
  frame(
    camera: THREE.PerspectiveCamera,
    kind: ViewKind,
    aspect: number,
    character: CharacterHandle,
  ): void;
  /** Free shared materials and textures (the engine is going away). */
  dispose(): void;
}

/** The flat half: draws on a 2D canvas, no three.js. */
export interface FlatLook {
  readonly id: string;
  /** The avatar in its outfit, filling a w × h box (device pixels). */
  drawAvatar(
    context: CanvasRenderingContext2D,
    outfit: Outfit,
    box: { width: number; height: number; kind: ViewKind; t: number },
  ): void;
  /** One item, for a tile. `skin` dresses heads and hands. */
  drawItem(
    context: CanvasRenderingContext2D,
    item: RewardItem,
    skin: RewardItem,
    box: { width: number; height: number },
  ): void;
}
