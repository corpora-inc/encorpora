import type { TemplateMetadata } from "./contracts";
import {
  chainFamily,
  choiceSurface,
  dispatch,
  pick,
  type ChoiceOption,
} from "./chain-kit";
import { picture } from "./clause-kit";
import { f } from "./scene/author";
import type { Fn } from "./scene/spec";
import { defineAxis, wordingSince } from "./variation/axes";
import {
  modelCurve,
  article,
  modelFigures as figures,
  modelMath as tex,
  modelNumber as n,
  modelTable,
  type ModelPlot,
} from "./model-features-kit";

export const polynomialModelTemplate: TemplateMetadata = {
  id: "polynomial-model-features",
  version: 2,
  reprintsFrom: 1,
  title: "Features of a polynomial model in context",
  skillId: "polynomial-behavior",
  gradeBand: "9–12",
  difficultyOffset: 0.3,
  requiredResponseCapabilities: ["single-choice-v1", "figure-choice-v1"],
  requiredFigureCapability: "scenes-v1",
  description:
    "Interpret a box's volume or a track's height from a graph or table, or choose the graph matching its description.",
};

type BoxFeature = "maximum" | "increasing" | "zero";
type TrackFeature = "above" | "ground";
export type PolynomialModel =
  | { context: "box"; s: number; feature: BoxFeature }
  | {
      context: "track";
      p: number;
      q: number;
      m: number;
      feature: TrackFeature;
    };
export const polynomialModelAxes = {
  context: defineAxis("context", ["box", "track"] as const),
  task: defineAxis("task", ["graph", "table", "sketch"] as const, {
    weights: [2, 1, 1],
  }),
};

export function polynomialModelValue(
  model: PolynomialModel,
  x: number,
): number {
  return model.context === "box"
    ? x * (model.s - 2 * x) ** 2
    : (x * (x - model.p) * (x - model.q)) / model.m + 0;
}

export function polynomialModelRows(
  model: PolynomialModel,
): [number, number][] {
  const xs =
    model.context === "box"
      ? Array.from({ length: 7 }, (_, i) => (i * model.s) / 12)
      : [
          ...Array.from({ length: model.q / 2 + 1 }, (_, i) => 2 * i),
          model.q + 1,
        ];
  return xs.map((x) => [x, polynomialModelValue(model, x)]);
}

function modelFunction(model: PolynomialModel): Fn {
  return model.context === "box"
    ? f.poly(4, -4 * model.s, model.s ** 2, 0)
    : f.poly(
        1 / model.m,
        -(model.p + model.q) / model.m,
        (model.p * model.q) / model.m,
        0,
      );
}

function trackTurns(p: number, q: number): [number, number] {
  const d = Math.sqrt(p * p - p * q + q * q);
  return [(p + q - d) / 3, (p + q + d) / 3];
}

function plotFor(model: PolynomialModel, sketch: boolean): ModelPlot {
  if (model.context === "box") {
    const peak = (2 * model.s ** 3) / 27;
    return {
      x: [0, (model.s / 2) * 1.08],
      y: [sketch ? -1.15 * peak : -0.1 * peak, 1.15 * peak],
      tick: [model.s / 6, peak / 2],
      names: ["Cut (in)", "Volume (in³)"],
      domain: [0, model.s / 2],
    };
  }
  const turns = trackTurns(model.p, model.q);
  const height = Math.max(
    ...[...turns, model.q + 1].map((x) =>
      Math.abs(polynomialModelValue(model, x)),
    ),
  );
  const bound = Math.ceil(height * 1.2);
  return {
    x: [0, model.q + 1.5],
    y: [-bound, bound],
    tick: [2, Math.max(1, Math.ceil(bound / 4))],
    names: ["Distance (m)", "Height (m)"],
    domain: [0, model.q + 1],
  };
}

const yes = (label: string): ChoiceOption => ({ label, correct: true });
const no = (label: string, feedback: string): ChoiceOption => ({
  label,
  feedback,
});

