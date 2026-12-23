import { shuffle } from "./distribution-practice";
import {
  MAX_EXPRESSION_LENGTH,
  lineTex,
  parseLine,
  type ParseOptions,
} from "./expression";
import {
  MAX_WORK_RESPONSE_LENGTH,
  MAX_WORK_ROWS,
  NUMBER_FIELD_LENGTH,
  checkEntry,
  fieldText,
  gradeStructuredWork,
  gradingFits,
  normalizeStructuredWork,
  responseBudget,
  structuralProblem,
  structuredWorkResponseSchema,
  type FieldRule,
  type Move,
  type StructuredWorkResponse,
  type WorkBank,
  type WorkField,
  type WorkGrading,
  type WorkRow,
  type WorkToken,
} from "./structured-work";
import { defineAxis, type Random } from "./variation/axes";
import type { Surface } from "./variation/compose";

/**
 * Builders shared by the structured-work families. A family computes one
 * exact model (the givens and a worked path through them) and renders it in
 * one of three modes; these builders turn that path into the public
 * response, the private rule and the answer key, and refuse any key the
 * rule would not credit.
 */

/** Build every field, fill in some, or order given steps. */
export const workModeAxis = defineAxis(
  "mode",
  ["build", "fill", "order"] as const,
  { legacy: "build", weights: [3, 2, 1] },
);
/** Families whose rows are independent values: no ordering. */
export const workModeAxisNoOrder = defineAxis(
  "mode",
  ["build", "fill"] as const,
  { legacy: "build", weights: [3, 2] },
);
export type WorkMode = "build" | "fill" | "order";

/** TeX of a line in input syntax, e.g. "3(x+2)=18" → "3\left(x+2\right)=18". */
export function tex(line: string, options: ParseOptions): string {
  const parsed = parseLine(line, options);
  if (!parsed.ok)
    throw new Error(`Line does not parse: ${line} (${parsed.error})`);
  return lineTex(parsed.line)
    .replace(/\\left\(/g, "(")
    .replace(/\\right\)/g, ")");
}

function finish(
  response: StructuredWorkResponse,
  grading: WorkGrading,
  answer: string,
): {
  response: StructuredWorkResponse;
  workGrading: WorkGrading;
  answer: string;
} {
  const problem = structuralProblem(response);
  if (problem) throw new Error(problem);
  if (!gradingFits(response, grading)) throw new Error("Rule does not fit");
  if (normalizeStructuredWork(response, answer) !== answer)
    throw new Error(`Answer key is not canonical: ${answer}`);
  if (!gradeStructuredWork(response, grading, answer))
    throw new Error(`Answer key is not credited: ${answer}`);
  return { response, workGrading: grading, answer };
}

/* -------------------------------------------------------- derivations */

export interface DerivationModel {
  /** The equation, inequality or formula to start from, in input syntax. */
  start: string;
  variable: string;
  line: ParseOptions;
  /** The reason bank: every option and the move it names (null: none). */
  reasons: { id: string; label: string; move: Move | null }[];
  /** One valid path: each line and its reason's id. */
  path: [line: string, reason: string][];
  solution: string[];
  positive?: string[];
  /** Longest entry of a line. */
  maxLength?: number;
  /** The lines are inequalities (keypad display only). */
  inequality?: boolean;
}
/** Fill-in patterns: name every reason, or work alternate lines. */
export type DerivationFill = "reasons" | "alternate";

