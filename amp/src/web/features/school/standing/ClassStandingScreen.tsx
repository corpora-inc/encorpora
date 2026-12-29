import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useRouter } from "@tanstack/react-router";
import { EntityLink, useLayers } from "../../../nav/links";
import type {
  ClassStandingResponse,
  StandingGrid,
} from "../../../../schools/standing-contracts";
import { withoutLevel } from "../../../../learning/level-check";
import { AppError } from "../../../lib/AppError";
import { Button, buttonClass } from "../../../ui/Button";
import { DataGrid, type DataGridColumn } from "../../../ui/DataGrid";
import { EmptyState } from "../../../ui/EmptyState";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { StatTile } from "../../../ui/StatTile";
import { FigureTip } from "../classes/teacher-shared";
import { currentSession } from "../api";
import { closeTo } from "../../../lib/return-to";
import { Dialog } from "../../../ui/Dialog";
import { StandingScreen } from "./StandingScreen";
import { orgPath } from "../paths";
import { across, CurveLegend, CurvePlot, GradeAxis, peakOf } from "./CurvePlot";
import {
  gradeName,
  gradesWords,
  intervalWords,
  plain,
  signed,
  students as studentsWord,
  withInterval,
} from "./format";
import { AxisEnds, CurveFacts, curveSentence, SettlingNote } from "./parts";
import { classStandingOptions } from "./standing-api";
import styles from "./Standing.module.css";

type Student = ClassStandingResponse["students"][number];

/** Why a student has no level of their own here: never started, or started
 * with no answer that finds one yet. Null: answers stand behind it. */
const noLevel = (student: Student) =>
  student.answered > 0 ? null : withoutLevel(student.started);

/** A student's 95% range on the axis. */
const rangeOf = (student: Student) => ({
  low: student.mu - 1.96 * student.sd,
  high: student.mu + 1.96 * student.sd,
});

function StudentBand({
  student,
  grid,
  orgId,
  settleAt,
  showGrade,
}: {
  student: Student;
  grid: StandingGrid;
  orgId: string;
  settleAt: number;
  showGrade: boolean;
}) {
  const { low, high } = rangeOf(student);
  const settling = student.answered < settleAt;
  const none = noLevel(student);
  const words = none
    ? `${student.name}: ${none.toLowerCase()}. The band is where students of this grade usually are.`
    : `${student.name}: ${signed(student.mu)} grades from their own, 95% range ${signed(low)} to ${signed(high)}, from ${student.answered} ${student.answered === 1 ? "answer" : "answers"}${
        student.growth
          ? `. Growth this term ${signed(student.growth.mu)} (${signed(student.growth.mu - 1.96 * student.growth.sd)} to ${signed(student.growth.mu + 1.96 * student.growth.sd)})`
          : ". Not settled yet"
      }.`;
  return (
    <li>
      <EntityLink
        entity={{ kind: "student", id: student.id }}
        className={styles.bandRow}
        aria-label={words}
        title={words}
      >
        <span className={styles.bandName}>
          <span>{student.name}</span>
          {showGrade && student.grade !== null && (
            <small>Gr {gradeName(student.grade)}</small>
          )}
          {none && <small>{none}</small>}
        </span>
        <span className={styles.bandTrack} aria-hidden="true">
          <span
            className={styles.band}
            data-settling={settling ? "" : undefined}
            style={{
              left: `${across(grid, low)}%`,
              width: `${across(grid, high) - across(grid, low)}%`,
            }}
          />
          <span
            className={styles.dot}
            data-settling={settling ? "" : undefined}
            style={{ left: `${across(grid, student.mu)}%` }}
          />
        </span>
      </EntityLink>
    </li>
  );
}

/** A student's growth this term with its 95% range, or a dash until it has
 * settled. */
const growthWords = (student: Student) =>
  student.growth
    ? withInterval({
        median: student.growth.mu,
        low: student.growth.mu - 1.96 * student.growth.sd,
        high: student.growth.mu + 1.96 * student.growth.sd,
      })
    : null;

/**
 * The numbers the bands draw but don't print: each student's estimate with
 * its range, sd, answers and growth. A table where it fits; on a phone each
 * student is one row of two lines, the estimate on the first and the rest
 * under it, so every number is in view and the page never scrolls sideways.
 * Each row opens the student's page.
 */