function boxStatements(model: Extract<PolynomialModel, { context: "box" }>) {
  const { s, feature } = model,
    cut = s / 6,
    end = s / 2,
    peak = (2 * s ** 3) / 27;
  const explanation = [
    `$x$ is the cut size in inches; $V(x)$ is the volume in cubic inches. The highest point is $(${tex(cut)}, ${tex(peak)})$.`,
    `A cut of ${cut} inches gives the greatest volume, ${n(peak)} cubic inches. Volume rises for $0 < x < ${cut}$, then falls for $${cut} < x < ${end}$.`,
    `At $x = ${end}$, the base width is $${s} - 2(${end}) = 0$. This boundary case has zero volume and cannot make ${wordingSince(2) ? "a box" : "a usable box"}.`,
  ];
  if (feature === "maximum")
    return {
      question: "What does the highest point mean for the box?",
      options: [
        yes(
          `A cut of ${cut} inches gives the greatest volume, ${n(peak)} cubic inches.`,
        ),
        no(
          `A cut of ${n(peak)} inches gives a volume of ${cut} cubic inches.`,
          "Read cut size first and volume second; the coordinates have been reversed.",
        ),
        no(
          `The volume stays at ${n(peak)} cubic inches for every cut of ${cut} inches or more.`,
          "The graph falls after the peak; it does not stay level.",
        ),
        no(
          `${cut} inches is the largest cut that ${wordingSince(2) ? "still makes a box" : "makes a usable box"}.`,
          `Larger cuts below ${end} inches still leave a base; the peak is not the end of the domain.`,
        ),
      ],
      hint: `The sheet is ${s} inches wide. Read the cut size and volume at the highest point in the graph or table.`,
      explanation,
    };
  if (feature === "increasing")
    return {
      question:
        "Which interval describes all cut sizes for which volume increases as the cut grows?",
      options: [
        yes(`$0 < x < ${cut}$ inches`),
        no(
          `$${cut} < x < ${end}$ inches`,
          "Volume decreases to the right of the peak.",
        ),
        no(
          `$0 < x < ${end}$ inches`,
          "Positive volume is not the same as increasing volume.",
        ),
        no(
          `$0 < V < ${tex(peak)}$ cubic inches`,
          "This interval describes output volumes, not input cut sizes.",
        ),
      ],
      hint: `For the ${s}-inch sheet, follow increasing cut sizes from left to right. Where does the volume rise?`,
      explanation,
    };
  return {
    question: `What does $V(${end}) = 0$ mean for the box?`,
    options: [
      yes(
        `${article(end) === "an" ? "An" : "A"} ${end}-inch cut leaves no base width, so the volume is 0 cubic inches.`,
      ),
      no(
        `A base ${end} inches wide gives a volume of 0 cubic inches.`,
        `The input is the cut size, not the base width. A base ${end} inches wide comes from a cut of ${s / 4} inches, which gives a volume of ${n((s / 4) * end ** 2)} cubic inches.`,
      ),
      no(
        `With no cut, the volume is ${end} cubic inches.`,
        `Read the input first and the output second: $V(${end}) = 0$ means a cut of ${end} inches gives a volume of 0.`,
      ),
      no(
        `The box is ${end} inches tall at its greatest volume.`,
        "A zero volume is not a greatest volume.",
      ),
    ],
    hint: `The original sheet is ${s} inches wide. Subtract the cuts on both sides to find the remaining base width.`,
    explanation,
  };
}