export function derivationWork(
  m: DerivationModel,
  mode: WorkMode,
  fill: DerivationFill,
  r: Random,
  label: string,
) {
  const bank: WorkBank = {
    id: "reasons",
    label: "Reason",
    options: m.reasons.map(({ id, label }) => ({ id, label })),
  };
  const moves = Object.fromEntries(
    m.reasons.flatMap((x) => (x.move ? [[x.id, x.move] as const] : [])),
  );
  const lineField = (given?: string): WorkField => ({
    kind: "expression",
    label: "Line",
    variables: [...m.line.variables],
    relations: true,
    ...(m.inequality ? { inequality: true } : {}),
    ...(m.line.compound ? { compound: true } : {}),
    ...(m.line.powers ? { powers: true } : {}),
    maxLength: m.maxLength ?? 24,
    ...(given !== undefined ? { given } : {}),
  });
  const reasonField = (given?: string): WorkField => ({
    kind: "choice",
    label: "Reason",
    bank: "reasons",
    ...(given !== undefined ? { given } : {}),
  });
  const grading: WorkGrading = {
    mode: "derivation",
    variable: m.variable,
    start: m.start,
    moves,
    solution: m.solution,
    ...(m.positive ? { positive: m.positive } : {}),
    line: m.line,
  };
  const startTex = `$${tex(m.start, m.line)}$`;
  const n = m.path.length;
  if (mode === "build") {
    const response: StructuredWorkResponse = {
      kind: "structured-work",
      label,
      layout: "steps",
      mode,
      start: startTex,
      banks: [bank],
      rows: [{ id: "r1", fields: [lineField(), reasonField()] }],
      open: { max: Math.min(5, Math.max(2, n + 1)) },
    };
    return finish(response, grading, JSON.stringify(m.path));
  }
  if (mode === "fill") {
    // "alternate": counting back from the last line, every other row is
    // given; the last line is always the learner's.
    const givenRow = (i: number) =>
      fill === "alternate" && (n - 1 - i) % 2 === 1;
    const rows: WorkRow[] = m.path.map(([line, reason], i) => ({
      id: `r${i + 1}`,
      fields:
        fill === "reasons"
          ? [lineField(line), reasonField()]
          : givenRow(i)
            ? [lineField(line), reasonField(reason)]
            : [lineField(), reasonField()],
    }));
    const answer = JSON.stringify(
      m.path.map(([line, reason], i) =>
        fill === "reasons"
          ? ["", reason]
          : givenRow(i)
            ? ["", ""]
            : [line, reason],
      ),
    );
    return finish(
      {
        kind: "structured-work",
        label,
        layout: "steps",
        mode,
        start: startTex,
        banks: [bank],
        rows,
      },
      grading,
      answer,
    );
  }
  // Order: every row given, shown shuffled; the key is the worked order.
  const rows: WorkRow[] = m.path.map(([line, reason], i) => ({
    id: `r${i + 1}`,
    fields: [lineField(line), reasonField(reason)],
  }));
  const orderResponse = (shown: WorkRow[]): StructuredWorkResponse => ({
    kind: "structured-work",
    label,
    layout: "steps",
    mode,
    start: startTex,
    banks: [bank],
    rows: shown,
  });
  const { shown, key } = shuffledRows(r, rows, (shown) =>
    gradeStructuredWork(
      orderResponse(shown),
      grading,
      JSON.stringify(shown.map((x) => x.id)),
    ),
  );
  return finish(
    {
      kind: "structured-work",
      label,
      layout: "steps",
      mode,
      start: startTex,
      banks: [bank],
      rows: shown,
    },
    grading,
    key,
  );
}

/** Rows shown out of order, renumbered r1, r2, … in the order shown so
 * their ids say nothing about the answer; the key is the worked order. */
function shuffledRows(
  r: Random,
  rows: WorkRow[],
  /** True when the rows as shown (display ids in shown order) already
   * earn credit: some given lines may be swapped, so the shown order must
   * be no valid order at all, not only different from the key. */
  creditedAsShown: (shown: WorkRow[]) => boolean,
): { shown: WorkRow[]; key: string } {
  const renumber = (order: WorkRow[]) => {
    const display = new Map(order.map((x, j) => [x.id, `r${j + 1}`]));
    return {
      shown: order.map((x) => ({ ...x, id: display.get(x.id)! })),
      key: JSON.stringify(rows.map((x) => display.get(x.id)!)),
    };
  };
  for (let i = 0; i < 60; i++) {
    const out = renumber(shuffle(r, [...rows]));
    if (!creditedAsShown(out.shown)) return out;
  }
  throw new Error("Need three retry: no unsolved order to show");
}