function StudentNumbers({
  students,
  orgId,
  label,
  showGrade,
  term,
}: {
  students: readonly Student[];
  orgId: string;
  label: string;
  showGrade: boolean;
  term: string;
}) {
  // A student opens as a layer over this class's drill: it stays.
  const layers = useLayers();
  const name = (student: Student) => (
    <EntityLink
      entity={{ kind: "student", id: student.id }}
      className={styles.numbersName}
    >
      {student.name}
    </EntityLink>
  );
  const estimate = (student: Student) => {
    const none = noLevel(student);
    if (none) return <span className={styles.numbersRange}>{none}</span>;
    const { low, high } = rangeOf(student);
    return (
      <>
        {signed(student.mu)}{" "}
        <span className={styles.numbersRange}>
          ({signed(low)} to {signed(high)})
        </span>
      </>
    );
  };
  const growth = (student: Student) => growthWords(student) ?? "—";
  const columns: DataGridColumn<Student>[] = [
    { id: "name", header: "Student", width: 168, cell: name },
    ...(showGrade
      ? [
          {
            id: "grade",
            header: "Grade",
            width: 64,
            cell: (student: Student) =>
              student.grade === null ? "—" : gradeName(student.grade),
          },
        ]
      : []),
    {
      id: "estimate",
      header: "Estimate (95%)",
      width: 168,
      cell: estimate,
    },
    {
      id: "sd",
      header: "sd",
      width: 56,
      align: "end",
      cell: (student) => (noLevel(student) ? "—" : plain(student.sd)),
    },
    {
      id: "answers",
      header: "Answers",
      width: 80,
      align: "end",
      cell: (student) => student.answered.toLocaleString("en-US"),
    },
    {
      id: "growth",
      header: `Growth, ${term} (95%)`,
      width: 184,
      cell: growth,
      cellLabel: (student) => growthWords(student) ?? "Not settled yet",
    },
  ];
  return (
    <DataGrid
      label={label}
      columns={columns}
      rows={students}
      rowKey={(student) => student.id}
      onRowActivate={(student) =>
        layers.open({ kind: "student", id: student.id })
      }
      rules={false}
      cardLayout="list"
      cardEstimate={64}
      card={(student) => (
        <div className={styles.numbersCard}>
          <span className={styles.numbersTop}>
            <span className={styles.numbersWho}>
              {name(student)}
              {showGrade && student.grade !== null && (
                <small>Gr {gradeName(student.grade)}</small>
              )}
            </span>
            <span className={styles.numbersEstimate}>{estimate(student)}</span>
          </span>
          <span className={styles.numbersMeta}>
            {noLevel(student)
              ? "0 answers"
              : `sd ${plain(student.sd)} · ${student.answered.toLocaleString("en-US")} ${student.answered === 1 ? "answer" : "answers"} · growth ${growthWords(student) ?? "not settled yet"}`}
          </span>
        </div>
      )}
    />
  );
}

/**
 * One class: its curve and numbers, growth this term with its interval, and
 * every student as a band of where they likely are (95%), sorted, with a dot
 * at the estimate. A band from fewer answers is paler and wider; it
 * narrows as answers come in. Each row opens the student's page.
 */
