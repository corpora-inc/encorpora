import type {
  Component,
  Element,
  FillRole,
  InkRole,
  PathOp,
  Point,
  Primitive,
  Scene,
} from "./spec";
import { typeset, type Typeset } from "./type";
import { boxedPanels } from "./boxed-panels";
import { frameAt } from "./timeline";
import type { BillValue, SceneArt } from "./art";

/** A bundled picture drawn in a circle (a coin's face). Components emit it;
 * it is not part of the scene spec, so authors and older clients never see
 * it. `r` is in math units. */
export type ImagePrim = {
  type: "image";
  id?: string;
  center: Point;
  r: number;
  art: SceneArt;
};
/** A bundled bill illustration. Component-only, with the same lower-left
 * position and math-unit size as a rect; it never enters the wire spec. */
export type BillImagePrim = {
  type: "billImage";
  id?: string;
  at: Point;
  size: Point;
  value: BillValue;
};
/** A primitive as components emit it: test hooks and collision hints added. */
export type Prim = (Primitive | ImagePrim | BillImagePrim) & {
  data?: Record<string, string | number>;
  /** Labels avoid this shape when they are placed. */
  obstacle?: boolean;
  /** A fill with no outline (shaded regions). */
  noStroke?: boolean;
  cap?: "round";
};
export type CompileContext = {
  /** Figure pixels per math unit, for density decisions (label strides). */
  s: number;
  /** Draw derived values (the unknowns) instead of "?". */
  reveal: boolean;
  /** The figure's target width in pixels: a component made of text (a
   * table) reflows to fit it rather than be scaled below a readable size. */
  width?: number;
  /** The figure's height cap in pixels, for parts sized in pixels. */
  height?: number;
};
export type ComponentDef<C> = {
  compile(c: C, ctx: CompileContext): Prim[];
  /** `hidden(part)` is true for parts not yet shown (a timeline's start frame). */
  describe(c: C, reveal: boolean, hidden: (part: string) => boolean): string;
  /** Largest useful pixels per math unit (a ten-frame cell, a clock radius). */
  maxScale?(c: C): number;
  /** The figure capability a client needs to draw this element. Absent is
   * `scenes-v1`; components (or forms) added later name their own, so a
   * client that cannot draw them is never sent one (scene/capability.ts). */
  capability?(c: C): SceneCapability;
};
export type SceneCapability = "scenes-v1" | "scenes-v2" | "scenes-v3";

export type Box = { x0: number; y0: number; x1: number; y1: number };
type Common = { id: string; data?: Record<string, string | number> };
/** Display list in figure pixels, y down. Every item belongs to an element. */
export type Drawn = Common &
  (
    | {
        k: "line";
        x1: number;
        y1: number;
        x2: number;
        y2: number;
        stroke: InkRole;
        w: number;
        dash?: "dash" | "dot";
        cap?: "round";
      }
    | {
        k: "path";
        d: string;
        stroke?: InkRole;
        w?: number;
        fill: FillRole;
        opacity?: number;
        dash?: "dash" | "dot";
        /** Used for trace animation and arrowheads. */
        length?: number;
        /** Exact bounds for paths with arcs, which control points do not bound. */
        bbox?: Box;
      }
    | {
        k: "circle";
        cx: number;
        cy: number;
        r: number;
        stroke?: InkRole;
        w?: number;
        fill: FillRole;
        opacity?: number;
        dash?: "dash" | "dot";
      }
    | {
        k: "rect";
        x: number;
        y: number;
        w: number;
        h: number;
        rx?: number;
        /** Only the top corners take the radius. */
        roundTop?: boolean;
        stroke?: InkRole;
        sw?: number;
        fill: FillRole;
        opacity?: number;
        dash?: "dash" | "dot";
      }
    | {
        /** A bundled picture filling a circle, with a 2 px edge drawn on
         * its rim (so it takes the room a 2 px outlined circle takes). */
        k: "image";
        cx: number;
        cy: number;
        r: number;
        art: SceneArt;
      }
    | {
        k: "billImage";
        x: number;
        y: number;
        w: number;
        h: number;
        value: BillValue;
      }
    | {
        k: "text";
        /** Left end of the baseline. */
        x: number;
        y: number;
        t: Typeset;
        color: InkRole;
        halo?: boolean;
        bold?: boolean;
        /** The label as read aloud and tested; "?" when masked. */
        plain: string;
        masked: boolean;
        box: Box;
      }
  );
export type Layout = {
  width: number;
  height: number;
  /** Pixels per math unit, after fitting. */
  scale: number;
  items: Drawn[];
  /** Labels dropped because they collided (optional tick labels). */
  dropped: string[];
};

const defs = new Map<string, ComponentDef<never>>();
export function registerComponent<T extends Component["type"]>(
  type: T,
  def: ComponentDef<Extract<Component, { type: T }>>,
) {
  defs.set(type, def as ComponentDef<never>);
}
export function componentDef(type: string) {
  return defs.get(type) as ComponentDef<Component> | undefined;
}
const isComponent = (e: Element): e is Component => defs.has(e.type);

