import { useQuery } from "@tanstack/react-query";
import { gradeName, measured } from "../../../learning/level-check";
import { strandNames } from "../../lib/curriculum-names";
import type { AuthSession } from "../../auth";
import { meOptions } from "../../lib/query";
import { useSessionOrNull } from "../../lib/session";
import { childProgressOptions } from "../family/api";
import { learnerFrontierOptions } from "../../lib/frontier-query";
import { childFamily } from "../spaces/learner-urls";
import styles from "./Continue.module.css";

/** One line of what a learner has done so far: the problems answered, and
 * where they work now and their strongest area. Null until there is
 * something true to say.
 *
 * The level is the one the learner's own level page shows, read from the
 * same record and named the same way (`gradeName` of its best guess, as
 * ui/level-range's "Best guess"), so the line can never contradict the page
 * beside it: the adult's own levels (`/me`) are their live estimate (the
 * frontier); a child's page is their record as their parent reads it. */
export function useRecap(
  session: AuthSession | null | undefined,
  learnerId?: string,
  withAnswered = true,
) {
  const me = useQuery({
    ...meOptions(session!),
    enabled: !!session && !!learnerId,
  });
  const learner =
    me.data?.signedIn && learnerId
      ? me.data.family.learners.find((entry) => entry.id === learnerId)
      : undefined;
  const own = !!learner?.adult && !learner.simulation;
  const frontier = useQuery({
    ...learnerFrontierOptions(session!, learnerId ?? ""),
    enabled: !!session && own && !!learnerId,
  });
  // A child's record is their family's, read by a parent's own sign-in.
  const family =
    me.data?.signedIn && learner && !own && !learner.simulation
      ? childFamily(me.data, learner.id)
      : null;
  const child = useQuery({
    ...childProgressOptions(session!, family ?? "", learnerId ?? ""),
    enabled: !!session && !!family && !!learnerId,
  });
  if (!learner || learner.simulation) return null;
  const answered = learner.freeAllowance?.problems.used ?? 0;
  const parts: string[] = [];
  if (answered && withAnswered)
    parts.push(
      `${answered.toLocaleString("en-US")} ${answered === 1 ? "problem" : "problems"} answered`,
    );
  const level = own
    ? frontier.data && measured(frontier.data.overall)
      ? { overall: frontier.data.overall, strands: frontier.data.strands }
      : null
    : family
      ? child.data?.level
      : null;
  const label = (id: string) =>
    own
      ? strandNames[id]
      : child.data?.strands.find((strand) => strand.id === id)?.label;
  if (level) {
    parts.push(`working at ${gradeName(level.overall.level)}`);
    const strongest = Object.entries(level.strands)
      .filter(([, estimate]) => measured(estimate))
      .sort(([, a], [, b]) => b.level - a.level)[0];
    const name = strongest && label(strongest[0]);
    if (name && strongest[1].level - level.overall.level >= 0.3)
      parts.push(`strongest in ${name}`);
  }
  if (!parts.length) return null;
  const line = parts.join(" · ");
  return line[0]!.toUpperCase() + line.slice(1);
}

/** The recap as it reads on Continue and on the pause. */
export function RecapLine({
  learnerId,
  withAnswered = true,
}: {
  learnerId?: string;
  /** The pause has just said how many: the line says the rest. */
  withAnswered?: boolean;
}) {
  const session = useSessionOrNull();
  const recap = useRecap(session, learnerId, withAnswered);
  return (
    <p className={styles.recap} aria-live="polite">
      {recap ?? " "}
    </p>
  );
}

/** What continuing includes, said plainly: the same for a child and an
 * adult, with the family's second parent for a child. */
export function Included({ forChild }: { forChild: boolean }) {
  const items = [
    "Unlimited practice that adapts with every answer, from counting to precalculus",
    `Printable workbooks made from ${forChild ? "their" : "your"} progress, with answer keys`,
    "A lesson and a worked explanation for every skill",
    forChild
      ? "Both parents practice free, each at their own level"
      : "Your levels and record, area by area",
  ];
  return (
    <ul className={styles.included} aria-label="What continuing includes">
      {items.map((item) => (
        <li key={item}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
