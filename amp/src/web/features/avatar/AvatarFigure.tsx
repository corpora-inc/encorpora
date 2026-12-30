import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { ViewKind } from "../../../avatar/look";
import { currentLook, type LookEntry } from "../../../avatar/registry";
import type { AvatarView } from "../../../avatar/engine";
import type { Cue, SoundCue } from "../../../avatar/motion/types";
import { outfitKey, resolveOutfit, type Outfit } from "../../../rewards/outfit";
import styles from "./Avatar.module.css";

/** Something to react to: a new `id` plays it once (docs/avatar.md,
 * "Motion"). */
export type Cheer = { id: number; cue: Cue };

/** The engine and the look's 3D half: their own chunks, loaded on first
 * use, never with the app's entry (docs/avatar.md, "Rendering"). */
export const loadEngine = (look: LookEntry = currentLook) =>
  import("../../../avatar/engine").then((module) =>
    module.avatarEngine(() => resolveOutfit({}, null), look),
  );

/** A press that barely moved and was quick is a tap, not a turn. */
const TAP_MOVE_PX = 8;
const TAP_MS = 350;

const REDUCED = "(prefers-reduced-motion: reduce)";
const MAX_RATIO = 2;

/**
 * A learner's avatar at any size: a 48 px badge to the studio's stage. It
 * fills its box (the caller sizes it, so nothing moves when it paints).
 *
 * Where the 3D view is on its way the box waits in the market's night, and
 * the view fades in: one picture, never the flat drawing first and another
 * figure in its place a moment later (founder, 2026-12-29: "starts unstyled
 * and then changes ... it should probably wait"). The flat drawing is for a
 * figure that asks for it (`flat`) and where WebGL can't run, or is lost.
 * Every avatar on a page shares one renderer
 * (src/avatar/engine.ts), which draws only views on screen, only while the
 * tab is visible, and holds still under reduced motion.
 */
