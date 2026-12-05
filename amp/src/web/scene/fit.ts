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
  return { width, height: layout.height, legible };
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

/** The sheet's own heading, and its count and Check, around the figure. */
const SHEET_CHROME = 170;
/** The figure in the answer sheet, where the page could not hold it with
 * its options: the phone layout, at half the window's height (less on a
 * window too short for the sheet's heading and Check besides) or its own
 * height if less, and never below 12 px labels. */
export function sheetLetterFigure(
  scene: Scene,
  compact: boolean,
  windowHeight: number,
): { width: number; height: number } {
  const laid = laidOut(scene, widths(scene, compact).at(-1)!);
  return {
    width: laid.width,
    height: Math.ceil(
      Math.max(
        laid.legible,
        Math.min(laid.height, windowHeight / 2, windowHeight - SHEET_CHROME),
      ),
    ),
  };
}
