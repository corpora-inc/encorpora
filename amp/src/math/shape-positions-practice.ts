import type { TemplateMetadata } from "./contracts";
import { chainFamily, choiceSurface, dispatch, pick } from "./chain-kit";
import { shuffle } from "./distribution-practice";
import { defineAxis, wordingSince, type Random } from "./variation/axes";
import { scene } from "./scene/author";
import type { Element, Point } from "./scene/spec";
import {
  boundsOf,
  drawShape,
  LOOKALIKES,
  rowScene,
  SEEN,
  shift,
  sizes,
  type Drawn,
} from "./flat-solid-compose-practice";

export const shapePositionsTemplate: TemplateMetadata = {
  id: "shape-positions",
  version: 2,
  reprintsFrom: 1,
  title: "Where is the shape?",
  skillId: "name-shapes",
  gradeBand: "K–2",
  difficultyOffset: -0.5,
  requiredResponseCapability: "single-choice-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "Name solid shapes by their positions, or match an everyday object to its solid shape.",
};
const solids = ["cube", "cone", "cylinder", "sphere"] as const;
type Solid = (typeof solids)[number];
type Task = "where-is" | "which-is" | "object-shape";
type Position =
  "above" | "below" | "beside" | "next to" | "in front of" | "behind";
export interface PositionModel {
  task: Task;
  layout: "stack" | "side" | "depth" | "objects";
  shapes: Drawn[];
  asked: number;
  reference: number;
  position: Position;
  gap: number;
  object?: string;
}
const objects: Record<Solid, string[]> = {
  sphere: ["a ball", "an orange", "a globe"],
  cube: ["a number cube", "an ice cube", "a toy block with square faces"],
  cylinder: ["a soup can", "a drum", "a candle"],
  cone: ["a party hat", "a traffic cone", "an ice cream cone"],
};
const features: Record<Solid, string> = {
  cube: "six flat square faces, all the same size",
  cone: "a round flat bottom and a curved side rising to a point",
  cylinder: "two flat circles and a curved side",
  sphere: "a round surface with no flat faces",
};
const flatOf = (s: Solid) => LOOKALIKES.find(([, solid]) => solid === s)![0];
function drawn(r: Random, kinds: Drawn["kind"][]): Drawn[] {
  const scales = sizes(r, kinds);
  return kinds.map((kind, i) => ({
    kind,
    size: scales[i]!,
    pose: { turn: kind === "cube" ? 25 : 0 },
    filled: true,
  }));
}
export function positionModel(r: Random, task: Task): PositionModel {
  if (task === "object-shape") {
    const kind = pick(r, solids);
    const other =
      kind === "cylinder" ? "cone" : kind === "cone" ? "cylinder" : "cylinder";
    const last = pick(
      r,
      solids.filter((s) => s !== kind && s !== other),
    );
    const kinds = shuffle<Drawn["kind"]>(r, [kind, flatOf(kind), other, last]);
    return {
      task,
      layout: "objects",
      shapes: drawn(r, kinds),
      asked: kinds.indexOf(kind),
      reference: 0,
      position: "beside",
      gap: 0,
      object: pick(r, objects[kind]),
    };
  }
  const layout = pick(
    r,
    task === "which-is"
      ? (["stack", "depth"] as const)
      : (["stack", "side", "depth"] as const),
  );
  const first =
    layout === "stack"
      ? pick(r, ["cube", "cylinder"] as const)
      : pick(r, solids);
  const second = pick(
    r,
    solids.filter((s) => s !== first),
  );
  const kinds = [first, second];
  if (task === "which-is")
    kinds.push(
      pick(
        r,
        solids.filter((s) => !kinds.includes(s)),
      ),
    );
  const asked = r(0, 1);
  const position =
    layout === "stack"
      ? asked === 0
        ? "below"
        : "above"
      : layout === "depth"
        ? asked === 0
          ? "in front of"
          : "behind"
        : pick(r, ["beside", "next to"] as const);
  return {
    task,
    layout,
    shapes: drawn(r, kinds),
    asked,
    reference: 1 - asked,
    position,
    gap: r(4, 8) / 10,
  };
}