/* ------------------------------------------------------------- proofs */

export interface ProofModel {
  statements: { id: string; label: string }[];
  reasons: { id: string; label: string }[];
  /** statement → reason → alternative prerequisite sets. */
  claims: Record<string, Record<string, string[][]>>;
  goal: string;
  goalTex: string;
  /** One valid proof: [statement, reason] per line. */
  path: [statement: string, reason: string][];
}

export function proofWork(
  m: ProofModel,
  mode: WorkMode,
  r: Random,
  label: string,
) {
  const banks: WorkBank[] = [
    { id: "statements", label: "Statement", options: m.statements },
    { id: "reasons", label: "Reason", options: m.reasons },
  ];
  const field = (
    bank: "statements" | "reasons",
    given?: string,
  ): WorkField => ({
    kind: "choice",
    label: bank === "statements" ? "Statement" : "Reason",
    bank,
    ...(given !== undefined ? { given } : {}),
  });
  const grading: WorkGrading = {
    mode: "proof",
    goal: m.goal,
    claims: m.claims,
  };
  const base = {
    kind: "structured-work" as const,
    label,
    layout: "proof" as const,
    goal: m.goalTex,
    banks,
  };
  const rows = (make: (s: string, reason: string, i: number) => WorkField[]) =>
    m.path.map(([s, reason], i) => ({
      id: `r${i + 1}`,
      fields: make(s, reason, i),
    }));
  if (mode === "build")
    return finish(
      {
        ...base,
        mode,
        rows: rows(() => [field("statements"), field("reasons")]),
      },
      grading,
      JSON.stringify(m.path),
    );
  if (mode === "fill") {
    // Statements are given; about half the reasons, never all and never
    // none, are the learner's. Given statements keep every line's support
    // fixed, so one wrong reason never breaks another line.
    const n = m.path.length;
    const blank = new Set<number>();
    const want = Math.max(2, Math.ceil(n / 2));
    const order = shuffle(r, [...Array(n).keys()]);
    for (const i of order) if (blank.size < want) blank.add(i);
    return finish(
      {
        ...base,
        mode,
        rows: rows((s, reason, i) => [
          field("statements", s),
          blank.has(i) ? field("reasons") : field("reasons", reason),
        ]),
      },
      grading,
      JSON.stringify(
        m.path.map(([, reason], i) => ["", blank.has(i) ? reason : ""]),
      ),
    );
  }
  const given = rows((s, reason) => [
    field("statements", s),
    field("reasons", reason),
  ]);
  const { shown, key } = shuffledRows(r, given, (shown) =>
    gradeStructuredWork(
      { ...base, mode, rows: shown },
      grading,
      JSON.stringify(shown.map((x) => x.id)),
    ),
  );
  return finish({ ...base, mode, rows: shown }, grading, key);
}

/* ------------------------------------------------------------- fields */

export interface FieldStep {
  label: string;
  kind: "number" | "expression";
  /** Expected value in input syntax. */
  value: string;
  /** Number: require a fraction a/b. Expression: "identity" or "sides". */
  fraction?: boolean;
  match?: "identity" | "sides";
  unit?: string;
  variables?: string[];
  relations?: boolean;
  inequality?: boolean;
  maxLength?: number;
}

/** Steps of one number or one expression each. For two fields in a step, a
 * choice from a bank, powers, compound or expanded entries, or blanks
 * inside written lines, call `stepsWork` below. */
export function fieldsWork(
  steps: FieldStep[],
  mode: "build" | "fill",
  r: Random,
  label: string,
) {
  return stepsWork(
    steps.map((s) => ({
      label: s.label,
      fields: [
        s.kind === "number"
          ? {
              kind: "number",
              caption: "Number",
              value: s.value,
              unit: s.unit,
              fraction: s.fraction,
              maxLength: s.maxLength,
            }
          : {
              kind: "expression",
              caption: s.relations ? "Inequality or equation" : "Expression",
              value: s.value,
              match: s.match,
              variables: s.variables,
              relations: s.relations,
              inequality: s.inequality,
              maxLength: s.maxLength,
            },
      ],
    })),
    mode,
    r,
    label,
  );
}

