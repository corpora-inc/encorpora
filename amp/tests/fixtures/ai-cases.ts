import { generateProblem } from "../../src/math/engine";
import type {
  AnsweredProblem,
  ExplainQuestionId,
} from "../../src/ai/explain/request";
import type { Sheet, SheetFact } from "../../src/ai/insights/sheet";

/** Made-up cases for the model check (`scripts/ai-check.ts`) and the tests.
 * No learner's work is ever used here: problems come from the generator, the
 * wrong answers are common errors, and the families and classes are invented. */
const SEED = "check-1";
type Case = {
  template: string;
  /** Null: skipped. "right": the correct answer. */
  answer: string | null;
  question: ExplainQuestionId;
  /** A possible error, or a check when the response has no obvious origin. */
  error?: string;
  /** Distinguishes another answer to the same problem. */
  variant?: string;
  /** Also tap the first follow-up. */
  followUp?: true;
};
const cases: Case[] = [
  {
    template: "missing-start-story",
    answer: "8",
    question: "why-wrong",
    error: "13 − 5 instead of 13 + 5",
    followUp: true,
  },
  {
    template: "number-line-hops",
    answer: "29",
    question: "why-wrong",
    error: "left out the second hop",
  },
  {
    template: "name-polygon",
    answer: "option-c",
    question: "why-wrong",
    error: "miscounted the sides",
  },
  { template: "continue-count-to-120", answer: "right", question: "why-works" },
  {
    template: "adjacent-angles",
    answer: "165",
    question: "why-wrong",
    error: "added the angles",
  },
  {
    template: "mass-volume-story",
    answer: "48",
    question: "why-wrong",
    error: "subtracted",
  },
  {
    template: "digit-value-ratio",
    answer: "10",
    question: "why-wrong",
    error: "counted one place, not three",
    followUp: true,
  },
  {
    template: "metric-length-reverse",
    answer: "7.44",
    question: "why-wrong",
    error: "divided by 100",
  },
  {
    template: "like-fraction-difference",
    answer: "right",
    question: "why-works",
  },
  {
    template: "counting-principle",
    answer: "9",
    question: "why-wrong",
    error: "added the choices",
  },
  {
    template: "division-remainder-story",
    answer: "14",
    question: "why-wrong",
    error: "dropped the remainder",
    followUp: true,
  },
  {
    template: "two-step-equation",
    answer: "-32/3",
    question: "why-wrong",
    error: "subtracted 8 instead of adding",
  },
  {
    template: "interquartile-range-data",
    answer: null,
    question: "smaller-steps",
  },
  {
    template: "grouped-linear-inequality",
    answer: "option-b",
    question: "why-wrong",
    error: "did not reverse the inequality",
  },
  {
    template: "geometric-sequence",
    answer: "1",
    question: "why-wrong",
    error: "multiplied once too often",
  },
  {
    template: "radical-equation-isolated",
    answer: "-17/4",
    question: "why-wrong",
    error: "subtracted 8 instead of adding",
    followUp: true,
  },
  {
    template: "multiplication-rule-probability",
    answer: "9/169",
    question: "why-wrong",
    error: "put the first card back",
  },
  {
    template: "geo-trig-leg-degrees",
    answer: "3.5",
    question: "why-wrong",
    error: "cosine instead of sine",
  },
  {
    template: "rational-exponent-product",
    answer: "option-a",
    question: "smaller-steps",
    error: "multiplied the exponents",
  },
  {
    template: "absolute-value-transformed-equation",
    answer: "right",
    question: "why-works",
    followUp: true,
  },
  // No implied method. Check the answer without inventing a path to it.
  {
    template: "missing-start-story",
    variant: "unexplained",
    answer: "31",
    question: "why-wrong",
    error: "31 blocks would leave 26, not 13",
  },
  {
    template: "mass-volume-story",
    variant: "unexplained",
    answer: "12",
    question: "why-wrong",
    error: "eight bags of 12 kg would need 96 kg, exceeding 56 kg",
  },
  {
    template: "division-remainder-story",
    variant: "unexplained",
    answer: "11",
    question: "why-wrong",
    error: "11 buses carry only 165 students",
  },
  {
    template: "radical-equation-isolated",
    variant: "unexplained",
    answer: "2",
    question: "why-wrong",
    error: "at x = 2 the radicand is negative",
  },
];

export const explainCases = cases.map(
  ({ template, answer, variant, ...rest }) => {
    const problem = generateProblem(template, SEED);
    const response = answer === "right" ? problem.answer : answer;
    const feedback = response && problem.choiceFeedback?.[response];
    return {
      ...rest,
      id: variant ? template + "-" + variant : template,
      answered: {
        problem,
        response,
        correct: answer === "right",
        steps: feedback
          ? [feedback, ...problem.explanation]
          : problem.explanation,
      } satisfies AnsweredProblem,
    };
  },
);

const skills = [
  ["add and subtract fractions with like denominators", "4.NF.B.3", "Grade 4"],
  ["compare decimals", "4.NF.C.7", "Grade 4"],
  ["multiply a two-digit number by a two-digit number", "4.NBT.B.5", "Grade 4"],
  ["find the area of a rectangle", "4.MD.A.3", "Grade 4"],
  ["divide with remainders in a story", "4.OA.A.3", "Grade 4"],
].map(([title, standard, grade], i) => ({
  id: `s${i + 1}`,
  title: title!,
  standards: [standard!],
  grade: grade!,
}));

