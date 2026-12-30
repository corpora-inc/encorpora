import type { Insets } from "../../../arcade-kit/contract";
import styles from "./Game.module.css";

/* What every page that runs a game shares: the child's arcade
   (GameScreen.tsx) and the public one (features/public-arcade). The bar and
   the turned screen are Game.module.css. */

/** The device's notch and home bar, where they reach the game's frame:
 * the frame runs to the screen's sides and bottom, under AMP's bar. A
 * framed game reads zero for `env(safe-area-inset-*)`; these are the real
 * numbers, at the screen's own sides (turned with it: the notch of an
 * upright phone is a turned screen's left). */
export function safeArea(frame: HTMLElement): Insets {
  const probe = document.createElement("div");
  probe.className = styles.insets!;
  frame.append(probe);
  const style = getComputedStyle(probe);
  const px = (value: string) => Math.max(0, Number.parseFloat(value) || 0);
  const insets = {
    top: 0,
    right: px(style.paddingRight),
    bottom: px(style.paddingBottom),
    left: px(style.paddingLeft),
  };
  probe.remove();
  return insets;
}

export const PauseGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5v14M16 5v14" />
  </svg>
);
export const PlayGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 5l12 7-12 7z" />
  </svg>
);
export const SoundGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </svg>
);
export const MutedGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 10v4h4l5 4V6L8 10zM16 9.5l5 5M21 9.5l-5 5" />
  </svg>
);
export const CloseGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);
