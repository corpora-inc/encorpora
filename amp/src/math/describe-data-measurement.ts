import { choice, pick, type ClauseSurface } from "./clause-kit";
import type { Random } from "./variation/axes";

const contexts = {
  wait: {
    objects: "students",
    unit: "student",
    low: 1,
    high: 15,
    divisor: 1,
    procedure:
      "For each student, a timer starts when the student joins the lunch line and stops when the student receives lunch. Each wait is recorded to the nearest minute.",
    choices: [
      "Waiting time; time from joining to receiving lunch; nearest minute.",
      "Waiting time; read the arrival time on a clock once; nearest hour.",
      "Student count; tally all arrivals at the lunch line; whole students.",
      "Arrival time; read a clock as each student joins the line; nearest minute.",
    ],
    feedback: [
      "A clock reading at arrival is a time of day, not the elapsed wait. Time the whole wait in minutes.",
      "The number of students is the number of observations. Each observation measures a wait, not a student count.",
      "A clock reading at joining is a time of day. These values are durations from joining to receiving lunch.",
    ],
    explanation:
      "One observation is one student's waiting time. The timer measures the duration from joining the line until receiving lunch, rounded to the nearest minute.",
  },
  height: {
    objects: "plants",
    unit: "plant",
    low: 5,
    high: 30,
    divisor: 1,
    procedure:
      "For each plant, a ruler measures from the soil surface to the top of the plant. Each height is recorded to the nearest centimeter.",
    choices: [
      "Plant height; use a ruler from soil to the plant top; nearest centimeter.",
      "Plant height; use a ruler from floor surface to pot rim; nearest meter.",
      "Leaf count; tally the separate leaves on each whole plant; whole leaves.",
      "Leaf length; use a ruler along each plant's longest leaf; nearest centimeter.",
    ],
    feedback: [
      "Height here starts at the soil and ends at the plant top. Floor to pot rim measures a different length, in different units.",
      "Counting leaves gives a count, not the soil-to-top distance recorded here.",
      "A leaf length is a different distance. These values run from the soil to the plant's top.",
    ],
    explanation:
      "One observation is one plant's height. Measure from its soil surface to its top with a ruler, rounded to the nearest centimeter.",
  },
  mass: {
    objects: "packed bags",
    unit: "packed bag",
    low: 10,
    high: 80,
    divisor: 10,
    procedure:
      "For each packed bag, a scale measures its mass with everything inside. Each mass is recorded to the nearest 0.1 kilogram.",
    choices: [
      "Bag mass; weigh each packed bag on a scale; nearest 0.1 kilogram.",
      "Bag mass; measure each empty bag's strap with a tape; nearest 0.1 centimeter.",
      "Item count; tally all objects inside each packed bag; whole items.",
      "Contents mass; weigh only the items from each bag; nearest 0.1 kilogram.",
    ],
    feedback: [
      "Strap length is not mass. Use a scale on the packed bag and record kilograms, not centimeters.",
      "Counting contents measures the number of items, not their combined mass with the bag.",
      "These values include the bag itself. Weighing only the items leaves out the bag's mass.",
    ],
    explanation:
      "One observation is one packed bag's mass, including its contents. The scale gives kilograms, rounded to the nearest tenth of a kilogram.",
  },
  shots: {
    objects: "players",
    unit: "player",
    low: 0,
    high: 10,
    divisor: 1,
    procedure:
      "Each player takes ten shots. A tally records one mark for each successful shot, and the final count is recorded in whole shots.",
    choices: [
      "Successful shots; tally successes in each player's ten tries; whole shots.",
      "Successful shots; time each player's first to last attempt; nearest second.",
      "Player count; tally people who take turns at the basket; whole players.",
      "Missed shots; tally the misses in each player's ten tries; whole shots.",
    ],
    feedback: [
      "Timing attempts measures duration, not successful shots. Tally each success among the ten tries.",
      "The player count says how many observations were collected. Each value counts one player's successful shots.",
      "The tally marks successful shots, not misses. A player with 7 successes missed 3.",
    ],
    explanation:
      "One observation is one player's number of successful shots in ten tries. Tally each success once; the unit is one shot, with no rounding needed.",
  },
} as const;
export type MeasurementContext = keyof typeof contexts;
export function describeMeasurement(
  r: Random,
  _task: string,
  fixed?: { context: MeasurementContext; values: number[] },
): ClauseSurface {
  const kind =
    fixed?.context ?? pick(r, Object.keys(contexts) as MeasurementContext[]);
  const c = contexts[kind],
    n = fixed?.values.length ?? r(6, 12);
  const values =
    fixed?.values ??
    Array.from({ length: n }, () => r(c.low, c.high) / c.divisor);
  const data = values
    .map((v) => (c.divisor === 10 ? v.toFixed(1) : String(v)))
    .join(", ");
  const result = choice(
    r,
    `A class collects one value for each of ${n} ${c.objects}. ${c.procedure} The recorded values are ${data}. Which description matches what each value measures, how it is found, and its unit?`,
    c.choices[0],
    c.choices.slice(1),
    [
      c.explanation,
      `There are ${n} observations, one per ${c.unit}. This tells how many values were collected, not what each value measures.`,
      "Check all three parts: the quantity being measured, the procedure, and the unit or precision.",
    ],
    `There are ${n} recorded values. What does one value tell about one ${c.unit}? Follow the stated measurement procedure.`,
  );
  if (result.response.kind === "choice")
    result.choiceFeedback = Object.fromEntries(
      result.response.options
        .filter((o) => o.id !== result.answer)
        .map((o) => [
          o.id,
          c.feedback[c.choices.findIndex((label) => label === o.label) - 1]!,
        ]),
    );
  return result;
}
