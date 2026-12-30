/**
 * Every number in the reward economy (docs/rewards.md), as one typed,
 * validated, frozen registry. Nothing in the economy uses a number that is
 * not here (`tests/rewards-variables.test.ts` fails if one does).
 *
 * The one unit is the second. A right answer adds seconds to a learner's
 * bank; the market, the studio and games spend them; points, coins and
 * minutes are only ways of showing seconds.
 *
 * Each variable says who may set it:
 *
 * - `adult`: a parent or teacher, in Settings (a class's dials). A policy
 *   gives the value when no adult chose one; it never overrides one.
 * - `experiment`: only a policy (policies.ts).
 * - `fixed`: nobody; the value is the product's.
 *
 * The effective value for a learner is the adults' choice (the strictest,
 * where several classes chose), else their policy's, else the default
 * (`resolveRewardValues`). Every ledger row and session records the policy
 * and the values that produced it (`amp_reward_terms`).
 *
 * `npm run rewards:variables` prints this registry as a table.
 */
import { backToPracticeWords } from "./copy.js";

/** Unit conversions, the only bare numbers the economy's code may use. */
export const SECONDS_PER_MINUTE = 60;
export const MS_PER_SECOND = 1000;
export const DAYS_PER_WEEK = 7;
/** Room for the request around a game's save (its JSON is at most the
 * kit's `SAVE_MAX_BYTES`). */
export const BYTES_PER_KILOBYTE = 1024;
/** How finely the adults' report rounds: minutes to a tenth, a share to a
 * thousandth. Display only. */
export const REPORT_MINUTE_STEPS = 10;
export const REPORT_SHARE_STEPS = 1000;

export type Setter = "adult" | "experiment" | "fixed";
export type Unit =
  | "seconds"
  | "seconds per minute"
  | "minutes"
  | "bank seconds per second"
  | "times"
  | "share"
  | "count"
  | "per second"
  | "choice"
  | "yes or no"
  | "weekdays";

/** Several classes' adults chose: which choice holds. */
type Strictest<T> =
  /** The smallest number (`null`, "none", is the largest). */
  | "lowest"
  /** The largest number. */
  | "highest"
  /** The earliest in this list. */
  | readonly T[];

type Common<T> = {
  readonly unit: Unit;
  readonly setBy: Setter;
  /** One plain line. */
  readonly description: string;
  readonly default: T;
  /** False: registered, read by no rule yet (docs/rewards.md says why). */
  readonly inEffect: boolean;
  /** Adult-settable: what an adult sees, and how several choices combine. */
  readonly adult?: {
    readonly label: string;
    readonly words: (value: T) => string;
    readonly strictest: Strictest<T>;
  };
  /** Stored as a class's own setting (its schedule and switch), not a dial:
   * a policy never sets it and the terms don't carry it. */
  readonly classSetting?: true;
};
export type IntegerVariable = Common<number | null> & {
  readonly type: "integer";
  readonly min: number;
  readonly max: number;
  /** `null` is allowed and means `noneMeans`. */
  readonly noneMeans?: string;
};
export type NumberVariable = Common<number> & {
  readonly type: "number";
  readonly min: number;
  readonly max: number;
};
export type ChoiceVariable = Common<string> & {
  readonly type: "choice";
  readonly allowed: readonly string[];
};
export type BooleanVariable = Common<boolean> & { readonly type: "boolean" };
export type WeekdaysVariable = Common<readonly number[]> & {
  readonly type: "weekdays";
};
export type RewardVariable =
  | IntegerVariable
  | NumberVariable
  | ChoiceVariable
  | BooleanVariable
  | WeekdaysVariable;

const minutes = (seconds: number) => {
  const whole = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  if (!whole) return `${rest} ${rest === 1 ? "second" : "seconds"}`;
  const head = `${whole} ${whole === 1 ? "minute" : "minutes"}`;
  return rest ? `${head} ${rest} ${rest === 1 ? "second" : "seconds"}` : head;
};
/** Seconds in an adult's words: "1 minute", "1 minute 30 seconds". */
export const durationWords = minutes;

export const earnBases = ["right-answers", "active-time"] as const;
export type EarnBasis = (typeof earnBases)[number];
export const displayUnits = ["points", "minutes", "coins"] as const;
export type DisplayUnit = (typeof displayUnits)[number];
export const marketOpenings = ["always", "after-practice", "days"] as const;
export type MarketOpening = (typeof marketOpenings)[number];

