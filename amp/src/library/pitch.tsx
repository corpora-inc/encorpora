import { skills } from "../curriculum/catalog";
import { programAnnualPriceMinor, programMonthlyPriceMinor } from "../funding-purchase/program-prices";
import { FREE_ONLINE_PROBLEMS } from "../learning/free-allowance";
import { TRIAL_WORKBOOKS_MAX } from "../learning/trial-workbooks";
import { skillNeighbors } from "../web/features/pathways/neighbors";
import {
  formatPrice,
  GUARANTEE_SHORT,
  REFUND_POLICY_URL,
} from "../web/features/billing/guarantee";
import { fundedPrograms } from "../web/lib/funded-programs";
import { DATA } from "./contract";
import { TryLink, visitAnswersWord } from "./shell";

/*
 * The pitch: one standing section on every lesson and film page, in the
 * flow and in the HTML, never dismissed. It says what the paid product adds
 * to the free page, leads to the free assessment at `/try-it`, and states
 * the terms in one quiet line. The gate decides who sees it before first
 * paint (library/ask-rule.ts): a reader the pitch, a signed-in browser a
 * plain "Practice in AMP" in its place, a student's device nothing.
 *
 * Every fact is read from its owner, never written here: the free
 * allowance (learning/free-allowance.ts, learning/trial-workbooks.ts), the
 * list prices (funding-purchase/program-prices.ts: the public price, the
 * same by card or by fund), the guarantee (web/features/billing/guarantee.ts)
 * and the education-fund programs (web/lib/funded-programs.ts).
 */

/** Where "education funds" leads: Corpora's page for each program. */
export const FUNDS_URL = "https://corpora.inc/esa/";

/** The words of the pitch's action for a new reader; a held visit and a
 * signed-in browser keep the hand-off's own (shell.tsx `TryLink`). */
export const PITCH_ACTION = "Start with a free assessment";

/** What the pitch says AMP adds, in order. */
export const PITCH_POINTS: readonly { title: string; text: string }[] = [
  {
    title: "Continuous assessment",
    text: "AMP reads every answer and knows the learner’s level in each part of math.",
  },
  {
    title: "The perfect next lesson",
    text: "AMP chooses what to practice next. Each lesson comes up when it is the right one.",
  },
  {
    title: "Infinite, personalized workbooks",
    text: "Made on the spot for one learner, at their level today. No two alike, as many as you want.",
  },
  {
    title: "Skills that stay",
    text: "Earlier skills come back at growing intervals, mixed with new work.",
  },
];

/** The one price every program sells at, or a build failure: the page
 * never states a price one program doesn't charge. */
function onePrice(prices: Readonly<Record<string, number>>, what: string) {
  const all = new Set(Object.values(prices));
  if (all.size !== 1)
    throw new Error(`The library's terms need one ${what} price, found ${[...all]}`);
  return [...all][0]!;
}

/** The terms, from their owners: the free start, the plans in plan order
 * (the year first, as every surface shows them), the guarantee and the
 * programs that take education funds, by name. */
export function pitchTerms() {
  const per = (minor: number, unit: string) =>
    `${formatPrice(minor)} a ${unit}`;
  return {
    freeAnswers: FREE_ONLINE_PROBLEMS,
    freeWorkbooks: TRIAL_WORKBOOKS_MAX,
    plans: `${per(onePrice(programAnnualPriceMinor, "yearly"), "year")} or ${per(onePrice(programMonthlyPriceMinor, "monthly"), "month")}`,
    guarantee: `${GUARANTEE_SHORT} guarantee`,
    programs: Object.values(fundedPrograms)
      .filter((program) => program.id in programAnnualPriceMinor)
      .map((program) => program.name)
      .sort(),
  };
}

/** "A, B and C". */
const listed = (names: readonly string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");

/** This skill's place on a learner's path: the skill it needs first and a
 * skill that needs it, both by prerequisite (the edges that gate readiness,
 * web/features/pathways/neighbors.ts), nearest grade first. Null where it
 * has neither. */
export function learnerPath(skillId: string) {
  const here = skills.find((skill) => skill.id === skillId);
  if (!here) return null;
  const neighbors = skillNeighbors(skills, skillId);
  const strict = (items: typeof neighbors.buildsOn) =>
    items.find((item) => item.source === "prerequisite")?.skill;
  const before = strict(neighbors.buildsOn);
  const next = strict(neighbors.leadsTo);
  return before || next ? { before, here, next } : null;
}

/** The path, drawn: before, this one, next. */
function PathFigure({
  path,
  hereLabel,
}: {
  path: NonNullable<ReturnType<typeof learnerPath>>;
  hereLabel: string;
}) {
  const steps = [
    path.before && { step: "before", label: "Builds on", title: path.before.title },
    { step: "here", label: hereLabel, title: path.here.title },
    path.next && { step: "next", label: "Leads to", title: path.next.title },
  ].filter((step) => !!step);
  return (
    <figure className="library-pitch-path">
      <ol data-steps={steps.length}>
        {steps.map((step) => (
          <li
            key={step.step}
            data-step={step.step}
            {...(step.step === "here" ? { "aria-current": "step" as const } : {})}
          >
            <span className="library-pitch-path-label">{step.label}</span>
            <span className="library-pitch-path-skill">{step.title}</span>
          </li>
        ))}
      </ol>
      <figcaption>
        AMP brings this in when the learner is ready for it, and moves on when
        it holds.
      </figcaption>
    </figure>
  );
}

/** What the hand-off asks of a new reader: "Eight questions. No account
 * needed.", from the visit's own count. */
export function visitLine(): string {
  const answers = visitAnswersWord();
  return `${answers[0]!.toUpperCase() + answers.slice(1)} questions. No account needed.`;
}

/** The pitch, and a signed-in browser's plain link in its place. */
export function Pitch({
  kind,
  skillId,
}: {
  kind: "skill" | "film";
  skillId: string;
}) {
  const terms = pitchTerms();
  const path = learnerPath(skillId);
  return (
    <>
      <section
        className="library-pitch"
        aria-labelledby="library-pitch-heading"
        {...{ [DATA.pitch]: "" }}
      >
        <h2 id="library-pitch-heading">
          What AMP adds to this {kind === "film" ? "film" : "lesson"}
        </h2>
        <ul className="library-pitch-points">
          {PITCH_POINTS.map((point) => (
            <li key={point.title}>
              <strong>{point.title}</strong>
              <span>{point.text}</span>
            </li>
          ))}
        </ul>
        {path && (
          <PathFigure
            path={path}
            hereLabel={kind === "film" ? "This film" : "This lesson"}
          />
        )}
        <div className="library-pitch-action">
          <TryLink place="pitch" fresh={PITCH_ACTION} />
          <p>{visitLine()}</p>
        </div>
        <p className="library-pitch-terms">
          Free to start: {terms.freeAnswers} questions and{" "}
          {terms.freeWorkbooks} workbooks, no card. Then {terms.plans} for one
          learner, with a{" "}
          <a href={REFUND_POLICY_URL} {...{ [DATA.pitchLink]: "refund" }}>
            {terms.guarantee}
          </a>
          .{" "}
          <a href={FUNDS_URL} {...{ [DATA.pitchLink]: "funds" }}>
            Education funds
          </a>{" "}
          accepted: {listed(terms.programs)}.
        </p>
      </section>
      <p className="library-member-practice">
        <TryLink place="page" />
      </p>
    </>
  );
}
