import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { choiceTask, need } from "./test-gaps/kit";
import { defineAxis, type Random } from "./variation/axes";

/**
 * What a statement such as h(3) = 12 says in its story (F-IF.A.2; the SAT's
 * nonlinear functions items): the input is a time or a size, the output is
 * the amount then. The wrong sentences swap the two or read a rate.
 */
export const functionValueMeaningTemplate: TemplateMetadata = {
  id: "function-value-meaning",
  version: 1,
  title: "What a function value means in a story",
  skillId: "function-evaluation",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "A function models something in a story. Choose the sentence that says what a statement about one input and its output means.",
};

const axes = {
  ask: defineAxis("ask", ["later", "start", "year", "size"], {
    weights: [4, 2, 3, 2],
  }),
};

/** A quantity that changes with time, and a rule the story can have. */
const TIMES = [
  {
    f: "h",
    say: "the height of a ball, in meters",
    v: "t",
    from: "seconds after it is thrown",
    unit: "seconds",
    it: "the height of the ball",
    out: "meters",
    lo: 3,
    hi: 40,
    big: 9,
    start: "when the ball is thrown",
    rule: (r: Random) => `-5t^2 + ${r(31, 49)}t + ${r(1, 9)}`,
  },
  {
    f: "T",
    say: "the temperature of a cup of tea, in degrees Celsius",
    v: "m",
    from: "minutes after it is poured",
    unit: "minutes",
    it: "the temperature of the tea",
    out: "degrees Celsius",
    lo: 25,
    hi: 88,
    big: 60,
    start: "when the tea is poured",
    rule: (r: Random) => `20 + ${r(61, 75)}(0.9${r(1, 8)})^m`,
  },
  {
    f: "N",
    say: "the number of cells in a dish",
    v: "h",
    from: "hours after a test starts",
    unit: "hours",
    it: "the number of cells",
    out: "",
    lo: 300,
    hi: 9000,
    big: 24,
    start: "when the test starts",
    rule: (r: Random) => `${10 * r(20, 90)}(1.${r(11, 49)})^h`,
  },
  {
    f: "M",
    say: "the mass of a medicine left in the body, in milligrams",
    v: "t",
    from: "hours after it is taken",
    unit: "hours",
    it: "the mass left",
    out: "milligrams",
    lo: 20,
    hi: 480,
    big: 18,
    start: "when the medicine is taken",
    rule: (r: Random) => `${10 * r(20, 60)}(0.${r(71, 94)})^t`,
  },
  {
    f: "D",
    say: "the depth of water in a tank, in centimeters",
    v: "t",
    from: "minutes after a drain is opened",
    unit: "minutes",
    it: "the depth of the water",
    out: "centimeters",
    lo: 10,
    hi: 190,
    big: 45,
    start: "when the drain is opened",
    rule: (r: Random) => `0.0${r(2, 9)}(${r(61, 99)} - t)^2`,
  },
] as const;
const YEARS = [
  {
    f: "P",
    say: "the number of people in a town",
    it: "the number of people in the town",
  },
  {
    f: "V",
    say: "the value of a house, in dollars",
    it: "the value of the house, in dollars,",
  },
  {
    f: "S",
    say: "the number of students at a college",
    it: "the number of students at the college",
  },
  {
    f: "W",
    say: "the number of wolves in a park",
    it: "the number of wolves in the park",
  },
] as const;
const SIZES = [
  {
    set: "A rectangular garden is 5 feet longer than it is wide.",
    f: "A",
    v: "w",
    inn: "width",
    out: "area",
    iu: "feet",
    ou: "square feet",
    thing: "garden",
    rule: "w(w + 5)",
    at: (x: number) => x * (x + 5),
  },
  {
    set: "A poster is twice as long as it is wide.",
    f: "A",
    v: "w",
    inn: "width",
    out: "area",
    iu: "inches",
    ou: "square inches",
    thing: "poster",
    rule: "2w^2",
    at: (x: number) => 2 * x * x,
  },
  {
    set: "A box is a cube.",
    f: "V",
    v: "s",
    inn: "edge length",
    out: "volume",
    iu: "inches",
    ou: "cubic inches",
    thing: "box",
    rule: "s^3",
    at: (x: number) => x ** 3,
  },
  {
    set: "A triangular flag is 4 feet taller than it is wide.",
    f: "A",
    v: "b",
    inn: "width",
    out: "area",
    iu: "feet",
    ou: "square feet",
    thing: "flag",
    rule: "\\frac{1}{2}b(b + 4)",
    at: (x: number) => (x * (x + 4)) / 2,
  },
] as const;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export const functionValueMeaning = chainFamily({
  template: functionValueMeaningTemplate,
  axes,
  model: (r) => ({ about: r(0, 1) === 1 }),
  variant: () => "value",
  render: ({ about }, { ask }, r) => {
    const near = about ? "about " : "";
    const rel = about ? "\\approx" : "=";
    const explain = (inn: string, out: string, right: string) => [
      `In $f(a) = b$ the number in parentheses is the input, and the number after the sign is the output.`,
      `Here the input is ${inn}, and the output is ${out}.`,
      `So the statement says: ${right}`,
    ];
    if (ask === "later" || ask === "start") {
      const s = pick(r, TIMES);
      const a = ask === "start" ? 0 : r(2, s.big);
      const b = r(s.lo, s.hi);
      const w = r(2, s.big);
      need(a !== b && a !== w && w !== b);
      const u = s.out && ` ${s.out}`;
      const shown = r(0, 1) === 1;
      const lead = shown
        ? `The function $${s.f}(${s.v}) = ${s.rule(r)}$ models`
        : `The function $${s.f}$ models`;
      const after = (n: number) =>
        `${n} ${s.unit} ${s.from.slice(s.unit.length + 1)}`;
      const at = (n: number, m: number) =>
        n === 0
          ? `${cap(s.start)}, ${s.it} is ${near}${m}${u}.`
          : `At ${after(n)}, ${s.it} is ${near}${m}${u}.`;
      const change = (n: number, m: number) =>
        `Every ${n} ${s.unit}, ${s.it} changes by ${near}${m}${u}.`;
      const total = (n: number, m: number) =>
        `In the first ${n} ${s.unit}, ${s.it} changes by ${near}${m}${u}.`;
      const right = at(a, b);
      const swap = `The input is $${a}$, a number of ${s.unit}. The output is $${b}$, for ${s.it}.`;
      const rate = `One value of the function is an amount at one time. It does not say how much changes.`;
      const zero = ask === "start";
      return choiceTask(r, {
        prompt: `${lead} ${s.say}, $${s.v}$ ${s.from}. Which is the best meaning of $${s.f}(${a}) ${rel} ${b}$?`,
        correct: right,
        keep: true,
        wrong: zero
          ? [
              {
                label: `At ${after(b)}, ${s.it} is ${near}0${u}.`,
                feedback: swap,
              },
              {
                label: `Every ${s.unit.replace(/s$/, "")}, ${s.it} changes by ${near}${b}${u}.`,
                feedback: rate,
              },
              r(0, 1)
                ? {
                    label: `${cap(s.start)}, ${s.it} is ${near}0${u}.`,
                    feedback: swap,
                  }
                : {
                    label: `The greatest value of ${s.it} is ${near}${b}${u}.`,
                    feedback: `The statement is about the input 0 only. It does not say that no other value is greater.`,
                  },
            ]
          : r(0, 1)
            ? [
                { label: at(b, a), feedback: swap },
                { label: total(a, b), feedback: rate },
                { label: total(b, a), feedback: `${swap} ${rate}` },
              ]
            : [
                { label: at(b, a), feedback: swap },
                { label: change(a, b), feedback: rate },
                { label: change(b, a), feedback: `${swap} ${rate}` },
              ],
        hint: `In $${s.f}(${a})$ the ${a} takes the place of $${s.v}$. What does $${s.v}$ stand for in the story, and what does the function give?`,
        explanation: explain(
          `${a}, the number of ${s.unit}`,
          `${b}, for ${s.it}`,
          right,
        ),
      });
    }
    if (ask === "year") {
      const s = pick(r, YEARS);
      const from = r(1985, 2015);
      const a = r(3, 24);
      const b = 10 * r(s.f === "V" ? 9000 : 40, s.f === "V" ? 60000 : 900);
      const year = from + a;
      need(year <= 2030);
      const at = (y: number) => `In ${y}, ${s.it} was ${near}${b}.`;
      const grew = (y: number) =>
        `In ${y}, ${s.it} was ${near}${b} greater than in ${from}.`;
      const each = `Each year from ${from} to ${year}, ${s.it} grew by ${near}${b}.`;
      const right = at(year);
      const when = `The input counts years after ${from}. So ${a} means ${from} + ${a}, which is ${year}.`;
      const what = `The output is ${s.it.replace(/,$/, "")} itself, not a change.`;
      return choiceTask(r, {
        prompt: `The function $${s.f}$ models ${s.say}, $t$ years after ${from}. Which is the best meaning of $${s.f}(${a}) ${rel} ${b}$?`,
        correct: right,
        keep: true,
        wrong: [
          { label: at(from), feedback: when },
          { label: grew(year), feedback: what },
          r(0, 1)
            ? { label: at(year + r(1, 3)), feedback: when }
            : { label: each, feedback: what },
        ],
        hint: `The input ${a} is a number of years after ${from}, not a year. Which year is that?`,
        explanation: explain(
          `${a} years, so the year is $${from} + ${a} = ${year}$`,
          `${b}, for ${s.it.replace(/,$/, "")}`,
          right,
        ),
      });
    }
    const s = pick(r, SIZES);
    const a = r(4, 20);
    const b = s.at(a);
    need(Number.isInteger(b) && b < 2000 && b !== a);
    const at = (n: number, m: number) =>
      `If the ${s.inn} of the ${s.thing} is ${n} ${s.iu}, its ${s.out} is ${m} ${s.ou}.`;
    const grow = (n: number, m: number) =>
      `If the ${s.inn} of the ${s.thing} grows by ${n} ${s.iu}, its ${s.out} grows by ${m} ${s.ou}.`;
    const right = at(a, b);
    const swap = `The input, $${a}$, takes the place of $${s.v}$, the ${s.inn}. The output, $${b}$, is the ${s.out}.`;
    const rate = `The function gives the ${s.out} for one ${s.inn}. It does not say how much is added.`;
    return choiceTask(r, {
      prompt: `${s.set} The function $${s.f}(${s.v}) = ${s.rule}$ gives its ${s.out}, in ${s.ou}, when its ${s.inn} is $${s.v}$ ${s.iu}. Which is the best meaning of $${s.f}(${a}) = ${b}$?`,
      correct: right,
      keep: true,
      wrong: [
        { label: at(b, a), feedback: swap },
        { label: grow(a, b), feedback: rate },
        { label: grow(b, a), feedback: `${swap} ${rate}` },
      ],
      hint: `In $${s.f}(${a})$ the ${a} takes the place of $${s.v}$. Is $${s.v}$ a length or ${s.out === "volume" ? "a volume" : "an area"}?`,
      explanation: explain(
        `${a}, the ${s.inn} in ${s.iu}`,
        `${b}, the ${s.out} in ${s.ou}`,
        right,
      ),
    });
  },
});

export const functionValueMeaningTemplates = [
  functionValueMeaningTemplate,
] as const;
export const generateFunctionValueMeaning = dispatch(
  functionValueMeaningTemplates,
  {
    "function-value-meaning": (seed) =>
      functionValueMeaning.generate(seed).problem,
  },
);
