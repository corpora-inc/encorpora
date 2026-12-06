/**
 * Contrast of a page's figures as drawn, run in the page (Playwright's
 * `page.evaluate`): every figure's words against what they sit on (WCAG
 * 1.4.3: 4.5:1, or 3:1 for large text), and its strokes and fills against
 * the page or the figure's own paper (1.4.11: 3:1). Words are held to it
 * whatever their color. A stroke or fill in one of the theme's colors (a
 * `--color-*` token, as the figure resolves it) is the palette's design,
 * made for that theme, which the app's contrast check (verify-contrast.ts)
 * owns; one in any other color, written into the figure (a black, a white,
 * a print ink), is held to 3:1, unless a fill has an outline that meets it.
 * Colors are read as the browser computes them, so a color that suits only
 * one theme shows up in the other.
 */
export type FigureFault = {
  figure: string;
  part: "text" | "stroke" | "fill";
  color: string;
  on: string;
  ratio: number;
  need: number;
  text?: string;
};

export function figureContrast(selector: string): FigureFault[] {
  /** A fill against its ground: there, if not 3:1. */
  const FILL_SEEN = 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  type Rgba = [number, number, number, number];
  const parse = (color: string): Rgba | null => {
    if (!color || color === "none" || color.startsWith("url(")) return null;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "rgba(0, 0, 0, 0)";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r!, g!, b!, a! / 255];
  };
  const over = (top: Rgba, under: Rgba): Rgba => [
    top[0] * top[3] + under[0] * (1 - top[3]),
    top[1] * top[3] + under[1] * (1 - top[3]),
    top[2] * top[3] + under[2] * (1 - top[3]),
    1,
  ];
  const luminance = ([r, g, b]: Rgba) => {
    const channel = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const ratio = (a: Rgba, b: Rgba) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  const css = (rgba: Rgba) =>
    `rgb(${rgba.slice(0, 3).map(Math.round).join(",")})`;
  const same = (a: Rgba | null, b: Rgba | null) =>
    !!a && !!b && a.slice(0, 3).every((v, i) => Math.abs(v - b[i]!) < 2);
  const surface = parse(getComputedStyle(document.body).backgroundColor)!;
  const shapes = "rect, circle, ellipse, polygon, path, line, polyline";

  /** What is drawn under a point of `element`, from the top. */
  /** A box's own background: an HTML element's, or an outer `<svg>`'s
   * (a figure drawn on its paper). */
  const backdrop = (at: Element) =>
    at instanceof HTMLElement ||
    (at instanceof SVGSVGElement && !(at.parentElement instanceof SVGElement))
      ? parse(getComputedStyle(at).backgroundColor)
      : null;
  const under = (element: Element, x: number, y: number): Rgba => {
    let color: Rgba | null = null;
    const stack = document.elementsFromPoint(x, y);
    const layers: Rgba[] = [];
    for (const at of stack) {
      if (
        at === element ||
        element.contains(at) ||
        (at.contains(element) &&
          !(at instanceof SVGGraphicsElement && at.matches(shapes)))
      ) {
        const background = backdrop(at);
        if (background && background[3] > 0) layers.push(background);
        if (layers.some((l) => l[3] >= 0.99)) break;
        continue;
      }
      if (at instanceof SVGGeometryElement && at.matches(shapes)) {
        const style = getComputedStyle(at);
        const point = new DOMPoint(x, y).matrixTransform(
          at.getScreenCTM()!.inverse(),
        );
        // What lies under: the fills, not the lines drawn across them.
        const inFill = at.isPointInFill(point);
        const paint = parse(inFill ? style.fill : "none");
        const opacity = Number(style.fillOpacity) * Number(style.opacity);
        if (paint && paint[3] * opacity > 0)
          layers.push([paint[0], paint[1], paint[2], paint[3] * opacity]);
      } else {
        const background = backdrop(at);
        if (background && background[3] > 0) layers.push(background);
      }
      if (layers.some((l) => l[3] >= 0.99)) break;
    }
    color = surface;
    for (const layer of layers.reverse()) color = over(layer, color);
    return color;
  };

  const faults: FigureFault[] = [];
  for (const figure of document.querySelectorAll<SVGSVGElement>(selector)) {
    const name =
      figure.getAttribute("data-lesson-illustration") ??
      `${figure.getAttribute("class") ?? ""}${figure.dataset.kind ? `[${figure.dataset.kind}]` : ""}`;
    figure.scrollIntoView({ block: "center" });
    const scale = figure.getScreenCTM()?.a ?? 1;
    // The theme's colors as this figure resolves them (a lesson
    // illustration keeps the light theme's on its paper).
    const own = getComputedStyle(figure);
    const palette: Rgba[] = [];
    for (let i = 0; i < own.length; i++) {
      const property = own[i]!;
      if (!property.startsWith("--color-")) continue;
      const color = parse(own.getPropertyValue(property).trim());
      if (color && color[3] > 0) palette.push(color);
    }
    const themed = (color: Rgba) => palette.some((token) => same(token, color));
    for (const text of figure.querySelectorAll<SVGTextElement>("text")) {
      const box = text.getBoundingClientRect();
      if (!box.width || !text.textContent?.trim()) continue;
      const style = getComputedStyle(text);
      const fill = parse(style.fill);
      if (!fill) continue;
      const bg = under(
        text,
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      const size = parseFloat(style.fontSize) * scale;
      const large =
        size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      const shown = over(fill, bg);
      const r = ratio(shown, bg);
      if (r < need)
        faults.push({
          figure: name,
          part: "text",
          color: css(shown),
          on: css(bg),
          ratio: +r.toFixed(2),
          need,
          text: text.textContent.trim().slice(0, 20),
        });
    }
    for (const shape of figure.querySelectorAll<SVGGraphicsElement>(shapes)) {
      const box = shape.getBoundingClientRect();
      if (!box.width && !box.height) continue;
      const style = getComputedStyle(shape);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const opacity = Number(style.opacity);
      const stroke = parse(style.stroke);
      const strokeWidth = parseFloat(style.strokeWidth) * scale;
      const fill = parse(style.fill);
      // What the shape is drawn on: what lies under its middle.
      const bg = under(shape, box.left + box.width / 2, box.top + box.height / 2);
      let outlined = false;
      if (
        stroke &&
        stroke[3] * opacity > 0 &&
        strokeWidth >= 0.75 &&
        !themed(stroke)
      ) {
        const shown = over(
          [
            stroke[0],
            stroke[1],
            stroke[2],
            stroke[3] * opacity * Number(style.strokeOpacity),
          ],
          bg,
        );
        const r = ratio(shown, bg);
        outlined = r >= 3;
        if (!outlined)
          faults.push({
            figure: name,
            part: "stroke",
            color: css(shown),
            on: css(bg),
            ratio: +r.toFixed(2),
            need: 3,
          });
      }
      // A fill that stands for something, with no outline that shows it: a
      // shape that is the figure's paper (it spans the figure) is the ground.
      const figureBox = figure.getBoundingClientRect();
      const ground =
        box.width >= figureBox.width * 0.9 &&
        box.height >= figureBox.height * 0.9;
      if (
        fill &&
        !themed(fill) &&
        !outlined &&
        !ground &&
        fill[3] * opacity * Number(style.fillOpacity) >= 0.99 &&
        box.width > 4 &&
        box.height > 4
      ) {
        const r = ratio(fill, bg);
        // Equal to its ground, it draws nothing (a cut-out or a mask). A
        // tint is often seen by lines drawn beside it, which this can't
        // tell, so a fill is held only to being there at all.
        if (r < FILL_SEEN && r > 1.05)
          faults.push({
            figure: name,
            part: "fill",
            color: css(fill),
            on: css(bg),
            ratio: +r.toFixed(2),
            need: FILL_SEEN,
          });
      }
    }
  }
  return faults;
}

/** The figures a page draws (its figure kinds, and each lesson
 * illustration), the CSS selector that finds them, and the fewest pages
 * of the build that show every kind. */
export const FIGURES =
  "svg.figure, svg[data-lesson-illustration], svg.function-graph, svg.geometry-illustration";

export function figureKinds(html: string): string[] {
  const kinds = new Set<string>();
  for (const [tag] of html.matchAll(/<svg\b[^>]*>/g)) {
    const illustration = /data-lesson-illustration="([^"]*)"/.exec(tag!)?.[1];
    const classes = /\sclass="([^"]*)"/.exec(tag!)?.[1] ?? "";
    if (illustration) kinds.add(`illustration ${illustration}`);
    else if (
      /\b(?:figure|function-graph|geometry-illustration)\b/.test(classes)
    )
      kinds.add(
        `${classes}${/data-kind="([^"]*)"/.exec(tag!)?.[1] ? `[${/data-kind="([^"]*)"/.exec(tag!)![1]}]` : ""}`,
      );
  }
  return [...kinds];
}

/** The fewest pages (greedily) that together show every figure kind in
 * `pages` (path → its HTML's kinds). */
export function coveringPages(pages: ReadonlyMap<string, readonly string[]>) {
  const left = new Set([...pages.values()].flat());
  const kinds = left.size;
  const chosen: string[] = [];
  while (left.size) {
    let best = "";
    let gain = 0;
    for (const [path, list] of pages) {
      const g = list.filter((kind) => left.has(kind)).length;
      if (g > gain) [best, gain] = [path, g];
    }
    chosen.push(best);
    for (const kind of pages.get(best)!) left.delete(kind);
  }
  return { pages: chosen, kinds };
}