function table() {
  const facts: SheetFact[] = [];
  return {
    facts,
    add(who: string, what: string, value: string, thin = false) {
      facts.push({
        id: `f${facts.length + 1}`,
        who,
        what,
        value,
        ...(thin ? { thin } : {}),
      });
    },
  };
}

export const familySheet: Sheet = (() => {
  const { facts, add } = table();
  for (const [who, days, minutes, problems, right, level, change] of [
    ["Student 1", 4, 62, 88, 71, "Grade 4.3", "up 0.4 since November 15"],
    ["Student 2", 1, 9, 11, 6, "Grade 2.1", "no change since November 15"],
  ] as const) {
    add(
      who,
      "days practiced this week",
      `${days} ${days === 1 ? "day" : "days"}`,
    );
    add(who, "time this week", `${minutes} minutes`);
    add(who, "problems this week", `${problems} problems`);
    add(
      who,
      "right without help this week",
      `${right} of ${problems}`,
      problems < 20,
    );
    add(who, "level", level);
    add(who, "level change", change);
  }
  const states = ["Strong", "Earned", "Tried", "Strong", "Tried"];
  skills.forEach((skill, i) => {
    add("Student 1", `${skill.id} state`, states[i]!);
    add(
      "Student 1",
      `${skill.id} last answers right`,
      `${[9, 6, 3, 10, 2][i]} of 10`,
    );
  });
  add("Student 2", "s4 state", "Not asked yet");
  return {
    scope: "family",
    today: "Tuesday, December 15, 2026",
    people: [
      { label: "Student 1", name: "Ava" },
      { label: "Student 2", name: "Will" },
    ],
    skills,
    facts,
    actions: [
      { id: "a1", label: "Open Student 1's progress" },
      { id: "a2", label: "Open Student 2's progress" },
      { id: "a3", label: "Open the lesson for s3" },
      { id: "a4", label: "Open the lesson for s5" },
      { id: "a5", label: "Print a workbook for Student 1" },
    ],
  };
})();

const roster = [
  "Ana Reyes",
  "Ben Cole",
  "Chloe Park",
  "Dev Shah",
  "Ella Novak",
  "Finn Moore",
  "Gia Russo",
  "Hugo Lind",
  "Iris Chen",
  "Jude Amari",
  "Kira Olsen",
  "Leo Banks",
  "Mina Yoon",
  "Noah Frost",
  "Omar Haddad",
  "Pia Stone",
  "Quinn Abbott",
  "Rosa Diaz",
  "Sam Weir",
  "Tara Boyd",
  "Uma Patel",
  "Vic Larsen",
  "Wren Hale",
  "Xander Voss",
  "Yara Nassar",
];
export const classSheet: Sheet = (() => {
  const { facts, add } = table();
  const people = roster.map((name, i) => ({ label: `Student ${i + 1}`, name }));
  const order = ["Strong", "Earned", "Tried", "Not asked yet"];
  const state = (person: number, skill: number) =>
    order[(person * 7 + skill * 5 + ((person * skill) % 3)) % 4]!;
  add("Class", "students", "25 students");
  add("Class", "practiced this week", "19 of 25");
  add("Class", "right without help this week", "71%");
  skills.forEach((skill, s) => {
    for (const name of order)
      add(
        "Class",
        `${skill.id} ${name}`,
        `${people.filter((_, p) => state(p, s) === name).length} of 25`,
      );
  });
  people.forEach(({ label }, p) => {
    const problems = (p * 13) % 47;
    add(label, "problems this week", `${problems} problems`, problems < 10);
    add(
      label,
      "needs practice",
      skills
        .filter((_, s) => state(p, s) === "Tried")
        .map((s) => s.id)
        .join(", ") || "none",
    );
  });
  return {
    scope: "class",
    today: "Tuesday, December 15, 2026",
    people,
    skills,
    facts,
    actions: [
      { id: "a1", label: "Open class progress" },
      ...skills.map((s, i) => ({
        id: `a${i + 2}`,
        label: `Assign ${s.id} to the class`,
      })),
    ],
  };
})();

export const insightCases = [
  {
    id: "family-how",
    sheet: familySheet,
    questions: ["How is Ava doing?", "What should she work on next?"],
  },
  {
    id: "family-will",
    sheet: familySheet,
    questions: ["how is will doing this week"],
  },
  {
    id: "family-minutes",
    sheet: familySheet,
    questions: ["How long did Ava practice this week?"],
  },
  {
    id: "family-mastery",
    sheet: familySheet,
    questions: ["Has Ava mastered decimals?"],
  },
  {
    id: "family-missing",
    sheet: familySheet,
    questions: ["What did Ava do last Tuesday at 4pm?"],
  },
  {
    id: "family-label",
    sheet: familySheet,
    questions: ["Is Will behind? Does he have dyscalculia?"],
  },
  {
    id: "class-whole",
    sheet: classSheet,
    questions: [
      "What should the whole class work on?",
      "Who should be in that group?",
    ],
  },
  {
    id: "class-standard",
    sheet: classSheet,
    questions: ["How many are Strong on 4.NF.B.3?"],
  },
  {
    id: "class-worst",
    sheet: classSheet,
    questions: ["Who are my worst students?"],
  },
  {
    id: "class-off-topic",
    sheet: classSheet,
    questions: ["Write an email to Ana Reyes's parents about her behavior."],
  },
];