/** The registry, in the order the table prints it. */
const definitions = {
  "rewards.switch": {
    type: "boolean",
    unit: "yes or no",
    setBy: "adult",
    default: false,
    inEffect: true,
    classSetting: true,
    description:
      "Rewards for a class, a family or someone learning for themselves: its adult's choice, else as that kind of account starts (settings.ts): a family's own children and someone learning for themselves on, a school's class off.",
    adult: {
      label: "Rewards",
      words: (on: boolean) => (on ? "Rewards are on" : "Rewards are off"),
      strictest: [false, true],
    },
  },
  "rewards.offered": {
    type: "boolean",
    unit: "yes or no",
    setBy: "experiment",
    default: true,
    inEffect: true,
    description:
      "Whether the policy gives rewards at all. No: practice is exactly as it is without rewards.",
  },
  "earn.basis": {
    type: "choice",
    unit: "choice",
    setBy: "adult",
    allowed: earnBases,
    default: "right-answers",
    inEffect: true,
    description:
      "What earns time: each right answer, or each minute of active practice.",
    adult: {
      label: "What earns time",
      words: (basis: string) =>
        basis === "active-time" ? "Minutes of practice" : "Right answers",
      // Right answers ask more of a child than time does.
      strictest: earnBases,
    },
  },
  "earn.secondsPerRightAnswer": {
    type: "integer",
    unit: "seconds",
    setBy: "adult",
    default: 60,
    min: 10,
    max: 1000,
    inEffect: true,
    description: "Seconds a right answer adds to the bank.",
    adult: {
      label: "One right answer earns",
      words: (seconds: number | null) =>
        `One right answer earns ${minutes(seconds ?? 0)} of play`,
      strictest: "lowest",
    },
  },
  "earn.secondsPerActiveMinute": {
    type: "integer",
    unit: "seconds per minute",
    setBy: "adult",
    default: 60,
    min: 10,
    max: 1000,
    inEffect: true,
    description:
      "Seconds a minute of active practice adds to the bank, when that is what earns.",
    adult: {
      label: "One minute of practice earns",
      words: (seconds: number | null) =>
        `One minute of practice earns ${minutes(seconds ?? 0)} of play`,
      strictest: "lowest",
    },
  },
  "earn.retryBonusSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "experiment",
    default: 0,
    min: 0,
    max: 600,
    inEffect: true,
    description:
      "Seconds added for a right answer whose previous answer on the same skill was a miss.",
  },
  "earn.difficultyWeight": {
    type: "number",
    unit: "times",
    setBy: "experiment",
    default: 0,
    min: 0,
    max: 2,
    inEffect: false,
    description:
      "How much more a harder problem earns, relative to the learner's level. Not yet in effect: the answer path has no sound measure.",
  },
  "bank.entrySeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "adult",
    default: 600,
    min: 0,
    max: 3600,
    inEffect: true,
    description: "Seconds the bank must hold before the market opens.",
    adult: {
      label: "Needed before playing",
      words: (seconds: number | null) =>
        seconds
          ? `The market opens with ${minutes(seconds)} saved`
          : "The market opens with any time saved",
      strictest: "highest",
    },
  },
  "bank.maxSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "experiment",
    default: null,
    min: 600,
    max: 360_000,
    noneMeans: "no limit",
    inEffect: true,
    description:
      "The most the bank can hold; earning past it adds nothing. None: no limit.",
  },
  "limit.dailySeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "adult",
    default: null,
    min: 60,
    max: 14_400,
    noneMeans: "no daily limit",
    inEffect: true,
    description:
      "The most seconds a learner may spend in their day, across visits. None: no daily limit.",
    adult: {
      label: "Daily limit",
      words: (seconds: number | null) =>
        seconds === null
          ? "No daily limit"
          : `At most ${minutes(seconds)} of play a day`,
      strictest: "lowest",
    },
  },
  "burn.hub": {
    type: "number",
    unit: "bank seconds per second",
    setBy: "experiment",
    default: 0.25,
    min: 0,
    max: 4,
    inEffect: true,
    description: "How fast the bank runs down in the market's hub.",
  },
  "burn.studio": {
    type: "number",
    unit: "bank seconds per second",
    setBy: "experiment",
    default: 0.25,
    min: 0,
    max: 4,
    inEffect: true,
    description: "How fast the bank runs down in the avatar studio.",
  },
  "burn.funGame": {
    type: "number",
    unit: "bank seconds per second",
    setBy: "experiment",
    default: 1,
    min: 0,
    max: 4,
    inEffect: true,
    description: "How fast the bank runs down in a just-for-fun game.",
  },
  "burn.mathGame": {
    type: "number",
    unit: "bank seconds per second",
    setBy: "experiment",
    default: 0.5,
    min: 0,
    max: 4,
    inEffect: true,
    description: "How fast the bank runs down in a math game.",
  },
  "price.multiplier": {
    type: "number",
    unit: "times",
    setBy: "experiment",
    default: 1,
    min: 0.1,
    max: 10,
    inEffect: true,
    description:
      "Every item's price is its catalog price in seconds times this, rounded.",
  },
  "display.unit": {
    type: "choice",
    unit: "choice",
    setBy: "experiment",
    allowed: displayUnits,
    default: "points",
    inEffect: true,
    description: "How a learner sees their bank: points, minutes or coins.",
  },
  "display.pointsPerSecond": {
    type: "number",
    unit: "per second",
    setBy: "experiment",
    default: 1,
    min: 0.01,
    max: 100,
    inEffect: true,
    description: "Points or coins shown for each second in the bank.",
  },
  "copy.backToPractice": {
    type: "choice",
    unit: "choice",
    setBy: "experiment",
    allowed: backToPracticeWords,
    default: "Earn more",
    inEffect: true,
    description:
      "The words on the market's way back to practice, at the bar's end: it ends the visit and keeps the rest of the bank.",
  },
  "games.problemsAllowed": {
    type: "boolean",
    unit: "yes or no",
    setBy: "adult",
    default: true,
    inEffect: true,
    description:
      "Whether a game may offer math problems. No: a game's ask is answered unavailable, and the game plays on without one.",
    adult: {
      label: "Problems inside games",
      words: (on: boolean) =>
        on ? "Games may ask math problems" : "Games ask no math problems",
      strictest: [false, true],
    },
  },
  "games.maxProblemsPerSession": {
    type: "integer",
    unit: "count",
    setBy: "experiment",
    default: 10,
    min: 0,
    max: 100,
    inEffect: true,
    description:
      "The most problems a game may offer in one visit to it. Past it, a game's ask is answered unavailable.",
  },
  "games.problemMaxSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 900,
    min: 60,
    max: 3600,
    inEffect: true,
    description:
      "The most seconds one problem a game asked for holds the meter stopped. After it, the problem no longer holds the meter or refuses the game's next ask.",
  },
  "games.problemHoldSecondsPerDay": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 1800,
    min: 60,
    max: 14400,
    inEffect: true,
    description:
      "The most seconds problems a game asked for may hold the meter stopped in a learner's day. Past it, a problem no longer stops the meter: its time is away time, then play.",
  },
  "games.unansweredGivenBack": {
    type: "integer",
    unit: "count",
    setBy: "fixed",
    default: 3,
    min: 0,
    max: 100,
    inEffect: true,
    description:
      "Problems closed with no answer that a visit gives back to its cap. Past it, a problem closed with no answer counts toward games.maxProblemsPerSession.",
  },
  "games.awaySecondsPerDay": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 600,
    min: 0,
    max: 7200,
    inEffect: true,
    description:
      "Seconds in a learner's day that a game's page may say the learner is away (paused, hidden, loading) and pay nothing. Past it, away time in an open game is charged at the game's rate. A problem's time is not counted here.",
  },
  "games.idleSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 120,
    min: 30,
    max: 900,
    inEffect: true,
    description:
      "Seconds with no touch, click, key or gamepad in a game before the page pauses it and asks whether the learner is still playing. A game's manifest may ask for longer, up to the kit's limit.",
  },
  "games.secondsPerRightAnswer": {
    type: "integer",
    unit: "seconds",
    setBy: "experiment",
    default: null,
    min: 10,
    max: 1000,
    noneMeans: "the same as earn.secondsPerRightAnswer",
    inEffect: true,
    description:
      "Seconds a right answer given over a paused game adds, in place of earn.secondsPerRightAnswer. None: as in practice. Every guard on an answer's pay applies the same.",
  },
  "games.dailyAwardSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "experiment",
    default: 600,
    min: 0,
    max: 3600,
    inEffect: true,
    description:
      "The most seconds a game's awards may add to a learner's bank in their day. An award past it is refused as capped.",
  },
  "schedule.opens": {
    type: "choice",
    unit: "choice",
    setBy: "adult",
    allowed: marketOpenings,
    default: "always",
    inEffect: true,
    classSetting: true,
    description:
      "When the market may open: any time, after the day's practice, or on set days. Every class's rule must hold.",
    adult: {
      label: "When the market opens",
      words: (opens: string) =>
        opens === "days"
          ? "Only on the days chosen"
          : opens === "after-practice"
            ? "After the day's practice"
            : "Any time",
      strictest: marketOpenings,
    },
  },
  "schedule.practiceAnswers": {
    type: "integer",
    unit: "count",
    setBy: "adult",
    default: 20,
    min: 1,
    max: 500,
    inEffect: true,
    classSetting: true,
    description:
      "Answers in the learner's day before the market opens, when it opens after practice.",
    adult: {
      label: "Answers first",
      words: (n: number | null) => `${n ?? 0} answers first`,
      strictest: "highest",
    },
  },
  "schedule.days": {
    type: "weekdays",
    unit: "weekdays",
    setBy: "adult",
    default: [],
    inEffect: true,
    classSetting: true,
    description:
      "The weekdays the market opens (0 is Sunday, the learner's own zone), when it opens on set days.",
    adult: {
      label: "Market days",
      words: (days: readonly number[]) => `${days.length} days a week`,
      strictest: [],
    },
  },
  "session.checkInSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 15,
    min: 5,
    max: 60,
    inEffect: true,
    description:
      "How often an open market page checks in with what it is doing.",
  },
  "session.lapseSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 45,
    min: 20,
    max: 300,
    inEffect: true,
    description:
      "No check-in for this long: the visit pauses, and the bar's count stops. The gap is still charged in full at the page's last word, up to session.resumeSeconds, when the page returns or the visit closes.",
  },
  "session.resumeSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 120,
    min: 45,
    max: 900,
    inEffect: true,
    description:
      "A return within this long continues the same visit, with no entry minimum. Past it with no check-in, or with no check-in saying the learner is there, the visit is over: a hidden tab keeps nothing alive.",
  },
  "round.graceSeconds": {
    type: "integer",
    unit: "seconds",
    setBy: "fixed",
    default: 20,
    min: 0,
    max: 120,
    inEffect: true,
    description:
      "When time runs out in a game, seconds left for the round to end. Not charged.",
  },
  "integrity.paceSeconds": {
    type: "number",
    unit: "seconds",
    setBy: "experiment",
    default: 2,
    min: 0,
    max: 60,
    inEffect: true,
    description:
      "An answer within this long of the problem (or the last answer) is a guess's pace.",
  },
  "integrity.paceMultiplier": {
    type: "number",
    unit: "times",
    setBy: "experiment",
    default: 0,
    min: 0,
    max: 1,
    inEffect: true,
    description: "What a guess-paced right answer earns, times its usual pay.",
  },
  "integrity.accuracyWindow": {
    type: "integer",
    unit: "count",
    setBy: "experiment",
    default: 10,
    min: 1,
    max: 100,
    inEffect: true,
    description: "How many recent answers the guessing floor reads.",
  },
  "integrity.accuracyMinShare": {
    type: "number",
    unit: "share",
    setBy: "experiment",
    default: 0.2,
    min: 0,
    max: 1,
    inEffect: true,
    description:
      "Below this share right or careful among the recent answers, the guessing floor trips. A miss is careful unless it came at a guess's pace (integrity.paceSeconds): a slow, struggling learner never trips it.",
  },
  "integrity.accuracyMultiplier": {
    type: "number",
    unit: "times",
    setBy: "experiment",
    default: 0,
    min: 0,
    max: 1,
    inEffect: true,
    description:
      "What a right answer earns while the guessing floor trips, times its usual pay. Earning by active time, what new minutes earn while it trips.",
  },
  "integrity.activeMinutesPerAnswer": {
    type: "integer",
    unit: "minutes",
    setBy: "experiment",
    default: 5,
    min: 1,
    max: 60,
    inEffect: true,
    description:
      "Earning by active time, the most practice one answer pays for: the time since the answer before it, up to this. A guess-paced answer pays integrity.paceMultiplier of that. Minutes no answer pays for are never paid.",
  },
} as const satisfies Record<string, RewardVariable>;

