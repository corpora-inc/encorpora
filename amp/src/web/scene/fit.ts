import { layoutScene, type Scene } from "../../math/scene";
import { LEGIBLE_PX } from "./SceneSvg";
import { COMPACT_WIDTH } from "./useCompact";

/** A scene laid out at one width, and the least height it may be drawn at:
 * scaled down whole until its smallest label reads at 12 px. */
function laidOut(scene: Scene, width: number) {
  const layout = layoutScene({ ...scene, width });
  const smallest = Math.min(
    ...layout.items.flatMap((d) =>
      d.k === "text" ? d.t.runs.map((r) => r.size) : [],
    ),
  );
  const legible = Number.isFinite(smallest)
    ? Math.min(layout.height, (layout.height * LEGIBLE_PX) / smallest)
    : layout.height;
  // Laid out too narrow, labels run into each other: that layout does not
  // read at any size.
  const boxes = layout.items.flatMap((d) => (d.k === "text" ? [d.box] : []));
  const crowded = boxes.some((a, i) =>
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
  return { width, height: layout.height, legible, crowded };
}

/** The widths a scene may lay out at here, widest first: its own (capped on
 * phones, as SceneFigure does), then the phone's. Laid out narrower, the
 * same labels are larger beside the drawing, so it can be drawn shorter. */
function widths(scene: Scene, compact: boolean) {
  const own = compact
    ? Math.min(scene.width ?? 360, COMPACT_WIDTH)
    : (scene.width ?? 360);
  return [...new Set([own, Math.min(own, COMPACT_WIDTH)])];
}

/**
 * How a figure whose lettered parts are the options fits `room` pixels of
 * height: the widest layout that reads there, scaled down whole (the SVG's
 * viewBox, contained) to at most `room`, never below 12 px labels. Null when
 * no layout reads in that height.
 */
export function fitLetterFigure(
  scene: Scene,
  compact: boolean,
  room: number,
): { width: number; height: number } | null {
  for (const width of widths(scene, compact)) {
    const laid = laidOut(scene, width);
    if (laid.legible <= room)
      return { width, height: Math.floor(Math.min(laid.height, room)) };
  }
  return null;
}

/** The narrowest layout tried in the answer sheet. */
const NARROWEST = 160;

/**
 * The figure fitted to a box in the answer sheet: the widest layout, no
 * wider than `maxWidth`, that reads in `room` pixels of height, scaled down
 * whole to at most `room`. Narrower layouts draw the same labels beside a
 * smaller drawing, so they read in less height. Null when none reads.
 */
export function fitLetterFigureIn(
  scene: Scene,
  maxWidth: number,
  room: number,
): { width: number; height: number } | null {
  for (let width = Math.floor(maxWidth); width >= NARROWEST; width -= 8) {
    const laid = laidOut(scene, width);
    if (!laid.crowded && laid.legible <= room)
      return { width, height: Math.floor(Math.min(laid.height, room)) };
  }
  return null;
}

/** The figure at its phone layout and least legible height: 12 px labels. */
export function floorLetterFigure(
  scene: Scene,
  compact: boolean,
): { width: number; height: number } {
  const laid = laidOut(scene, widths(scene, compact).at(-1)!);
  return { width: laid.width, height: Math.ceil(laid.legible) };
}
