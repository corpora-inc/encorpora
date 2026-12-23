import { planMixedPractice, templateGrade } from "../src/server/mixed-practice";
import { estimateFrontier, strandLevel } from "../src/learning/frontier";
import {
  PLACEMENT_ATTEMPTS,
  type OpenerSlots,
} from "../src/learning/placement";
import { projectSkillEvidence } from "../src/server/evidence.js";
import { generateProblem, templates } from "../src/math/engine";
import { skills } from "../src/curriculum/catalog";
import type { TemplateMetadata } from "../src/math/contracts";
import type { Outcome } from "../src/server/repository";

const nodes = new Map(skills.map((skill) => [skill.id, skill]));
const byId = new Map(templates.map((template) => [template.id, template]));
const gradeOf = (id: string) => templateGrade(byId.get(id)!, nodes);
const strandOf = (id: string) => nodes.get(byId.get(id)!.skillId)!.strand;
const october = Date.parse("2026-10-19T12:00:00Z");

// Synthetic learners use their own response family, not the estimator's:
// a probit curve with per-family difficulty noise. On a choice item a learner
// who does not know the answer picks one of the k options at random.
export function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const density = Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
  const tail =
    density *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - tail : tail;
}
export function hash(text: string): number {
  let value = 2166136261;
  for (const char of text)
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return (value >>> 0) / 0x100000000;
}

export type Run = {
  /** |overall estimate − true level| after placement. */
  overallError: number;
  /** Mean |strand estimate − true level| over the strands placement visited. */
  strandError: number;
  /** The visited strand estimated furthest above the true level, in grades. */
  worstOverestimate: number;
  /** Mean strand error over the strands where placement asked a choice item;
   * null when it asked none. */
  choiceStrandError: number | null;
  /** Answers until the overall estimate is within a grade and stays there;
   * PLACEMENT_ATTEMPTS + 1 when placement ends without settling. */
  toPlace: number;
  choiceShare: number;
};
/** One placement: the production planner and estimator, one problem per
 * request as the app asks for them, PLACEMENT_ATTEMPTS answers. */
function place(options: {
  level: number;
  start: number;
  seed: number;
  catalog: readonly TemplateMetadata[];
  guessOf: (templateId: string) => number;
  openers?: OpenerSlots;
}): Run {
  const attempts: Outcome[] = [];
  const errors: number[] = [];
  let choices = 0;
  const choiceStrands = new Set<string>();
  let frontier = estimateFrontier({
    start: options.start,
    observations: attempts,
    gradeOf,
    strandOf,
    guessOf: options.guessOf,
    now: october,
  });
  for (let i = 0; i < PLACEMENT_ATTEMPTS; i++) {
    const at = october + i * 60000;
    const key = `sim:${options.level}:${options.start}:${options.seed}`;
    const [choice] = planMixedPractice({
      templates: options.catalog,
      skills,
      attempts,
      evidence: projectSkillEvidence(attempts),
      frontier,
      count: 1,
      seed: `${key}:${i}`,
      now: at,
      learnerKey: key,
      openers: options.openers,
    });
    const template = choice!.template;
    const response = generateProblem(template.id, `${key}:${i}`).public
      .response;
    const guess =
      response.kind === "choice" ? 1 / response.options.length : 0.03;
    if (response.kind === "choice") {
      choices++;
      choiceStrands.add(choice!.strand);
    }
    const difficulty = gradeOf(template.id) - 0.4 + (hash(template.id) - 0.5);
    const knows = normalCdf((options.level - difficulty) / 0.8);
    // Common random numbers: a learner's luck on an item depends only on who
    // they are, the item and how often they have seen it, never on what was
    // asked before. Two estimators that ask the same items see the same
    // answers, so their per-learner difference measures the estimators, not
    // sampling noise from diverging random streams.
    const seen = attempts.filter((a) => a.templateId === template.id).length;
    const luck = hash(`${key}:${template.id}:${seen}`);
    const correct = luck < guess + (1 - guess - 0.03) * knows;
    attempts.push({
      id: `${key}:${i}`,
      problemId: `${key}:p${i}`,
      requestId: `${key}:r${i}`,
      skillId: template.skillId,
      templateId: template.id,
      response: "",
      correct,
      assisted: false,
      explanation: [],
      answer: "",
      createdAt: new Date(at).toISOString(),
    });
    frontier = estimateFrontier({
      start: options.start,
      observations: attempts,
      gradeOf,
      strandOf,
      guessOf: options.guessOf,
      now: at,
    });
    errors.push(Math.abs(frontier.overall.level - options.level));
  }
  let toPlace = PLACEMENT_ATTEMPTS + 1;
  for (let n = PLACEMENT_ATTEMPTS; n >= 1 && errors[n - 1]! <= 1; n--)
    toPlace = n;
  const strands = Object.keys(frontier.strands);
  const errorOf = (strand: string) =>
    Math.abs(strandLevel(frontier, strand) - options.level);
  return {
    choiceStrandError: choiceStrands.size
      ? [...choiceStrands].reduce((sum, s) => sum + errorOf(s), 0) /
        choiceStrands.size
      : null,
    overallError: errors.at(-1)!,
    strandError:
      strands.reduce(
        (sum, strand) =>
          sum + Math.abs(strandLevel(frontier, strand) - options.level),
        0,
      ) / strands.length,
    worstOverestimate: Math.max(
      0,
      ...strands.map((strand) => strandLevel(frontier, strand) - options.level),
    ),
    toPlace,
    choiceShare: choices / PLACEMENT_ATTEMPTS,
  };
}