export function ClassStandingScreen() {
  const params = useParams({ strict: false }) as {
    org: string;
    class: string;
  };
  const standing = useQuery(
    classStandingOptions(currentSession(), params.class),
  );
  const data = standing.data;
  const missing =
    standing.error instanceof AppError && standing.error.status === 404;
  const only = data && data.grades.length === 1 ? data.grades[0]! : null;
  const bandLabel =
    only === null
      ? "Their grade"
      : only === 0
        ? "Kindergarten"
        : `Grade ${gradeName(only)}`;
  const router = useRouter();
  // The class is a drill over the school's curves: an overlay on them, whose
  // cross closes to where it was opened (lib/return-to), else the curves.
  return (
    <>
      <StandingScreen />
      <Dialog
        open
        wide
        tall
        fullOnPhone
        title={data?.class.name ?? "Class"}
        onOpenChange={(open) => {
          if (!open) closeTo(router, `/${orgPath(params.org, "standing")}`);
        }}
      >
        {standing.isPending ? (
          <LoadingScreen overlay />
        ) : !data ? (
          <EmptyState
            title={
              missing
                ? "This class isn’t available to your account"
                : "These curves didn’t load"
            }
            action={
              missing ? (
                <Link
                  to="/$"
                  params={{ _splat: orgPath(params.org, "standing") }}
                  className={buttonClass("primary")}
                >
                  See every class
                </Link>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => void standing.refetch()}
                >
                  Try again
                </Button>
              )
            }
          >
            {missing
              ? "It may have been archived, or be in another school."
              : "Check your connection, then try again."}
          </EmptyState>
        ) : (
          <div className={styles.screen}>
            <header className={styles.title}>
              <p>
                {[gradesWords(data.grades), studentsWord(data.curve.n)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </header>
            {data.curve.n === 0 ? (
              <p className={styles.settling}>
                No students in this class have a grade on file yet.
              </p>
            ) : (
              <>
                <div className={styles.lead}>
                  <figure className={styles.figure}>
                    <CurvePlot
                      grid={data.grid}
                      curve={data.curve}
                      top={peakOf([data.curve])}
                      bandLabel={bandLabel}
                      label={curveSentence(data.curve)}
                      name={data.class.name}
                      hover
                    />
                    <GradeAxis grid={data.grid} grade={only} />
                    <AxisEnds />
                    <CurveLegend />
                  </figure>
                  <div className={styles.leadFacts}>
                    <CurveFacts curve={data.curve} label={data.class.name}>
                      <StatTile
                        value={
                          data.growth ? (
                            <FigureTip
                              tip={{
                                title: `Growth, ${data.term.name}`,
                                figure: signed(data.growth.median),
                                unit: "grades, median",
                                stats: [
                                  {
                                    label: "95% range",
                                    value: intervalWords(data.growth),
                                  },
                                  {
                                    label: "Settled",
                                    value:
                                      data.growth.n.toLocaleString("en-US"),
                                  },
                                ],
                              }}
                            >
                              {signed(data.growth.median)}
                            </FigureTip>
                          ) : (
                            "—"
                          )
                        }
                        label={`growth, ${data.term.name}`}
                        detail={data.growth ? undefined : "Not settled yet"}
                      />
                    </CurveFacts>
                    <SettlingNote curve={data.curve} settleAt={data.settleAt} />
                  </div>
                </div>
                <section aria-labelledby="standing-students">
                  <h2 id="standing-students" className={styles.sectionTitle}>
                    Each student
                  </h2>
                  <div className={styles.bands}>
                    <div className={styles.bandAxis}>
                      <span />
                      <GradeAxis grid={data.grid} grade={only} />
                    </div>
                    <div className={styles.bandList}>
                      <span
                        className={styles.bandColumnFrame}
                        aria-hidden="true"
                      >
                        <span
                          className={styles.bandColumn}
                          style={{
                            left: `${across(data.grid, -0.5)}%`,
                            width: `${across(data.grid, 0.5) - across(data.grid, -0.5)}%`,
                          }}
                        />
                      </span>
                      <ul>
                        {data.students.map((student) => (
                          <StudentBand
                            key={student.id}
                            student={student}
                            grid={data.grid}
                            orgId={data.class.org}
                            settleAt={data.settleAt}
                            showGrade={data.grades.length > 1}
                          />
                        ))}
                      </ul>
                    </div>
                    <div className={styles.bandAxis}>
                      <span />
                      <div>
                        <GradeAxis grid={data.grid} grade={only} />
                        <AxisEnds />
                      </div>
                    </div>
                  </div>
                  <p className={styles.legend}>
                    <span>
                      <i data-key="band" aria-hidden="true" />
                      95% range
                    </span>
                    <span>
                      <i data-key="dot" aria-hidden="true" />
                      Estimate
                    </span>
                    <span>
                      <i data-key="settling" aria-hidden="true" />
                      Fewer than {data.settleAt} answers
                    </span>
                  </p>
                </section>
                {/* The record of what the bands draw: each student's estimate
                  and growth with their ranges, kept as a detail list. */}
                <section
                  aria-labelledby="standing-numbers"
                  data-keeps-ranges=""
                >
                  <h2 id="standing-numbers" className={styles.sectionTitle}>
                    Estimates and growth
                  </h2>
                  <StudentNumbers
                    students={data.students}
                    orgId={data.class.org}
                    label={`${data.class.name}, each student`}
                    showGrade={data.grades.length > 1}
                    term={data.term.name}
                  />
                </section>
              </>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