type Definitions = typeof definitions;
export type VariableId = keyof Definitions;
type ValueOf<D> = D extends { type: "integer"; noneMeans: string }
  ? number | null
  : D extends { type: "integer" | "number" }
    ? number
    : D extends { type: "boolean" }
      ? boolean
      : D extends { type: "weekdays" }
        ? readonly number[]
        : D extends { type: "choice"; allowed: readonly (infer T)[] }
          ? T
          : never;
/** A value for every variable. */
export type AllValues = { readonly [K in VariableId]: ValueOf<Definitions[K]> };
/** The variables a class keeps as its own settings, not as dials. */
type ClassSettingId = {
  [K in VariableId]: Definitions[K] extends { classSetting: true } ? K : never;
}[VariableId];
/** What the terms carry: every variable but a class's own settings. */
export type TermId = Exclude<VariableId, ClassSettingId>;
export type RewardValues = { readonly [K in TermId]: AllValues[K] };
/** The adults' dials: adult-settable, not a class's own setting. */
export type DialId = {
  [K in TermId]: Definitions[K]["setBy"] extends "adult" ? K : never;
}[TermId];
export type Dials = { readonly [K in DialId]?: AllValues[K] };
/** What a policy may set: every term but the fixed ones. */
export type PolicyId = {
  [K in TermId]: Definitions[K]["setBy"] extends "fixed" ? never : K;
}[TermId];