function elementId(e: Element, index: number) {
  return e.id ?? `e${index}`;
}

const stroked = new Set(["segment", "polyline", "polygon", "circle"]);
/** Compile every element to primitives with fully qualified ids. */
export function compileScene(scene: Scene, ctx: CompileContext): Prim[] {
  const panels = boxedPanels(scene.elements);
  return scene.elements.flatMap((e, index) => {
    const id = elementId(e, index),
      panel = panels.get(id);
    // An author's own strokes are marks too: placed labels keep off them.
    if (!isComponent(e))
      return [
        {
          ...(e as Prim),
          id,
          ...(stroked.has(e.type) && { obstacle: true }),
          // A lettered box is a panel a choice can name (figure-panels.ts).
          ...(panel && { data: { "panel-frame": panel } }),
        },
      ];
    return componentDef(e.type)!
      .compile(e, ctx)
      .map((p) => ({ ...p, id: p.id ? `${id}.${p.id}` : id }));
  });
}

function mathPoints(p: Prim): Point[] {
  switch (p.type) {
    case "text":
    case "point":
    case "tick":
      return [p.at];
    case "segment":
    case "arrow":
    case "brace":
      return [p.from, p.to];
    case "polyline":
    case "polygon":
      return p.points;
    case "path":
      return p.d.flatMap((op) => {
        const out: Point[] = [];
        for (let i = 1; i + 1 < op.length; i += 2)
          out.push([op[i] as number, op[i + 1] as number]);
        return out;
      });
    case "circle":
    case "image":
      return [
        [p.center[0] - p.r, p.center[1] - p.r],
        [p.center[0] + p.r, p.center[1] + p.r],
      ];
    case "arc":
      return arcPoints(p.center, p.r, p.from, p.to, 24).concat(
        p.fill ? [p.center] : [],
      );
    case "rect":
    case "billImage":
      return [p.at, [p.at[0] + p.size[0], p.at[1] + p.size[1]]];
  }
}
function arcPoints(c: Point, r: number, from: number, to: number, n: number) {
  return Array.from({ length: n + 1 }, (_, i): Point => {
    const t = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  });
}

const empty = (): Box => ({
  x0: Infinity,
  y0: Infinity,
  x1: -Infinity,
  y1: -Infinity,
});
function grow(b: Box, x: number, y: number, pad = 0) {
  b.x0 = Math.min(b.x0, x - pad);
  b.y0 = Math.min(b.y0, y - pad);
  b.x1 = Math.max(b.x1, x + pad);
  b.y1 = Math.max(b.y1, y + pad);
}
const overlaps = (a: Box, b: Box, gap = 0) =>
  a.x0 < b.x1 + gap &&
  b.x0 < a.x1 + gap &&
  a.y0 < b.y1 + gap &&
  b.y0 < a.y1 + gap;

/** Does a segment cross a box? (Liang–Barsky against the box.) */
function segmentHitsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  b: Box,
) {
  let t0 = 0,
    t1 = 1;
  const dx = x2 - x1,
    dy = y2 - y1;
  for (const [p, q] of [
    [-dx, x1 - b.x0],
    [dx, b.x1 - x1],
    [-dy, y1 - b.y0],
    [dy, b.y1 - y1],
  ] as const) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
}

const fmt = (n: number) => +n.toFixed(2);
const dashOf = (d?: string) => (d === "dash" || d === "dot" ? d : undefined);

/** Arrowhead as a filled triangle whose tip is at (x, y), pointing along (ux, uy). */
function head(
  id: string,
  x: number,
  y: number,
  ux: number,
  uy: number,
  stroke: InkRole,
  w: number,
): Drawn {
  const len = 6 + 2 * w,
    half = 2.4 + w;
  const bx = x - ux * len,
    by = y - uy * len;
  return {
    k: "path",
    id,
    d: `M${fmt(x)} ${fmt(y)}L${fmt(bx - uy * half)} ${fmt(by + ux * half)}L${fmt(bx + uy * half)} ${fmt(by - ux * half)}Z`,
    fill: stroke as FillRole,
  };
}
const unit = (dx: number, dy: number) => {
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l] as const;
};

type PendingText = {
  id: string;
  data?: Record<string, string | number>;
  x: number;
  y: number;
  t: Typeset;
  p: Extract<Prim, { type: "text" }>;
  plain: string;
  masked: boolean;
};