/* -------------------------------------------------------- mixed steps */

/** A number the learner types: a whole number, decimal or fraction. */
export interface NumberStepField {
  kind: "number";
  /** Names the entry for a screen reader and as its caption. */
  caption: string;
  /** The expected value as it is typed: "-3", "0.25", "7/2". */
  value: string;
  /** Written after the entry, e.g. "cm". */
  unit?: string;
  /** The entry must be written as a fraction a/b. */
  fraction?: boolean;
  /** The longest entry: 16 characters unless set, at most 32. */
  maxLength?: number;
}
/** An expression, equation or inequality the learner types. */
export interface ExpressionStepField {
  kind: "expression";
  caption: string;
  /** The expected value as it is typed, without spaces: "2x+6", "y=3x-1".
   * A compound value joins its parts with " or ": "x<-3 or x>5". */
  value: string;
  /** "identity" (the default): the same expression. "sides": the same
   * relation read from either side, so -3>x is credited for x<-3. */
  match?: "identity" | "sides";
  /** The letters the entry may use. */
  variables?: string[];
  /** The entry is a relation (=, <, >, ≤ or ≥). */
  relations?: boolean;
  /** The relation is an inequality (the keypad shows <, >, ≤ and ≥). */
  inequality?: boolean;
  /** Parts may be joined by "or". The grader (fieldMatches) decides whether
   * the parts may come in either order. */
  compound?: boolean;
  /** ^ powers may be typed. */
  powers?: boolean;
  /** The entry must be a sum of single terms: a product still to multiply
   * out earns nothing. */
  expanded?: boolean;
  /** The longest entry: 24 characters unless set, at most 32. */
  maxLength?: number;
}
/** One option chosen from a bank. */
export interface ChoiceStepField {
  kind: "choice";
  caption: string;
  /** The id of a bank in `options.banks`. */
  bank: string;
  /** The ids of the options that earn credit. The first is the printed key. */
  accept: string[];
}
export type StepField = NumberStepField | ExpressionStepField | ChoiceStepField;
export interface WorkStep {
  /** What the step finds, e.g. "Zeros of the product". Read in the answer
   * and in the feedback ("Step 2: check …") even when a diagram draws the
   * work as lines. */
  label: string;
  /** One field, or two side by side. */
  fields: StepField[];
}
export interface StepsOptions {
  /** The banks the choice fields name: at most 3, each of 2 to 12 options.
   * A bank's id is 1 to 10 lowercase letters; an option's id is 1 or 2
   * lowercase letters or digits. */
  banks?: WorkBank[];
  /** Draw the work as written lines with the blanks inside them, in place
   * of the list of steps. `{ text }` is printed (mathematics in $…$),
   * `{ field: [step, field] }` (both counted from 0) is the blank of that
   * field, and `{ echo: [step, field] }` shows that entry again as it is
   * typed. Write each "=" as a token of its own: a long line wraps there
   * and the signs line up. At most 6 lines of 12 tokens. */
  lines?: WorkToken[][];
}

const EXPRESSION_FIELD_LENGTH = 24;
const limit = (what: string): never => {
  throw new Error(`Work limit: ${what}`);
};
const where = (i: number, f: StepField) => `step ${i + 1} "${f.caption}"`;
const stepField = (f: StepField, given: boolean): WorkField =>
  f.kind === "choice"
    ? {
        kind: "choice",
        label: f.caption,
        bank: f.bank,
        ...(given ? { given: f.accept[0]! } : {}),
      }
    : f.kind === "number"
      ? {
          kind: "number",
          label: f.caption,
          ...(f.unit ? { unit: f.unit } : {}),
          ...(f.maxLength ? { maxLength: f.maxLength } : {}),
          ...(given ? { given: f.value } : {}),
        }
      : {
          kind: "expression",
          label: f.caption,
          variables: f.variables ?? [],
          ...(f.relations ? { relations: true } : {}),
          ...(f.inequality ? { inequality: true } : {}),
          ...(f.compound ? { compound: true } : {}),
          ...(f.powers ? { powers: true } : {}),
          maxLength: f.maxLength ?? EXPRESSION_FIELD_LENGTH,
          ...(given ? { given: f.value } : {}),
        };