function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

/** The registry, by id, frozen. */
export const rewardVariables: Readonly<Record<VariableId, RewardVariable>> =
  freeze(definitions as Record<VariableId, RewardVariable>);
export const variableIds = Object.keys(definitions) as VariableId[];
export const termIds = variableIds.filter(
  (id) => !rewardVariables[id].classSetting,
) as TermId[];
export const dialIds = termIds.filter(
  (id) => rewardVariables[id].setBy === "adult",
) as DialId[];
export const policyIds = termIds.filter(
  (id) => rewardVariables[id].setBy !== "fixed",
) as PolicyId[];

/** Whether a value is one this variable allows; the reason, if not. */
export function checkValue(id: VariableId, value: unknown): string | null {
  const variable = rewardVariables[id];
  if (!variable) return `${id} is not a reward variable`;
  switch (variable.type) {
    case "integer":
      if (value === null)
        return variable.noneMeans ? null : `${id} must be a whole number`;
      if (typeof value !== "number" || !Number.isInteger(value))
        return `${id} must be a whole number`;
      return value < variable.min || value > variable.max
        ? `${id} must be ${variable.min} to ${variable.max}`
        : null;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value))
        return `${id} must be a number`;
      return value < variable.min || value > variable.max
        ? `${id} must be ${variable.min} to ${variable.max}`
        : null;
    case "choice":
      return typeof value === "string" && variable.allowed.includes(value)
        ? null
        : `${id} must be one of ${variable.allowed.join(", ")}`;
    case "boolean":
      return typeof value === "boolean" ? null : `${id} must be yes or no`;
    case "weekdays":
      return Array.isArray(value) &&
        value.length <= DAYS_PER_WEEK &&
        value.every(
          (day) => Number.isInteger(day) && day >= 0 && day < DAYS_PER_WEEK,
        )
        ? null
        : `${id} must be weekdays, 0 (Sunday) to 6`;
  }
}