export function AvatarFigure({
  outfit,
  kind,
  label,
  cheer,
  turnable = false,
  flat = false,
  look = currentLook,
  seed,
  onSound,
  reduced: forceReduced,
  className = "",
}: {
  outfit: Outfit;
  kind: ViewKind;
  /** What a screen reader hears. */
  label: string;
  cheer?: Cheer;
  /** Drag (or arrow keys) turn the avatar round. */
  turnable?: boolean;
  /** The flat drawing only: no WebGL and no three.js, for a small avatar
   * on a screen that is about something else (practice's points badge). */
  flat?: boolean;
  /** Another look than the current one (the development page). */
  look?: LookEntry;
  /** Makes its motion repeatable (contact sheets, the development page). */
  seed?: number;
  /** A reaction asks for a sound, with the cue it answers (sound.ts). */
  onSound?: (cue: SoundCue, about: Cue) => void;
  /** Reduced motion whatever the system says (the development page). */
  reduced?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<AvatarView | null>(null);
  const latest = useRef(outfit);
  latest.current = outfit;
  const visible = useRef(false);
  const drag = useRef<{ x: number; x0: number; y0: number; at: number; id: number } | null>(null);
  const cheered = useRef(cheer?.id ?? 0);
  const sound = useRef(onSound);
  sound.current = onSound;
  const forced = useRef(forceReduced);
  forced.current = forceReduced;
  useEffect(() => {
    if (forceReduced !== undefined) view.current?.setReducedMotion(forceReduced);
  }, [forceReduced]);

  // The flat drawing: a flat figure's own picture, and the stand-in once
  // the 3D view is known not to come. Never a first paint before 3D.
  const standIn = useRef(flat);
  const drawFlat = useRef(() => {});
  drawFlat.current = () => {
    const element = canvas.current;
    if (!element || !standIn.current || view.current?.painted) return;
    void look
      .loadFlat()
      .then((flat) => {
        const context = element.getContext("2d");
        // Asked for before the figure went back to waiting for 3D: stale.
        if (!context || !standIn.current || view.current?.painted) return;
        flat.drawAvatar(context, latest.current, {
          width: element.width,
          height: element.height,
          kind,
          t: 1.2,
        });
        element.dataset.avatar ??= "flat";
      })
      .catch((error) => console.error("The avatar's flat drawing failed", error));
  };

  useEffect(() => {
    const element = canvas.current;
    const holder = box.current;
    if (!element || !holder) return;
    let cancelled = false;
    // Before the first size(): a figure that fell back, then asks again
    // (another look, another kind), waits for 3D again.
    standIn.current = flat;
    const reduced = window.matchMedia(REDUCED);
    const size = () => {
      const { width, height } = holder.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
      if (view.current) view.current.setSize(width, height, ratio);
      else {
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
      }
      drawFlat.current();
    };
    size();
    const resize = new ResizeObserver(size);
    resize.observe(holder);
    const seen = new IntersectionObserver((entries) => {
      visible.current = entries.some((entry) => entry.isIntersecting);
      view.current?.setVisible(visible.current);
    });
    seen.observe(holder);
    const motion = () => view.current?.setReducedMotion(forced.current ?? reduced.matches);
    reduced.addEventListener("change", motion);

    /** No 3D view here (no WebGL, its code didn't load, the context was
     * lost): the flat drawing stands in. */
    const fallBack = () => {
      if (cancelled) return;
      view.current = null;
      standIn.current = true;
      element.dataset.avatar = "flat";
      drawFlat.current();
    };
    if (!flat)
      void loadEngine(look)
        .then((engine) => {
          if (cancelled) return;
          if (!engine) return fallBack();
          const created = engine.createView(
            element,
            kind,
            latest.current,
            fallBack,
            seed,
          );
          created.onSound = (cue, reaction) => sound.current?.(cue, reaction.cue);
          view.current = created;
          element.dataset.avatar = "3d";
          size();
          created.setReducedMotion(forced.current ?? reduced.matches);
          created.setVisible(visible.current);
        })
        .catch((error) => {
          console.error("The avatar's 3D view failed to load", error);
          fallBack();
        });

    return () => {
      cancelled = true;
      resize.disconnect();
      seen.disconnect();
      reduced.removeEventListener("change", motion);
      view.current?.dispose();
      view.current = null;
    };
    // One view per mounted figure; its kind and look never change.
  }, [kind, flat, look, seed]);

  // A new outfit, and the happy moment that comes with one.
  const key = outfitKey(outfit);
  useEffect(() => {
    const id = cheer?.id ?? 0;
    const cue = id !== cheered.current ? cheer?.cue : undefined;
    cheered.current = id;
    view.current?.setOutfit(latest.current, cue);
    drawFlat.current();
    // The cue goes with its id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cheer?.id]);

  /** -1..1 across and up, for the view's camera. */
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const r = event.currentTarget.getBoundingClientRect();
    return [((event.clientX - r.left) / (r.width || 1)) * 2 - 1, 1 - ((event.clientY - r.top) / (r.height || 1)) * 2] as const;
  };

  const turn = turnable
    ? {
        tabIndex: 0,
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, x0: event.clientX, y0: event.clientY, at: event.timeStamp, id: event.pointerId };
        },
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
          const from = drag.current;
          // Eyes follow a mouse that hovers.
          if (!from && event.pointerType === "mouse") view.current?.pointer(...at(event));
          if (!from || from.id !== event.pointerId) return;
          const width = event.currentTarget.clientWidth || 1;
          if (Math.abs(event.clientX - from.x0) < TAP_MOVE_PX && Math.abs(event.clientY - from.y0) < TAP_MOVE_PX) return;
          view.current?.drag(((event.clientX - from.x) / width) * Math.PI * 1.4);
          from.x = event.clientX;
        },
        onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
          const from = drag.current;
          drag.current = null;
          const still =
            from &&
            Math.abs(event.clientX - from.x0) < TAP_MOVE_PX &&
            Math.abs(event.clientY - from.y0) < TAP_MOVE_PX &&
            event.timeStamp - from.at < TAP_MS;
          if (still) view.current?.tap(...at(event));
          else view.current?.release();
        },
        onPointerLeave: () => view.current?.pointer(null),
        onPointerCancel: () => {
          drag.current = null;
          view.current?.release();
        },
        onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
          const step = event.key === "ArrowLeft" ? -0.35 : event.key === "ArrowRight" ? 0.35 : 0;
          if (!step) return;
          event.preventDefault();
          view.current?.drag(step);
          view.current?.release();
        },
      }
    : {};

  return (
    <div
      ref={box}
      className={`${styles.figure} ${turnable ? styles.turnable : ""} ${className}`}
      role="img"
      aria-label={label}
      {...turn}
    >
      <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
    </div>
  );
}
