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
import { defineAxis } from "./variation/axes";
import {
  modelCurve,
  modelFigures as figures,
  modelNumber as n,
  modelTable,
  type ModelPlot,
} from "./model-features-kit";

export const rationalModelTemplate: TemplateMetadata = {
  id: "rational-model-features",
  version: 1,
  title: "Features of a rational model in context",
  skillId: "rational-function-behavior",
  gradeBand: "9–12",
  difficultyOffset: 0.3,
  requiredResponseCapabilities: ["single-choice-v1", "figure-choice-v1"],
  requiredFigureCapability: "scenes-v1",
  description:
    "Interpret average cost or medicine concentration from a graph or table, or choose the graph matching its description.",
};

export type RationalModel =
  | {
      context: "average-cost";
      fixed: number;
      cost: number;
      guests: number;
      feature: "point" | "long-run";
    }
  | {
      context: "dose";
      b: number;
      peak: number;
      feature: "maximum" | "increasing" | "long-run";
    };
export const rationalModelAxes = {
  context: defineAxis("context", ["average-cost", "dose"] as const),
  task: defineAxis("task", ["graph", "table", "sketch"] as const, {
    weights: [2, 1, 1],
  }),
};
export function rationalModelValue(model: RationalModel, x: number): number {
  return model.context === "average-cost"
    ? model.cost + model.fixed / x
    : (2 * model.peak * Math.sqrt(model.b) * x) / (x * x + model.b);
}
export function rationalModelRows(model: RationalModel): [number, number][] {
  const xs =
    model.context === "average-cost"
      ? [10, 20, 40, 60, 120, 240].filter((x) =>
          Number.isInteger((model.fixed * 100) / x),
        )
      : [0, 0.5, 1, 2, 3, 4].map((x) => x * Math.sqrt(model.b));
  return xs.map((x) => [x, rationalModelValue(model, x)]);
}
const modelFunction = (model: RationalModel) =>
  model.context === "average-cost"
    ? f.rational([model.cost, model.fixed], [1, 0])
    : f.rational([2 * model.peak * Math.sqrt(model.b), 0], [1, 0, model.b]);

function plotFor(model: RationalModel, sketch: boolean): ModelPlot {
  return model.context === "average-cost"
    ? {
        x: [0, 260],
        y: [0, 1.2 * (model.cost + model.fixed / 10)],
        tick: [40, model.cost],
        names: ["Guests", "Dollars/guest"],
        domain: [1, 260],
        ends: ["none", "arrow"],
      }
    : {
        x: [0, 6 * Math.sqrt(model.b)],
        y: [-(sketch ? 0.4 : 0.1) * model.peak, 1.3 * model.peak],
        tick: [Math.sqrt(model.b), model.peak / 2],
        names: ["Time (h)", "Conc. (mg/L)"],
        domain: [0, 6 * Math.sqrt(model.b)],
        ends: ["closed", "arrow"],
      };
}

const yes = (label: string): ChoiceOption => ({ label, correct: true });
const no = (label: string, feedback: string): ChoiceOption => ({
  label,
  feedback,
});

function costStatements(
  model: Extract<RationalModel, { context: "average-cost" }>,
) {
  const { fixed, cost, guests, feature } = model,
    average = rationalModelValue(model, guests);
  const explanation = [
    `$n$ counts guests and $A(n)$ is the average cost per guest. Split the cost: $A(n) = ${cost} + \\frac{${fixed}}{n}$.`,
    `At ${guests} guests, $A(${guests}) = ${cost} + \\frac{${fixed}}{${guests}} = ${n(average)}$ dollars per guest. This is an average, not the total bill.`,
    `More guests share the fixed cost of ${fixed} dollars. That share shrinks toward 0, so the average falls toward ${cost} dollars per guest.`,
    `The fixed-cost share stays positive for every possible guest count. The average therefore stays above ${cost} dollars per guest.`,
  ];
  if (feature === "point")
    return {
      question: `What does the point $(${guests}, ${n(average)})$ mean?`,
      options: [
        yes(
          `With ${guests} guests, the average cost is ${n(average)} dollars per guest.`,
        ),
        no(
          `With ${n(average)} guests, the average cost is ${guests} dollars per guest.`,
          "The coordinates are reversed: guest count comes first, average cost second.",
        ),
        no(
          `With ${guests} guests, the total cost is ${n(average)} dollars.`,
          "Average cost per guest is not the total cost.",
        ),
        no(
          `Each new guest lowers the average cost by ${n(average)} dollars.`,
          "The point gives a value, not a constant rate of change.",
        ),
      ],
      hint: `The club's fixed bill is ${fixed} dollars. In the displayed point, read the guest count first and the average per guest second.`,
      explanation,
    };
  return {
    question:
      "What happens to the average cost as the number of guests grows without bound?",
    options: [
      yes(`It falls toward ${cost} dollars per guest but stays above it.`),
      no(
        "It falls toward 0 dollars per guest.",
        `Only the fixed-cost share approaches 0; the ${cost}-dollar cost per guest is still charged.`,
      ),
      no(
        `It levels off at ${fixed} dollars per guest.`,
        "The hall's fixed bill is shared; it is not the limiting cost per guest.",
      ),
      no(
        `It reaches ${cost} dollars per guest once there are 40 guests.`,
        "The fixed bill still adds a positive amount per guest at every finite count.",
      ),
    ],
    hint: `The fixed ${fixed}-dollar bill is shared among the guests. What happens to that share when the guest count becomes very large?`,
    explanation,
  };
}