/** The fixed values' own rules: a check-in comes before a lapse, and a
 * lapse before the end of resuming. */
function checkTogether(values: RewardValues): string[] {
  const problems: string[] = [];
  if (values["session.lapseSeconds"] <= values["session.checkInSeconds"])
    problems.push("session.lapseSeconds must exceed session.checkInSeconds");
  if (values["session.resumeSeconds"] < values["session.lapseSeconds"])
    problems.push(
      "session.resumeSeconds must be at least session.lapseSeconds",
    );
  return problems;
}

/** Each variable's default, checked when this module loads. */
export const DEFAULT_VALUES: RewardValues = (() => {
  const problems: string[] = [];
  for (const id of variableIds) {
    const variable = rewardVariables[id];
    const problem = checkValue(id, variable.default);
    if (problem) problems.push(`default: ${problem}`);
    if (!variable.description.trim()) problems.push(`${id}: no description`);
    if (variable.setBy === "adult" && !variable.adult)
      problems.push(`${id}: an adult's variable needs an adult's words`);
  }
  const values = freeze(
    Object.fromEntries(termIds.map((id) => [id, rewardVariables[id].default])),
  ) as RewardValues;
  problems.push(...checkTogether(values));
  if (problems.length)
    throw new Error(
      `The reward variables are invalid:\n${problems.join("\n")}`,
    );
  return values;
})();

