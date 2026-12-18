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
 * This module is the only one that imports three.js at run time, with the
 * look's 3D half; both load on first use, never with the app's entry.
 */
import * as THREE from "three";
import type { RewardItem } from "../rewards/catalog";
import { outfitKey, type Outfit } from "../rewards/outfit";
import { currentLook } from "./registry";
import type {
  AvatarLook,
  CharacterHandle,
  LookContext,
  StageHandle,
  Tier,
  ViewKind,
} from "./look";

/** Frame time (ms, median of synced frames) under which a tier holds. */
const PROBE_HIGH_MS = 7;
const PROBE_MEDIUM_MS = 16;
/** A running page whose frames take longer than this steps down a tier. */
const SLOW_FRAME_MS = 45;
const MAX_CANVAS = 2048;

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

export class AvatarView {
  private character: CharacterHandle | null = null;
  private stage: StageHandle | null = null;
  private stageKey = "";
  private outfitKey = "";
  private readonly holder = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 140);
  private readonly context2d: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private framed = false;
  private yawVelocity = 0;
  private dragging = false;
  private fade = 0;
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
  ) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The avatar's canvas has no 2D context");
    this.context2d = context;
    this.yaw = kind === "studio" ? -0.28 : kind === "badge" ? -0.18 : -0.22;
    this.setOutfit(outfit);
  }

  /** Dress the avatar. `react` plays the happy moment once it's on. */
  setOutfit(outfit: Outfit, react?: "small" | "big") {
    this.engine.track(this, outfit);
    const key = outfitKey(outfit);
    const backgroundKey = `${outfit.background.id}|${this.engine.tier}`;
    if (backgroundKey !== this.stageKey) {
      this.stage?.scene.remove(this.holder);
      this.stage?.dispose();
      this.stage = this.engine.look.buildStage(this.kind, outfit.background, this.engine.context);
      this.stage.scene.add(this.holder);
      this.stageKey = backgroundKey;
    }
    if (key !== this.outfitKey || !this.character) {
      const old = this.character;
      if (old) {
        this.holder.remove(old.root);
        old.dispose();
      }
      this.character = this.engine.look.buildCharacter(outfit, this.engine.context, this.kind);
      this.holder.add(this.character.root);
      this.outfitKey = key;
      this.framed = false;
    }
    if (react) this.character.react(react);
    this.dirty = true;
    this.engine.wake();
    if (react && this.reduced) {
      // Still: the happy face shows for a moment, then the usual one.
      setTimeout(() => {
        this.dirty = true;
        this.engine.wake();
      }, 1300);
    }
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
    this.engine.wake();
  }

  /** Whether a 3D frame is on the canvas yet (until then the flat
   * drawing stands in). */
  get painted() {
    return this.fade > 0;
  }

  /** True while this view must draw every frame. */
  get animating() {
    return this.visible && (!this.reduced || Math.abs(this.yawVelocity) > 0.01);
  }

  draw(renderer: THREE.WebGLRenderer, t: number, dt: number, canvasHeight: number) {
    const character = this.character;
    const stage = this.stage;
    if (!character || !stage || !this.width) return;
    if (!this.dragging && Math.abs(this.yawVelocity) > 0.001) {
      this.yaw += this.yawVelocity * dt;
      this.yawVelocity *= Math.pow(0.04, dt);
    }
    this.holder.rotation.y = this.yaw;
    if (this.reduced) {
      character.pose(t);
      stage.update(0, 0);
    } else {
      character.update(t, dt);
      stage.update(t, dt);
    }
    if (!this.framed) {
      this.engine.look.frame(this.camera, this.kind, this.width / this.height, character);
      this.framed = true;
    }
    renderer.setViewport(0, 0, this.width, this.height);
    renderer.setScissor(0, 0, this.width, this.height);
    renderer.render(stage.scene, this.camera);
    const c = this.context2d;
    // The first frames fade in over the flat drawing; then each replaces it.
    this.fade = Math.min(1, this.fade + Math.max(dt, 1 / 60) * 4);
    c.globalCompositeOperation = this.fade < 1 ? "source-over" : "copy";
    c.globalAlpha = this.reduced ? 1 : this.fade;
    c.drawImage(renderer.domElement, 0, canvasHeight - this.height, this.width, this.height, 0, 0, this.width, this.height);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    this.dirty = false;
  }

  /** Rebuild after a tier change. */
  rebuild(outfit: Outfit | null) {
    this.stageKey = "";
    this.outfitKey = "";
    if (outfit) this.setOutfit(outfit);
  }

  dispose() {
    this.engine.remove(this);
    if (this.character) {
      this.holder.remove(this.character.root);
      this.character.dispose();
    }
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
  private readonly thumbCamera = new THREE.PerspectiveCamera(28, 1, 0.05, 140);
  context: LookContext;

  constructor(
    readonly look: AvatarLook,
    readonly renderer: THREE.WebGLRenderer,
    public tier: Tier,
    readonly probeMs: number,
    readonly time: { value: number },
    readonly pixelRatio: { value: number },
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

  createView(canvas: HTMLCanvasElement, kind: ViewKind, outfit: Outfit, onFallback: Fallback) {
    const view = new AvatarView(this, canvas, kind, outfit, onFallback);
    this.views.add(view);
    this.outfits.set(view, outfit);
    return view;
  }

  /** Remember a view's outfit, for rebuilding at another tier. */
  track(view: AvatarView, outfit: Outfit) {
    this.outfits.set(view, outfit);
  }

  remove(view: AvatarView) {
    this.views.delete(view);
  }

  /** Start the loop if anything needs drawing. */
  wake() {
    if (this.running || this.lost || document.visibilityState === "hidden") return;
    const needed =
      [...this.views].some((v) => v.visible && (v.animating || v.dirty)) ||
      this.queue.length > 0;
    if (!needed) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame((now) => this.tick(now));
  }

  private ensureSize(w: number, h: number) {
    if (w <= this.canvasW && h <= this.canvasH) return;
    this.canvasW = Math.min(MAX_CANVAS, Math.max(this.canvasW, w));
    this.canvasH = Math.min(MAX_CANVAS, Math.max(this.canvasH, h));
    this.renderer.setSize(this.canvasW, this.canvasH, false);
  }

  private tick(now: number) {
    if (this.lost || document.visibilityState === "hidden") {
      this.running = false;
      return;
    }
    const dt = Math.min(0.05, (now - this.last) / 1000);
    const interval = now - this.last;
    this.last = now;
    const t = (now - this.started) / 1000;
    const drawStart = performance.now();
    let drew = 0;
    let animating = false;
    for (const view of this.views) {
      if (!view.visible || (!view.animating && !view.dirty)) continue;
      animating ||= view.animating;
      const w = view.canvas.width;
      const h = view.canvas.height;
      this.ensureSize(w, h);
      this.time.value = view.reduced ? 1.2 : t;
      try {
        view.draw(this.renderer, this.time.value, dt, this.canvasH);
        drew++;
      } catch (error) {
        console.error("An avatar view failed to draw", error);
        view.onFallback();
        view.dispose();
      }
    }
    this.time.value = t;
    // Tiles' items, a few each frame, within a budget.
    while (this.queue.length && performance.now() - drawStart < 10) this.drawThumb(this.queue.shift()!);
    if (drew) {
      this.draws.push(performance.now() - drawStart);
      if (animating && interval < 1000) this.intervals.push(interval);
      if (this.intervals.length > 240) this.intervals.splice(0, 120);
      if (this.draws.length > 240) this.draws.splice(0, 120);
      this.watchPace(interval, animating, now);
    }
    const more =
      [...this.views].some((v) => v.visible && (v.animating || v.dirty)) ||
      this.queue.length > 0;
    if (!more) {
      this.running = false;
      return;
    }
    requestAnimationFrame((next) => this.tick(next));
  }

  /** Several seconds of slow frames step down a tier. */
  private watchPace(interval: number, animating: boolean, now: number) {
    if (!animating || this.tier === "low") return;
    if (interval < SLOW_FRAME_MS) {
      this.slowSince = 0;
      return;
    }
    if (!this.slowSince) this.slowSince = now;
    const recent = this.intervals.slice(-90);
    if (now - this.slowSince > 3000 && recent.length >= 60 && median(recent) > SLOW_FRAME_MS)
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
    engine = null;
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
  renderer.setPixelRatio(1);
  renderer.setSize(360, 540, false);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const times: number[] = [];
  for (let i = 0; i < 10; i++) {
    const start = performance.now();
    context.time.value = i / 30;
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

let engine: Promise<AvatarEngine | null> | null = null;

/** The page's one avatar engine, or null where WebGL can't run. */
export function avatarEngine(probeOutfit: () => Outfit): Promise<AvatarEngine | null> {
  engine ??= (async () => {
    try {
      const look = await currentLook.load3D();
      const time = { value: 0 };
      const pixelRatio = { value: Math.min(window.devicePixelRatio || 1, 2) };
      let renderer = makeRenderer(true);
      const high: LookContext = { tier: "high", settings: look.tiers.high, time, pixelRatio };
      look.setupRenderer(renderer);
      const ms = probe(look, renderer, high, probeOutfit());
      const tier: Tier = ms < PROBE_HIGH_MS ? "high" : ms < PROBE_MEDIUM_MS ? "medium" : "low";
      if (!look.tiers[tier].antialias) {
        renderer.dispose();
        renderer = makeRenderer(false);
      }
      pixelRatio.value = Math.min(window.devicePixelRatio || 1, look.tiers[tier].pixelRatio);
      const created = new AvatarEngine(look, renderer, tier, ms, time, pixelRatio);
      (window as unknown as { __ampAvatar?: () => EngineStats }).__ampAvatar = () => created.stats();
      return created;
    } catch (error) {
      console.warn("Avatars draw flat: WebGL is not available", error);
      return null;
    }
  })();
  return engine;
}
