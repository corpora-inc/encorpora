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
import type { RewardItem } from "../rewards/catalog";
import type { Outfit } from "../rewards/outfit";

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

/** A built character, ready to add to a scene. */
export interface CharacterHandle {
  readonly root: THREE.Object3D;
  /** Height of the top of the head, for framing. */
  readonly height: number;
  /** Advance idle motion: breathing, blink, weight shift, items' motion. */
  update(t: number, dt: number): void;
  /** A happy moment: something new went on. `small` for a try-on. */
  react(size: "small" | "big"): void;
  /** A still, pleasant pose for reduced motion and thumbnails. */
  pose(t: number): void;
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
