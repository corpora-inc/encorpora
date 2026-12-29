/**
 * The avatar renderer (docs/avatar.md, "Rendering"). One WebGL renderer for
 * the whole page: every avatar on screen is a view with its own scene and
 * camera, drawn in turn into the shared canvas and copied to the view's own
 * 2D canvas. So a badge and the studio cost one context, not two.
 *
 * - Runs only while some view is on screen and the tab is visible.
 * - Under reduced motion a view is still: it draws when something changes.
 * - A quick frame-time probe picks the quality tier; a page that runs slow
 *   for a few seconds steps down a tier.
 * - Items for tiles are drawn once into a cache (`thumbnail`).
 * - Without WebGL (or when the context is lost) `avatarEngine()` gives
 *   null and views fall back, so the flat drawing stays (Avatar.tsx).
 *
 * Each view has a performer (motion/performer.ts) that moves its character,
 * a camera that eases to what is changing, an arrival for each new item,
 * and the light a reaction brings.
 *
 * This module is the only one that imports three.js at run time, with the
 * look's 3D half; both load on first use, never with the app's entry.
 */
import * as THREE from "three";
import type { RewardItem, Slot } from "../rewards/catalog";
import { outfitKey, type Outfit } from "../rewards/outfit";
import { slots } from "../rewards/catalog";
import { currentLook, type LookEntry } from "./registry";
import type {
  AvatarLook,
  CharacterHandle,
  LookContext,
  StageHandle,
  Tier,
  ViewKind,
} from "./look";
import { Performer } from "./motion/performer";
import { makeAccent, type AccentHandle } from "./motion/accents";
import { follow, springIn } from "./motion/curves";
import { slotAnchor, type Accent } from "./motion/library";
import type { Reaction } from "./motion/chooser";
import type { Cue, Focus, SoundCue } from "./motion/types";

/** Frame time (ms, median of synced frames) under which a tier holds. */
const PROBE_HIGH_MS = 7;
const PROBE_MEDIUM_MS = 16;
/** A running page whose frames take longer than this steps down a tier. */
const SLOW_FRAME_MS = 45;
const MAX_CANVAS = 2048;
/** How long an old item takes to leave before the new one arrives. */
const LEAVE_S = 0.14;
const ARRIVE_S = 0.6;
/** Slots whose old item visibly leaves first. Clothes, hair and shoes
 * don't: the child is never seen without them. */
const LEAVES: ReadonlySet<Slot> = new Set(["headwear", "accessory", "companion", "aura"]);

export type EngineStats = {
  tier: Tier;
  probeMs: number;
  renderer: string;
  /** Median and 95th percentile time between drawn frames, ms. */
  frameMs: number;
  frameP95: number;
  /** Median time to draw a frame on the CPU, ms. */
  drawMs: number;
  views: number;
  calls: number;
  triangles: number;
};

type Fallback = () => void;

type Part = { node: THREE.Object3D; p0: THREE.Vector3; s0: THREE.Vector3; centre: THREE.Vector3 };
type Arrival = { slot: Slot; start: number; parts: Part[]; whole: boolean };
type Overlay = { kind: "flash" | "spotlight"; start: number; dur: number; color: string };

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpBox = new THREE.Box3();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpD = new THREE.Vector3();
const tmpLine = new THREE.Line3();
/** How long a wide stage holds its close-up of the feet or legs, seconds. */
/** How far hair and a hat rise above the crown anchor, at rest, plus a
 * little room: a short stage's spans keep all of it in. */
function measureHeadroom(character: CharacterHandle): number {
  const anchors = character.puppet.anchors;
  character.root.updateMatrixWorld(true);
  const crown = anchors.crown.bone.localToWorld(tmpV.copy(anchors.crown.at)).y;
  tmpBox.makeEmpty();
  for (const part of [...character.puppet.parts("hair"), ...character.puppet.parts("headwear")]) tmpBox.expandByObject(part);
  return tmpBox.isEmpty() ? 0.06 : Math.max(0.06, tmpBox.max.y - crown + 0.04);
}

/** What a slot changed between two outfits, first in the catalog's order. */
function changedSlot(before: Outfit | null, after: Outfit): Slot | null {
  if (!before) return null;
  for (const slot of slots) if ((before[slot]?.id ?? "") !== (after[slot]?.id ?? "")) return slot;
  return null;
}

function partsOf(character: CharacterHandle, slot: Slot): Part[] {
  return character.puppet.parts(slot).map((node) => {
    node.updateWorldMatrix(true, true);
    tmpBox.setFromObject(node);
    const centre = tmpBox.isEmpty() ? node.getWorldPosition(new THREE.Vector3()) : tmpBox.getCenter(new THREE.Vector3());
    node.parent?.worldToLocal(centre);
    return { node, p0: node.position.clone(), s0: node.scale.clone(), centre };
  });
}

/** Scale a part about its centre, and move it. */
function placePart(part: Part, scale: number, lift = 0, sideways = 0, squash = 1) {
  const { node, p0, s0, centre } = part;
  node.position.set(
    centre.x + scale * (p0.x - centre.x) + sideways,
    centre.y + scale * squash * (p0.y - centre.y) + lift,
    centre.z + scale * (p0.z - centre.z),
  );
  node.scale.set(s0.x * scale / Math.sqrt(squash), s0.y * scale * squash, s0.z * scale / Math.sqrt(squash));
}