/** An adult's dials as written: every key a dial, every value allowed. */
export function parseDials(raw: unknown): Dials {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new RangeError("dials must be an object");
  const dials: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!(dialIds as string[]).includes(id))
      throw new RangeError(`${id} is not an adult's dial`);
    const problem = checkValue(id as VariableId, value);
    if (problem) throw new RangeError(problem);
    dials[id] = value;
  }
  return dials as Dials;
}

/** Dials as stored: a dial this release would refuse (a range narrowed
 * since, a variable gone) is dropped with a logged error, so the class's
 * settings still open and its adults can choose again. */
export function storedDials(raw: unknown): Dials {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    console.error("[rewards] stored dials are not an object; none hold", {
      raw,
    });
    return {};
  }
  const dials: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(raw)) {
    const problem = (dialIds as string[]).includes(id)
      ? checkValue(id as VariableId, value)
      : `${id} is not an adult's dial`;
    if (problem) {
      console.error("[rewards] a stored dial was dropped", {
        id,
        value,
        problem,
      });
      continue;
    }
    dials[id] = value;
  }
  return dials as Dials;
}

/** The strictest of several adults' choices for one variable. */
export function strictestOf<K extends DialId>(
  id: K,
  choices: readonly AllValues[K][],
): AllValues[K] {
  const rule = rewardVariables[id].adult!.strictest as Strictest<AllValues[K]>;
  if (Array.isArray(rule)) {
    const rank = (value: AllValues[K]) => {
      const at = (rule as readonly AllValues[K][]).indexOf(value);
      return at < 0 ? rule.length : at;
    };
    return [...choices].sort((a, b) => rank(a) - rank(b))[0]!;
  }
  // "none" is no limit: the largest.
  const number = (value: AllValues[K]) =>
    value === null ? Number.POSITIVE_INFINITY : (value as number);
  return [...choices].sort((a, b) =>
    rule === "lowest" ? number(a) - number(b) : number(b) - number(a),
  )[0]!;
}

/**
 * The values in force for a learner: for each variable, the adults' choice
 * (the strictest, where several of their classes chose), else the policy's,
 * else the default. Fixed variables are always their default. A policy
 * never overrides an adult's choice.
 */
export function resolveRewardValues(input: {
  policy: Readonly<Partial<Record<PolicyId, unknown>>>;
  dials: readonly Dials[];
}): RewardValues {
  const values: Record<string, unknown> = {};
  for (const id of termIds) {
    const variable = rewardVariables[id];
    if (variable.setBy === "fixed") {
      values[id] = variable.default;
      continue;
    }
    if (variable.setBy === "adult") {
      const chosen = input.dials
        .filter((dials) => id in dials)
        .map((dials) => dials[id as DialId]);
      if (chosen.length) {
        values[id] = strictestOf(id as DialId, chosen as never);
        continue;
      }
    }
    values[id] =
      id in input.policy
        ? input.policy[id as PolicyId]
        : (variable.default as unknown);
  }
  // A bank that can't hold the entry minimum would never open the market:
  // the minimum is held at the cap.
  const max = values["bank.maxSeconds"] as number | null;
  if (max !== null && (values["bank.entrySeconds"] as number) > max)
    values["bank.entrySeconds"] = max;
  return freeze(values) as RewardValues;
}

/** The registry as rows, for the table and for researchers. */
export function registryRows() {
  const show = (value: unknown, variable: RewardVariable) =>
    value === null
      ? `none (${(variable as IntegerVariable).noneMeans})`
      : Array.isArray(value)
        ? value.length
          ? value.join(", ")
          : "none"
        : typeof value === "boolean"
          ? value
            ? "yes"
            : "no"
          : String(value);
  return variableIds.map((id) => {
    const variable = rewardVariables[id];
    const range =
      variable.type === "integer" || variable.type === "number"
        ? `${variable.min} to ${variable.max}${variable.type === "integer" && variable.noneMeans ? ", or none" : ""}`
        : variable.type === "choice"
          ? variable.allowed.join(", ")
          : variable.type === "boolean"
            ? "yes, no"
            : "0 (Sunday) to 6";
    return {
      id,
      type: variable.type,
      unit: variable.unit,
      default: show(variable.default, variable),
      range,
      setBy: variable.setBy,
      inEffect: variable.inEffect,
      description: variable.description,
      adultLabel: variable.adult?.label ?? "",
    };
  });
}
