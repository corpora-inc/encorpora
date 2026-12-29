import type { Entity } from "../../../nav/entities";
import { EntityLink } from "../../../nav/links";
import { sheetState } from "../../../nav/sheet";
import { Link } from "@tanstack/react-router";
import { useRef } from "react";
import { measured } from "../../../../learning/level-check";
import type { StudentRecordResponse } from "../../../../schools/teacher-contracts";
import { Badge } from "../../../ui/Badge";
import { buttonClass } from "../../../ui/Button";
import { Suggested } from "./grade-parts";
import {
  RecordLevels,
  RecordObjectives,
  RecordWeeks,
  RecordWork,
} from "./ProgressRecord";
import { practiced } from "../../learners/week-words";
import { classUrl, number } from "./teacher-shared";
import { HelpUsed } from "./HelpUsed";
import { useOpenView } from "../view-store";
import styles from "./Teacher.module.css";

const lastSeenWords = (iso: string) => {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString()
    ? `Today, ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
    : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** What a teacher asks first: this week's time against the target, and what
 * the student keeps missing, each skill opening their answers on it. */
export function RecordNow({ data }: { data: StudentRecordResponse }) {
  // Before any practice the record's own words say so.
  if (!data.now || !data.weeks.some(practiced)) return null;
  const { targetMinutes, missing } = data.now;
  const week = number(Math.round(data.weeks.at(-1)?.minutes ?? 0));
  return (
    <section className={styles.recordNow} aria-label="This week">
      <p>
        <strong>{week}</strong>
        {targetMinutes === null
          ? " active minutes this week"
          : ` of ${number(targetMinutes)} active minutes this week`}
      </p>
      {missing.length > 0 && (
        <p className={styles.recordMissing}>
          <span>Keeps missing</span>
          {missing.map(({ skillId, title }) => (
            <EntityLink key={skillId} entity={{ kind: "skill", id: skillId }}>
              {title}
            </EntityLink>
          ))}
        </p>
      )}
    </section>
  );
}

/**
 * One student's record, as its sections: where they are, their grades, their
 * answers, the skills they showed, their time and how they sign in. The student page and
 * the class map's student sheet both show these, so they never drift apart.
 * `single` keeps one column (a sheet); each part shows only once it has
 * something to say, and time is one line until two weeks have some.
 */
export function StudentSections({
  data,
  org,
  single = false,
  workPath,
}: {
  data: StudentRecordResponse;
  org: string;
  single?: boolean;
  /** Where one answer's replay lives, without the leading slash. */
  workPath?: (attempt: string) => string | Entity;
}) {
  const first = data.student.first;
  // Opened before the first answer: the level stays held, so its bar takes
  // the first estimate in place (CP-5 r2 #2).
  const openedUnmeasured = useRef<boolean | null>(null);
  const openView = useOpenView();
  openedUnmeasured.current ??= !(data.level && measured(data.level.overall));
  const weeks = data.weeks.filter((week) => week.minutes > 0);
  const minutes = weeks.reduce((sum, week) => sum + week.minutes, 0);
  return (
    <div
      className={single ? styles.recordSingle : styles.recordColumns}
      data-student-sections
    >
      <section className={styles.recordSection}>
        <h2>Where {first} is</h2>
        <RecordLevels
          record={data}
          // Worked, with no level yet, is not the same as never started.
          empty={
            data.work.length > 0 || data.weeks.some(practiced)
              ? `${first} has started. A few more answers and we’ll know their level.`
              : `${first} hasn’t started yet. A few minutes of practice finds their level.`
          }
          openAreas
          crossCutting
          // Ranges in grade words, as the map and a parent's page say them.
          plain
          holdFirst={openedUnmeasured.current}
        />
      </section>
      {data.grades.length > 0 && (
        <section className={styles.recordSection}>
          <h2>Grades</h2>
          <ul className={styles.gradeLines}>
            {data.grades.map((grade) => (
              <li key={`${grade.classId}:${grade.termId}`}>
                <span className={styles.gradeLineName}>
                  <Link
                    to="/$"
                    params={{
                      _splat: classUrl(org, grade.classId, "gradebook"),
                    }}
                    // The term chosen there, and this student's evidence
                    // open over it.
                    state={sheetState(`student:${data.student.id}`) as never}
                    onClick={() =>
                      openView(classUrl(org, grade.classId, "gradebook"), {
                        term: grade.termId,
                      })
                    }
                  >
                    {grade.className}, {grade.termName}
                  </Link>
                  {grade.state === "closed" && <Badge>Closed</Badge>}
                </span>
                <span className={styles.gradeLineSuggested}>
                  <Suggested suggestion={grade.suggestion} />
                </span>
                {grade.final && (
                  <span className={styles.gradeLineFinal}>{grade.final}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.work.length > 0 && (
        <section className={styles.recordSection}>
          <h2>Recent work</h2>
          <RecordWork record={data} workPath={workPath} />
        </section>
      )}
      {data.objectives.length > 0 && (
        <section className={styles.recordSection}>
          <h2>Skills shown on their own</h2>
          <RecordObjectives record={data} openSkills />
        </section>
      )}
      {minutes > 0 && (
        <section className={styles.recordSection}>
          <h2>Time</h2>
          <p className={styles.quietLine}>
            {number(Math.round(minutes))} active minutes over the last{" "}
            {data.weeks.length} weeks
          </p>
          {weeks.length >= 2 && <RecordWeeks record={data} />}
        </section>
      )}
      <HelpUsed weeks={data.help} className={styles.recordSection} />
      <section className={`${styles.recordSection} ${styles.noPrint}`}>
        <h2>Signing in</h2>
        <dl className={styles.signIn}>
          <div>
            <dt>Card</dt>
            <dd>
              {data.signIn.cardIssuedAt
                ? `Issued ${lastSeenWords(data.signIn.cardIssuedAt)}`
                : "No card yet"}
            </dd>
          </div>
          <div>
            <dt>Pictures</dt>
            <dd>
              {data.signIn.locked ? (
                <Badge tone="warning">Locked for now</Badge>
              ) : data.signIn.picturesSet ? (
                "Set"
              ) : (
                "Not chosen yet"
              )}
            </dd>
          </div>
          <div>
            <dt>Last seen</dt>
            <dd>
              {data.signIn.lastSeenAt
                ? lastSeenWords(data.signIn.lastSeenAt)
                : "Not yet"}
            </dd>
          </div>
        </dl>
        {data.classes[0] && (
          <Link
            to="/$"
            params={{
              _splat: classUrl(org, data.classes[0].id, "roster"),
            }}
            className={buttonClass("quiet", "", "start")}
          >
            Manage sign-in on the roster
          </Link>
        )}
      </section>
    </div>
  );
}