function trackStatements(
  model: Extract<PolynomialModel, { context: "track" }>,
) {
  const { p, q, feature } = model;
  const [top, low] = trackTurns(p, q);
  const explanation = [
    `$x$ measures distance from the start in meters; $h(x)$ measures height above ground in meters. Height 0 means ground level.`,
    `The zeros are $x = 0$, $x = ${p}$ and $x = ${q}$. So the track meets the ground ${p} and ${q} meters from the start.`,
    `The height is positive for $0 < x < ${p}$ and $${q} < x \\le ${q + 1}$. Between ${p} and ${q} meters, the height is negative and the track is in a tunnel.`,
  ];
  if (feature === "above")
    return {
      question:
        "Which option gives all distances where the track is above ground?",
      options: [
        yes(`$0 < x < ${p}$ or $${q} < x \\le ${q + 1}$ meters from the start`),
        no(
          `$${p} < x < ${q}$ meters from the start`,
          "Negative height means below ground.",
        ),
        no(
          `$0 < x < ${q}$ meters from the start`,
          "The track is below ground between its two later zeros.",
        ),
        // Compound like the answer, so the answer is not the only "or".
        no(
          `$0 < x < ${n(top)}$ or $${n(low)} < x \\le ${q + 1}$ meters from the start`,
          `The track rises on these distances. Rising is not the same as above ground: the track falls before it reaches the ground at ${p} meters, and it starts to rise while still in the tunnel.`,
        ),
      ],
      hint: `Ground level means height 0. Between the start and ${q + 1} meters, look for heights greater than 0.`,
      explanation,
    };
  return {
    question: `What do the zeros at $x = ${p}$ and $x = ${q}$ mean for the track?`,
    options: [
      yes(
        `The track is at ground level ${p} meters and ${q} meters from the start.`,
      ),
      no(
        `The highest and lowest points are ${p} meters and ${q} meters from the start.`,
        "Zeros name ground crossings, not turning points.",
      ),
      no(
        `The track is ${p} meters and ${q} meters above ground level there.`,
        "Those numbers measure distance from the start; the height at each zero is 0.",
      ),
      no(
        `The tunnel is ${p} meters deep at its lowest point.`,
        "A zero gives a distance where height is 0, not a tunnel depth.",
      ),
    ],
    hint: `At a zero, the output height is 0. Here $x = ${p}$ measures distance from the start; what does height 0 mean?`,
    explanation,
  };
}

function sketch(model: PolynomialModel, r: Parameters<typeof figures>[0]) {
  const plot = plotFor(model, true),
    fn = modelFunction(model);
  if (model.context === "box") {
    const { s } = model,
      end = s / 2,
      cut = s / 6,
      peak = (2 * s ** 3) / 27;
    const k = (4 * peak) / end ** 2;
    return figures(
      r,
      `A box is made by cutting equal squares from ${article(s)} ${s}-inch square sheet and folding up the sides. Volume is 0 with no cut. It rises to ${n(peak)} cubic inches at a cut of ${cut} inches, then falls and levels out at volume 0 at a cut of ${end} inches. The endpoints are zero-volume boundary cases. Choose the graph.`,
      [
        {
          label: `Volume rises to $(${cut}, ${tex(peak)})$, then falls to 0 at ${end}.`,
          scene: modelCurve(fn, plot),
        },
        {
          label: `Volume rises to $(${tex(s / 4)}, ${tex(peak)})$, then falls to 0 at ${end}.`,
          scene: modelCurve(f.poly(-k, k * end, 0), plot),
        },
        {
          label: `Volume rises to $(${tex(s / 3)}, ${tex(peak)})$, then falls to 0 at ${end}.`,
          scene: modelCurve(f.poly(-4, 4 * end, 0, 0), plot),
        },
        {
          label: `Volume falls to $(${cut}, −${tex(peak)})$, then rises to 0 at ${end}.`,
          scene: modelCurve(f.poly(-4, 4 * s, -(s ** 2), 0), plot),
        },
      ],
      [
        `The horizontal axis is cut size; the vertical axis is volume. The graph must start and end at volume 0.`,
        `Its greatest volume must be ${n(peak)} cubic inches at a cut of ${cut} inches. It levels out as it reaches the boundary cut of ${end} inches.`,
        `The other curves peak at cuts of ${n(s / 4)} or ${n(s / 3)} inches, or show negative volume.`,
      ],
      `For the ${s}-inch sheet, compare each graph's starting point, peak location and return to volume 0.`,
    );
  }
  const { p, q, m } = model;
  const peakX = trackTurns(p, q)[0];
  const height = Math.max(
    polynomialModelValue(model, peakX),
    polynomialModelValue(model, q + 1),
  );
  const base = (x: number) => x * (x - p) ** 2;
  // The touching curve's hill (at p/3) matches the model's hill, so its
  // first hill is visible; it then climbs out of the window instead of
  // entering a tunnel. Scaled to its end, its hill was a flat line.
  const touchK = polynomialModelValue(model, peakX) / base(p / 3);
  const parabolaK = (4 * height) / q ** 2;
  return figures(
    r,
    `A ride's track starts at ground level, rises over a hill, returns to ground level ${p} meters from the start, runs in a tunnel until ${q} meters, then climbs. The track ends ${q + 1} meters from the start. Choose the graph of height above ground against distance from the start.`,
    [
      {
        label: `Height is positive between 0 and ${p}, negative between ${p} and ${q}, then positive.`,
        scene: modelCurve(fn, plot),
      },
      {
        label: `Height is negative between 0 and ${p}, positive between ${p} and ${q}, then negative.`,
        scene: modelCurve(f.poly(-1 / m, (p + q) / m, (-p * q) / m, 0), plot),
      },
      {
        label: `Height is positive except at 0 and ${p}, where the curve meets ground level.`,
        scene: modelCurve(
          f.poly(touchK, -2 * p * touchK, p * p * touchK, 0),
          plot,
        ),
      },
      {
        label: `Height is positive between 0 and ${q}, then negative.`,
        scene: modelCurve(f.poly(-parabolaK, q * parabolaK, 0), plot),
      },
    ],
    [
      `The height must be positive on the first hill, 0 at ${p} meters, negative in the tunnel, and 0 again at ${q} meters.`,
      `After ${q} meters it must become positive. Only one curve has all these features.`,
      `The other curves put the tunnel first, touch ground without entering a tunnel, or miss the ground crossing at ${p} meters.`,
    ],
    `Track the sign of the height on both sides of ${p} meters. Above ground is positive; a tunnel has negative height.`,
  );
}