/** Opaque silhouette under a solid prevents a rear solid's edges showing through. */
function silhouette(elements: Element[]): Point[] {
  const points: Point[] = elements
    .flatMap((e): Point[] => {
      if (e.type === "polygon" || e.type === "polyline") return e.points;
      if (e.type === "segment") return [e.from, e.to];
      if (e.type === "circle")
        return Array.from(
          { length: 96 },
          (_, i) =>
            [
              e.center[0] + e.r * Math.cos((i * Math.PI) / 48),
              e.center[1] + e.r * Math.sin((i * Math.PI) / 48),
            ] as Point,
        );
      return [];
    })
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (a: Point, b: Point, c: Point) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = (pts: Point[]) => {
    const out: Point[] = [];
    for (const p of pts) {
      while (out.length >= 2 && cross(out.at(-2)!, out.at(-1)!, p) <= 0)
        out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(points), ...half([...points].reverse())];
}
export function positionScene(m: PositionModel) {
  if (m.layout === "objects") return rowScene(m.shapes, true);
  const local = m.shapes.map((s, i) => drawShape(`s${i}-`, s));
  const atFloor = (els: Element[]) => {
    const b = boundsOf(els);
    return shift(els, -b.x0, -b.y0);
  };
  const placed = local.map(atFloor);
  const base = boundsOf(placed[0]!);
  const other = boundsOf(placed[1]!);
  let note: string;
  if (m.layout === "stack") {
    const support = m.shapes[0]!;
    const supportHeight = (support.kind === "cube" ? 1.3 : 1.5) * support.size;
    const supportOrigin = -boundsOf(local[0]!).y0;
    // Use the physical top face, not a bounding box enlarged by perspective
    // depth or a sphere's floor shadow. The upper solid has no floor shadow.
    placed[1] = shift(
      local[1]!.filter((e) => e.id !== "s1-g"),
      base.x1 / 2,
      supportOrigin + supportHeight * Math.cos((25 * Math.PI) / 180),
    );
    note = `On the floor is ${SEEN[m.shapes[0]!.kind]}. On top of it is ${SEEN[m.shapes[1]!.kind]}.`;
  } else if (m.layout === "depth") {
    // A fixed 0.45-width offset can hide more than 45% of the rear object.
    // Increase it only as needed to leave at least 55% of that object's width.
    const dx = Math.max(0.45 * base.x1, base.x1 - 0.45 * other.x1);
    placed[1] = shift(placed[1]!, dx, 0.35 * base.y1);
    note = `Nearest you is ${SEEN[m.shapes[0]!.kind]}. Partly hidden by it is ${SEEN[m.shapes[1]!.kind]}.`;
  } else {
    placed[1] = shift(
      placed[1]!,
      base.x1 + m.gap * Math.min(base.x1, other.x1),
      0,
    );
    note = `On the floor, side by side, are ${SEEN[m.shapes[0]!.kind]} and ${SEEN[m.shapes[1]!.kind]}.`;
  }
  if (placed[2]) {
    const edge = Math.max(...placed.slice(0, 2).map((es) => boundsOf(es).x1));
    // The third solid stands beside the reference solid, in its row. On the
    // front row beside a rear reference it would also be nearer than that
    // reference, a second answer to "in front of".
    const rear = m.layout === "depth" && m.reference === 1;
    placed[2] = shift(
      placed[2],
      edge + 0.65,
      rear ? boundsOf(placed[1]!).y0 : 0,
    );
    note += rear
      ? ` Farther back, beside the partly hidden one, is ${SEEN[m.shapes[2]!.kind]}.`
      : ` At the side, on the floor, is ${SEEN[m.shapes[2]!.kind]}.`;
  }
  const b = boundsOf(placed.flat());
  // Each solid is opaque: a paper silhouette under it hides what is behind.
  const masked = (i: number, id = `mask-${i}`): Element[] => [
    {
      type: "polygon",
      id,
      points: silhouette(placed[i]!),
      fill: "paper",
      stroke: "paper",
      width: 0.5,
    },
    ...placed[i]!,
  ];
  const ordered =
    m.layout === "depth"
      ? [...masked(1), ...masked(0, "front-mask")]
      : [...masked(0), ...masked(1)];
  if (placed[2]) ordered.push(...masked(2));
  // The floor is a surface, not a line: a solid set farther back stands on
  // it higher on the page, so it reads as behind rather than floating above.
  const back =
    m.layout === "depth" ? boundsOf(placed[1]!).y0 + 0.45 : 0.55;
  const x0 = b.x0 - 0.25,
    x1 = b.x1 + 0.25;
  return scene(
    {
      type: "polygon",
      id: "floor",
      points: [
        [x0, -0.08],
        [x1, -0.08],
        [x1, back],
        [x0, back],
      ],
      fill: "gold-fill",
      stroke: "grid",
      width: 1,
    },
    ...ordered,
  ).build({ title: "Shapes together", note, width: 300, maxHeight: 300 });
}
export function positionSurface(m: PositionModel, r: Random) {
  const asked = m.shapes[m.asked]!.kind as Solid;
  const ref = m.shapes[m.reference]!.kind;
  let prompt: string, hint: string, explanation: string[];
  let options: Parameters<typeof choiceSurface>[1]["options"];
  if (m.task === "object-shape") {
    const object = m.object!;
    prompt = `${object[0]!.toUpperCase()}${object.slice(1)} is shaped like which shape? Choose its letter.`;
    options = m.shapes.map((s, i) => ({
      label: wordingSince(2) ? `$${"ABCD"[i]!}$` : "ABCD"[i]!,
      ...(i === m.asked
        ? { correct: true as const }
        : {
            feedback:
              s.kind === flatOf(asked)
                ? "This is a flat outline. The object is solid, with space inside its shape."
                : `Compare its surfaces with ${object}. The matching solid has ${features[asked]}.`,
          }),
    }));
    hint = `Picture ${object}. Look for its flat surfaces, curved surfaces and any point. Then compare the four pictures.`;
    explanation = [
      `${object[0]!.toUpperCase()}${object.slice(1)} has ${features[asked]}. That is a ${asked}.`,
      `Picture ${"ABCD"[m.asked]} shows the ${asked}. A ${flatOf(asked)} is flat; this object is solid.`,
    ];
  } else {
    prompt =
      m.task === "where-is"
        ? `Where is the ${asked}?`
        : `Which shape is ${m.position} the ${ref}?`;
    hint = `Find the ${ref} first. ${m.task === "where-is" ? `Now look at the ${asked}. ` : ""}Look for what sits on top, underneath, at the side, or partly hidden.`;
    explanation =
      m.layout === "stack"
        ? [
            `The ${m.shapes[1]!.kind} sits on top of the ${m.shapes[0]!.kind}, so it is above it.`,
            `Turned around, the ${m.shapes[0]!.kind} is below the ${m.shapes[1]!.kind}.`,
          ]
        : m.layout === "depth"
          ? [
              `The ${m.shapes[1]!.kind} is partly hidden by the ${m.shapes[0]!.kind}.`,
              `The ${m.shapes[0]!.kind} is in front, and the ${m.shapes[1]!.kind} is behind it.`,
            ]
          : [
              `The two solids sit side by side. The ${asked} is ${m.position} the ${ref}.`,
              '"Beside" and "next to" both mean at the side.',
            ];
    if (m.task === "which-is")
      options = [
        { label: asked, correct: true },
        {
          label: m.shapes[2]!.kind,
          feedback:
            "This solid is at the side. Follow the direction named in the question.",
        },
        {
          label: ref,
          feedback:
            "This is the shape to start from. The question asks for the other shape in that direction.",
        },
        {
          label: flatOf(asked),
          feedback:
            "That name is a flat shape. Name the whole solid, not its outline or one face.",
        },
      ];
    else {
      const reverse = {
        above: "below",
        below: "above",
        behind: "in front of",
        "in front of": "behind",
        beside: "above",
        "next to": "below",
      }[m.position];
      const wrong =
        m.layout === "stack"
          ? [reverse, "beside", "behind"]
          : m.layout === "depth"
            ? [reverse, "above", "next to"]
            : ["above", "below", "behind"];
      options = [
        { label: `${m.position} the ${ref}`, correct: true },
        ...wrong.map((p, i) => ({
          label: `${p} the ${ref}`,
          feedback:
            m.layout !== "side" && i === 0
              ? "This reverses the two shapes. Start with the shape the question asks about."
              : m.layout === "depth" && p === "above"
                ? "Higher on the page can mean farther back. Look for which solid hides part of the other."
                : "Check the direction: up and down, side by side, or one partly hiding the other.",
        })),
      ];
    }
  }
  const s = choiceSurface(r, { prompt, options, hint, explanation });
  return (
    s && {
      ...(m.task === "object-shape" ? inLetterOrder(s) : s),
      figure: { kind: "scene" as const, scene: positionScene(m) },
    }
  );
}
/** Letter choices follow the lettered pictures: A, B, C, D. The pictures are
 * already shuffled, so a shuffled list would only show "A. D". */
type ChoiceSurface = NonNullable<ReturnType<typeof choiceSurface>>;
function inLetterOrder(s: ChoiceSurface): ChoiceSurface {
  if (s.response.kind !== "choice") return s;
  const sorted = [...s.response.options].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
  const ids = new Map(sorted.map((o, i) => [o.id, `option-${"abcd"[i]}`]));
  return {
    ...s,
    response: {
      ...s.response,
      options: sorted.map((o) => ({ ...o, id: ids.get(o.id)! })),
    },
    answer: ids.get(s.answer as string)!,
    choiceFeedback: Object.fromEntries(
      Object.entries(s.choiceFeedback ?? {}).map(([id, f]) => [
        ids.get(id)!,
        f,
      ]),
    ),
  };
}
export const shapePositions = chainFamily({
  template: shapePositionsTemplate,
  axes: {
    task: defineAxis("task", ["where-is", "which-is", "object-shape"], {
      weights: [2, 2, 1],
      legacy: "where-is",
    }),
  },
  model: (r, a) => positionModel(r, a.task),
  render: (m, _a, r) => positionSurface(m, r),
  variant: (m) => `${m.task}-${m.layout}`,
});
export const shapePositionsTemplates = [shapePositionsTemplate];
export const generateShapePositions = dispatch(shapePositionsTemplates, {
  "shape-positions": (seed) => shapePositions.generate(seed).problem,
});