function doseStatements(model: Extract<RationalModel, { context: "dose" }>) {
  const { b, peak, feature } = model,
    time = Math.sqrt(b),
    a = 2 * peak * time;
  const explanation = [
    `$t$ measures hours after the dose. $C(t)$ is concentration, the milligrams of medicine per liter of blood.`,
    `The highest point is $(${time}, ${peak})$: the greatest concentration is ${peak} $\\text{mg/L}$ at ${time} ${time === 1 ? "hour" : "hours"}. Check: $C(${time}) = \\frac{${a}(${time})}{${time}^2 + ${b}} = ${peak}$.`,
    `Concentration rises for $0 < t < ${time}$, then falls for $t > ${time}$. A positive concentration need not be increasing.`,
    `For positive time, $C(t) = \\frac{${a}/t}{1 + ${b}/t^2}$. As time grows, this approaches 0 but stays positive; the model never returns to 0 at a finite positive time.`,
  ];
  if (feature === "maximum")
    return {
      question: "What does the highest point mean after the dose?",
      options: [
        yes(
          `The concentration is greatest, ${peak} $\\text{mg/L}$, ${time} ${time === 1 ? "hour" : "hours"} after the dose.`,
        ),
        // When the coordinates coincide, swapping them is correct. Use the
        // doubled-time misconception instead and retain the full parameter range.
        no(
          time === peak
            ? `The concentration is greatest, ${peak} $\\text{mg/L}$, ${2 * time} hours after the dose.`
            : `The concentration is greatest, ${time} $\\text{mg/L}$, ${peak} hours after the dose.`,
          time === peak
            ? "Doubling the peak time gives a smaller concentration, not the maximum."
            : "Read time first and concentration second; the coordinates have been reversed.",
        ),
        no(
          `The concentration stays at ${peak} $\\text{mg/L}$ after ${time} ${time === 1 ? "hour" : "hours"}.`,
          "The curve falls after the peak; it does not stay level.",
        ),
        no(
          `The concentration is 0 $\\text{mg/L}$ after ${time} ${time === 1 ? "hour" : "hours"}.`,
          "The peak is not a zero: medicine is present then.",
        ),
      ],
      hint: `In the model with numerator $${a}t$, time is the input and concentration is the output. Read both coordinates of the highest point.`,
      explanation,
    };
  if (feature === "increasing")
    return {
      question: "Which interval gives all times when concentration increases?",
      options: [
        yes(`$0 < t < ${time}$ hours`),
        no(`$t > ${time}$ hours`, "This is the falling part of the curve."),
        no(
          `$0 < t < ${2 * time}$ hours`,
          "This interval includes times after the peak, when concentration falls.",
        ),
        no(
          `$0 < C < ${peak}$ $\\text{mg/L}$`,
          "This describes concentrations, not times.",
        ),
      ],
      hint: `In the model with numerator $${a}t$, follow time from 0 forward. Where does the concentration rise?`,
      explanation,
    };
  return {
    question: "What happens to the concentration as time grows without bound?",
    options: [
      yes(
        "It gets closer and closer to 0 $\\text{mg/L}$ but stays above 0 $\\text{mg/L}$.",
      ),
      no(
        "It reaches 0 $\\text{mg/L}$ at the last time shown.",
        "A low, nearly flat tail does not mean the curve reaches zero.",
      ),
      no(
        `It levels off at ${peak} $\\text{mg/L}$.`,
        "The peak is not the long-run concentration.",
      ),
      no(
        "It keeps rising as time increases.",
        "The concentration falls after its peak.",
      ),
    ],
    hint: `The numerator $${a}t$ grows with time. Compare that growth with the squared time in the denominator, the bottom of the fraction.`,
    explanation,
  };
}

