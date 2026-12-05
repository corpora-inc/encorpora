import { layoutScene, type Scene } from "../../math/scene";
import { legibleHeight } from "./SceneSvg";
import { COMPACT_WIDTH } from "./useCompact";

/** A scene laid out at one width, and the least height it may be drawn at:
 * scaled down whole until its smallest label reads at 12 px. */
export function laidOut(scene: Scene, width: number) {
  const layout = layoutScene({ ...scene, width });
  const legible = legibleHeight(layout) ?? layout.height;
  return { layout, width, height: layout.height, legible };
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

/** The figure at its phone layout and least legible height: 12 px labels. */
export function floorLetterFigure(
  scene: Scene,
  compact: boolean,
): { width: number; height: number } {
  const laid = laidOut(scene, widths(scene, compact).at(-1)!);
  return { width: laid.width, height: Math.ceil(laid.legible) };
}