/** Learners from below kindergarten to grade 8.5, each starting from an age
 * two grades below, at, or two grades above their true level. */
export function simulatePlacement(options: {
  catalog: readonly TemplateMetadata[];
  guessOf: (templateId: string) => number;
  seeds?: readonly number[];
  /** Scripted opener table; defaults to the production one. */
  openers?: OpenerSlots;
}) {
  const { catalog, guessOf, openers } = options;
  const runs: Run[] = [];
  for (const level of [-0.5, 0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5])
    for (const offset of [-2, 0, 2])
      for (const seed of options.seeds ?? [1, 2, 3, 4, 5, 6]) {
        const start = Math.max(0, Math.min(12, Math.round(level) + offset));
        runs.push(place({ level, start, seed, catalog, guessOf, openers }));
      }
  const mean = (pick: (run: Run) => number | null) => {
    const values = runs.map(pick).filter((value) => value !== null);
    const total = values.reduce((sum, value) => sum + value, 0);
    return Math.round((total / values.length) * 1000) / 1000;
  };
  return {
    /** Per learner, in a fixed order, so two catalogs or estimators pair up. */
    runs,
    learners: runs.length,
    overallError: mean((run) => run.overallError),
    strandError: mean((run) => run.strandError),
    worstOverestimate: mean((run) => run.worstOverestimate),
    choiceStrandError: mean((run) => run.choiceStrandError),
    toPlace: mean((run) => run.toPlace),
    choiceShare: mean((run) => run.choiceShare),
  };
}

/** Two placements of the same synthetic learners, before and after a change.
 * Each learner's answers depend only on the learner and the item (common
 * random numbers), so the per-learner differences after − before measure the
 * change.
 * Bounds come from those differences' own standard error, never from a
 * hand-set constant, so the comparisons stay meaningful as the catalog grows.
 * `bound` is how many standard errors `noWorse` allows: 2 for one comparison
 * read alone; a test that reads several together passes a wider one. */
export function paired(
  before: readonly Run[],
  after: readonly Run[],
  pick: (run: Run) => number | null,
  bound = 2,
) {
  const differences: number[] = [];
  before.forEach((run, i) => {
    const a = pick(after[i]!),
      b = pick(run);
    if (a !== null && b !== null) differences.push(a - b);
  });
  const n = differences.length;
  const mean = differences.reduce((sum, d) => sum + d, 0) / n;
  const variance =
    differences.reduce((sum, d) => sum + (d - mean) ** 2, 0) / (n - 1);
  const se = Math.sqrt(variance / n);
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return {
    n,
    mean: round(mean),
    se: round(se),
    /** One-sided, about 98% at the default bound: the change is not
     * detectably worse. */
    noWorse: mean <= bound * se,
    /** One-sided, about 98%: the change is detectably better. */
    better: mean + 2 * se < 0,
  };
}
