/**
 * A lesson film is a screenplay: shots, each a figure and a list of beats.
 * A beat is one spoken phrase and what happens on screen as it starts.
 * Authors never give pixels, sizes or times. See film/AUTHORING.md.
 */
import { z } from "zod";
import { PLACES } from "./blocks";
import { MAX_CELLS, MAX_LAYERS, SOLID_DIMS, SOLID_KINDS } from "./solid";
import { thingKinds } from "../src/math/scene/components/things-art";
import { sceneSchema } from "../src/math/scene/spec";
import { actionSchema as sceneActionSchema } from "../src/math/scene/timeline";
import { isRoleKind, ROLE_KINDS, type RoleKind } from "./voices";

const num = z.number().finite();
const point = z.tuple([num, num]);
const name = z.string().regex(/^[A-Za-z][\w']*$/);
/** A part, or something inside one: `b.n.tenths` is a pile of blocks, `b.n.ones.1.s3` a strip of a flat. */
const dotted = z.string().regex(/^[A-Za-z][\w'.-]*$/);
export const fills = [
  "none",
  "paper",
  "accent-fill",
  "warm-fill",
  "gold-fill",
  "blue-fill",
  "violet-fill",
  "wood",
  "walnut",
] as const;
export const inks = ["ink", "muted", "accent", "warm", "gold", "blue", "violet", "paper", "wood"] as const;
const fill = z.enum(fills);
const ink = z.enum(inks);
const dir = z.enum(["n", "s", "e", "w", "ne", "nw", "se", "sw", "c"]);

const common = {
  id: name,
  /** Move or fade several parts together by naming their group. */
  group: name.optional(),
  /** Visible from the start of the shot. Everything else waits for show or draw. */
  start: z.boolean().optional(),
};
const poly = z.object({
  ...common,
  poly: z.array(name).min(3),
  fill: fill.optional(),
  /** Fill shown when a flip turns the piece over. */
  back: fill.optional(),
  ink: ink.optional(),
  w: num.optional(),
  /** Draw it as a physical tile: thickness and a shadow that grows when it lifts. */
  solid: z.boolean().optional(),
  /** See-through: what it slides over shows through its fill. */
  sheer: z.boolean().optional(),
});
const seg = z.object({
  ...common,
  seg: z.tuple([name, name]),
  ink: ink.optional(),
  w: num.optional(),
  dash: z.boolean().optional(),
  /** Extend past each end, in the figure's units: a line, not a segment. */
  extend: z.tuple([num, num]).optional(),
  /** Parallel marks, count at the middle. */
  arrows: z.number().int().min(1).max(3).optional(),
  /** Equal-length marks, count at the middle. */
  ticks: z.number().int().min(1).max(3).optional(),
  /** Marks at these fractions along it instead of the middle. */
  tickAt: z.array(num).optional(),
});
const dot = z.object({ ...common, dot: name, ink: ink.optional(), r: num.optional() });
const vector = z.object({
  ...common,
  /** Directed segment [tail, tip]. Its endpoint arrowhead follows draw, move, slide and turn. */
  vector: z.tuple([name, name]),
  ink: ink.optional(),
  w: num.positive().optional(),
  dash: z.boolean().optional(),
});
const angle = z.object({
  ...common,
  /** Corner in the middle: ["C", "D", "A"] is the angle at D. */
  angle: z.tuple([name, name, name]),
  fill: fill.optional(),
  ink: ink.optional(),
  r: num.optional(),
  /** A square corner mark. */
  right: z.boolean().optional(),
});
const label = z.object({
  ...common,
  /** TeX. Use \text{...} for words. */
  label: z.string().min(1),
  /** A point name, or a segment's id for its middle. */
  at: name,
  dir: dir.optional(),
  /** How far from the anchor, as a multiple of the normal gap. */
  far: num.optional(),
  ink: ink.optional(),
  /** s, m, l; xl for a count beside a picture. */
  size: z.enum(["s", "m", "l", "xl"]).optional(),
  /** Keep it readable on top of a filled shape. */
  halo: z.boolean().optional(),
  /** Stay put on the card when the view zooms (a readout, the function's name); other labels follow the figure. */
  pin: z.boolean().optional(),
  /**
   * This label travels: its point is moved, or it rides a thing that is sent
   * somewhere. In flight it passes over the labels in its way instead of
   * pushing them apart; where it rests, it is kept clear as any label is.
   */
  flies: z.boolean().optional(),
  /**
   * A live readout. @x and @y become this point's coordinates as it moves (defaults to `at`).
   * @n becomes how many counters sit in this grid's cells, counting as they land.
   * @m and @b become the slope and the y-intercept of the line through this seg's
   * two points (`of` is the seg's id), counting as `move` slides or tilts it.
   * @t is where a point is on its curve in t, @deg its angle in degrees (on a polar curve or a circle),
   * @r its polar r, which may be negative, or a circle's radius (`of` is the circle's id).
   */
  of: name.optional(),
});
const dim = z.object({
  ...common,
  /** A measuring bracket beside a length, with its label. */
  dim: z.tuple([name, name]),
  side: dir,
  tex: z.string().min(1),
  ink: ink.optional(),
  far: num.optional(),
});
const curve = z.object({
  ...common,
  /** A smooth line through named points. */
  curve: z.array(name).min(3),
  ink: ink.optional(),
  w: num.optional(),
  fill: fill.optional(),
});
/** A value of t: a number, or a constant such as "2pi" or "pi/6". */
const constant = z.union([num, z.string().min(1)]);
const polarAxes = z.object({
  ...common,
  /**
   * A polar grid about the origin, the pole: circles every `step` out to
   * `r`, rays every `rays` degrees, the angles named outside the last circle.
   */
  axes: z.literal("polar"),
  /** The outer circle's radius. */
  r: num.positive(),
  /** Between circles (default 1), and between the numbers on them. */
  step: num.positive().optional(),
  every: num.positive().optional(),
  /** Degrees between rays (default 30), and between the rays that are named. */
  rays: num.positive().optional(),
  rayEvery: num.positive().optional(),
  /** How the rays are named: radians (the default), degrees, or not at all. */
  angles: z.enum(["rad", "deg", "none"]).optional(),
  size: z.enum(["s", "m", "l"]).optional(),
  ink: ink.optional(),
});
const axes = z.object({
  ...common,
  /** x and y axes across the view, with ticks every `step` and numbers every `every` units. */
  axes: z.literal(true),
  step: num.positive().optional(),
  every: num.positive().optional(),
  /** The y axis's own ticks and numbers, for a stretched graph whose y range is much larger than its x range. */
  ystep: num.positive().optional(),
  yevery: num.positive().optional(),
  /** false: only the x axis, a number line. */
  y: z.boolean().optional(),
  /** The axis numbers' size: s (the default) for a full row of numbers; m or l for a few numbers that must read on a phone. */
  size: z.enum(["s", "m", "l"]).optional(),
  /** The x axis, its ticks and numbers run only over this stretch: a graph that starts at 0 beside a circle. */
  xrange: z.tuple([num, num]).optional(),
  /** The y axis, its ticks and numbers run only over this stretch: room below a graph for brackets, with no axis running through it. */
  yrange: z.tuple([num, num]).optional(),
  ink: ink.optional(),
});
const circle = z.object({
  ...common,
  /** A circle around a point: a clock face, a wheel, a pie. */
  circle: name,
  /** Radius in the figure's units. Give this or `through`. */
  r: num.positive().optional(),
  /** A point the circle passes through: the radius is the distance to it, and grows as either point moves. */
  through: name.optional(),
  /**
   * Only part of the circle, counterclockwise from the first end to the second.
   * An end is an angle in degrees from "three o'clock", or a point it lies toward.
   */
  arc: z.tuple([z.union([num, name]), z.union([num, name])]).optional(),
  fill: fill.optional(),
  ink: ink.optional(),
  w: num.optional(),
});
const plot = z.object({
  ...common,
  /** The graph of y = this expression in x, e.g. "1/(x-2)", "x^2-3x", "sqrt(x)". Breaks at asymptotes by itself. */
  plot: z.union([
    z.string().min(1),
    /** A path: x and y each as an expression in t. Needs `from` and `to`. */
    z.object({ x: z.string().min(1), y: z.string().min(1) }).strict(),
    /** A polar curve: r as an expression in t (or theta), the angle in radians. One full turn unless `from` and `to` say otherwise. */
    z.object({ r: z.string().min(1) }).strict(),
  ]),
  /** The first and last x, or the first and last t of a curve in t, where "2pi" and "pi/6" may be written. */
  from: constant.optional(),
  to: constant.optional(),
  /** Drawn only as far as this point's x (or t): a curve traced as the point on it glides. */
  upto: name.optional(),
  ink: ink.optional(),
  w: num.optional(),
});
const sweep = z.object({
  ...common,
  /**
   * The angle a point on a circle has turned through, filled from "three
   * o'clock" to the point: a sector that grows as the point glides, a full
   * disc after one turn. Names a point placed `{ on: circle, deg }`.
   */
  sweep: name,
  /** The sector's radius in pixels (the circle's own radius is in units). */
  r: num.positive().optional(),
  fill: fill.optional(),
  ink: ink.optional(),
  /** A reading that rides the sector's bisector, like a protractor's. */
  tex: z.string().min(1).optional(),
  size: z.enum(["s", "m", "l", "xl"]).optional(),
});
const grid = z.object({
  ...common,
  /** A grid of cells, [columns, rows]: a ten-frame is [5, 2], a hundred chart [10, 10], a strip [n, 1]. */
  grid: z.tuple([z.number().int().min(1).max(20), z.number().int().min(1).max(20)]),
  /** Its top-left corner. */
  at: name,
  /** One cell's width, or [width, height], in the figure's units. Default 1. */
  size: z.union([num.positive(), z.tuple([num.positive(), num.positive()])]).optional(),
  fill: fill.optional(),
  ink: ink.optional(),
  w: num.optional(),
  /**
   * What the cells say, row by row: `{ "from": 51, "to": 73 }` counts, or a
   * list of prose with $math$ (["H", "T", ""]). The type is one size, the
   * largest up to `text` that fits every cell. Names: `s.6` (the sixth cell,
   * whatever is written in it), `s.8-14`, `s.row.2`, `s.col.3`, `s.cells`.
   */
  cells: z.union([z.object({ from: num, to: num.optional(), by: num.optional() }).strict(), z.array(z.string()).min(1)]).optional(),
  /** The largest type for the cells: s, m (the default) or l. */
  text: z.enum(["s", "m", "l"]).optional(),
  /** The cells start empty: each text waits for `show s.6`, `s.row.2` or `s.cells`. */
  later: z.boolean().optional(),
  /** Each cell's colour from the start, row by row ("none" for a plain cell). `tint` changes it. */
  fills: z.array(fill).min(1).optional(),
});
const counters = z.object({
  ...common,
  /**
   * Counters sitting in a grid's cells, filled row by row from the top-left.
   * Each one is its own point and part, named id1, id2, ...: move it to another
   * cell, or highlight it alone. Showing the id shows them all.
   */
  counters: name,
  n: z.number().int().min(1).max(100),
  /** The first cell to fill; cells count from 1, row by row. */
  from: z.number().int().min(1).optional(),
  /** round (the default) or square: the app shows the second addend as squares. */
  shape: z.enum(["round", "square"]).optional(),
  ink: ink.optional(),
});
const thingKind = z.enum(thingKinds);
const things = z.object({
  ...common,
  /**
   * Real things to count: one kind ("apple", with `n`), or each thing's kind
   * in order (["bear", "bear", "ball"]). Each thing is named id1, id2, … and
   * keeps its name wherever it goes. The group's places never move, so
   * nothing shifts when a thing arrives, leaves or is lit.
   */
  things: z.union([thingKind, z.array(thingKind).min(1).max(20)]),
  /** How many, 0 to 20. 0 is an empty group that things are sent to. */
  n: z.number().int().min(0).max(20).optional(),
  /** The top-left corner of a row, a grid or a scatter. */
  at: name.optional(),
  /** Or a grid's id: the things sit in its cells, a five- or ten-frame. */
  in: name.optional(),
  /** The first cell to fill; cells count from 1, row by row. */
  from: z.number().int().min(1).optional(),
  /** row (the default), grid (rows of `perRow`), or scatter (tidy, never overlapping, the same for the same `seed`). */
  arrange: z.enum(["row", "grid", "scatter"]).optional(),
  perRow: z.number().int().min(1).max(10).optional(),
  seed: z.string().min(1).max(40).optional(),
  /** How many places the group has, when more things will join it than it starts with. */
  slots: z.number().int().min(1).max(20).optional(),
  /** One thing's width in the figure's units. Default 2. */
  size: num.positive().optional(),
  /**
   * A live count under the group: how many things it holds now. It ticks as
   * each thing is counted in or leaves, shows nothing while the group is
   * empty, and its room is kept from the start, so nothing shifts.
   */
  count: z.boolean().optional(),
});
const place = z.enum(PLACES);
const blocks = z.object({
  ...common,
  /**
   * A place-value chart of base-ten blocks, to scale: the places, left to
   * right. A flat is the whole and a square a hundredth when the chart has
   * decimal places; otherwise a square is one. Place names appear under the
   * columns; `point` draws the point between the ones and the tenths.
   */
  blocks: z.array(place).min(1).max(4),
  /** The number, as pieces per place (14 rods is allowed). `ink` colors its pieces; `inks` colors one place's pieces differently. */
  rows: z
    .array(
      z.object({
        id: name,
        pieces: z.partialRecord(place, z.number().int().min(0).max(99)),
        ink: ink.optional(),
        inks: z.partialRecord(place, ink).optional(),
        /** Piles visible from the start of the shot; the others wait for `show b.<row>.<place>`. The part's own `start` shows them all. */
        shown: z.array(place).optional(),
      }).strict(),
    )
    .length(1),
  point: z.boolean().optional(),
  /**
   * The numeral under the chart, a digit under each pile. Placeholder zeros wait for `show b.digit.<place>`.
   * `"later"`: every digit waits, for `show b.digit.<place>` or, all at once, `show b.digits`; the row's room is kept from the start.
   */
  digits: z.union([z.boolean(), z.literal("later")]).optional(),
  /** A live count above each pile, ticking as pieces are traded. */
  counts: z.boolean().optional(),
  /** Which unit lines the blocks show at the start: `none` for a plain whole that the lesson cuts live. Default `all`. */
  lines: z.enum(["none", "tenths", "all"]).optional(),
  /** Squares in stacks of ten (decimals: ten hundredths look like a tenth) or rows of five (the early grades). */
  squares: z.enum(["rows", "stacks"]).optional(),
  /** Start pushed in on one piece (`n.ones.1`); `zoom` to the chart's id pulls back. */
  focus: z.string().optional(),
  /** Labels tied to a piece, a strip or cell of it, or a pile, hidden until shown. */
  labels: z
    .array(z.object({ id: name, on: dotted, tex: z.string().min(1), dir: dir.optional(), far: num.optional(), ink: ink.optional(), size: z.enum(["s", "m", "l", "xl"]).optional(), start: z.boolean().optional() }).strict())
    .optional(),
});
const bar = z.object({
  ...common,
  /** Top-left corner of a to-scale whole. Cuts and shading never change its length. */
  bar: name,
  w: num.positive(),
  h: num.positive(),
  /** Omit when the whole is unknown; its amount scale reads ?. */
  whole: num.positive().optional(),
  /** TeX above the bracket, e.g. \\text{All 50 books}. */
  title: z.string().optional(),
  /** The upper scale: {max:100,suffix:"\\%",label:"Percent"} for percent. */
  scale: z.object({ max: num.positive(), suffix: z.string().optional(), label: z.string().optional() }).strict().optional(),
  /** Name of the lower scale, e.g. Books or Dollars. */
  unit: z.string().optional(),
  divisions: z.number().int().min(1).max(100).optional(),
  ink: ink.optional(),
  /** Interior positions, as fractions of the whole. Show b.mark.id, or .top / .amount separately. */
  marks: z.array(z.object({ id: name, value: num.gt(0).lt(1), top: z.string().optional(), bottom: z.string().optional() }).strict()).optional(),
});
const tapePiece = z.object({
  id: name,
  /** The amount: its length is this many units of the scale. */
  n: num.positive(),
  /** Words over the amount; math in $...$. */
  name: z.string().min(1).optional(),
  /** TeX to show in place of the amount: "19m", "?". */
  tex: z.string().min(1).optional(),
  ink: ink.optional(),
  /** false: it waits for its own `show`, its place kept, when the tape starts on screen or is shown. */
  start: z.boolean().optional(),
}).strict();
const tape = z.object({
  ...common,
  /**
   * Amounts to scale, in named pieces: bars on one shared scale, from the top
   * down. This is the top-left corner. The kit works out every width, total
   * and label place; a label too wide for its piece goes under the bar with a
   * leader. Names: `m.pay` (a row), `m.pay.save` (a piece, for life: also
   * after it is sent to another row or cut), `m.cap` (a limit).
   */
  tape: name,
  /** The width, in the figure's units, of `max`. */
  w: num.positive(),
  /**
   * Columns instead of bars: a balance over time. The rows run left to right on
   * one floor, each named under it with its total over it; `h` is then the
   * height that stands for `max`. Start the first and `copy` it to the next.
   */
  upright: z.boolean().optional(),
  /** A bar's thickness, in the figure's units. Leave it out: the bars share the card's height. */
  h: num.positive().optional(),
  /** The amount the whole width stands for. Default: the longest bar or limit of the shot. */
  max: num.positive().optional(),
  /** "$" writes dollars ($1,754, $20.30); "%" and words ("votes") go after the number. */
  unit: z.string().min(1).max(16).optional(),
  /** Each bar's live total beside its name. */
  totals: z.boolean().optional(),
  rows: z.array(z.object({ id: name, name: z.string().min(1).optional(), start: z.boolean().optional(), /** Empty for a bar that pieces are sent to. */ pieces: z.array(tapePiece) }).strict()).min(1).max(8),
  /** Lines across the bars at an amount: a cap, a quota, a floor. Hidden until shown (`m.cap`), unless `start`. `rows`: only across these. */
  limits: z.array(tapePiece.extend({ rows: z.array(name).min(1).optional() }).strict()).optional(),
});
const table = z.object({
  ...common,
  /**
   * A two-way (or any) table: a header row, a label column and the body. Cells
   * are prose with $math$ ("Not $A$", "12"). Names: `t.row.1` (a body row with
   * its label; `t.row.0` is the header row), `t.col.2` (a column with its
   * header; `t.col.0` the labels), `t.cell.1.2`. Show them to build the table
   * live, highlight them, or restrict to one with `given`.
   */
  table: z.literal(true),
  /** Top-left corner. */
  at: name,
  /** The header over each body column. */
  head: z.array(z.string().min(1)).min(1),
  rows: z.array(z.object({ label: z.string().min(1), cells: z.array(z.string().min(1)).min(1) }).strict()).min(1),
  /** One body cell, width and height, in the figure's units. */
  cell: z.tuple([num.positive(), num.positive()]),
  /** The label column's width; the cell width when omitted. */
  labelW: num.positive().optional(),
  /** The corner cell's text, over the labels. */
  corner: z.string().optional(),
  /** The last row and the last column are totals: a heavier rule before them, muted type. */
  totals: z.boolean().optional(),
  size: z.enum(["s", "m", "l"]).optional(),
  /** The grid's colour: a function's own colour, when two functions share a picture. */
  ink: ink.optional(),
});
const mosaic = z.object({
  ...common,
  /**
   * The table as area: a rectangle for everyone, sliced into slabs in
   * proportion to the groups, each slab colored along the other axis by that
   * group's share of an event. Independent groups make one straight colored
   * edge. Names: `m.slab.1` (a slab and its name), `m.part.1` (its colored
   * part), `m.parts` (every colored part), `m.guide` (the dashed line at
   * everyone's share), `m.name.1`.
   */
  mosaic: name,
  w: num.positive(),
  h: num.positive(),
  /** `rows`: horizontal slabs from the top, colored from the left. `cols`: vertical slabs from the left, colored from the top. */
  slice: z.enum(["rows", "cols"]),
  /** Each group's size and how many of them are in the event. */
  groups: z.array(z.object({ n: num.min(0), k: num.min(0) }).strict()).min(1),
  /** A name beside each slab (TeX), outside the rectangle: left of a row, above a column. */
  names: z.array(z.string().min(1)).optional(),
  /** Write k in the colored part and n − k in the rest. */
  counts: z.boolean().optional(),
  /** The colored part's fill and the rest's. */
  fill: fill.optional(),
  rest: fill.optional(),
  ink: ink.optional(),
  /** Draw the dashed guide at everyone's share (hidden until shown, unless the part starts shown). */
  guide: z.boolean().optional(),
});
const solid = z.object({
  ...common,
  /**
   * A solid from its true dimensions, seen as the app draws it (or level, with
   * `side`). prism and pyramid: `w`, `d` (default w), `h`, or `sides` and `w`;
   * cylinder, cone, double-cone (h is one half): `r`, `h`; sphere, hemisphere:
   * `r`. `area` (of the base) can replace w or r; a cone may give `alpha`, its
   * side against its axis. Names: `k.base`, `k.top`, `k.side`, `k.layer.3`,
   * `k.slice` (the plane and its cut), `k.above` (what stands on the plane),
   * `k.flat` (the slice beside it), `k.level`, `k.axis`, and each of `dims`.
   */
  solid: z.enum(SOLID_KINDS),
  /** The middle of its base; a sphere's centre; a double cone's shared tip. */
  at: name,
  r: num.positive().optional(),
  w: num.positive().optional(),
  d: num.positive().optional(),
  h: num.positive().optional(),
  area: num.positive().optional(),
  alpha: num.positive().optional(),
  sides: z.number().int().min(3).max(12).optional(),
  /** down: a cone or pyramid standing on its tip, a cup. */
  tip: z.enum(["up", "down"]).optional(),
  /** A cylinder with a cone taken out, its tip at the middle of the base. */
  bore: z.literal("cone").optional(),
  /** Seen level, from the side: every height and angle is true. */
  side: z.boolean().optional(),
  /** A dashed line through its middle. */
  axis: z.boolean().optional(),
  /** Labels (TeX) on its measures: r, dia, w, d, h, slant; cut (base to plane), tip (plane to tip), level (filled height); on a side view, alpha and beta. They may hold live numbers: @h, @t, @l, @b. */
  dims: z.partialRecord(z.enum(SOLID_DIMS), z.string().min(1)).optional(),
  /**
   * The cut. With `h` the plane is there from the start; without, it comes with
   * the first `slice` action. `deg` is its angle with the axis (90 is level).
   * `beside` is the point where the slice is shown flat, to the same scale,
   * with `tex` under it and `len` on its radius or edge. Live numbers: @A its
   * area, @p its area over pi, @r, @w, @h, @t (to the tip), @b (the angle).
   */
  slice: z.object({ h: num.optional(), deg: num.optional(), off: num.optional(), beside: name.optional(), tex: z.string().min(1).optional(), len: z.string().min(1).optional(), fill: fill.optional() }).strict().optional(),
  /** Filled to this height from the start. */
  level: num.min(0).optional(),
  liquid: fill.optional(),
  /** Parted into this many equal layers from the start. */
  layers: z.number().int().min(1).max(MAX_LAYERS).optional(),
  /** Names inside it that wait for their own show: ["h", "flat"]. */
  later: z.array(z.string().min(1)).optional(),
  fill: fill.optional(),
  ink: ink.optional(),
});
const matrix = z.object({
  ...common,
  /**
   * A bracketed matrix: its rows of TeX entries, or `{ "of": ["A", "B"] }` for
   * the product of two matrices listed before it, which the kit computes. The
   * kit lays the figure's matrices side by side in the order they are listed:
   * no points, no view. Names: `A.1.2` (row, then column), `A.row.1`,
   * `A.col.2`, `A.main` and `A.off` (the diagonals), `A.entries`; `AX.work`
   * is the bench where a product is worked out.
   */
  matrix: z.union([z.array(z.array(z.string()).min(1).max(6)).min(1).max(6), z.object({ of: z.tuple([name, name]) }).strict()]),
  /** TeX above it: "A", "A^{-1}". */
  name: z.string().min(1).optional(),
  /** A name beside each row and above each column (prose with $math$). */
  rows: z.array(z.string().min(1)).optional(),
  cols: z.array(z.string().min(1)).optional(),
  /** The sign before it: "=", "+", "\\tfrac{1}{4}". A product stands after "=" by itself. */
  op: z.string().optional(),
  brackets: z.enum(["square", "round", "bars"]).optional(),
  /** Matrices on another line, under the first (1 when omitted). */
  line: z.number().int().min(1).max(4).optional(),
  /** On a product: it stands where the rows of A cross the columns of B, with A at its left and B above it. */
  cross: z.boolean().optional(),
  /** The entries wait: for `show A.1.1`, for a `multiply` that lands in them, or for an equation sent from the board. A product's always wait unless this is false. */
  later: z.boolean().optional(),
  /** On the first matrix only: the top-left corner of the whole row of matrices, and one entry's height, when they share a figure with other parts. */
  at: name.optional(),
  size: num.positive().optional(),
});
/** A dot's name inside a network: a letter, a word, or a number ("20"). */
const dotName = z.string().regex(/^[A-Za-z0-9][\w']*$/);
const linkPair = z.union([z.tuple([dotName, dotName]), z.tuple([dotName, dotName, z.union([num, z.string().min(1)])])]);
const network = z.object({
  ...common,
  /**
   * Dots joined by links. The dots, by name: at places you give
   * ({"A": [-4, 0], ...}); around a ring, clockwise from the top (a list; with
   * `layout: "tree"`, a tree from its first name down); in columns, left to
   * right (a list of lists); or `"tree"`, a tree the kit names, from `branches`.
   * Names: a dot `g.A`, a link `g.AB` (`g.20-27` when a name is not one letter),
   * its weight `g.AB.w`, a region `g.left`, `g.dots`, `g.links`, `g.weights`,
   * `g.from.A`, `g.to.A`, `g.level.2` (a tree's dots), `g.walk`.
   */
  network: z.union([z.literal("tree"), z.array(dotName).min(2), z.array(z.array(dotName).min(1)).min(2), z.record(dotName, point)]),
  layout: z.enum(["ring", "tree"]).optional(),
  /** One more dot in the middle of a ring. */
  hub: dotName.optional(),
  /** For "tree": how many each level splits into. The top dot is `root`, its branches `1`, `2`, theirs `11`, `12`, ... */
  branches: z.array(z.number().int().min(1).max(12)).min(1).max(5).optional(),
  /** For "tree": leaves that split again later, and into how many. Their places are kept; `draw g.from.<leaf>` grows them. */
  more: z.record(dotName, z.number().int().min(1).max(6)).optional(),
  /** For "tree": a label (TeX) on each branch of every split, in order. */
  choices: z.array(z.string().min(1)).optional(),
  /** [from, to], [from, to, weight], or {link, id, bend}; "ring" (each to the next, closed), "hub" (the middle to each), "all" (every pair; in columns, every pair of neighbours). */
  links: z.array(z.union([z.enum(["ring", "hub", "all"]), linkPair, z.object({ link: linkPair, id: dotName.optional(), /** How far it bows to the left of its way, as a share of its length. */ bend: num.min(-1).max(1).optional() }).strict()])).optional(),
  /** One-way links: an arrowhead at each `to`. */
  arrows: z.boolean().optional(),
  /** The middle of the network; [0, 0] when omitted. */
  at: name.optional(),
  /** The width and height of a layout the kit makes. Default 12 by 11. */
  w: num.positive().optional(),
  h: num.positive().optional(),
  /** TeX in place of a dot's name; "" for a plain dot. */
  names: z.record(dotName, z.string()).optional(),
  /** A title over each column: words with $math$. */
  heads: z.array(z.string().min(1)).optional(),
  /** Areas enclosed by dots in order, to tint: {"left": ["A", "B", "C"]}. */
  regions: z.record(name, z.array(dotName).min(3)).optional(),
  /** Dots and links that wait for their own show, draw or take when the rest is shown. */
  later: z.array(z.string().min(1)).optional(),
});
const cards = z.object({
  ...common,
  /**
   * Sentences on cards, by name: words with $math$, wrapped by the kit. `tag`
   * is the card's own number in the problem ("5"), shown on it. The cards wait
   * in a tray and are sent to numbered slots; with no `slots`, they are a
   * numbered list that is put in order. The kit sizes the type and arranges
   * both. Names: `p.a` (a card), `p.slot.2`, `p.reason.2`, `p.slots` (every
   * place), `p.tray`.
   */
  cards: z.record(name, z.union([z.string().min(1), z.object({ text: z.string().min(1), tag: z.string().min(1).max(3).optional() }).strict()])),
  /** How many rows, or what each row says beside its slot: a phrase to match, a statement that needs its reason. */
  slots: z.union([z.number().int().min(1).max(10), z.array(z.string().min(1)).min(1).max(10)]).optional(),
  /** A second slot in each row, for a reason: a two-column proof. */
  reasons: z.boolean().optional(),
  /** A heading over each column: ["Statement", "Reason"]. */
  heads: z.array(z.string().min(1)).min(1).max(2).optional(),
  /** Cards already in place when the shot starts: {"g": "slot.1"}. */
  placed: z.record(name, dotted).optional(),
  /** Cards that wait for their own `show`, their room kept. */
  later: z.array(name).optional(),
  /** Leave these out and the cards fill the figure. To share it with other parts: the top-left corner, and the width and height they may use. */
  at: name.optional(),
  w: num.positive().optional(),
  h: num.positive().optional(),
}).strict().refine((p) => (p.at === undefined) === (p.w === undefined) && (p.at === undefined) === (p.h === undefined), { message: 'Cards that share a figure take "at", "w" and "h" together; cards alone take none of them' });
/** A set's name in targets, or a member: a letter, a word or a number. */
const memberName = z.string().regex(/^[\w'-]+$/);
const sets = z.object({
  ...common,
  /**
   * Two or three circles in a box that holds everyone. Name the members and
   * each sits in its region (`members`, `holds`), or give only how many
   * (`sizes`, `total`) and the circles and their overlap are drawn to scale.
   * The kit arranges it all. Names: `v.8` (a member), `v.A` (a set), `v.both`
   * (`v.all` of three), `v.neither` (`v.none`), `v.only.A`, `v.only.A.B`,
   * `v.union`, `v.not.A`, `v.pool` (members not yet sorted), `v.counts`.
   */
  sets: z.array(name).min(2).max(3),
  /** What is written for a set, when not its own name: {"A": "Art"}. */
  names: z.record(name, z.string().min(1)).optional(),
  /** The box's name: "$S$". */
  universe: z.string().min(1).optional(),
  members: z.union([z.array(memberName).min(1).max(30), z.object({ from: z.number().int(), to: z.number().int() }).strict()]).optional(),
  /** Who is in each set, as the problem lists them: {"A": ["8", "9"], "B": ["9"], "neither": ["7"]}. The rest wait in the pool under the box. */
  holds: z.record(name, z.array(memberName)).optional(),
  sizes: z.record(name, z.number().int().positive()).optional(),
  total: z.number().int().positive().optional(),
  /** With `sizes`: how many are in both at the start. The fewest there can be, when omitted. */
  both: z.number().int().min(0).optional(),
  /** How two circles of named members stand at the start: overlap (the default), apart, or inside (the first in the second). */
  shape: z.enum(["overlap", "apart", "inside"]).optional(),
  /** A live count of each region under the box, and the total. */
  counts: z.boolean().optional(),
  /** Sets, members or "counts" that wait for their own `show`, their room kept. */
  later: z.array(memberName).optional(),
  /** Leave these out and the sets fill the figure. To share it with other parts: the top-left corner, and the width and height they may use. */
  at: name.optional(),
  w: num.positive().optional(),
  h: num.positive().optional(),
}).strict().refine((p) => (p.at === undefined) === (p.w === undefined) && (p.at === undefined) === (p.h === undefined), { message: 'Sets that share a figure take "at", "w" and "h" together; sets alone take none of them' });
/**
 * Each kind of part is strict and has a field no other kind takes, so the order
 * changes no result, only the time: a part is tried against each kind in turn.
 * The kinds films use most come first; add a new one at the end.
 */
export const partSchema = z.union([
  seg.strict(),
  label.strict(),
  poly.strict(),
  dot.strict(),
  circle.strict(),
  vector.strict(),
  dim.strict(),
  angle.strict(),
  grid.strict(),
  curve.strict(),
  counters.strict(),
  axes.strict(),
  plot.strict(),
  things.strict(),
  table.strict(),
  bar.strict(),
  blocks.strict(),
  sweep.strict(),
  mosaic.strict(),
  tape.strict(),
  solid.strict(),
  matrix.strict(),
  network.strict(),
  cards,
  polarAxes.strict(),
  sets,
]);
export type Part = z.infer<typeof partSchema>;

export const geoSchema = z
  .object({
    /** The window onto the figure: [left, bottom, right, top]. Fits all points when omitted. */
    view: z.tuple([num, num, num, num]).optional(),
    /**
     * A graph only: x and y get their own scales so the view fills the card
     * (a steep parabola is a bowl, not a spike). Never for geometry, where
     * shapes must stay true.
     */
    stretch: z.boolean().optional(),
    points: z.record(
      name,
      z.union([
        point,
        z.object({ mid: z.tuple([name, name]) }).strict(),
        z.object({ along: z.tuple([name, name]), t: num }).strict(),
        /** A point on a plot at this x; glide moves it along the graph. */
        z.object({ on: name, x: num }).strict(),
        /** A point on a curve in t (a path or a polar curve) at this t; glide moves it along the curve. */
        z.object({ on: name, t: constant }).strict(),
        /** A point on a circle, this many degrees counterclockwise from "three o'clock"; glide turns it. */
        z.object({ on: name, deg: num }).strict(),
        /** The point straight below or above another on the x axis: its height stands on it. */
        z.object({ foot: name }).strict(),
        /** The middle of a grid's cell n (from 1, row by row). */
        z.object({ cell: z.tuple([name, z.number().int().min(1)]) }).strict(),
        /** A named point of a table ("cell:1,2", "right:1", "bottom:2"), a matrix ("1,2", "left:1", "bottom:2"), a mosaic ("slab:1", "edge:1", "guide:end"), a solid ("top", "base", "tip", "center", "cut", "level") or a network ("A", "by:A" beside it, "AB"). */
        z.object({ anchor: z.tuple([name, z.string().min(1)]) }).strict(),
      ]),
    ),
    parts: z.array(partSchema).min(1),
  })
  .strict();
export type Geo = z.infer<typeof geoSchema>;

const timing = {
  /** A word of this beat's `say`; the action starts as it is spoken. */
  at: z.string().optional(),
  /** Which occurrence of that word, from 1. */
  nth: z.number().int().min(1).optional(),
  /** Seconds. Leave it out; the defaults are tuned. */
  dur: num.positive().optional(),
};
const targets = z.union([dotted, z.array(dotted).min(1)]);
const highlightTiming = {
  /** Release on this word of the same beat; omitted keeps the default hold. */
  until: z.string().optional(),
  /** Which occurrence of `until`, from 1, just like `nth` for `at`. */
  untilNth: z.number().int().min(1).optional(),
};
// Spoken-word timing belongs to films, not the app's scene timeline.
type SceneHighlightSchema = Extract<(typeof sceneActionSchema.options)[number], { shape: { do: z.ZodLiteral<"highlight"> } }>;
const sceneHighlightSchema = sceneActionSchema.options.find((s): s is SceneHighlightSchema => s.shape.do.value === "highlight")!;
const filmSceneActionSchema = z.discriminatedUnion("do", [
  sceneHighlightSchema.extend(highlightTiming),
  ...sceneActionSchema.options.filter((s): s is Exclude<typeof s, SceneHighlightSchema> => s.shape.do.value !== "highlight"),
]);
/** A figure highlight's own colour and hold. A film that omits both draws as it always has. */
const highlightLook = {
  /** The colour the part takes while lit, instead of gold. "own" keeps the part's own colour: it only thickens and grows. */
  ink: z.enum([...inks, "own"]).optional(),
  /** Stay lit past this beat: to the end of the shot, or through this many more beats. */
  hold: z.union([z.literal("shot"), z.number().int().min(1)]).optional(),
};
/** A name for a line on the board, so a recap step can point back at it. */
const lineId = { id: name.optional() };
export const actionSchema = z.discriminatedUnion("do", [
  // ---- the figure
  z.object({ do: z.literal("show"), target: targets, ...timing }).strict(),
  z.object({ do: z.literal("hide"), target: targets, ...timing }).strict(),
  /** Draw strokes from their start; fills fade in. */
  z.object({ do: z.literal("draw"), target: targets, ...timing }).strict(),
  /** Emphasize until a spoken word, the end of this beat, or as long as `hold` says. */
  z.object({ do: z.literal("highlight"), target: targets, ...timing, ...highlightTiming, ...highlightLook }).strict()
    .refine((a) => a.hold === undefined || a.until === undefined, { message: 'A highlight ends at "until" (a word of this beat) or lasts for "hold", not both' }),
  /**
   * Move named points: shapes and labels built on them follow. Each goes to
   * [x, y], to where another point is (its name), or into a grid cell ({cell: [grid, n]}).
   * A point placed in a grid cell or on a table's anchor leaves from there.
   * Or slide a set's circle: {"target": "v.A", "to": "apart" | "overlap" | "inside"}; with `sizes`, {"target": "v", "both": 24}.
   */
  z.object({
    do: z.literal("move"), points: z.record(name, z.union([point, name, z.object({ cell: z.tuple([name, z.number().int().min(1)]) }).strict()])).optional(),
    target: dotted.optional(), to: z.enum(["overlap", "apart", "inside"]).optional(), both: z.number().int().min(0).optional(), ...timing,
  }).strict().refine((a) => (a.points ? a.target === undefined && a.to === undefined && a.both === undefined : a.target !== undefined && (a.to === undefined) !== (a.both === undefined)), { message: '"move" takes "points", or a set\'s "target" with "to" or "both"' }),
  /** A half turn is deg 180. Turns about a point, physically lifting. */
  z.object({ do: z.literal("turn"), target: targets, about: name, deg: num, ...timing }).strict(),
  /** Turn it over across a line through two points. */
  z.object({ do: z.literal("flip"), target: targets, over: z.tuple([name, name]), ...timing }).strict(),
  z.object({ do: z.literal("slide"), target: targets, by: point, ...timing }).strict(),
  /** Slide a point that sits on a plot along the graph to a new x (`t` on a curve in t), or turn a point on a circle to a new angle (`deg`, counting on past 360 for another turn). */
  z.object({ do: z.literal("glide"), point: name, x: num.optional(), t: constant.optional(), deg: num.optional(), ...timing }).strict(),
  /** Change the window onto the figure: a deliberate push in or pull back. */
  z.object({ do: z.literal("view"), to: z.tuple([num, num, num, num]), ...timing }).strict(),
  // ---- base-ten blocks
  /** Draw the unit lines of every block in the chart as a cut into the named place: the flat's vertical lines for the rod's place, the horizontal lines for the square's. */
  z.object({ do: z.literal("cut"), target: dotted, into: place, ...timing }).strict(),
  /** Trade down: the rightmost piece of a pile (`b.n.tenths`) becomes ten pieces of the next place, which slide into that pile. `n` pieces, one after another. The amount never changes. */
  z.object({
    do: z.literal("split"), target: dotted, n: z.number().int().min(1).max(10).optional(),
    /** A tape's piece (`m.pay.all`) becomes these pieces, left to right: {"save": 450, "bills": 1754, "left": "rest"}. They must add up to it. `m.pay.save` names one from then on. */
    into: z.record(name, z.union([num.positive(), z.literal("rest"), tapePiece.omit({ id: true, start: true }).extend({ n: z.union([num.positive(), z.literal("rest")]) }).strict()])).optional(),
    ...timing,
  }).strict(),
  /** Trade up, the reverse of `split`: the ten leftmost pieces of a pile (`b.n.tens`) slide together and fuse into one piece of the place to its left, which takes its place at the end of that pile. `n` joins, one after another. The amount never changes. */
  z.object({ do: z.literal("join"), target: dotted, n: z.number().int().min(1).max(9).optional(), ...timing }).strict(),
  /** Push the camera in on one piece of a chart (`b.n.ones.1`), or pull back to the whole chart (`b`). */
  z.object({ do: z.literal("zoom"), target: dotted, ...timing }).strict(),
  /**
   * Colour that stays: cells of a grid or a table (`s.6`, `s.8-14`, `t.row.1`),
   * or a filled shape (poly, circle, angle, sweep, a whole grid, a solid or its `k.slice`),
   * or a network's dots and regions (`g.A`, `g.loop`). It lasts until
   * another tint replaces it; "none" gives the part its own colour back.
   */
  z.object({ do: z.literal("tint"), target: targets, fill, ...timing }).strict(),
  /** Fade back and stay there: ruled out, but still readable. `show` brings it back. */
  z.object({ do: z.literal("dim"), target: targets, ...timing }).strict(),
  /** "Given": restrict a table to one row or column (`t.row.1`, `t.col.2`), a mosaic to one slab (`m.slab.1`) or a grid to a run of cells (`s.8-14`, `s.row.2`), whose frame slides from one run to the next; the rest dims. The part's own id (`t`) releases it. */
  z.object({ do: z.literal("given"), target: dotted, ...timing }).strict(),
  /** Split a bar into equal parts (or refine an existing partition), a solid into equal layers, or a box into [along w, along d, along h] equal boxes. */
  z.object({
    do: z.literal("partition"), target: dotted, into: z.union([z.number().int().min(1).max(100), z.array(z.number().int().min(1).max(MAX_CELLS)).length(3)]).optional(),
    /** A tape's piece only: parts of this size, as many as fit; what is left over becomes the piece `.rest`. */
    size: num.positive().optional(),
    /** A tape's piece only: a name for the equal parts together, and one for the rest. */
    name: z.string().min(1).optional(), rest: z.string().min(1).optional(),
    ...timing,
  }).strict().refine((a) => (a.into === undefined) !== (a.size === undefined), { message: 'partition takes "into" (how many equal parts) or, on a tape, "size" (how big each part is)' }),
  /** Shade an interval as fractions of the whole; default from is zero. */
  z.object({ do: z.literal("shade"), target: name, from: num.min(0).max(1).optional(), to: num.min(0).max(1), ...timing }).strict(),
  // ---- solids. Name several to act on them together.
  /** Cut a solid with a plane, or move the plane that is there: its height `h`, its angle with the axis `deg` (90 is level, as problems give it), `off` to one side. */
  z.object({ do: z.literal("slice"), target: targets, h: num.optional(), deg: num.optional(), off: num.optional(), ...timing }).strict(),
  /** Push a solid's top `by` units to the right (negative: left; 0: upright again). Every layer keeps its shape and height. */
  z.object({ do: z.literal("lean"), target: targets, by: num, ...timing }).strict(),
  /** Fill a solid to a height `to`, or to a `share` of its volume. It pours by volume, so a cone's level climbs as a real one does. */
  z.object({ do: z.literal("fill"), target: targets, to: num.min(0).optional(), share: num.min(0).max(1).optional(), ...timing }).strict(),
  // ---- matrices
  /**
   * A row by a column: the row lifts, stands against the column on the bench,
   * each pair is multiplied, and the sum lands in `into`. `["A.main", "A.off"]`
   * is a 2 by 2 determinant, ad - bc. `products` and `sum` are later words of
   * this beat: when each product is said (one word for each, or the first), and
   * the total.
   */
  z.object({ do: z.literal("multiply"), target: z.tuple([dotted, dotted]), into: dotted.optional(), products: z.union([z.string(), z.array(z.string()).min(1)]).optional(), sum: z.string().optional(), ...timing }).strict(),
  /** Two entries, rows or columns of a matrix change places (`["A.1.1", "A.2.2"]`, `"A.main"`), or two cards (`["p.a", "p.b"]`). */
  z.object({ do: z.literal("swap"), target: targets, ...timing }).strict(),
  /** Entries change sign (`"A.off"`). */
  z.object({ do: z.literal("negate"), target: targets, ...timing }).strict(),
  /** Every entry is divided by a number, in lowest terms (`"A"`, by `"4"`). */
  z.object({ do: z.literal("divide"), target: targets, by: z.string().min(1), ...timing }).strict(),
  // ---- a network's links and dots. These looks last.
  /** Decide for a link: it is drawn thick, from its start, and stays. A link still hidden comes in with it. */
  z.object({ do: z.literal("take"), target: targets, ink: ink.optional(), ...timing }).strict(),
  /** Decide against a link: it goes faint and dashed, and stays on the figure. A later `take` brings it back. */
  z.object({ do: z.literal("skip"), target: targets, ...timing }).strict(),
  /** Turn a network's arrows around: a link, a list, or every one (`g.links`). The links keep their names. */
  z.object({ do: z.literal("reverse"), target: targets, ...timing }).strict(),
  /** A marker travels a network along its links, dot by dot, and leaves a trail. A walk that starts where the last one ended goes on with its trail; any other clears it, unless that one has `keep`. */
  z.object({ do: z.literal("walk"), target: name, path: z.array(dotted.or(dotName)).min(2), ink: ink.optional(), keep: z.boolean().optional(), ...timing }).strict(),
  // ---- things to count (a `things` part, or things by name: a1, a2, …)
  /** Things come in one by one. Target a group for all of its things not yet on screen. */
  z.object({ do: z.literal("arrive"), target: targets, ...timing }).strict(),
  /**
   * Count along: each thing lights exactly as the voice says its number in
   * this beat. Target a group (its things in order) or a list of things in
   * the order they are touched. A thing not yet on screen arrives on its
   * number: that is counting out. `into` sends each thing to that group on
   * its number. `from` is the first number said, when counting on. `to` ends
   * the count early. `at` is optional: the count starts at the first number.
   */
  z.object({
    do: z.literal("count"), target: targets,
    from: z.number().int().min(1).max(100).optional(), to: z.number().int().min(1).max(100).optional(),
    into: name.optional(), ...timing,
  }).strict(),
  /**
   * Things go to another group and take its next free places: joining, taking away. Several groups in `to` are dealt to in turn: sharing. A tape's pieces go to the end of another of its rows (`"to": "m.b"`).
   * Cards go to a slot (`p.slot.2`, `p.reason.2`; a list of cards takes the slots from there), to the next free ones (`p.slots`) or back to `p.tray`.
   * A set's members go to a region: `v.A` puts them in A as well as any set they are in, `v.both`, `v.only.A`, `v.neither` and `v.pool` are exact.
   * Or an equation on the board, by its line's id, fills a matrix: its coefficients fly to a row (`"to": "A.row.1"`), its constant to one entry
   * (`"to": "B.1.1"`), or both (`["A.row.1", "B.1.1"]`). `vars` orders the unknowns; without it they are read from a column of letters in the figure.
   */
  z.object({ do: z.literal("send"), target: targets, to: z.union([dotted, z.array(dotted).min(2)]), vars: z.array(z.string().min(1)).min(1).optional(), ...timing }).strict(),
  /** Things go away one by one. With `toward`, each drifts that way as it fades (ducks fly off upward) instead of fading where it sits. A tape's piece drops out of its bar, and the bar closes up. */
  z.object({ do: z.literal("leave"), target: targets, toward: z.enum(["n", "s", "e", "w", "ne", "nw", "se", "sw"]).optional(), ...timing }).strict(),
  // ---- a tape
  /** A tape's row starts another, empty row with its whole amount, `times` over: the next month's balance, a crowd that triples. The new piece is `m.<row>.all`, or `as`. */
  z.object({ do: z.literal("copy"), target: dotted, to: dotted, times: z.number().int().min(1).max(20).optional(), as: name.optional(), name: z.string().min(1).optional(), ink: ink.optional(), ...timing }).strict(),
  /** A tape's row (or piece) gains or loses: `by` an amount (-476), `times` a factor (1.01, 0.9), or `to` an amount. A gain is a new piece named `as`, grown out of its end; a loss is cut from its end and leaves. */
  z.object({ do: z.literal("grow"), target: dotted, by: num.optional(), times: num.positive().optional(), to: num.positive().optional(), as: name.optional(), name: z.string().min(1).optional(), ink: ink.optional(), ...timing }).strict()
    .refine((a) => [a.by, a.times, a.to].filter((v) => v !== undefined).length === 1, { message: 'grow takes one of "by" (an amount), "times" (a factor) or "to" (where it ends)' }),
  /** An app figure (figure {example: true} or {scene: ...}): scene timeline actions on its part names. */
  z.object({ do: z.literal("scene"), actions: z.array(filmSceneActionSchema).min(1), ...timing }).strict(),
  // ---- the work column
  /** The problem as the learner sees it, with its answer choices if it has them. */
  z.object({ do: z.literal("problem"), text: z.string().min(1), choices: z.array(z.string().min(1)).optional(), ...lineId, ...timing }).strict(),
  /** A line of working in TeX. Parts shared with the line above travel down to their new place. */
  z.object({ do: z.literal("write"), tex: z.string().min(1), note: z.string().optional(), /** A new statement, not derived from the line above: nothing travels. */ fresh: z.boolean().optional(), ...lineId, ...timing }).strict(),
  /** A line of words; math in $...$. */
  z.object({ do: z.literal("text"), text: z.string().min(1), tone: z.enum(["ink", "muted"]).optional(), ...lineId, ...timing }).strict(),
  /** A new word and what it means. */
  z.object({ do: z.literal("term"), word: z.string().min(1), meaning: z.string().min(1), ...lineId, ...timing }).strict(),
  /** The most common mistake, said as what to do instead. */
  z.object({ do: z.literal("watch"), text: z.string().min(1), ...lineId, ...timing }).strict(),
  /** Column arithmetic: the numbers stacked on their place values (decimal points lined up), the answer row empty. Needs an id. Work it with one "column" beat per column, right to left. The kit computes every digit, carry and borrow. */
  z.object({
    do: z.literal("stack"), rows: z.array(z.string().min(1)).min(2).max(4), op: z.enum(["+", "-"]),
    /** Each column's place named above it (tens, ones, tenths, hundredths) and the point line drawn through every row: the stack reads as the place-value chart. */
    headers: z.boolean().optional(),
    ...lineId, ...timing,
  }).strict(),
  /** The next column of a stack, right to left: its answer digit, with the carry or borrow it needs. */
  z.object({
    do: z.literal("column"), of: name,
    /** A later word of this beat: the borrow (digits struck and rewritten) is written as it is spoken. Default: as the column starts. */
    trade: z.string().optional(),
    /** A later word of this beat: the answer digit (and any carry) is written as it is spoken. Default: just after the column starts. */
    write: z.string().optional(),
    ...timing,
  }).strict(),
  /** A stack's placeholder zeros ("0.8" written as "0.80"). Without this action they show with the stack. */
  z.object({ do: z.literal("zeros"), of: name, ...timing }).strict(),
  /** A stack's place names (a stack with "headers") come in with the first "places"; without one, with the stack. A named place ("tenths", or ["ones", "tenths"]) also lights its column, from this word to the next "places" or the end of the beat. */
  z.object({ do: z.literal("places"), of: name, place: z.union([z.string(), z.array(z.string()).min(1)]).optional(), ...timing }).strict(),
  /** The final answer, boxed. */
  z.object({ do: z.literal("answer"), tex: z.string().min(1), ...lineId, ...timing }).strict(),
  /** Strike out a line already on the board (a "write", "text" or "answer", by its id): an X over it, and its text dims. The line stays where it is, struck. A card (`p.a`) is struck the same way, and stays struck wherever it goes. */
  z.object({ do: z.literal("strike"), target: dotted, ...timing }).strict(),
  /**
   * A header: one formula (`tex`) or short line of words (`text`), under an
   * optional fine-print name (`label`), pinned at the top of the board. It stays
   * through every "clear" until another header replaces it, `"off": true`
   * removes it, or a later shot starts (`"keep": true` carries it into the next
   * shots). It may arrive, change or leave only while the column being written
   * is empty: at the start, or after a "clear" before the column's first line.
   */
  z.object({
    do: z.literal("header"),
    tex: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
    label: z.string().min(1).optional(),
    off: z.literal(true).optional(),
    keep: z.boolean().optional(),
    ...timing,
  }).strict().refine((a) => (a.off ? a.tex === undefined && a.text === undefined && a.label === undefined && a.keep === undefined : (a.tex === undefined) !== (a.text === undefined)), {
    message: 'A header is a "tex" or a "text" (with an optional "label" and "keep"), or "off": true alone',
  }),
  /** Start a new column on the whiteboard, to the right. The old column stays on the board for the overview. */
  z.object({ do: z.literal("clear"), ...timing }).strict(),
  /** Pull back to show the whole whiteboard: every example from problem to answer. */
  z.object({
    do: z.literal("overview"),
    /** "all" shows every column; the default is the column being written. */
    columns: z.enum(["current", "all"]).optional(),
    /** A board line's id: show the column that holds it, e.g. the first full example. */
    of: name.optional(),
    ...timing,
  }).strict(),
  /** One numbered step in the recap card beside the overview. */
  z.object({ do: z.literal("recap"), text: z.string().min(1), /** Board lines (by id) this step is about: they stay bright, the rest dims. */ marks: z.array(name).optional(), ...timing }).strict(),
]);
export type Action = z.infer<typeof actionSchema>;

export const beatSchema = z
  .object({
    /** Exactly what the voice says. Spell out math: "x plus six", "A B". */
    say: z.string().min(1),
    /** Extra silence after this beat, in seconds. */
    pause: num.min(0).max(3).optional(),
    /** Who says it: a speaker key of the lesson's `cast`. Default: the first speaker. */
    speaker: z.string().regex(/^[a-z][a-z0-9-]{0,40}$/).optional(),
    do: z.array(actionSchema).optional(),
  })
  .strict();
export type Beat = z.infer<typeof beatSchema>;

/** Screenplays declare speakers. Voice selection belongs to the production binding. */
export const castEntrySchema = z.object({
  /** Role kind. Omitted when the speaker key is itself a kind (`teacher`, `learner`, `narrator`). */
  kind: z.enum(ROLE_KINDS).optional(),
}).strict();
export const speakerRoles = ROLE_KINDS;
export type SpeakerRole = RoleKind;
const speakerKey = z.string().regex(/^[a-z][a-z0-9-]{0,40}$/);

/**
 * Any app figure with the author's own data: the scene spec the app draws
 * (src/math/scene, docs/figures.md). The film's `scene` actions drive it, so
 * the spec carries no steps of its own.
 */
export const sceneFigureSchema = z
  .object({ scene: sceneSchema })
  .strict()
  .refine((f) => !f.scene.steps, { message: "A film drives its scene with scene actions; leave out steps", path: ["scene", "steps"] });

export const shotSchema = z
  .object({
    /** A built figure, the lesson's real figure, any app figure, or none (the work fills the frame). */
    figure: z.union([geoSchema, z.object({ example: z.literal(true) }).strict(), sceneFigureSchema]).optional(),
    beats: z.array(beatSchema).min(1),
  })
  .strict();
export type Shot = z.infer<typeof shotSchema>;

export const scriptSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    /**
     * Problem types this film also teaches, beside its own (the ID before
     * `--`). Publishing links the film from each one that has no film of its own.
     */
    teaches: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).optional(),
    /** Routing only: this film is the lesson film for its own problem type's skill. */
    skill: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    /** Seed of the worked example shown by figure {example: true}. */
    seed: z.string().optional(),
    /**
     * Speakers, in order: speaker key → { kind }. The first speaker says every
     * beat with no `speaker`. A key that is itself a role kind may omit `kind`.
     * A lesson without a cast is read by the narrator. Names are not drawn.
     */
    cast: z.record(speakerKey, castEntrySchema).optional(),
    shots: z.array(shotSchema).min(1),
  })
  .strict()
  .superRefine((script, ctx) => {
    const cast = script.cast ?? {};
    const keys = Object.keys(cast);
    for (const key of keys) {
      const entry = cast[key]!;
      if (!entry.kind && !isRoleKind(key))
        ctx.addIssue({ code: "custom", message: `cast.${key} needs a role kind`, path: ["cast", key] });
    }
    script.shots.forEach((shot, si) => shot.beats.forEach((beat, bi) => {
      if (!beat.speaker) return;
      const known = keys.length ? Object.hasOwn(cast, beat.speaker) : isRoleKind(beat.speaker);
      if (!known)
        ctx.addIssue({
          code: "custom",
          message: `speaker "${beat.speaker}" is not in the cast`,
          path: ["shots", si, "beats", bi, "speaker"],
        });
    }));
  });
export type Script = z.infer<typeof scriptSchema>;

export type WordTime = { text: string; start: number; end: number };
export type BeatTime = { start: number; end: number; words: WordTime[] };
/** Exact voice IDs used for this production; absent on legacy solo films. */
export type Timing = { duration: number; shots: BeatTime[][]; voices?: Record<string, string> };
