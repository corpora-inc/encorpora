import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { ViewKind } from "../../../avatar/look";
import { currentLook } from "../../../avatar/registry";
import type { AvatarView } from "../../../avatar/engine";
import { outfitKey, resolveOutfit, type Outfit } from "../../../rewards/outfit";
import styles from "./Avatar.module.css";

/** A happy moment: a new `id` plays it once, at this size. */
export type Cheer = { id: number; size: "small" | "big" };

/** The engine and the look's 3D half: their own chunks, loaded on first
 * use, never with the app's entry (docs/avatar.md, "Rendering"). */
export const loadEngine = () =>
  import("../../../avatar/engine").then((module) =>
    module.avatarEngine(() => resolveOutfit({}, null)),
  );

const REDUCED = "(prefers-reduced-motion: reduce)";
const MAX_RATIO = 2;

/**
 * A learner's avatar at any size: a 48 px badge to the studio's stage. It
 * fills its box (the caller sizes it, so nothing moves when it paints).
 *
 * The flat drawing paints first and stays where WebGL can't run; the 3D
 * view fades in over it. Every avatar on a page shares one renderer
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
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<AvatarView | null>(null);
  const latest = useRef(outfit);
  latest.current = outfit;
  const visible = useRef(false);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const cheered = useRef(cheer?.id ?? 0);

  // The flat drawing: first paint, and the fallback.
  const drawFlat = useRef(() => {});
  drawFlat.current = () => {
    const element = canvas.current;
    if (!element || view.current?.painted) return;
    void currentLook
      .loadFlat()
      .then((flat) => {
        const context = element.getContext("2d");
        if (!context || view.current?.painted) return;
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
    const motion = () => view.current?.setReducedMotion(reduced.matches);
    reduced.addEventListener("change", motion);

    if (!flat)
      void loadEngine()
        .then((engine) => {
          if (cancelled || !engine) return;
          const created = engine.createView(element, kind, latest.current, () => {
            view.current = null;
            element.dataset.avatar = "flat";
            drawFlat.current();
          });
          view.current = created;
          element.dataset.avatar = "3d";
          size();
          created.setReducedMotion(reduced.matches);
          created.setVisible(visible.current);
        })
        .catch((error) => console.error("The avatar's 3D view failed to load", error));

    return () => {
      cancelled = true;
      resize.disconnect();
      seen.disconnect();
      reduced.removeEventListener("change", motion);
      view.current?.dispose();
      view.current = null;
    };
    // One view per mounted figure; its kind never changes.
  }, [kind, flat]);

  // A new outfit, and the happy moment that comes with one.
  const key = outfitKey(outfit);
  useEffect(() => {
    const id = cheer?.id ?? 0;
    const react = id !== cheered.current ? cheer?.size : undefined;
    cheered.current = id;
    view.current?.setOutfit(latest.current, react);
    drawFlat.current();
  }, [key, cheer?.id, cheer?.size]);

  const turn = turnable
    ? {
        tabIndex: 0,
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, id: event.pointerId };
        },
        onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
          const from = drag.current;
          if (!from || from.id !== event.pointerId) return;
          const width = event.currentTarget.clientWidth || 1;
          view.current?.drag(((event.clientX - from.x) / width) * Math.PI * 1.4);
          from.x = event.clientX;
        },
        onPointerUp: () => {
          drag.current = null;
          view.current?.release();
        },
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