export class AvatarView {
  private character: CharacterHandle | null = null;
  private stage: StageHandle | null = null;
  private stageKey = "";
  private outfitKey = "";
  private outfit: Outfit | null = null;
  private readonly holder = new THREE.Group();
  private readonly fx = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 140);
  private readonly context2d: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private framed = false;
  private yawVelocity = 0;
  private dragging = false;
  private fade = 0;
  /** The motion of this view's character. */
  readonly performer: Performer;
  /** Hook: a reaction asks for a sound (no audio is shipped yet). */
  onSound: ((cue: SoundCue, reaction: Reaction) => void) | null = null;
  private base: { target: THREE.Vector3; dist: number; dir: THREE.Vector3 } | null = null;
  private readonly cam = { target: new THREE.Vector3(), dist: 1, yaw: 0, lift: 0 };
  private accents: { handle: AccentHandle; start: number }[] = [];
  private overlays: Overlay[] = [];
  private arrival: Arrival | null = null;
  private leaving: { parts: Part[]; slot: Slot; start: number; next: Outfit; cue: Cue | undefined } | null = null;
  private crossfade: { canvas: HTMLCanvasElement; start: number; dur: number; iris: boolean; color: string } | null = null;
  private now = 0;
  /** A still view needs a frame. */
  dirty = true;
  visible = false;
  reduced = false;
  yaw = 0;

  constructor(
    private readonly engine: AvatarEngine,
    readonly canvas: HTMLCanvasElement,
    readonly kind: ViewKind,
    outfit: Outfit,
    readonly onFallback: Fallback,
    seed?: number,
  ) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The avatar's canvas has no 2D context");
    this.context2d = context;
    this.yaw = kind === "studio" ? -0.28 : kind === "badge" ? -0.18 : -0.22;
    this.performer = new Performer(seed);
    this.performer.onSound = (cue, reaction) => this.onSound?.(cue, reaction);
    this.performer.onAccent = (accent, reaction) => this.accent(accent, reaction);
    this.now = engine.clock();
    this.setOutfit(outfit);
  }

  /**
   * Dress the avatar. With a cue (a try-on, wearing, a purchase), the old
   * item leaves, the new one arrives and the child reacts to it.
   */
  setOutfit(outfit: Outfit, cue?: Cue) {
    this.engine.track(this, outfit);
    const t = this.engine.clock();
    if (this.leaving) {
      // A change on the way: the newest outfit wins.
      this.leaving.next = outfit;
      this.leaving.cue = cue ?? this.leaving.cue;
      this.engine.wake();
      return;
    }
    const slot = cue?.slot ?? changedSlot(this.outfit, outfit);
    const backgroundKey = `${outfit.background.id}|${this.engine.tier}`;
    const painted = this.fade >= 1 && this.width > 0;
    if (backgroundKey !== this.stageKey) {
      if (painted && this.stage && cue) this.snapshot(t, this.reduced ? 0.35 : 0.75, !this.reduced, outfit.background.art.colors.accent ?? "#ffffff");
      this.stage?.scene.remove(this.holder);
      this.stage?.scene.remove(this.fx);
      this.stage?.dispose();
      this.stage = this.engine.look.buildStage(this.kind, outfit.background, this.engine.context);
      this.stage.scene.add(this.holder);
      this.stage.scene.add(this.fx);
      this.stageKey = backgroundKey;
    }
    const key = outfitKey(outfit);
    if (key !== this.outfitKey || !this.character) {
      // The old item leaves first, briefly, where it has parts of its own.
      const old = this.character;
      const leavingParts =
        old && cue && slot && LEAVES.has(slot) && painted && !this.reduced && this.kind !== "badge" ? partsOf(old, slot) : [];
      if (leavingParts.length && slot) {
        this.leaving = { parts: leavingParts, slot, start: t, next: outfit, cue };
        this.outfitKey = key;
        this.engine.wake();
        return;
      }
      if (old && cue && painted && this.reduced) this.snapshot(t, 0.35, false, "#ffffff");
      this.swap(outfit, key);
    }
    this.react(outfit, cue, slot, t);
  }

  private swap(outfit: Outfit, key: string) {
    const old = this.character;
    if (old) {
      this.holder.remove(old.root);
      old.dispose();
    }
    this.character = this.engine.look.buildCharacter(outfit, this.engine.context, this.kind);
    this.holder.add(this.character.root);
    this.performer.attach(this.character.puppet);
    this.headroom = measureHeadroom(this.character);
    this.outfitKey = key;
    this.outfit = outfit;
    this.framed = false;
    this.arrival = null;
  }

  private react(outfit: Outfit, cue: Cue | undefined, slot: Slot | null, t: number) {
    this.outfit = outfit;
    if (cue && this.character) {
      const item = slot ? outfit[slot] : undefined;
      this.performer.cue({ ...cue, slot: cue.slot ?? slot ?? undefined, rarity: cue.rarity ?? item?.rarity, shape: cue.shape ?? item?.art.shape }, t);
      if (slot && !this.reduced && this.kind !== "badge" && cue.kind !== "tap" && cue.kind !== "spin") {
        const parts = partsOf(this.character, slot);
        this.arrival = { slot, start: t, parts, whole: !parts.length && slot !== "background" };
        this.applyArrival(t);
      }
    }
    this.dirty = true;
    this.engine.wake();
  }

  /** Keep the picture now, to fade or open from it. */
  private snapshot(t: number, dur: number, iris: boolean, color: string) {
    const copy = document.createElement("canvas");
    copy.width = this.canvas.width;
    copy.height = this.canvas.height;
    copy.getContext("2d")?.drawImage(this.canvas, 0, 0);
    this.crossfade = { canvas: copy, start: t, dur, iris, color };
  }

  /** The view's size in CSS pixels and the device's pixel ratio. */
  setSize(cssWidth: number, cssHeight: number, devicePixelRatio: number) {
    const ratio = Math.min(devicePixelRatio, this.engine.settings.pixelRatio);
    const scale = Math.min(1, MAX_CANVAS / Math.max(cssWidth * ratio, cssHeight * ratio, 1));
    const w = Math.max(1, Math.round(cssWidth * ratio * scale));
    const h = Math.max(1, Math.round(cssHeight * ratio * scale));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.cssHeight = cssHeight;
    this.canvas.width = w;
    this.canvas.height = h;
    this.framed = false;
    // Resizing clears the canvas: the flat drawing stands in again.
    this.fade = 0;
    this.dirty = true;
    this.engine.wake();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) {
      this.dirty = true;
      this.engine.wake();
    }
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
    this.performer.reduced = reduced;
    this.dirty = true;
    this.engine.wake();
  }

  /** Turn the avatar by a drag: radians, with a little momentum after. */
  drag(dYaw: number) {
    this.dragging = true;
    this.yaw += dYaw;
    this.yawVelocity = dYaw * 60;
    this.dirty = true;
    this.engine.wake();
  }
  release() {
    this.dragging = false;
    if (this.reduced) this.yawVelocity = 0;
    // Spun hard: a little dizzy, or delighted.
    else if (Math.abs(this.yawVelocity) > 9 && this.kind === "studio") this.performer.cue({ kind: "spin" }, this.engine.clock());
    this.engine.wake();
  }

  /** The pointer over the view, -1..1 across and up (null: it left). */
  pointer(x: number | null, y = 0) {
    if (x === null || !this.character) {
      this.performer.point(null, this.now);
      return;
    }
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const target = this.base?.target ?? new THREE.Vector3(0, 0.8, 0);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      this.camera.getWorldDirection(tmpV).negate(),
      tmpV2.copy(target).setZ(target.z + 0.5),
    );
    const at = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (at) this.performer.point(at, this.engine.clock());
    this.engine.wake();
  }

  /** A tap at -1..1 across and up: the avatar answers if it was touched. */
  tap(x: number, y: number): boolean {
    const character = this.character;
    if (!character || this.kind !== "studio") return false;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hits = ray.intersectObject(character.root, true).filter((h) => !(h.object as THREE.Points).isPoints && !(h.object as THREE.Sprite).isSprite);
    const hit = hits[0];
    if (!hit) return false;
    const bones = character.puppet.bones;
    const neck = bones.neck.getWorldPosition(tmpV).y;
    const knee = bones.kneeL.getWorldPosition(tmpV2).y;
    const zone = hit.point.y > neck ? "head" : hit.point.y < knee ? "feet" : "body";
    this.performer.cue({ kind: "tap", zone }, this.engine.clock());
    this.dirty = true;
    this.engine.wake();
    return true;
  }

  /** Play a reaction now (development, contact sheets). */
  play(cue: Cue) {
    this.react(this.outfit ?? this.engine.outfitOf(this)!, cue, cue.slot ?? null, this.engine.clock());
  }

  /** Whether a 3D frame is on the canvas yet (until then the flat
   * drawing stands in). */
  get painted() {
    return this.fade > 0;
  }

  /** True while this view must draw every frame. */
  get animating() {
    if (!this.visible) return false;
    if (!this.reduced) return true;
    // Still, except while a turn coasts, a picture fades or a face changes.
    return Math.abs(this.yawVelocity) > 0.01 || !!this.crossfade || !!this.leaving || !!this.performer.current;
  }

  private accent(accent: Accent, reaction: Reaction) {
    const character = this.character;
    if (!character || this.kind === "badge") return;
    const item = reaction.cue.slot ? this.outfit?.[reaction.cue.slot] : undefined;
    const c = item?.art.colors;
    const colors = [c?.accent ?? "#ffd76a", c?.main ?? "#ffffff", c?.second ?? "#ffffff", "#ffffff"];
    if (accent.kind === "flash" || accent.kind === "spotlight") {
      this.overlays.push({
        kind: accent.kind,
        start: this.now,
        dur: accent.kind === "flash" ? 0.6 : Math.max(1.5, reaction.dur),
        color: colors[0]!,
      });
      return;
    }
    const anchor = character.puppet.anchors[slotAnchor(reaction.cue.slot, reaction.cue.shape)];
    const at = anchor.bone.localToWorld(tmpV.copy(anchor.at)).clone();
    const floor = character.root.getWorldPosition(tmpV2).y;
    const handle = makeAccent(accent.kind, {
      at,
      top: floor + character.height - 0.12,
      floor,
      colors,
      pixelRatio: this.engine.context.pixelRatio,
      amount: this.engine.settings.particles,
      seed: reaction.seed ^ accent.kind.length,
    });
    if (!handle) return;
    this.fx.add(handle.object);
    this.accents.push({ handle, start: this.now });
  }

  /** The new item arriving: a drop, a pop, a fly-in, a grow. */
  private applyArrival(t: number) {
    const a = this.arrival;
    const character = this.character;
    if (!a || !character) return;
    const k = Math.min(1, (t - a.start) / ARRIVE_S);
    const e = springIn(k);
    if (a.whole) {
      // A new face, skin or body: the whole child pops.
      const s = 0.94 + 0.06 * e;
      character.root.scale.set(s, 0.97 + 0.03 * e, s);
    } else
      for (const part of a.parts) {
        switch (a.slot) {
          case "headwear":
            placePart(part, 0.85 + 0.15 * e, 0.32 * (1 - e));
            break;
          case "shoes":
            placePart(part, 1, 0.1 * (1 - e) * (1 - e), 0, 1 + 0.25 * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k));
            break;
          case "companion":
            placePart(part, 0.5 + 0.5 * e, 0.3 * (1 - e), -0.6 * (1 - e));
            part.node.rotation.y = (1 - e) * Math.PI * 2;
            break;
          case "aura":
            part.node.scale.set(part.s0.x * (0.6 + 0.4 * e), part.s0.y * Math.max(0.02, e), part.s0.z * (0.6 + 0.4 * e));
            break;
          case "accessory":
            placePart(part, 0.7 + 0.3 * e);
            break;
          default:
            // Clothes and hair puff out a little and settle: never smaller
            // than the body under them.
            placePart(part, 1 + 0.09 * Math.sin(Math.PI * Math.min(1, k * 1.25)) * (1 - k));
        }
      }
    if (k >= 1) {
      for (const part of a.parts) placePart(part, 1);
      if (a.slot === "companion") for (const part of a.parts) part.node.rotation.y = 0;
      character.root.scale.set(1, 1, 1);
      this.arrival = null;
    }
  }

  /** Ease the camera toward what is changing, and back after. */
  private moveCamera(dt: number) {
    const base = this.base;
    const character = this.character;
    if (!base || !character || this.kind !== "studio") return;
    const shot = this.reduced
      ? { focus: "full" as Focus, orbit: 0, push: 0, active: false, held: 0 }
      : this.performer.shot(this.now);
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const aspect = this.camera.aspect;
    const fit = (height: number) => Math.max(height / 2 / tanV, (height * 0.45) / (tanV * aspect));
    const anchors = character.puppet.anchors;
    const world = (name: keyof typeof anchors, out: THREE.Vector3) => anchors[name].bone.localToWorld(out.copy(anchors[name].at));
    const hop = this.performer.hop;
    let target = tmpV.copy(base.target);
    let dist = base.dist;
    let lift = 0;
    // A tall stage (a tablet's, a desktop's) shows the whole child and cuts
    // in for a change. A wide one frames spans of the child that fill its
    // height (span below): the whole child for bottoms, shoes and places;
    // head and shoulders for hair, hats, faces and glasses; and at rest,
    // on a short stage (a phone's pinned one, under 360 px), head to knees
    // with the face large, on a larger one the whole child.
    const tall = aspect < 0.9;
    let focus: Focus = shot.active ? shot.focus : "full";
    if (!tall && focus === "full" && this.cssHeight >= 360) focus = "wide";
    const short = !tall && this.span(focus, tanV, aspect, tmpV);
    if (short) {
      target = tmpV;
      dist = this.spanDist;
    } else if (shot.active)
      switch (focus) {
        case "head":
          target = world("eyes", tmpV).add(tmpV2.set(0, 0.04, 0));
          dist = fit(0.78);
          break;
        case "torso":
          // The top and the face that wears it.
          target = world("chest", tmpV).lerp(world("eyes", tmpV2), 0.35);
          dist = fit(1.12);
          break;
        case "legs":
        case "feet": {
          if (tall) {
            const feet = world("footL", tmpV).add(world("footR", tmpV2)).multiplyScalar(0.5);
            // The whole head, hair and hat in, whatever the look's head.
            const top = Math.max(world("eyes", tmpV2).y + 0.14, world("crown", tmpV2).y + 0.04);
            const bottom = feet.y - 0.05;
            target = feet.setY((top + bottom) / 2);
            dist = fit((top - bottom) * 1.04);
            lift = 0.1;
          } else if (focus === "legs") {
            target = world("kneeL", tmpV).add(world("kneeR", tmpV2)).multiplyScalar(0.5).add(tmpV2.set(0, 0.06, 0));
            dist = fit(0.95);
            lift = 0.08;
          } else {
            target = world("footL", tmpV).add(world("footR", tmpV2)).multiplyScalar(0.5).add(tmpV2.set(0, 0.13, -0.04));
            dist = fit(0.72);
            lift = 0.14;
          }
          break;
        }
        case "friend": {
          // Both faces in, with room round each: wider when the friend
          // flies farther off.
          const eyes = world("eyes", tmpV);
          const pal = world("friend", tmpV2);
          const apart = Math.hypot(eyes.x - pal.x, eyes.z - pal.z);
          target = eyes.add(pal).multiplyScalar(0.5);
          dist = fit(Math.max(1.1, (apart + 0.9) / 0.9));
          break;
        }
        case "wide":
          target.y += 0.08;
          dist = base.dist * 1.18;
          lift = -0.04;
          break;
        default:
          break;
      }
    // The feet-to-face frame on a tall stage already rides the jump, as
    // every span on a short one does.
    const rides = short || (tall && (focus === "feet" || focus === "legs"));
    if (shot.active && !short && focus !== "full" && focus !== "wide") {
      if (!rides) target.y -= hop * 0.7;
      dist = Math.min(base.dist * 1.1, dist);
    }
    // A purchase pushes in; a close shot is already close, and a span
    // already fills the stage.
    if (shot.active && !short) dist *= 1 - (focus === "full" || focus === "wide" ? shot.push : Math.min(0.08, shot.push));
    else if (shot.active) dist *= 1 - Math.min(0.04, shot.push);
    // Any shot that isn't a close-up keeps the whole head in, the face in
    // the top of the frame: a push on a wide stage would crop it.
    if (!short && focus !== "feet" && focus !== "legs" && focus !== "head") {
      const crown = world("crown", tmpC).y + 0.08;
      target.y = Math.max(target.y, crown - dist * tanV);
    }
    const cam = this.cam;
    const h = shot.active ? 0.3 : 0.5;
    cam.target.x = follow(cam.target.x, target.x, h, dt);
    cam.target.y = follow(cam.target.y, target.y, h, dt);
    cam.target.z = follow(cam.target.z, target.z, h, dt);
    cam.dist = follow(cam.dist, dist, h * 1.2, dt);
    cam.yaw = follow(cam.yaw, shot.active ? shot.orbit : 0, 0.45, dt);
    cam.lift = follow(cam.lift, shot.active ? lift : 0, h * 1.2, dt);
    const dir = tmpV2.copy(base.dir).applyAxisAngle(new THREE.Vector3(0, 1, 0), cam.yaw);
    dir.y += cam.lift;
    dir.normalize();
    this.camera.position.copy(cam.target).addScaledVector(dir, cam.dist);
    // Never inside or against the child, whatever it does (a hop, a turn,
    // a lean toward the lens): back the camera off along its line until it
    // clears the body.
    const clear = character.height * 0.26 + 0.22;
    const pelvis = character.puppet.bones.pelvis.getWorldPosition(tmpA);
    const head = character.puppet.bones.head.getWorldPosition(tmpB);
    const friend = character.puppet.friend ? world("friend", tmpD) : null;
    for (let i = 0; i < 4; i++) {
      const pos = this.camera.position;
      const gap = tmpLine.set(pelvis, head).closestPointToPoint(pos, true, tmpC).distanceTo(pos) - clear;
      // A companion flying around the child never brushes the lens.
      const flyBy = friend ? friend.distanceTo(pos) - character.height * 0.4 : 1;
      const short = -Math.min(gap, flyBy);
      if (short <= 0) break;
      cam.dist += short + 0.01;
      pos.copy(cam.target).addScaledVector(dir, cam.dist);
    }
    this.camera.lookAt(cam.target);
    this.camera.near = Math.max(0.05, cam.dist * 0.05);
    this.camera.updateProjectionMatrix();
  }

  private spanDist = 0;
  private cssHeight = 0;
  /** How far hair and a hat rise above the crown, measured once a build. */
  private headroom = 0.08;

  /**
   * A short stage's span for a focus, into `out` (the target) and
   * `spanDist`: the child fills the stage's height between `top` and
   * `bottom`, centred on the body (and a companion, for the friend shot).
   */
  private span(focus: Focus, tanV: number, aspect: number, out: THREE.Vector3): boolean {
    const character = this.character;
    if (!character) return false;
    const anchors = character.puppet.anchors;
    const world = (name: keyof typeof anchors, v: THREE.Vector3) => anchors[name].bone.localToWorld(v.copy(anchors[name].at));
    const body = character.puppet.bones.pelvis.getWorldPosition(tmpA);
    const top = world("crown", tmpB).y + this.headroom;
    const knees = (world("kneeL", tmpC).y + world("kneeR", tmpD).y) / 2;
    const feet = Math.min(world("footL", tmpC).y, world("footR", tmpD).y);
    let high = top;
    let low = knees - 0.04;
    let width = 0;
    out.set(body.x, 0, body.z);
    switch (focus) {
      case "head":
        low = world("collar", tmpC).y - 0.1;
        out.set(world("eyes", tmpC).x, 0, world("eyes", tmpC).z);
        break;
      case "feet":
      case "legs":
      case "wide":
        low = feet - 0.11; // the soles and their shadow clear the edge
        break;
      case "friend": {
        if (!character.puppet.friend) break;
        const pal = world("friend", tmpC);
        high = Math.max(high, pal.y + 0.16);
        low = Math.min(low, pal.y - 0.16);
        width = Math.hypot(pal.x - body.x, pal.z - body.z) + 0.7;
        out.set((pal.x + body.x) / 2, 0, (pal.z + body.z) / 2);
        break;
      }
      default:
        break;
    }
    out.y = (high + low) / 2;
    this.spanDist = Math.max((high - low) / 2 / tanV, width / 2 / (tanV * aspect));
    return true;
  }

  /** Remember the framing the look gave: the camera returns to it. */
  private rememberBase() {
    const c = this.camera;
    const dir = c.getWorldDirection(new THREE.Vector3());
    const pos = c.position;
    const denominator = dir.x * dir.x + dir.z * dir.z;
    const along = denominator > 1e-6 ? -(pos.x * dir.x + pos.z * dir.z) / denominator : 3;
    const target = pos.clone().addScaledVector(dir, along);
    this.base = { target, dist: along, dir: dir.clone().negate() };
    this.cam.target.copy(target);
    this.cam.dist = along;
    this.cam.yaw = 0;
    this.cam.lift = 0;
  }

  draw(renderer: THREE.WebGLRenderer, t: number, dt: number, canvasHeight: number, still: number) {
    this.now = t;
    if (this.leaving && t - this.leaving.start >= LEAVE_S) {
      const { next, cue, slot } = this.leaving;
      this.leaving = null;
      this.swap(next, outfitKey(next));
      this.react(next, cue, slot, t);
    }
    const character = this.character;
    const stage = this.stage;
    if (!character || !stage || !this.width) return;
    if (!this.dragging && Math.abs(this.yawVelocity) > 0.001) {
      this.yaw += this.yawVelocity * dt;
      this.yawVelocity *= Math.pow(0.04, dt);
    }
    this.holder.rotation.y = this.yaw;
    if (!this.framed) {
      this.engine.look.frame(this.camera, this.kind, this.width / this.height, character);
      this.rememberBase();
      this.framed = true;
    }
    this.performer.update(t, dt, this.camera);
    if (this.reduced) {
      character.update(still, 0);
      stage.update(0, 0);
    } else {
      character.update(t, dt);
      stage.update(t, dt);
    }
    if (this.leaving) {
      const k = Math.min(1, (t - this.leaving.start) / LEAVE_S);
      for (const part of this.leaving.parts)
        placePart(part, 1 - 0.6 * k * k, this.leaving.slot === "headwear" ? 0.12 * k : 0);
    }
    this.applyArrival(t);
    this.moveCamera(dt);
    for (const a of this.accents) a.handle.update(t - a.start);
    this.accents = this.accents.filter((a) => {
      if (t - a.start <= a.handle.duration) return true;
      this.fx.remove(a.handle.object);
      a.handle.dispose();
      return false;
    });
    renderer.setViewport(0, 0, this.width, this.height);
    renderer.setScissor(0, 0, this.width, this.height);
    renderer.render(stage.scene, this.camera);
    const c = this.context2d;
    // The first frames fade in over the flat drawing; then each replaces it.
    this.fade = this.engine.manual ? 1 : Math.min(1, this.fade + Math.max(dt, 1 / 60) * 4);
    c.globalCompositeOperation = this.fade < 1 ? "source-over" : "copy";
    c.globalAlpha = this.reduced ? 1 : this.fade;
    c.drawImage(renderer.domElement, 0, canvasHeight - this.height, this.width, this.height, 0, 0, this.width, this.height);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    this.drawOver(c, t);
    this.dirty = false;
  }

  /** Over the picture: the old place opening onto the new, a flash, a
   * spotlight. Plain 2D, cheap on any device. */
  private drawOver(c: CanvasRenderingContext2D, t: number) {
    const w = this.width;
    const h = this.height;
    const x = this.crossfade;
    if (x) {
      const k = Math.min(1, (t - x.start) / x.dur);
      if (k >= 1) this.crossfade = null;
      else if (x.iris) {
        const e = 1 - Math.pow(1 - k, 3);
        const r = e * Math.hypot(w, h) * 0.62;
        const cx = w / 2;
        const cy = h * 0.55;
        c.save();
        c.beginPath();
        c.rect(0, 0, w, h);
        c.arc(cx, cy, r, 0, Math.PI * 2, true);
        c.clip("evenodd");
        c.drawImage(x.canvas, 0, 0, w, h);
        c.restore();
        c.save();
        c.globalCompositeOperation = "lighter";
        c.strokeStyle = x.color;
        c.globalAlpha = 0.7 * (1 - k);
        c.lineWidth = Math.max(2, w * 0.012);
        c.beginPath();
        c.arc(cx, cy, r, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      } else {
        c.globalAlpha = 1 - k;
        c.drawImage(x.canvas, 0, 0, w, h);
        c.globalAlpha = 1;
      }
    }
    this.overlays = this.overlays.filter((o) => t - o.start < o.dur);
    for (const o of this.overlays) {
      const k = (t - o.start) / o.dur;
      c.save();
      if (o.kind === "flash") {
        const a = Math.pow(1 - k, 2) * 0.75;
        const g = c.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.7);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.5, `rgba(255,240,200,${a * 0.4})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.globalCompositeOperation = "lighter";
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      } else {
        const a = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4) * 0.5;
        const g = c.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.22, w / 2, h * 0.55, Math.max(w, h) * 0.75);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1, `rgba(8,4,24,${a})`);
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
      }
      c.restore();
    }
  }

  /** Rebuild after a tier change. */
  rebuild(outfit: Outfit | null) {
    this.stageKey = "";
    this.outfitKey = "";
    this.leaving = null;
    this.arrival = null;
    if (outfit) this.setOutfit(outfit);
  }

  dispose() {
    this.engine.remove(this);
    if (this.character) {
      this.holder.remove(this.character.root);
      this.character.dispose();
    }
    for (const a of this.accents) a.handle.dispose();
    this.accents = [];
    this.stage?.dispose();
    this.character = null;
    this.stage = null;
  }
}

type Thumb = {
  key: string;
  item: RewardItem;
  skin: RewardItem;
  size: number;
  resolve: (canvas: HTMLCanvasElement) => void;
  reject: (error: unknown) => void;
};

export class AvatarEngine {
  readonly views = new Set<AvatarView>();
  private outfits = new WeakMap<AvatarView, Outfit>();
  private running = false;
  private lost = false;
  private last = 0;
  private readonly started = performance.now();
  private canvasW = 1;
  private canvasH = 1;
  private readonly intervals: number[] = [];
  private readonly draws: number[] = [];
  private slowSince = 0;
  private readonly thumbs = new Map<string, Promise<HTMLCanvasElement>>();
  private readonly queue: Thumb[] = [];
  /** The frame before this one drew tiles' items. */
  private tiledLast = false;
  private readonly thumbCamera = new THREE.PerspectiveCamera(28, 1, 0.05, 140);
  /** Driven by `renderAt` instead of the display (contact sheets). */
  manual = false;
  private manualTime = 0;
  context: LookContext;

  constructor(
    readonly look: AvatarLook,
    readonly renderer: THREE.WebGLRenderer,
    public tier: Tier,
    readonly probeMs: number,
    readonly time: { value: number },
    readonly pixelRatio: { value: number },
    private readonly entry: LookEntry,
  ) {
    this.context = { tier, settings: look.tiers[tier], time, pixelRatio };
    look.setupRenderer(renderer);
    renderer.setPixelRatio(1);
    renderer.setScissorTest(true);
    renderer.domElement.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.lose("The avatar's WebGL context was lost");
    });
    document.addEventListener("visibilitychange", () => this.wake());
  }

  get settings() {
    return this.context.settings;
  }

  /** Seconds on the engine's clock. */
  clock() {
    return this.manual ? this.manualTime : (performance.now() - this.started) / 1000;
  }

  createView(canvas: HTMLCanvasElement, kind: ViewKind, outfit: Outfit, onFallback: Fallback, seed?: number) {
    const view = new AvatarView(this, canvas, kind, outfit, onFallback, seed);
    this.views.add(view);
    this.outfits.set(view, outfit);
    return view;
  }

  /** Remember a view's outfit, for rebuilding at another tier. */
  track(view: AvatarView, outfit: Outfit) {
    this.outfits.set(view, outfit);
  }
  outfitOf(view: AvatarView) {
    return this.outfits.get(view);
  }

  remove(view: AvatarView) {
    this.views.delete(view);
  }

  /** Start the loop if anything needs drawing. */
  wake() {
    if (this.manual || this.running || this.lost || document.visibilityState === "hidden") return;
    const needed =
      [...this.views].some((v) => v.visible && (v.animating || v.dirty)) ||
      this.queue.length > 0;
    if (!needed) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((now) => this.tick(now));
  }

  /** Draw every visible view at `t` seconds (manual clock). */
  renderAt(t: number, dt = 1 / 60) {
    this.manual = true;
    this.manualTime = t;
    this.frame(t, dt, 0, true);
  }

  private ensureSize(w: number, h: number) {
    if (w <= this.canvasW && h <= this.canvasH) return;
    this.canvasW = Math.min(MAX_CANVAS, Math.max(this.canvasW, w));
    this.canvasH = Math.min(MAX_CANVAS, Math.max(this.canvasH, h));
    this.renderer.setSize(this.canvasW, this.canvasH, false);
  }

  private frame(t: number, dt: number, interval: number, all: boolean) {
    const drawStart = performance.now();
    let drew = 0;
    let animating = false;
    for (const view of this.views) {
      if (!view.visible || (!all && !view.animating && !view.dirty)) continue;
      animating ||= view.animating;
      const w = view.canvas.width;
      const h = view.canvas.height;
      this.ensureSize(w, h);
      this.time.value = view.reduced ? 1.2 : t;
      try {
        view.draw(this.renderer, t, dt, this.canvasH, 1.2);
        drew++;
      } catch (error) {
        console.error("An avatar view failed to draw", error);
        view.onFallback();
        view.dispose();
      }
    }
    this.time.value = t;
    const viewsMs = performance.now() - drawStart;
    // Tiles' items: one each frame whatever the frame cost, and more while
    // it has time left. A machine whose stage alone takes the budget (a
    // laptop drawing in software) drew none, ever; a tile waits for its
    // item (ItemThumb.tsx), so that left the studio's tiles empty.
    const tiled = this.queue.length > 0;
    if (tiled) this.drawThumb(this.queue.shift()!);
    while (this.queue.length && performance.now() - drawStart < 10) this.drawThumb(this.queue.shift()!);
    if (drew && !this.manual) {
      this.draws.push(viewsMs);
      // A frame after tiles were drawn was late for them, not for the
      // views: it says nothing about the pace this tier can hold.
      const paced = !this.tiledLast;
      if (paced && animating && interval < 1000) this.intervals.push(interval);
      if (this.intervals.length > 240) this.intervals.splice(0, 120);
      if (this.draws.length > 240) this.draws.splice(0, 120);
      if (paced) this.watchPace(interval, animating, performance.now());
    }
    this.tiledLast = tiled;
  }

  private tick(now: number) {
    if (this.lost || this.manual || document.visibilityState === "hidden") {
      this.running = false;
      return;
    }
    const dt = Math.min(0.05, (now - this.last) / 1000);
    const interval = now - this.last;
    this.last = now;
    this.frame((now - this.started) / 1000, dt, interval, false);
    const more =
      [...this.views].some((v) => v.visible && (v.animating || v.dirty)) ||
      this.queue.length > 0;
    if (!more) {
      this.running = false;
      return;
    }
    requestAnimationFrame((next) => this.tick(next));
  }

  /** A second of slow frames steps down a tier, and never back up: the
   * quality holds still rather than flicker between two. */
  private watchPace(interval: number, animating: boolean, now: number) {
    if (!animating || this.tier === "low") return;
    if (interval < SLOW_FRAME_MS) {
      this.slowSince = 0;
      return;
    }
    if (!this.slowSince) this.slowSince = now;
    const recent = this.intervals.slice(-90);
    if (now - this.slowSince > 1000 && recent.length >= 12 && median(recent.slice(-20)) > SLOW_FRAME_MS)
      this.setTier(this.tier === "high" ? "medium" : "low");
  }

  setTier(tier: Tier) {
    if (tier === this.tier) return;
    console.info(`Avatars step from ${this.tier} to ${tier} quality`);
    this.tier = tier;
    this.context = { ...this.context, tier, settings: this.look.tiers[tier] };
    this.slowSince = 0;
    this.intervals.length = 0;
    this.thumbs.clear();
    for (const view of this.views) view.rebuild(this.outfits.get(view) ?? null);
  }

  /** One item drawn alone, `size` px square, cached. */
  thumbnail(item: RewardItem, skin: RewardItem, size: number): Promise<HTMLCanvasElement> {
    const key = `${item.id}|${item.slot === "skin" ? "" : skin.id}|${size}|${this.tier}`;
    let found = this.thumbs.get(key);
    if (!found) {
      found = new Promise<HTMLCanvasElement>((resolve, reject) =>
        this.queue.push({ key, item, skin, size, resolve, reject }),
      );
      this.thumbs.set(key, found);
      this.wake();
      if (this.manual) while (this.queue.length) this.drawThumb(this.queue.shift()!);
    }
    return found;
  }

  private drawThumb(job: Thumb) {
    if (this.lost) {
      job.reject(new Error("WebGL is gone"));
      return;
    }
    let stage: StageHandle | null = null;
    let handle: ReturnType<AvatarLook["buildItem"]> | null = null;
    try {
      const background = job.item.slot === "background" ? job.item : undefined;
      stage = this.look.buildStage(background ? "portrait" : "item", background, this.context);
      handle = this.look.buildItem(job.item, job.skin, this.context);
      stage.scene.add(handle.root);
      this.time.value = 1.7;
      handle.update(1.7, 0);
      stage.update(1.7, 0);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      handle.bounds.getSize(size);
      handle.bounds.getCenter(center);
      const camera = this.thumbCamera;
      camera.aspect = 1;
      const fit = Math.max(size.x, size.y, size.z * 0.6) * 1.18;
      const dist = fit / 2 / Math.tan((camera.fov * Math.PI) / 360) + size.z / 2;
      const dir = new THREE.Vector3(0, 0.18, 1).normalize();
      camera.position.copy(center).addScaledVector(dir, dist);
      camera.lookAt(center);
      camera.near = Math.max(0.02, dist * 0.05);
      camera.updateProjectionMatrix();
      const px = Math.min(MAX_CANVAS, Math.round(job.size));
      this.ensureSize(px, px);
      this.renderer.setViewport(0, 0, px, px);
      this.renderer.setScissor(0, 0, px, px);
      this.renderer.render(stage.scene, camera);
      const out = document.createElement("canvas");
      out.width = out.height = px;
      out.getContext("2d")!.drawImage(this.renderer.domElement, 0, this.canvasH - px, px, px, 0, 0, px, px);
      job.resolve(out);
    } catch (error) {
      console.error(`The item ${job.item.id} was not drawn`, error);
      this.thumbs.delete(job.key);
      job.reject(error);
    } finally {
      if (handle) {
        stage?.scene.remove(handle.root);
        handle.dispose();
      }
      stage?.dispose();
    }
  }

  private lose(message: string) {
    if (this.lost) return;
    this.lost = true;
    console.error(message);
    for (const view of [...this.views]) view.onFallback();
    for (const job of this.queue.splice(0)) job.reject(new Error(message));
    engines.delete(this.entry.id);
  }

  stats(): EngineStats {
    const info = this.renderer.info.render;
    const gl = this.renderer.getContext();
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      tier: this.tier,
      probeMs: this.probeMs,
      renderer: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : "unknown",
      frameMs: median(this.intervals),
      frameP95: percentile(this.intervals, 0.95),
      drawMs: median(this.draws),
      views: this.views.size,
      calls: info.calls,
      triangles: info.triangles,
    };
  }
}

function median(values: readonly number[]) {
  return percentile(values, 0.5);
}
function percentile(values: readonly number[], p: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]!;
}

/** Draw a heavy scene a few times, waiting for the GPU each time, and
 * return the median milliseconds. */
function probe(look: AvatarLook, renderer: THREE.WebGLRenderer, context: LookContext, outfit: Outfit) {
  const stage = look.buildStage("studio", outfit.background, context);
  const character = look.buildCharacter(outfit, context);
  stage.scene.add(character.root);
  const camera = new THREE.PerspectiveCamera(30, 2 / 3, 0.05, 140);
  look.frame(camera, "studio", 2 / 3, character);
  const performer = new Performer(1);
  performer.attach(character.puppet);
  renderer.setPixelRatio(1);
  renderer.setSize(360, 540, false);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const times: number[] = [];
  for (let i = 0; i < 10; i++) {
    const start = performance.now();
    context.time.value = i / 30;
    performer.update(i / 30, 1 / 30, camera);
    character.update(i / 30, 1 / 30);
    stage.update(i / 30, 1 / 30);
    renderer.render(stage.scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    // The first two compile shaders; they don't count.
    if (i >= 2) times.push(performance.now() - start);
  }
  stage.scene.remove(character.root);
  character.dispose();
  stage.dispose();
  return median(times);
}

function makeRenderer(antialias: boolean) {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias,
    alpha: false,
    powerPreference: "default",
    failIfMajorPerformanceCaveat: false,
  });
  renderer.setClearColor(0x16123a, 1);
  return renderer;
}

const engines = new Map<string, Promise<AvatarEngine | null>>();

/** The page's avatar engine for a look (the current one unless a
 * development page compares looks), or null where WebGL can't run. */
export function avatarEngine(probeOutfit: () => Outfit, entry: LookEntry = currentLook): Promise<AvatarEngine | null> {
  let found = engines.get(entry.id);
  if (found) return found;
  found = (async () => {
    try {
      const look = await entry.load3D();
      const time = { value: 0 };
      const pixelRatio = { value: Math.min(window.devicePixelRatio || 1, 2) };
      let renderer = makeRenderer(true);
      const high: LookContext = { tier: "high", settings: look.tiers.high, time, pixelRatio };
      look.setupRenderer(renderer);
      const ms = probe(look, renderer, high, probeOutfit());
      const forced = new URLSearchParams(location.hash.slice(1)).get("avatar-tier") as Tier | null;
      const tier: Tier = forced && look.tiers[forced] ? forced : ms < PROBE_HIGH_MS ? "high" : ms < PROBE_MEDIUM_MS ? "medium" : "low";
      if (!look.tiers[tier].antialias) {
        renderer.dispose();
        renderer = makeRenderer(false);
      }
      pixelRatio.value = Math.min(window.devicePixelRatio || 1, look.tiers[tier].pixelRatio);
      const created = new AvatarEngine(look, renderer, tier, ms, time, pixelRatio, entry);
      if (entry === currentLook)
        (window as unknown as { __ampAvatar?: () => EngineStats }).__ampAvatar = () => created.stats();
      return created;
    } catch (error) {
      console.warn("Avatars draw flat: WebGL is not available", error);
      return null;
    }
  })();
  engines.set(entry.id, found);
  return found;
}
