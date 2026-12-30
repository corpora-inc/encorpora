import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { minutesFigure } from "../../../schools/practice-rules";
import type { ParentView } from "../../../schools/share-contracts";
import { qk } from "../../lib/keys";
import { shareToken, takeShareFragment } from "../../share-entry";
import { Button } from "../../ui/Button";
import { byArea, fitScale, LevelRows } from "../../ui/level-range";
import { LoadingScreen } from "../../ui/LoadingScreen";
import { WaveMark } from "../../ui/NavigationSheet";
import { LinkEnded, readParentView } from "./api";
import styles from "./Parent.module.css";

const shortDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const gradeName = (level: number) =>
  level <= 0 ? "K" : `${Math.round(level)}`;
const hours = (minutes: number) => {
  if (minutes < 60) return `${minutesFigure(minutes)} min`;
  const whole = Math.floor(minutes / 60);
  const rest = minutes - whole * 60;
  return rest ? `${whole} hr ${rest} min` : `${whole} hr`;
};

function Calm({
  title,
  children,
  action,
}: {
  title: string;
  children: string;
  action?: React.ReactNode;
}) {
  return (
    <main className={styles.calm}>
      <span className={styles.mark}>
        <WaveMark />
      </span>
      <h1>{title}</h1>
      <p>{children}</p>
      {action}
    </main>
  );
}
const Ended = () => (
  <Calm title="Ask the school for a new link">
    This progress link isn’t active anymore. The school can give you a new one.
  </Calm>
);

function Levels({ view }: { view: ParentView }) {
  const { level, reference } = view;
  if (!level)
    return (
      <p className={styles.quiet}>
        This fills in once {view.student.first} has done some work.
      </p>
    );
  // Every strand under its area of math (ui/level-range `byArea`).
  const areas = byArea(
    view.strands.flatMap((strand) => {
      const estimate = level.strands[strand.id];
      return estimate ? [{ id: strand.id, label: strand.label, estimate }] : [];
    }),
  );
  const grade = reference ? ([reference.from, reference.to] as const) : null;
  // The same level rows a teacher and a learner read (ui/level-range).
  const scale = fitScale(
    [level.overall, ...areas.map((area) => area.estimate)],
    { minSpan: 5, include: grade ? [...grade] : [] },
  );
  return (
    <>
      {/* How to read it, before the reading. */}
      <p className={styles.key}>
        The dot is the grade level {view.student.first} works at in each area,
        and the band is the likely range.
        {grade ? ` The shaded column is grade ${gradeName(grade[0])}.` : ""}
      </p>
      <LevelRows
        overall={level.overall}
        areas={areas}
        scale={scale}
        grade={grade}
        // "Gr 5–Gr 7", as the teacher reads it, never "5.2–7.1".
        wordRanges
      />
    </>
  );
}

function Progress({ view }: { view: ParentView }) {
  const { student, schoolName, classes, term, objectives, grades } = view;
  return (
    <main className={styles.page}>
      <div className={styles.head}>
        <p className={styles.school}>{schoolName}</p>
        <h1>{student.name}</h1>
        <p className={styles.classes}>{classes.join(", ")}</p>
      </div>
      {term && (
        <section className={styles.section} aria-labelledby="family-term">
          <h2 id="family-term">{term.name}, so far</h2>
          <dl className={styles.stats}>
            <div>
              <dt>Time spent on math</dt>
              <dd>{hours(term.activeMinutes)}</dd>
            </div>
            <div>
              <dt>Skills done without help</dt>
              <dd>{term.objectives}</dd>
            </div>
          </dl>
        </section>
      )}
      {grades.length > 0 && (
        <section className={styles.section} aria-labelledby="family-grades">
          <h2 id="family-grades">Final grades</h2>
          <ul className={styles.grades}>
            {grades.map((grade) => (
              <li key={`${grade.className}:${grade.termName}`}>
                <span>
                  {grade.className}, {grade.termName}
                </span>
                <strong>{grade.final}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={styles.section} aria-labelledby="family-where">
        <h2 id="family-where">Where {student.first} is</h2>
        <Levels view={view} />
      </section>
      <section className={styles.section} aria-labelledby="family-recent">
        <h2 id="family-recent">Latest skills done without help</h2>
        {objectives.length ? (
          <ul className={styles.objectives}>
            {objectives.map((objective) => (
              <li
                key={`${objective.day}:${objective.title}`}
                data-strand={objective.strand}
              >
                <span className={styles.when}>{shortDay(objective.day)}</span>
                <span className={styles.dot} aria-hidden="true" />
                <span>{objective.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.quiet}>
            Skills show here as {student.first} does them without help.
          </p>
        )}
      </section>
      <p className={styles.note}>
        Shared by {schoolName}. Questions go to the school.
      </p>
    </main>
  );
}

/** `/p`: one student's progress, for their family. It has no navigation and no
 * analytics, and it reads the link it was opened with on every load. */
export function ParentScreen() {
  const [token, setToken] = useState(() => shareToken());
  // Another family's link, opened in this same tab.
  useEffect(() => {
    const changed = () => {
      takeShareFragment();
      setToken(shareToken());
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  const view = useQuery({
    // A shared link reads the same for anyone holding it: under no account.
    queryKey: qk.account(null, "school", "family-link", token),
    enabled: !!token,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: () => readParentView(token!),
  });
  if (!token) return <Ended />;
  if (view.isPending) return <LoadingScreen />;
  if (view.data) return <Progress view={view.data} />;
  if (view.error instanceof LinkEnded) return <Ended />;
  return (
    <Calm
      title="This page didn’t load"
      action={
        <Button
          variant="primary"
          aria-busy={view.isFetching}
          onClick={() => void view.refetch()}
        >
          Try again
        </Button>
      }
    >
      Check your connection and try again.
    </Calm>
  );
}