const stepRule = (f: StepField): FieldRule =>
  f.kind === "choice"
    ? { kind: "choice", accept: f.accept }
    : f.kind === "number"
      ? {
          kind: "number",
          value: f.value,
          ...(f.fraction ? { fraction: true } : {}),
        }
      : {
          kind: "expression",
          value: f.value,
          match: f.match ?? "identity",
          ...(f.expanded ? { expanded: true } : {}),
        };
const stepKey = (f: StepField) =>
  f.kind === "choice" ? f.accept[0]! : f.value;

/** The lines of a diagram for these steps. Every field has one place on a
 * line. The protocol lets a diagram place learner fields only, so a field
 * given in a fill-in is printed where its blank would be. */
function stepLines(
  steps: WorkStep[],
  lines: WorkToken[][],
  response: StructuredWorkResponse,
): WorkToken[][] {
  steps.forEach((s, i) =>
    s.fields.forEach((f) => {
      if (f.kind === "choice")
        throw new Error(
          `Work lines: a written line holds no choice, and ${where(i, f)} is one. Use plain steps for a problem with a bank`,
        );
      if (f.kind === "expression")
        throw new Error(
          `Work lines: the page marks each blank on a line as a number, and ${where(i, f)} is an expression. Print the letters and signs and ask for the numbers`,
        );
    }),
  );
  const field = ([i, j]: [number, number]) => {
    const f = steps[i]?.fields[j];
    if (!f)
      throw new Error(
        `Work lines: a line names step ${i + 1} field ${j + 1}, which does not exist`,
      );
    return f;
  };
  const placed = new Set<string>();
  for (const line of lines)
    for (const t of line) {
      if ("echo" in t) field(t.echo);
      if (!("field" in t)) continue;
      const f = field(t.field);
      const key = t.field.join(":");
      if (placed.has(key))
        throw new Error(
          `Work lines: ${where(t.field[0], f)} is placed twice. Use { echo } to show an entry again`,
        );
      placed.add(key);
    }
  steps.forEach((s, i) =>
    s.fields.forEach((f, j) => {
      if (!placed.has(`${i}:${j}`))
        throw new Error(
          `Work lines: every field needs a place on a line, and ${where(i, f)} has none`,
        );
    }),
  );
  const printed = ([i, j]: [number, number]): WorkToken | null => {
    const shown = response.rows[i]!.fields[j]!;
    return shown.given === undefined
      ? null
      : { text: fieldText(response, shown, "") };
  };
  return lines.map((line) =>
    line.map(
      (t) =>
        ("field" in t ? printed(t.field) : "echo" in t ? printed(t.echo) : t) ??
        t,
    ),
  );
}