export const polynomialModelFeatures = chainFamily({
  template: polynomialModelTemplate,
  axes: polynomialModelAxes,
  model: (r, axes): PolynomialModel =>
    axes.context === "box"
      ? {
          context: "box",
          s: pick(r, [12, 18, 24, 30, 36]),
          feature: pick(r, ["maximum", "increasing", "zero"] as const),
        }
      : {
          context: "track",
          ...pick(r, [
            { p: 4, q: 8, m: 5 },
            { p: 6, q: 10, m: 20 },
            { p: 6, q: 12, m: 20 },
            { p: 8, q: 14, m: 40 },
          ]),
          feature: pick(r, ["above", "ground"] as const),
        },
  render: (model, axes, r) => {
    if (axes.task === "sketch") return sketch(model, r);
    const spec =
      model.context === "box" ? boxStatements(model) : trackStatements(model);
    const given =
      model.context === "box"
        ? `Squares of side $x$ inches are cut from the corners of ${article(model.s)} ${model.s}-inch square sheet, and the sides are folded up. The volume is $V(x) = x(${model.s} - 2x)^2$ cubic inches. Usable boxes require $0 < x < ${model.s / 2}$; the endpoints shown have zero volume.`
        : `A ride's track has height $h(x) = \\frac{x(x - ${model.p})(x - ${model.q})}{${model.m}}$ meters above ground, $x$ meters from the start, for $0 \\le x \\le ${model.q + 1}$. Below ground, the track runs in a tunnel.`;
    const surface = choiceSurface(r, {
      ...spec,
      prompt: `${given} ${axes.task === "table" ? "Table values are rounded to the nearest hundredth. " : ""}${spec.question}`,
    });
    if (!surface) return null;
    return {
      ...surface,
      figure: picture(
        axes.task === "table"
          ? modelTable(
              polynomialModelRows(model),
              model.context === "box"
                ? ["Cut (in)", "Volume (in³)"]
                : ["Distance (m)", "Height (m)"],
            )
          : modelCurve(modelFunction(model), plotFor(model, false)),
      ),
    };
  },
  variant: (model) => `${model.context}-${model.feature}`,
});

export const polynomialModelTemplates = [polynomialModelTemplate];
export const polynomialModelGenerate = dispatch(polynomialModelTemplates, {
  "polynomial-model-features": (seed) =>
    polynomialModelFeatures.generate(seed).problem,
});
