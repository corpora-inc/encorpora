import type { ReactNode } from "react";
import type { StandingCurve } from "../../../../schools/standing-contracts";
import { StatRow, StatTile } from "../../../ui/StatTile";
import { FigureTip, TipZone } from "../classes/teacher-shared";
import { intervalWords, plain, signed } from "./format";
import { splitOf } from "./split";
import styles from "./Standing.module.css";

export { splitOf };

/** "Grades behind" and "Grades ahead" under an axis. */
export function AxisEnds() {
  return (
    <div className={styles.ends} aria-hidden="true">
      <span>Grades behind</span>
      <span>Grades ahead</span>
    </div>
  );
}

/** The numbers a curve is read by: n, median, mean, sd. The median's 95%
 * range is a tap away on its figure; the curve draws it too. */
export function CurveFacts({
  curve,
  label,
  children,
}: {
  curve: StandingCurve;
  label: string;
  /** More tiles, after the four. */
  children?: ReactNode;
}) {
  return (
    <TipZone>
      <StatRow label={label}>
        <StatTile
          value={curve.n.toLocaleString("en-US")}
          label={curve.n === 1 ? "student" : "students"}
        />
        <StatTile
          value={
            curve.median === null ? (
              "—"
            ) : curve.middle ? (
              <FigureTip
                tip={{
                  title: "Median",
                  figure: signed(curve.median),
                  unit: "grades from their own",
                  stats: [
                    { label: "95% range", value: intervalWords(curve.middle) },
                    { label: "n", value: curve.n.toLocaleString("en-US") },
                  ],
                }}
              >
                {signed(curve.median)}
              </FigureTip>
            ) : (
              signed(curve.median)
            )
          }
          label="median"
        />
        <StatTile
          value={curve.mean === null ? "—" : signed(curve.mean)}
          label="mean"
        />
        <StatTile
          value={curve.sd === null ? "—" : plain(curve.sd)}
          label="sd"
        />
        {children}
      </StatRow>
    </TipZone>
  );
}

/** How many students' curves are still wide, said once and quietly: who has
 * never started, then who has and has too few answers for a level. */
export function SettlingNote({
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
  const few = curve.settling - none;
  if (none > 0 && none === curve.n) return "No one has started yet.";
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
  ];
  return lines.length ? `${lines.join(". ")}.` : "";
}

/** The chart in words, for a screen reader: every fact it shows, and with
 * `settleAt`, how many of its students are still settling. */
export const curveSentence = (curve: StandingCurve, settleAt?: number) => {
  if (curve.median === null) return "No students yet.";
  const share = (value: number) =>
    `${Math.round((value / Math.max(1, curve.n)) * 100)}%`;
  return `${curve.n} students. Median ${signed(curve.median)} grades from their own${
    curve.middle ? `, 95% range ${intervalWords(curve.middle)}` : ""
  }; mean ${signed(curve.mean!)}, sd ${plain(curve.sd!)}. About ${share(curve.within)} within half a grade of their own, ${share(curve.behind)} more than half a grade behind and ${share(curve.ahead)} more than half a grade ahead.${
    settleAt && curve.settling ? ` ${settlingWords(curve, settleAt)}` : ""
  }`;
};

const SPLIT = [
  { key: "behind", label: "Behind" },
  { key: "within", label: "At grade level" },
  { key: "ahead", label: "Ahead" },
] as const;

/** A group in one bar: how many work behind, at and ahead of their grade. */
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
export function SplitKey() {
  return (
    <span className={styles.splitKey} aria-hidden="true">
      {SPLIT.map((part) => (
        <span key={part.key}>
          <i data-part={part.key} />
          {part.label}
        </span>
      ))}
    </span>
  );
}