/**
 * Written work as fixed steps of mixed fields: the one builder for a
 * problem whose steps hold numbers, typed expressions and choices from a
 * bank. It returns the public response, the private rule and the answer
 * key, ready for `workSurface`.
 *
 * A step holds one field or two. The answer key is one array a step with
 * one string a field: `[["-3","5"],["b"],["x<-3 or x>5"]]`. Every field is
 * marked by its own rule, a wrong field fails only its own step, and credit
 * needs every step.
 *
 *     const built = stepsWork(
 *       [
 *         {
 *           label: "Zeros of $x^2-2x-15$",
 *           fields: [
 *             { kind: "number", caption: "Smaller zero", value: "-3", maxLength: 6 },
 *             { kind: "number", caption: "Greater zero", value: "5", maxLength: 6 },
 *           ],
 *         },
 *         {
 *           label: "Sign of the product between the zeros",
 *           fields: [{ kind: "choice", caption: "Sign", bank: "sign", accept: ["b"] }],
 *         },
 *         {
 *           label: "Solution of $x^2-2x-15>0$",
 *           fields: [
 *             {
 *               kind: "expression",
 *               caption: "Inequality",
 *               value: "x<-3 or x>5",
 *               match: "sides",
 *               variables: ["x"],
 *               relations: true,
 *               inequality: true,
 *               compound: true,
 *             },
 *           ],
 *         },
 *       ],
 *       axes.mode, // "build" or "fill"
 *       r,
 *       "Your work",
 *       {
 *         banks: [
 *           {
 *             id: "sign",
 *             label: "Sign",
 *             options: [
 *               { id: "a", label: "Positive" },
 *               { id: "b", label: "Negative" },
 *               { id: "c", label: "Zero" },
 *             ],
 *           },
 *         ],
 *       },
 *     );
 *     return workSurface(built, { prompt, hint, explanation });
 *
 * Blanks inside a written line, "tan θ = [ ] √ [ ] ÷ [ ]", are a diagram
 * of lines over the same steps (key `[["2","3"],["3"]]`):
 *
 *     stepsWork(
 *       [
 *         {
 *           label: "Numerator of $\\tan\\theta$",
 *           fields: [
 *             { kind: "number", caption: "Whole number", value: "2", maxLength: 4 },
 *             { kind: "number", caption: "Number under the root", value: "3", maxLength: 4 },
 *           ],
 *         },
 *         {
 *           label: "Denominator of $\\tan\\theta$",
 *           fields: [{ kind: "number", caption: "Denominator", value: "3", maxLength: 4 }],
 *         },
 *       ],
 *       "build",
 *       r,
 *       "Your work",
 *       {
 *         lines: [
 *           [
 *             { text: "$\\tan\\theta$" },
 *             { text: "=" },
 *             { field: [0, 0] },
 *             { text: "√" },
 *             { field: [0, 1] },
 *             { text: "÷" },
 *             { field: [1, 0] },
 *           ],
 *         ],
 *       },
 *     );
 *
 * With lines the page draws only the lines, so every field needs a place on
 * one, every field is a number (the page marks each blank as a number) and
 * no field is a choice: a problem with a bank uses plain steps.
 *
 * Mode "fill" gives one early step whole (two of five or more) and always
 * asks for the last step, so it needs two steps or more. With lines a given
 * step's values are printed where its blanks would be.
 *
 * Limits, each thrown as an error that names it ("Work limit: …"):
 * - 1 to 6 steps, 1 or 2 fields a step;
 * - an entry holds at most 32 characters: `maxLength` is 16 for a number
 *   and 24 for an expression unless set, and each key must fit its field;
 * - the whole answer as JSON holds 200 characters with every entry at its
 *   longest. A field costs its `maxLength` + 2 (a choice 4), a second field
 *   1 more, a step 2 more, the answer 2 and 1 between steps. Four steps of
 *   two expressions at 24 do not fit: set `maxLength` near the longest
 *   reasonable entry;
 * - a bank holds 2 to 12 options.
 * A key that is not written the way an entry is stored ("x < 5" for "x<5")
 * and anything else the protocol refuses throw as well.
 */
