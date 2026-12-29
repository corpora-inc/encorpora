import type { StandingCurve } from "../../../../schools/standing-contracts";
import { InfoPopover } from "../../../ui/InfoPopover";
import { early, splitOf } from "./split";
import styles from "./Standing.module.css";

/** "Grades behind" and "Grades ahead" under an axis. */
export function AxisEnds() {
  return (
    <div className={styles.ends} aria-hidden="true">
      <span>Grades behind</span>
      <span>Grades ahead</span>
    </div>
  );
}

/** Whose level is not found yet, said once and quietly: who has
 * never started, then who has and has too few answers for a level. */
function SettlingNote({
  curve,
  settleAt,
}: {
  curve: StandingCurve;
  settleAt: number;
}) {
  const words = settlingWords(curve, settleAt);
  return words ? <p className={styles.settling}>{words}</p> : null;
}

export function settlingWords(curve: StandingCurve, settleAt: number) {
  const n = (value: number) => value.toLocaleString("en-US");
  const none = curve.notStarted ?? 0;
  const ungraded = curve.ungraded ?? 0;
  const missing = ungraded
    ? `${n(ungraded)} ${curve.n ? "more " : ""}${ungraded === 1 ? "student has" : "students have"} no grade on file, so AMP can’t say where they stand against it`
    : "";
  const few = curve.settling - none;
  if (none > 0 && none === curve.n)
    // Those with no grade on file are not in `n`: one of them may have.
    return [
      ungraded
        ? "No student with a grade on file has started yet"
        : "No one has started yet",
      missing,
    ]
      .filter(Boolean)
      .join(". ") + ".";
  const of = (count: number) =>
    count === curve.n
      ? count === 1
        ? "The one student"
        : `All ${n(count)} students`
      : `${n(count)} of ${n(curve.n)} students`;
  const lines = [
    ...(none ? [`${of(none)} ${none === 1 ? "has" : "have"} not started`] : []),
    ...(few > 0
      ? [
          `${none ? n(few) : of(few)} ${few === 1 ? "has" : "have"} started, with too few answers to be sure of a level yet (under ${settleAt})`,
        ]
      : []),
    ...(missing ? [missing] : []),
  ];
  return lines.length ? `${lines.join(". ")}.` : "";
}

/** Where a group works, as its title and as the curve's words for a screen
 * reader: counted over the students whose level is found, and said to be. */
export function splitWords(curve: StandingCurve) {
  // An older server does not say how many have no grade on file: none
  // counted may be a roster with no grades, not an empty one.
  if (curve.n === 0)
    return curve.ungraded === undefined
      ? "No grade-level data yet"
      : curve.ungraded
        ? "No grades on file yet"
        : "No students yet";
  if (early(curve)) return "Too early to know where students work";
  const { found, unknown, within, ahead } = splitOf(curve);
  const there = within + ahead;
  const n = (value: number) => value.toLocaleString("en-US");
  // An older server's counts, over everyone: said as they were, with the line
  // under them for who has too few answers.
  if (found === null)
    return `About ${n(there)} of ${n(curve.n)} ${curve.n === 1 ? "student works" : "students work"} at grade level or ahead`;
  const known = unknown ? " with a level so far" : "";
  if (found === 1)
    return `The one student${known} likely works ${there ? "at grade level or ahead" : "below grade level"}`;
  if (!there)
    return `None of ${n(found)} students${known} likely works at grade level yet`;
  if (there === found)
    return `All ${n(found)} students${known} likely work at grade level or ahead`;
  return unknown
    ? `Of the ${n(found)} students with a level so far, about ${n(there)} ${there === 1 ? "works" : "work"} at grade level or ahead`
    : `About ${n(there)} of ${n(found)} students ${there === 1 ? "works" : "work"} at grade level or ahead`;
}

const SPLIT = [
  { key: "behind", label: "Behind" },
  { key: "within", label: "At grade level" },
  { key: "ahead", label: "Ahead" },
  // In the bar as they are in the group, and never at a guess.
  { key: "unknown", label: "Too early to know" },
] as const;

/** A group in one bar: how many work behind, at and ahead of their grade, and
 * how many nobody can say yet. */
export function SplitBar({
  curve,
  large = false,
}: {
  curve: StandingCurve;
  large?: boolean;
}) {
  const split = splitOf(curve);
  const parts = SPLIT.map((part) => ({ ...part, count: split[part.key] }));
  return (
    <span
      className={styles.splitBar}
      data-large={large || undefined}
      role="img"
      aria-label={parts
        .map((part) => `${part.label}: ${part.count}`)
        .join(", ")}
    >
      {parts.map((part) =>
        part.count ? (
          <span
            key={part.key}
            data-part={part.key}
            style={{ flexGrow: part.count }}
          >
            {part.count}
          </span>
        ) : null,
      )}
    </span>
  );
}
/** What each part of the bars means, once for all of them. */
function SplitKey({ curve }: { curve: StandingCurve }) {
  const split = splitOf(curve);
  return (
    <span className={styles.splitKey} aria-hidden="true">
      {SPLIT.filter((part) => part.key !== "unknown" || split.unknown).map(
        (part) => (
          <span key={part.key}>
            <i data-part={part.key} />
            {part.label}
          </span>
        ),
      )}
    </span>
  );
}

/** Where a group works: the sentence, its bar and key, and who has no level
 * yet. A school's, a district's and a class's are this one. */
export function StandingSplit({
  curve,
  settleAt,
  heading: Heading = "h1",
}: {
  curve: StandingCurve;
  settleAt: number;
  /** A class's is under its dialog's title. */
  heading?: "h1" | "h3";
}) {
  return (
    <>
      <header className={styles.title}>
        <Heading>{splitWords(curve)}</Heading>
      </header>
      {curve.n > 0 && !early(curve) && (
        <div className={styles.split}>
          <SplitBar curve={curve} large />
          <InfoPopover
            title="How the counts are made"
            details={
              <div className={styles.splitDetails}>
                <p>
                  At grade level is within half a grade of the student’s own.
                  Behind and Ahead are more than half a grade from it.
                </p>
                <p>
                  A level is an estimate, so each student counts toward a part
                  by how likely they are to be in it.
                  {curve.known &&
                    ` A student with fewer than ${settleAt} answers has no level yet and counts toward none.`}
                </p>
              </div>
            }
          >
            <SplitKey curve={curve} />
          </InfoPopover>
        </div>
      )}
      <SettlingNote curve={curve} settleAt={settleAt} />
    </>
  );
}