function sketch(model: RationalModel, r: Parameters<typeof figures>[0]) {
  const plot = plotFor(model, true),
    fn = modelFunction(model);
  if (model.context === "average-cost") {
    const { fixed, cost } = model,
      first = cost + fixed / 10;
    // Pass through (10, first) and (240, cost), rather than using an
    // intercept of first, which would miss the initial table point.
    const slope = (cost - first) / 230,
      intercept = first - 10 * slope;
    return figures(
      r,
      `A club shares a fixed hall bill among its guests and also pays a fixed amount per guest. With few guests the average cost is very high. It falls quickly, then levels off toward ${cost} dollars per guest but never reaches it. Choose the graph of average cost per guest against guest count.`,
      [
        {
          label: `Average cost falls toward ${cost} dollars per guest from above.`,
          scene: modelCurve(fn, plot),
        },
        {
          label: "Average cost falls toward 0 dollars per guest from above.",
          scene: modelCurve(f.rational([fixed], [1, 0]), plot),
        },
        {
          label: `Average cost falls at a steady rate, reaching ${cost} dollars per guest at 240 guests.`,
          scene: modelCurve(f.poly(slope, intercept), plot),
        },
        {
          label: `Average cost rises toward ${cost} dollars per guest from below.`,
          scene: modelCurve(f.rational([cost, 0], [1, fixed / cost]), plot),
        },
      ],
      [
        `The horizontal axis counts guests; the vertical axis gives average cost in dollars per guest.`,
        `The graph must fall, flatten toward ${cost} dollars per guest, and stay above that value. Only one curve does all three.`,
        `The other curves approach 0, reach ${cost} at a finite count, or rise from below ${cost}.`,
      ],
      `Compare each curve with ${cost} dollars per guest. Which direction does it move, and does it reach that level?`,
    );
  }
  const { b, peak } = model,
    time = Math.sqrt(b);
  return figures(
    r,
    `After a dose, the concentration of a medicine in blood starts at 0 $\\text{mg/L}$, rises to a peak of ${peak} $\\text{mg/L}$ at ${time} ${time === 1 ? "hour" : "hours"}, then falls slowly toward 0 $\\text{mg/L}$ without reaching it. Choose the graph of concentration against hours after the dose.`,
    [
      {
        label: `Concentration peaks at $(${time}, ${peak})$, then falls toward 0.`,
        scene: modelCurve(fn, plot),
      },
      {
        label: `Concentration peaks at $(${2 * time}, ${peak})$, then falls toward 0.`,
        scene: modelCurve(
          f.rational([4 * peak * time, 0], [1, 0, 4 * b]),
          plot,
        ),
      },
      {
        label: `Concentration peaks at $(${time}, ${peak})$, reaches 0 at ${2 * time}, then becomes negative.`,
        scene: modelCurve(f.vertex(-peak / b, time, peak), plot),
      },
      {
        label: `Concentration rises toward ${peak} $\\text{mg/L}$ and never falls.`,
        scene: modelCurve(f.rational([peak, 0], [1, 1]), plot),
      },
    ],
    [
      `The graph must start at 0, peak at $(${time}, ${peak})$, and then fall while staying above 0.`,
      `One wrong curve peaks at ${2 * time} hours. Another reaches 0 at ${2 * time} hours and becomes negative. The last never falls.`,
    ],
    `Use the stated peak of ${peak} $\\text{mg/L}$ to compare the peak time and the tail of each curve.`,
  );
}

export const rationalModelFeatures = chainFamily({
  template: rationalModelTemplate,
  axes: rationalModelAxes,
  model: (r, axes): RationalModel =>
    axes.context === "average-cost"
      ? {
          context: "average-cost",
          fixed: pick(r, [120, 180, 240, 300, 360, 600]),
          cost: pick(r, [4, 5, 6, 8, 10, 12]),
          guests: pick(r, [40, 60, 120, 240]),
          feature: pick(r, ["point", "long-run"] as const),
        }
      : {
          context: "dose",
          b: pick(r, [1, 4, 9, 16]),
          peak: pick(r, [2, 3, 4, 5]),
          feature: pick(r, ["maximum", "increasing", "long-run"] as const),
        },
  render: (model, axes, r) => {
    if (axes.task === "sketch") return sketch(model, r);
    const spec =
      model.context === "average-cost"
        ? costStatements(model)
        : doseStatements(model);
    const given =
      model.context === "average-cost"
        ? `A club pays ${model.fixed} dollars for a hall plus ${model.cost} dollars per guest. The average cost per guest is $A(n) = \\frac{${model.fixed} + ${model.cost}n}{n}$ dollars for $n$ guests. Guest counts are positive whole numbers; the curve shows the model between them.`
        : `A model gives the concentration of a medicine in blood as $C(t) = \\frac{${2 * model.peak * Math.sqrt(model.b)}t}{t^2 + ${model.b}}$ milligrams per liter ($\\text{mg/L}$), $t$ hours after a dose, for $t \\ge 0$.`;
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
              rationalModelRows(model),
              model.context === "average-cost"
                ? ["Guests", "Dollars/guest"]
                : ["Time (h)", "Conc. (mg/L)"],
            )
          : modelCurve(modelFunction(model), plotFor(model, false)),
      ),
    };
  },
  variant: (model) => `${model.context}-${model.feature}`,
});
export const rationalModelTemplates = [rationalModelTemplate];
export const rationalModelGenerate = dispatch(rationalModelTemplates, {
  "rational-model-features": (seed) =>
    rationalModelFeatures.generate(seed).problem,
});