export function stepsWork(
  steps: WorkStep[],
  mode: "build" | "fill",
  r: Random,
  label: string,
  options: StepsOptions = {},
) {
  const banks = options.banks ?? [];
  const n = steps.length;
  if (n < 1 || n > MAX_WORK_ROWS)
    limit(`a response holds 1 to ${MAX_WORK_ROWS} steps, not ${n}`);
  steps.forEach((s, i) => {
    if (s.fields.length < 1 || s.fields.length > 2)
      limit(
        `a step holds 1 or 2 fields, and step ${i + 1} has ${s.fields.length}`,
      );
  });
  for (const b of banks)
    if (b.options.length < 2 || b.options.length > 12)
      limit(
        `a bank holds 2 to 12 options, and "${b.id}" has ${b.options.length}`,
      );
  // Fill-ins give one or two early steps and keep the last ones blank.
  const given = new Set<number>();
  if (mode === "fill") {
    const count = n >= 5 ? 2 : 1;
    const pool = shuffle(r, [...Array(Math.max(1, n - 2)).keys()]);
    for (const i of pool.slice(0, count)) given.add(i);
  }
  const rows = (isGiven: (i: number) => boolean): WorkRow[] =>
    steps.map((s, i) => ({
      id: `r${i + 1}`,
      label: s.label,
      fields: s.fields.map((f) => stepField(f, isGiven(i))),
    }));
  // The same steps with every field asked for: what the keys and the
  // longest answer are checked against, so a limit fails in either mode.
  const blank: StructuredWorkResponse = {
    kind: "structured-work",
    label,
    layout: "steps",
    mode: "build",
    banks,
    rows: rows(() => false),
  };
  steps.forEach((s, i) =>
    s.fields.forEach((f, j) => {
      if (f.kind === "choice") {
        const bank = banks.find((b) => b.id === f.bank);
        if (!bank)
          throw new Error(
            `Work step: ${where(i, f)} names the bank "${f.bank}", which options.banks does not hold`,
          );
        if (
          !f.accept.length ||
          !f.accept.every((id) => bank.options.some((o) => o.id === id))
        )
          throw new Error(
            `Work step: ${where(i, f)} must accept one or more options of the bank "${f.bank}"`,
          );
        return;
      }
      const room =
        f.maxLength ??
        (f.kind === "number" ? NUMBER_FIELD_LENGTH : EXPRESSION_FIELD_LENGTH);
      if (room > MAX_EXPRESSION_LENGTH)
        limit(
          `an entry holds at most ${MAX_EXPRESSION_LENGTH} characters, and ${where(i, f)} asks for ${room}`,
        );
      if (f.value.length > room)
        limit(
          `an entry holds at most ${MAX_EXPRESSION_LENGTH} characters and ${where(i, f)} holds ${room}, but its key "${f.value}" has ${f.value.length}`,
        );
      const entry = checkEntry(blank, blank.rows[i]!.fields[j]!, f.value);
      if (!entry.ok)
        throw new Error(
          `Work key: ${where(i, f)} cannot be entered as "${f.value}" (${entry.error})`,
        );
      if (entry.value !== f.value)
        throw new Error(
          `Work key: write the key of ${where(i, f)} as "${entry.value}", not "${f.value}"`,
        );
    }),
  );
  const longest = responseBudget(blank);
  if (longest > MAX_WORK_RESPONSE_LENGTH)
    limit(
      `the whole answer as JSON holds ${MAX_WORK_RESPONSE_LENGTH} characters, and with every entry at its longest this one needs ${longest}. Set a shorter maxLength or ask for fewer entries`,
    );
  const response: StructuredWorkResponse = {
    kind: "structured-work",
    label,
    layout: "steps",
    mode,
    banks,
    rows: rows((i) => given.has(i)),
  };
  if (options.lines)
    response.diagram = {
      kind: "lines",
      lines: stepLines(steps, options.lines, response),
    };
  const valid = structuredWorkResponseSchema.safeParse(response);
  if (!valid.success) {
    const issue = valid.error.issues[0]!;
    const path = issue.path.join(".");
    throw new Error(
      `Work response is not valid: ${path ? `${path}: ` : ""}${issue.message}`,
    );
  }
  const grading: WorkGrading = {
    mode: "fields",
    fields: steps.map((s, i) =>
      s.fields.map((f) => (given.has(i) ? null : stepRule(f))),
    ),
  };
  return finish(
    response,
    grading,
    JSON.stringify(
      steps.map((s, i) =>
        s.fields.map((f) => (given.has(i) ? "" : stepKey(f))),
      ),
    ),
  );
}

/** Surface parts every structured family shares. */
export function workSurface(
  built: ReturnType<typeof fieldsWork>,
  s: { prompt: string; hint: string; explanation: string[] } & Partial<Surface>,
): Surface {
  return {
    ...s,
    response: built.response,
    answer: built.answer,
    workGrading: built.workGrading,
  };
}