/** Map primitives to pixels. `X`/`Y` take math coordinates. */
function draw(
  prims: Prim[],
  X: (x: number) => number,
  Y: (y: number) => number,
  s: number,
  reveal: boolean,
) {
  const items: Drawn[] = [];
  const texts: PendingText[] = [];
  const obstacles: Box[] = [];
  const segments: [number, number, number, number][] = [];
  const P = (p: Point) => [X(p[0]), Y(p[1])] as const;
  for (const p of prims) {
    const id = p.id!,
      data = p.data;
    const stroke = "stroke" in p ? (p.stroke ?? "ink") : "ink";
    const w = "width" in p ? (p.width ?? 2) : 2;
    const dash = "dash" in p ? dashOf(p.dash) : undefined;
    switch (p.type) {
      case "segment": {
        const [x1, y1] = P(p.from),
          [x2, y2] = P(p.to);
        const [ux, uy] = unit(x2 - x1, y2 - y1);
        const inset = 4 + 1.5 * w;
        const sx = p.arrow === "start" || p.arrow === "both" ? inset : 0,
          ex = p.arrow === "end" || p.arrow === "both" ? inset : 0;
        items.push({
          k: "line",
          id,
          data,
          x1: x1 + ux * sx,
          y1: y1 + uy * sx,
          x2: x2 - ux * ex,
          y2: y2 - uy * ex,
          stroke,
          w,
          dash,
          cap: p.cap,
        });
        if (sx) items.push(head(`${id}.head`, x1, y1, -ux, -uy, stroke, w));
        if (ex) items.push(head(`${id}.head`, x2, y2, ux, uy, stroke, w));
        if (p.obstacle) segments.push([x1, y1, x2, y2]);
        break;
      }
      case "arrow": {
        const [x1, y1] = P(p.from),
          [x2, y2] = P(p.to);
        const [ux, uy] = unit(x2 - x1, y2 - y1);
        // Bow to the left of the direction of travel (up, for a rightward hop).
        const bend = p.bend ?? 0;
        const cx = (x1 + x2) / 2 + uy * bend * 2,
          cy = (y1 + y2) / 2 - ux * bend * 2;
        const [tx, ty] = bend ? unit(x2 - cx, y2 - cy) : [ux, uy];
        const inset = 4 + 1.5 * w;
        const ex = x2 - tx * inset,
          ey = y2 - ty * inset;
        const chord = Math.hypot(x2 - x1, y2 - y1);
        items.push({
          k: "path",
          id,
          data,
          d: bend
            ? `M${fmt(x1)} ${fmt(y1)}Q${fmt(cx)} ${fmt(cy)} ${fmt(ex)} ${fmt(ey)}`
            : `M${fmt(x1)} ${fmt(y1)}L${fmt(ex)} ${fmt(ey)}`,
          stroke,
          w,
          fill: "none",
          dash,
          length: chord + Math.abs(bend) * 1.6,
        });
        items.push(head(`${id}.head`, x2, y2, tx, ty, stroke, w));
        if (bend) {
          // A placed label keeps off the whole bow and its head, not only
          // the apex: a start label beside a hop's foot would otherwise sit
          // on the next hop's arm or arrowhead.
          const at = (t: number) => [
            (1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t * t * ex,
            (1 - t) ** 2 * y1 + 2 * t * (1 - t) * cy + t * t * ey,
          ];
          for (let i = 0; i < 16; i++)
            segments.push([...at(i / 16), ...at((i + 1) / 16)] as [
              number,
              number,
              number,
              number,
            ]);
          const len = 6 + 2 * w,
            half = 2.4 + w;
          const bx = x2 - tx * len,
            by = y2 - ty * len;
          const corners = [
            [x2, y2],
            [bx - ty * half, by + tx * half],
            [bx + ty * half, by - tx * half],
          ];
          // A head reads as touching sooner than a thin stroke: 2px more air.
          obstacles.push({
            x0: Math.min(...corners.map((c) => c[0]!)) - 2,
            y0: Math.min(...corners.map((c) => c[1]!)) - 2,
            x1: Math.max(...corners.map((c) => c[0]!)) + 2,
            y1: Math.max(...corners.map((c) => c[1]!)) + 2,
          });
        }
        // The bow's apex keeps labels away from the curve.
        const apex = { x: (x1 + 2 * cx + x2) / 4, y: (y1 + 2 * cy + y2) / 4 };
        obstacles.push({
          x0: Math.min(x1, x2, apex.x),
          x1: Math.max(x1, x2, apex.x),
          y0: Math.min(y1, y2, apex.y) - w,
          y1: Math.min(y1, y2, apex.y) + w,
        });
        break;
      }
      case "polyline":
      case "polygon": {
        const closed = p.type === "polygon" || p.closed;
        if (p.obstacle)
          for (let i = 0; i + 1 < p.points.length; i++)
            segments.push([
              X(p.points[i]![0]),
              Y(p.points[i]![1]),
              X(p.points[i + 1]![0]),
              Y(p.points[i + 1]![1]),
            ]);
        const fill = p.fill ?? (p.type === "polygon" ? "accent-fill" : "none");
        items.push({
          k: "path",
          id,
          data,
          d:
            p.points
              .map((q, i) => `${i ? "L" : "M"}${fmt(X(q[0]))} ${fmt(Y(q[1]))}`)
              .join("") + (closed ? "Z" : ""),
          stroke: p.noStroke ? undefined : (p.stroke ?? "ink"),
          w,
          fill,
          opacity: p.opacity,
          dash,
          length: p.points.reduce(
            (sum, q, i, all) =>
              i
                ? sum +
                  Math.hypot(q[0] - all[i - 1]![0], q[1] - all[i - 1]![1]) * s
                : 0,
            0,
          ),
        });
        break;
      }
      case "path": {
        items.push({
          k: "path",
          id,
          data,
          d: p.d.map((op) => pathOp(op, X, Y)).join(""),
          stroke: p.noStroke ? undefined : stroke,
          w: p.noStroke ? undefined : w,
          fill: p.fill ?? "none",
          opacity: p.opacity,
          dash,
        });
        break;
      }
      case "arc": {
        const [cx, cy] = P(p.center),
          r = p.r * s;
        const at = (deg: number) => {
          const t = (deg * Math.PI) / 180;
          return [cx + r * Math.cos(t), cy - r * Math.sin(t)] as const;
        };
        const [ax, ay] = at(p.from),
          [bx, by] = at(p.to);
        const sweep = p.to > p.from ? 0 : 1,
          large = Math.abs(p.to - p.from) > 180 ? 1 : 0;
        const arc = `A${fmt(r)} ${fmt(r)} 0 ${large} ${sweep} ${fmt(bx)} ${fmt(by)}`;
        const bbox = empty();
        for (let i = 0; i <= 48; i++) {
          const [qx, qy] = at(p.from + ((p.to - p.from) * i) / 48);
          grow(bbox, qx, qy, w / 2);
        }
        if (p.fill && p.fill !== "none") grow(bbox, cx, cy);
        if (p.fill && p.fill !== "none")
          items.push({
            k: "path",
            id: `${id}.sector`,
            data,
            d: `M${fmt(cx)} ${fmt(cy)}L${fmt(ax)} ${fmt(ay)}${arc}Z`,
            fill: p.fill,
            bbox,
          });
        items.push({
          k: "path",
          id,
          data,
          d: `M${fmt(ax)} ${fmt(ay)}${arc}`,
          stroke,
          w,
          fill: "none",
          dash,
          length: (Math.abs(p.to - p.from) * Math.PI * r) / 180,
          bbox,
        });
        const tangent = (deg: number, dir: number) => {
          const t = (deg * Math.PI) / 180;
          // Counterclockwise in math is (−sin, cos); y flips on screen.
          return [-Math.sin(t) * dir, -Math.cos(t) * dir] as const;
        };
        const dir = p.to > p.from ? 1 : -1;
        if (p.arrow === "end" || p.arrow === "both")
          items.push(
            head(`${id}.head`, bx, by, ...tangent(p.to, dir), stroke, w),
          );
        if (p.arrow === "start" || p.arrow === "both")
          items.push(
            head(`${id}.head`, ax, ay, ...tangent(p.from, -dir), stroke, w),
          );
        break;
      }
      case "circle": {
        const [cx, cy] = P(p.center);
        if (p.obstacle)
          for (let i = 0; i < 48; i++) {
            const a = (i / 48) * 2 * Math.PI,
              b = ((i + 1) / 48) * 2 * Math.PI,
              r = p.r * s;
            segments.push([
              cx + r * Math.cos(a),
              cy + r * Math.sin(a),
              cx + r * Math.cos(b),
              cy + r * Math.sin(b),
            ]);
          }
        items.push({
          k: "circle",
          id,
          data,
          cx,
          cy,
          r: p.r * s,
          stroke,
          w,
          fill: p.fill ?? "none",
          opacity: p.opacity,
          dash,
        });
        break;
      }
      case "image": {
        const [cx, cy] = P(p.center);
        items.push({ k: "image", id, data, cx, cy, r: p.r * s, art: p.art });
        break;
      }
      case "billImage": {
        items.push({
          k: "billImage",
          id,
          data,
          x: X(p.at[0]),
          y: Y(p.at[1] + p.size[1]),
          w: p.size[0] * s,
          h: p.size[1] * s,
          value: p.value,
        });
        break;
      }
      case "rect": {
        const x = X(p.at[0]),
          y = Y(p.at[1] + p.size[1]);
        items.push({
          k: "rect",
          id,
          data,
          x,
          y,
          w: p.size[0] * s,
          h: p.size[1] * s,
          rx: p.radius,
          ...(p.roundTop && { roundTop: true }),
          stroke: p.stroke,
          sw: p.stroke ? w : undefined,
          fill: p.fill ?? "none",
          opacity: p.opacity,
          dash,
        });
        break;
      }
      case "point": {
        const [cx, cy] = P(p.at),
          r = p.r ?? 5,
          c = p.color ?? "warm";
        if (p.shape === "square")
          items.push({
            k: "rect",
            id,
            data,
            x: cx - r,
            y: cy - r,
            w: 2 * r,
            h: 2 * r,
            rx: 1.5,
            fill: c as FillRole,
          });
        else
          items.push({
            k: "circle",
            id,
            data,
            cx,
            cy,
            r,
            stroke: p.shape === "open" ? c : "paper",
            w: p.shape === "open" ? 2 : 1.25,
            fill: p.shape === "open" ? "paper" : (c as FillRole),
          });
        obstacles.push({ x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r });
        break;
      }
      case "tick": {
        const [x, y] = P(p.at),
          [ux, uy] = unit(p.dir[0], p.dir[1]),
          h = p.length / 2;
        items.push({
          k: "line",
          id,
          data,
          x1: x - ux * h,
          y1: y - uy * h,
          x2: x + ux * h,
          y2: y + uy * h,
          stroke,
          w: p.width ?? 1.5,
        });
        break;
      }
      case "brace": {
        const [x1, y1] = P(p.from),
          [x2, y2] = P(p.to);
        const [ux, uy] = unit(x2 - x1, y2 - y1);
        // Left normal on screen (y down): (uy, −ux).
        const nx = uy,
          ny = -ux,
          g = p.gap ?? 6,
          depth = 8;
        const a = (t: number, o: number) =>
          `${fmt(x1 + (x2 - x1) * t + nx * (g + o))} ${fmt(y1 + (y2 - y1) * t + ny * (g + o))}`;
        items.push({
          k: "path",
          id,
          data,
          d: `M${a(0, 0)}Q${a(0, depth / 2)} ${a(0.08, depth / 2)}L${a(0.42, depth / 2)}Q${a(0.5, depth / 2)} ${a(0.5, depth)}Q${a(0.5, depth / 2)} ${a(0.58, depth / 2)}L${a(0.92, depth / 2)}Q${a(1, depth / 2)} ${a(1, 0)}`,
          stroke,
          w: p.width ?? 1.5,
          fill: "none",
        });
        if (p.label) {
          const tipX = (x1 + x2) / 2 + nx * (g + depth + 4),
            tipY = (y1 + y2) / 2 + ny * (g + depth + 4);
          const masked = !!p.derived && !reveal;
          const text = masked ? "?" : p.label;
          const t = typeset(text, "math", "md");
          const ax = Math.abs(nx) < 0.3 ? 0 : nx > 0 ? -1 : 1,
            ay = Math.abs(ny) < 0.3 ? 0 : ny > 0 ? -1 : 1;
          texts.push(
            pending(
              `${id}.label`,
              undefined,
              t,
              tipX,
              tipY,
              ax as -1 | 0 | 1,
              ay as -1 | 0 | 1,
              { type: "text", at: [0, 0], text },
              text,
              masked,
            ),
          );
        }
        break;
      }
      case "text": {
        const masked = !!p.derived && !reveal;
        const text = masked ? "?" : p.text;
        const t = typeset(text, p.font ?? "math", p.size ?? "md", p.bold);
        const [x, y] = P(p.at);
        const [ax, ay] = p.align ?? [0, 0];
        const [dx, dy] = p.offset ?? [0, 0];
        texts.push(
          pending(id, data, t, x + dx, y + dy, ax, ay, p, text, masked),
        );
        break;
      }
    }
  }
  // Arrowheads are marks too: labels keep clear of them.
  for (const d of items)
    if (d.id.endsWith(".head")) {
      const b = empty();
      itemBox(d, b);
      obstacles.push(b);
    }
  return { items, texts, obstacles, segments };
}

function pending(
  id: string,
  data: PendingText["data"],
  t: Typeset,
  x: number,
  y: number,
  ax: -1 | 0 | 1,
  ay: -1 | 0 | 1,
  p: Extract<Prim, { type: "text" }>,
  plain: string,
  masked: boolean,
): PendingText {
  const h = t.ascent + t.descent;
  const left = x - ((ax + 1) / 2) * t.width;
  const top = y - ((ay + 1) / 2) * h;
  return { id, data, t, x: left, y: top + t.ascent, p, plain, masked };
}
/** The box used for collisions: the em box, trimmed of internal leading. */
const inkBox = (x: number, y: number, t: Typeset): Box => ({
  x0: x - 1,
  y0: y - t.ascent * 0.82,
  x1: x + t.width + 1,
  y1: y + t.descent * 0.6,
});
const emBox = (x: number, y: number, t: Typeset): Box => ({
  x0: x,
  y0: y - t.ascent,
  x1: x + t.width,
  y1: y + t.descent,
});

/** Places on a ring around an anchor, as [dx, dy, ax, ay] candidates. */
const ring = (d: number): [number, number, -1 | 0 | 1, -1 | 0 | 1][] => [
  [d, 0, -1, 0],
  [-d, 0, 1, 0],
  [0, -d, 0, 1],
  [0, d, 0, -1],
  [d, -d, -1, 1],
  [-d, -d, 1, 1],
  [d, d, -1, -1],
  [-d, d, 1, -1],
];

/** Place labels: fixed ones first, then labels with candidate positions at
 * their first clear candidate, then optional ones only where clear. */
function placeTexts(
  texts: PendingText[],
  obstacles: Box[],
  segments: [number, number, number, number][],
  /** The drawing so far and the target size: a label's cost is how much it
   * grows the binding dimension, which is what shrinks the figure. */
  drawing: Box,
  target: { W: number; H: number },
) {
  const placed: Box[] = [];
  const extent = { ...drawing };
  const ratio = (b: Box) =>
    Math.max((b.x1 - b.x0) / target.W, (b.y1 - b.y0) / target.H);
  const out: Drawn[] = [];
  const dropped: string[] = [];
  // Every label keeps clear of other labels, marks, arrowheads and strokes
  // (axes, lines, curves, boundaries), with a little air.
  const grown = (b: Box, g: number) => ({
    x0: b.x0 - g,
    y0: b.y0 - g,
    x1: b.x1 + g,
    y1: b.y1 + g,
  });
  const clear = (b: Box) =>
    !placed.some((o) => overlaps(o, b, 3)) &&
    !obstacles.some((o) => overlaps(o, b, 2)) &&
    !segments.some((s) => segmentHitsBox(...s, grown(b, 2)));
  const emit = (t: PendingText, x: number, y: number) => {
    placed.push(inkBox(x, y, t.t));
    const e = emBox(x, y, t.t);
    extent.x0 = Math.min(extent.x0, e.x0);
    extent.y0 = Math.min(extent.y0, e.y0);
    extent.x1 = Math.max(extent.x1, e.x1);
    extent.y1 = Math.max(extent.y1, e.y1);
    out.push({
      k: "text",
      id: t.id,
      data: t.data,
      x,
      y,
      t: t.t,
      color: t.p.color ?? "ink",
      halo: t.p.halo,
      bold: t.p.bold,
      plain: t.plain,
      masked: t.masked,
      box: emBox(x, y, t.t),
    });
  };
  // Fixed labels first, then labels with candidate places, then optional
  // labels (tick numbers), which give way to both rather than push a
  // placed label onto a mark or another label.
  const order = (t: PendingText) => (t.p.optional ? 2 : t.p.place ? 1 : 0);
  for (const t of [...texts].sort((a, b) => order(a) - order(b))) {
    if (t.p.place) {
      // Candidates are relative to the anchor before alignment.
      const [ax, ay] = t.p.align ?? [0, 0];
      const h = t.t.ascent + t.t.descent;
      const anchorX = t.x + ((ax + 1) / 2) * t.t.width,
        anchorY = t.y - t.t.ascent + ((ay + 1) / 2) * h;
      // Of the clear candidates, take the one that grows the figure least;
      // among equals, the author's order.
      let chosen: [number, number] | undefined;
      let cost = Infinity;
      const base = ratio(extent);
      for (const [dx, dy, cx, cy] of t.p.place) {
        const x = anchorX + dx - ((cx + 1) / 2) * t.t.width,
          y = anchorY + dy - ((cy + 1) / 2) * h + t.t.ascent;
        if (!clear(inkBox(x, y, t.t))) continue;
        const e = emBox(x, y, t.t);
        const grownBy =
          ratio({
            x0: Math.min(extent.x0, e.x0),
            y0: Math.min(extent.y0, e.y0),
            x1: Math.max(extent.x1, e.x1),
            y1: Math.max(extent.y1, e.y1),
          }) - base;
        if (grownBy < cost - 1e-6) {
          cost = grownBy;
          chosen = [x, y];
        }
      }
      if (!chosen && t.p.optional) {
        dropped.push(t.id);
        continue;
      }
      if (!chosen) {
        // None of the author's places is clear: look a little further out,
        // ring by ring around the anchor, before letting the label touch.
        for (const d of [14, 22, 32]) {
          for (const [dx, dy, cx, cy] of ring(d)) {
            const x = anchorX + dx - ((cx + 1) / 2) * t.t.width,
              y = anchorY + dy - ((cy + 1) / 2) * h + t.t.ascent;
            if (!clear(inkBox(x, y, t.t))) continue;
            const e = emBox(x, y, t.t);
            const grownBy =
              ratio({
                x0: Math.min(extent.x0, e.x0),
                y0: Math.min(extent.y0, e.y0),
                x1: Math.max(extent.x1, e.x1),
                y1: Math.max(extent.y1, e.y1),
              }) - base;
            if (grownBy < cost - 1e-6) {
              cost = grownBy;
              chosen = [x, y];
            }
          }
          if (chosen) break;
        }
      }
      if (!chosen) {
        // Nowhere is clear: the candidate that touches least (another label
        // worst, then a mark or head, then each piece of stroke it crosses),
        // the author's order among equals.
        let least = Infinity;
        for (const [dx, dy, cx, cy] of t.p.place) {
          const x = anchorX + dx - ((cx + 1) / 2) * t.t.width,
            y = anchorY + dy - ((cy + 1) / 2) * h + t.t.ascent;
          const b = inkBox(x, y, t.t);
          const touches =
            8 * placed.filter((o) => overlaps(o, b, 3)).length +
            4 * obstacles.filter((o) => overlaps(o, b, 2)).length +
            segments.filter((g) => segmentHitsBox(...g, grown(b, 2))).length;
          if (touches < least) {
            least = touches;
            chosen = [x, y];
          }
        }
      }
      emit(t, ...chosen!);
    } else if (t.p.optional && !clear(inkBox(t.x, t.y, t.t)))
      // An optional label (a tick value) is dropped rather than drawn into
      // another label, a mark, or a stroke.
      dropped.push(t.id);
    else emit(t, t.x, t.y);
  }
  return { texts: out, dropped };
}

function pathOp(
  op: PathOp,
  X: (x: number) => number,
  Y: (y: number) => number,
) {
  const [c, ...v] = op;
  if (c === "Z") return "Z";
  const out: number[] = [];
  for (let i = 0; i < v.length; i += 2)
    out.push(fmt(X(v[i] as number)), fmt(Y(v[i + 1] as number)));
  return c + out.join(" ");
}

function itemBox(d: Drawn, b: Box) {
  switch (d.k) {
    case "line":
      grow(b, d.x1, d.y1, d.w / 2);
      grow(b, d.x2, d.y2, d.w / 2);
      break;
    case "circle":
      grow(b, d.cx, d.cy, d.r + (d.w ?? 0) / 2);
      break;
    case "image":
      grow(b, d.cx, d.cy, d.r + IMAGE_EDGE / 2);
      break;
    case "billImage":
      grow(b, d.x, d.y, IMAGE_EDGE / 2);
      grow(b, d.x + d.w, d.y + d.h, IMAGE_EDGE / 2);
      break;
    case "rect":
      grow(b, d.x, d.y, (d.sw ?? 0) / 2);
      grow(b, d.x + d.w, d.y + d.h, (d.sw ?? 0) / 2);
      break;
    case "text":
      grow(b, d.box.x0, d.box.y0, d.halo ? 2 : 0);
      grow(b, d.box.x1, d.box.y1, d.halo ? 2 : 0);
      break;
    case "path": {
      if (d.bbox) {
        grow(b, d.bbox.x0, d.bbox.y0);
        grow(b, d.bbox.x1, d.bbox.y1);
        break;
      }
      // Control points bound a quadratic or cubic curve.
      const n = d.d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      for (let i = 0; i + 1 < n.length; i += 2)
        grow(b, n[i]!, n[i + 1]!, (d.w ?? 0) / 2);
      break;
    }
  }
}

/** Width in figure pixels of the edge drawn on an image's rim. */
export const IMAGE_EDGE = 2;
const PAD = 4;
/** Fit a scene to its target width: compile, map to pixels, place labels,
 * then refit until labels and marks outside the math bounds are included. */
export function layoutScene(
  scene: Scene,
  options: { reveal?: boolean } = {},
): Layout {
  const reveal = !!options.reveal;
  const W = (scene.width ?? 360) - 2 * PAD,
    H = (scene.maxHeight ?? 320) - 2 * PAD;
  const caps = scene.elements.flatMap((e) =>
    isComponent(e) ? [componentDef(e.type)!.maxScale?.(e) ?? Infinity] : [],
  );
  const cap = Math.min(Infinity, ...caps);
  let s = 1;
  let result: ReturnType<typeof pass>;
  function pass(scale: number) {
    const prims = compileScene(scene, {
      s: scale,
      reveal,
      width: W,
      height: H,
    });
    const mb = empty();
    for (const p of prims) for (const [x, y] of mathPoints(p)) grow(mb, x, y);
    const X = (x: number) => (x - mb.x0) * scale,
      Y = (y: number) => (mb.y1 - y) * scale;
    const { items, texts, obstacles, segments } = draw(
      prims,
      X,
      Y,
      scale,
      reveal,
    );
    const drawing = empty();
    for (const d of items) itemBox(d, drawing);
    const placed = placeTexts(texts, obstacles, segments, drawing, { W, H });
    const all = [...items, ...placed.texts];
    const box = empty();
    for (const d of all) itemBox(d, box);
    // Reserve room for every frame of the walkthrough: moved parts included.
    const steps = scene.steps ?? [];
    if (steps.some((st) => st.actions.some((a) => a.do === "move")))
      for (let k = 0; k < steps.length; k++) {
        const states = frameAt(
          { width: 0, height: 0, scale, items: all, dropped: [] },
          steps,
          k,
          1,
        );
        for (const d of all) {
          const st = states[d.id];
          if (!st?.dx && !st?.dy) continue;
          itemBox(translate(d, st.dx ?? 0, st.dy ?? 0), box);
        }
      }
    return {
      all,
      box,
      dropped: placed.dropped,
      mw: mb.x1 - mb.x0,
      mh: mb.y1 - mb.y0,
      over: {
        x: -box.x0 + (box.x1 - (mb.x1 - mb.x0) * scale),
        y: -box.y0 + (box.y1 - (mb.y1 - mb.y0) * scale),
      },
    };
  }
  // Measure the math extent, start from the scale that fills the target
  // ignoring labels, then refit around the labels actually placed at that
  // scale. Placement depends on scale (a label moves inside the plot once it
  // fits), so keep the largest scale whose drawing fits.
  // (Some math extent is itself sized in pixels, such as axis arrows, so
  // each pass reports its own.)
  const probe = pass(1);
  const fit = (r: ReturnType<typeof pass>) =>
    Math.min(
      r.mw > 1e-9 ? (W - r.over.x) / r.mw : Infinity,
      r.mh > 1e-9 ? (H - r.over.y) / r.mh : Infinity,
      cap,
    );
  const fits = (r: ReturnType<typeof pass>) =>
    r.box.x1 - r.box.x0 <= W + 0.5 && r.box.y1 - r.box.y0 <= H + 0.5;
  s = fit(probe);
  if (!Number.isFinite(s)) s = Math.min(cap, 40);
  // No floor but zero: a line over a million units needs a scale far below 0.01.
  s = Math.max(s, 1e-9);
  let best: { s: number; r: ReturnType<typeof pass> } | undefined;
  for (let i = 0; i < 10; i++) {
    const r = pass(s);
    if (fits(r) && (!best || s > best.s)) best = { s, r };
    const next = Math.max(1e-9, fit(r));
    if (Math.abs(next - s) / s < 0.003) break;
    // Grow toward a fit that has room; shrink at least 3% when over.
    s = fits(r) ? next : Math.min(next, s * 0.97);
  }
  if (best) {
    s = best.s;
    result = best.r;
  } else {
    // Nothing fits the height: parts sized in pixels (stacked dots, rows of
    // text) are taller than the box at any scale. Shrinking the scale then
    // only narrows the figure to a sliver, so keep the scale that fills the
    // width and let the figure stand taller than its cap.
    const wide = (r: ReturnType<typeof pass>) =>
      Math.min(r.mw > 1e-9 ? (W - r.over.x) / r.mw : Infinity, cap);
    let w = wide(probe);
    if (!Number.isFinite(w)) w = Math.min(cap, 40);
    w = Math.max(w, 1e-9);
    let kept: { s: number; r: ReturnType<typeof pass> } | undefined;
    for (let i = 0; i < 10; i++) {
      const r = pass(w);
      const fitsWidth = r.box.x1 - r.box.x0 <= W + 0.5;
      if (fitsWidth && (!kept || w > kept.s)) kept = { s: w, r };
      const next = Math.max(1e-9, wide(r));
      if (Math.abs(next - w) / w < 0.003) break;
      w = fitsWidth ? next : Math.min(next, w * 0.97);
    }
    s = kept?.s ?? s;
    result = kept?.r ?? pass(s);
  }
  const { all, box } = result;
  const dx = PAD - box.x0,
    dy = PAD - box.y0;
  return {
    width: Math.ceil(box.x1 - box.x0 + 2 * PAD),
    height: Math.ceil(box.y1 - box.y0 + 2 * PAD),
    scale: s,
    items: all.map((d) => translate(d, dx, dy)),
    dropped: result.dropped,
  };
}

function translate(d: Drawn, dx: number, dy: number): Drawn {
  switch (d.k) {
    case "line":
      return {
        ...d,
        x1: d.x1 + dx,
        y1: d.y1 + dy,
        x2: d.x2 + dx,
        y2: d.y2 + dy,
      };
    case "circle":
    case "image":
      return { ...d, cx: d.cx + dx, cy: d.cy + dy };
    case "rect":
    case "billImage":
      return { ...d, x: d.x + dx, y: d.y + dy };
    case "text":
      return {
        ...d,
        x: d.x + dx,
        y: d.y + dy,
        box: {
          x0: d.box.x0 + dx,
          y0: d.box.y0 + dy,
          x1: d.box.x1 + dx,
          y1: d.box.y1 + dy,
        },
      };
    case "path":
      return {
        ...d,
        d: shiftPath(d.d, dx, dy),
        bbox: d.bbox && {
          x0: d.bbox.x0 + dx,
          y0: d.bbox.y0 + dy,
          x1: d.bbox.x1 + dx,
          y1: d.bbox.y1 + dy,
        },
      };
  }
}
/** Shift absolute path coordinates; arc radii and flags stay put. */
function shiftPath(d: string, dx: number, dy: number) {
  return d.replace(/([MLQCA])([^MLQCAZ]*)/g, (_, c: string, body: string) => {
    const v = body
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (c === "A") {
      v[5] = fmt(v[5]! + dx);
      v[6] = fmt(v[6]! + dy);
    } else
      for (let i = 0; i < v.length; i++) v[i] = fmt(v[i]! + (i % 2 ? dy : dx));
    return c + v.join(" ");
  });
}

/** A component's own description, or nothing for a bare primitive. */
export function describeScene(
  scene: Scene,
  reveal = false,
  hidden: (id: string) => boolean = () => false,
) {
  const parts = scene.elements.flatMap((e, index) => {
    const id = elementId(e, index);
    if (!isComponent(e) || hidden(id)) return [];
    return [
      componentDef(e.type)!.describe(e, reveal, (part) =>
        hidden(`${id}.${part}`),
      ),
    ];
  });
  return [
    scene.title ? `${scene.title.replace(/\.$/, "")}.` : "",
    ...parts,
    scene.note ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}
