import type { Layout, Scene } from "../../math/scene";
import { laidOut } from "./fit";

/** The narrowest layout tried in the answer sheet. */
const NARROWEST = 160;

/** Laid out too narrow, labels run into each other: that layout does not
 * read at any size. */
function crowded(layout: Layout) {
  const boxes = layout.items.flatMap((d) => (d.k === "text" ? [d.box] : []));
  return boxes.some((a, i) =>
    boxes
      .slice(i + 1)
      .some(
        (b) =>
          a.x0 < b.x1 - 2 &&
          b.x0 < a.x1 - 2 &&
          a.y0 < b.y1 - 2 &&
          b.y0 < a.y1 - 2,
      ),
  );
}

/**
 * The figure fitted to a box in the answer sheet (LetterSheet, which loads
 * on its own): the widest layout, no wider than `maxWidth`, that reads in
 * `room` pixels of height, scaled down whole to at most `room`. Narrower
 * layouts draw the same labels beside a smaller drawing, so they read in
 * less height. Null when none reads.
 */
export function fitLetterFigureIn(
  scene: Scene,
  maxWidth: number,
  room: number,
): { width: number; height: number } | null {
  for (let width = Math.floor(maxWidth); width >= NARROWEST; width -= 8) {
    const laid = laidOut(scene, width);
    if (!crowded(laid.layout) && laid.legible <= room)
      return { width, height: Math.floor(Math.min(laid.height, room)) };
  }
  return null;
}
