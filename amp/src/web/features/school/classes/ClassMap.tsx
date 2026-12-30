import { useSession } from "../../../lib/session";
import type { SpaceWords } from "../../spaces/words";
import { measured, withoutLevel } from "../../../../learning/level-check";
import { EntityLink } from "../../../nav/links";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import type {
  GradeRow,
  MapResponse,
  MapStudent,
} from "../../../../schools/teacher-contracts";
import { Toast } from "../../../ui/Toast";
import { currentSession } from "../api";
import { FinalField, Suggested } from "./grade-parts";
import { gradebookOptions } from "./teacher-api";
import {
  byArea,
  fitScale,
  LevelAxis,
  LevelBar,
  LevelNotStarted,
  LevelRows,
  likelyInWords,
  likelyRange,
  rangeWords,
  type Estimate,
  type RangeScale,
  WHOLE_SCALE,
} from "../../../ui/level-range";
import { Menu, MenuItem } from "../../../ui/Menu";
import { classUrl, parseSort, useClassView } from "./teacher-shared";
import styles from "./ClassMap.module.css";

/** A provisional guess wider than this rests against an end of the scale. */
const UNKNOWN_SD = 0.9;

type Placed = {
  student: MapStudent;
  /** Null before any work: not measured yet (the whole scale, a "?"). */
  estimate: Estimate | null;
  /** Too little work to place: a starting guess, drawn dashed. */
  estimated: boolean;
};

function place(student: MapStudent, lens: string): Placed {
  // No answers yet: not measured, whatever a served batch stored (Q-201).
  if (!measured(student.level?.overall))
    return { student, estimate: null, estimated: true };
  const known =
    lens === "overall"
      ? student.level?.overall
      : (student.level?.strands[lens] ?? student.level?.overall);
  return known
    ? {
        student,
        estimate: known,
        estimated:
          student.provisional ||
          (lens !== "overall" && !student.level?.strands[lens]),
      }
    : { student, estimate: null, estimated: true };
}

/** The scale for a set of placed rows: every measured row's whole likely
 * range and every measured learner's own-grade stripe. Before anyone is
 * measured, the whole curriculum, each row a "?" across it. Once someone is,
 * the scale fits them: a learner not started yet shows a pill, never a bar,
 * so one new student never flattens everyone else's (CP-5 #4). */
export function placedScale(
  rows: readonly Pick<Placed, "estimate" | "estimated" | "student">[],
  minSpan: number,
): RangeScale {
  const measured = rows.filter((row) => row.estimate);
  if (!measured.length) return WHOLE_SCALE;
  rows = measured;
  return fitScale(
    rows.flatMap((row) =>
      row.estimate && (!row.estimated || row.estimate.sd <= UNKNOWN_SD)
        ? [row.estimate]
        : [],
    ),
    {
      minSpan,
      include: rows.flatMap((row) => [
        ...(row.estimate ? [row.estimate.level] : []),
        ...(row.student.reference
          ? [row.student.reference.from, row.student.reference.to]
          : []),
      ]),
    },
  );
}

/**
 * The class on one scale: a row per student, one error bar each, for the
 * whole of their work or one area at a time. The scale spans the class's
 * real range, so a student far behind or far ahead has a whole bar like
 * everyone else; the stripe behind each bar is this course, or in a mixed
 * class the student's own grade. Only students: a teacher's own practice is
 * theirs, on `/me`.
 */
export function ClassMap({
  data,
  limitStrands,
  action,
  words,
  name,
  grades = true,
  crossCutting = false,
  plain = false,
}: {
  data: MapResponse;
  /** A teacher's map: modeling and reasoning too, after the five areas
   * (ui/level-range `byArea`). A family's map leaves them out. */
  crossCutting?: boolean;
  /** Ranges in grade words ("Gr 7–Geom"), not the scale’s decimals. */
  plain?: boolean;
  /** Each row's name, linked where the composing screen opens a learner;
   * by default the learner's record over the page. */
  name?: (student: MapStudent) => ReactNode;
  /** A small class's term grade line under each learner. */
  grades?: boolean;
  /** Who its rows are, in the space's words (features/spaces/words.ts). */
  words: Pick<SpaceWords, "learner">;
  /** On Today the map is a glance, with the areas that have the most work. */
  limitStrands?: number;
  /** Before anyone has practiced: the one step that starts it. */
  action?: ReactNode;
}) {
  const [search, set] = useClassView();
  const strands = limitStrands
    ? data.strands.slice(0, limitStrands)
    : byArea(data.strands, { crossCutting });
  const lens =
    typeof search.lens === "string" &&
    strands.some((strand) => strand.id === search.lens)
      ? search.lens
      : "overall";
  const label = (id: string) =>
    data.strands.find((strand) => strand.id === id)?.label ?? "Overall";
  const placed = useMemo(
    () => data.students.map((student) => place(student, lens)),
    [data, lens],
  );
  // Every whole likely range and every own-grade stripe, so nobody's bar
  // runs off an end; only a provisional guess too wide to mean much rests
  // its band against an end, with its dot inside.
  const scale = useMemo(() => placedScale(placed, 4), [placed]);
  const starting = placed.every((row) => row.estimated);
  // Before anyone has worked, each row is a "?" across the whole scale;
  // after, a learner with no level is a pill that says why, on a scale
  // fitted to the rest.
  const nobody = placed.every((row) => !row.estimate && !row.student.started);
  const sort = parseSort(search.sort);
  const byName = sort?.column === "student";
  const direction = sort?.direction ?? (byName ? "ascending" : "descending");
  const rows = useMemo(() => {
    const sign = direction === "ascending" ? 1 : -1;
    return [...placed].sort((a, b) => {
      if (byName)
        return sign * a.student.name.localeCompare(b.student.name, "en");
      // Who has too little work to place goes after everyone who has.
      if (a.estimated !== b.estimated) return a.estimated ? 1 : -1;
      return (
        sign * ((a.estimate?.level ?? 0) - (b.estimate?.level ?? 0)) ||
        a.student.name.localeCompare(b.student.name, "en")
      );
    });
  }, [placed, byName, direction]);
  const sortBy = (column: "student" | "level") => {
    const current = byName ? "student" : "level";
    const next =
      column === current
        ? direction === "ascending"
          ? "descending"
          : "ascending"
        : column === "student"
          ? "ascending"
          : "descending";
    set({ sort: `${column}:${next}` });
  };
  const reading = (row: Placed) => {
    if (!row.estimate) return withoutLevel(row.student.started).toLowerCase();
    const [from, to] = likelyRange(row.estimate);
    if (row.estimated)
      return `a first guess, ${plain ? likelyInWords([from, to]).toLowerCase() : `likely grade ${from.toFixed(1)} to ${to.toFixed(1)}`}`;
    const reference = row.student.reference;
    const where = !reference
      ? ""
      : to < reference.from
        ? ", below this course"
        : from > reference.to
          ? ", past this course"
          : ", around this course";
    return plain
      ? `${likelyInWords([from, to]).toLowerCase()}${where}`
      : `likely grade ${from.toFixed(1)} to ${to.toFixed(1)}${where}`;
  };
  const lenses = ["overall", ...strands.map((strand) => strand.id)];
  // A family or a small group: each learner's whole picture, every area,
  // stacked down the page on one shared scale.
  if (data.students.length <= SMALL_CLASS && !limitStrands)
    return (
      <SmallClassMap
        data={data}
        starting={starting}
        action={action}
        name={name}
        grades={grades}
        crossCutting={crossCutting}
        plain={plain}
      />
    );
  return (
    <div className={styles.map}>
      {/* Before any practice, only the step that starts it. */}
      {starting && action && <div className={styles.starting}>{action}</div>}
      <div className={styles.toolbar} hidden={starting || undefined}>
        <Menu
          align="start"
          label={label(lens)}
          aria-label={`Area: ${label(lens)}`}
        >
          {lenses.map((id) => (
            <MenuItem
              key={id}
              selected={id === lens}
              onSelect={() => set({ lens: id })}
            >
              {label(id)}
            </MenuItem>
          ))}
        </Menu>
      </div>
      <div
        className={styles.table}
        role="table"
        aria-label={`Map, ${label(lens)}`}
      >
        <div className={styles.head} role="row">
          <span role="columnheader" aria-sort={byName ? direction : "none"}>
            <SortButton
              label={capital(words.learner)}
              active={byName}
              direction={direction}
              onClick={() => sortBy("student")}
            />
          </span>
          <span
            role="columnheader"
            aria-sort={byName ? "none" : direction}
            className={styles.levelHead}
          >
            <SortButton
              label="Level"
              active={!byName}
              direction={direction}
              onClick={() => sortBy("level")}
            />
            <span className={styles.headAxis}>
              <LevelAxis scale={scale} />
            </span>
          </span>
          <span role="columnheader" className={styles.numbersHead}>
            Likely
          </span>
        </div>
        {rows.map((row) => (
          <div
            key={row.student.id}
            className={styles.row}
            role="row"
            data-strand={lens === "overall" ? undefined : lens}
          >
            <span role="cell" className={styles.name}>
              {name ? (
                name(row.student)
              ) : (
                <EntityLink
                  entity={{ kind: "student", id: row.student.id }}
                  className={styles.student}
                  data-map-student={row.student.id}
                >
                  {row.student.name}
                </EntityLink>
              )}
            </span>
            <span
              role="cell"
              className={styles.bar}
              aria-label={`${row.student.first}: ${reading(row)}`}
            >
              {!row.estimate && !nobody ? (
                <LevelNotStarted label={withoutLevel(row.student.started)} />
              ) : (
                <LevelBar
                  estimate={row.estimate}
                  scale={scale}
                  band={
                    row.student.reference
                      ? [row.student.reference.from, row.student.reference.to]
                      : null
                  }
                  estimated={row.estimated}
                />
              )}
            </span>
            <span role="cell" className={styles.numbers}>
              {/* Not measured: the bar's "?" or pill says it. A starting
                  guess: its range, quieter, as its dashed bar is. */}
              {!row.estimate ? null : row.estimated ? (
                <span className={styles.notYet} data-guess="">
                  {plain
                    ? rangeWords(likelyRange(row.estimate))
                    : likelyRange(row.estimate)
                        .map((value) => value.toFixed(1))
                        .join("–")}
                </span>
              ) : plain ? (
                rangeWords(likelyRange(row.estimate))
              ) : (
                likelyRange(row.estimate)
                  .map((value) => value.toFixed(1))
                  .join("–")
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Up to this many learners, the map shows each one whole. */
const SMALL_CLASS = 6;

/**
 * A small class (a family, a tutor's group): a section per learner, with
 * their overall level and every area as its own wide error bar, all on one
 * scale that spans the whole group, each over their own grade. Before
 * anyone has practiced, each learner's starting range alone.
 */
function SmallClassMap({
  data,
  starting,
  action,
  name,
  grades: graded,
  crossCutting,
  plain,
}: {
  data: MapResponse;
  starting: boolean;
  crossCutting: boolean;
  action?: ReactNode;
  name?: (student: MapStudent) => ReactNode;
  grades: boolean;
  plain: boolean;
}) {
  // The grade, as a line in each learner's section: a small class needs no
  // separate gradebook.
  const session = currentSession();
  const classPlace = { org: data.class.orgId, class: data.class.id };
  const book = useQuery({
    ...gradebookOptions(session, classPlace, undefined),
    enabled: graded && !!session,
  });
  const grades = new Map(
    (book.data?.students ?? []).map((row) => [row.id, row]),
  );
  const [message, setMessage] = useState("");
  // Every strand under its area of math, in the five areas' order.
  const areas = byArea(data.strands, { crossCutting });
  const learners = data.students.map((student) => ({
    student,
    overall: place(student, "overall"),
    areas: student.level
      ? areas.map((area) => {
          const row = place(student, area.id);
          return {
            id: area.id,
            label: area.label,
            heading: area.heading,
            nested: area.nested,
            estimate: row.estimate,
            estimated: row.estimated,
          };
        })
      : [],
  }));
  const nobody = learners.every(
    ({ overall, student }) => !overall.estimate && !student.started,
  );
  const scale: RangeScale = placedScale(
    learners.flatMap((learner) => [
      learner.overall,
      ...learner.areas.map((area) => ({
        student: learner.student,
        estimate: area.estimate,
        estimated: !!area.estimated,
      })),
    ]),
    6,
  );
  return (
    <div className={styles.map}>
      <Toast message={message} onDismiss={() => setMessage("")} />
      {/* Before any practice, only the step that starts it. */}
      {starting && action && <div className={styles.starting}>{action}</div>}
      {learners.map((learner) => {
        const { student, overall } = learner;
        const [from, to] = overall.estimate
          ? likelyRange(overall.estimate)
          : [0, 0];
        return (
          <section
            key={student.id}
            className={styles.learner}
            aria-labelledby={`map-${student.id}`}
          >
            <div className={styles.learnerHead}>
              <h2 id={`map-${student.id}`} className={styles.learnerName}>
                {name ? (
                  name(student)
                ) : (
                  <EntityLink
                    entity={{ kind: "student", id: student.id }}
                    className={styles.student}
                    data-map-student={student.id}
                  >
                    {student.name}
                  </EntityLink>
                )}
              </h2>
              {overall.estimate && !overall.estimated && (
                <p className={styles.learnerLevel}>
                  {plain
                    ? likelyInWords([from, to])
                    : `Likely ${from.toFixed(1)}–${to.toFixed(1)}`}
                </p>
              )}
            </div>
            <LevelRows
              overall={overall.estimate}
              notStarted={nobody ? undefined : withoutLevel(student.started)}
              // A pill needs no scale under it.
              axis={!!overall.estimate || nobody}
              // The scale over the rows, so it's on the first screen; a
              // starting guess's row says its range, never a status word.
              axisAt="top"
              guesses
              overallEstimated={overall.estimated}
              areas={learner.areas}
              scale={scale}
              wordRanges={plain}
              grade={
                student.reference
                  ? [student.reference.from, student.reference.to]
                  : null
              }
            />
            {/* A term's grade line only once there's work to grade (or a
                final set): a family's map carries no gradebook leftovers. */}
            {graded &&
              book.data?.term &&
              (grades.get(student.id)?.suggestion.status === "ready" ||
                grades.get(student.id)?.final != null) && (
                <GradeLine
                  place={classPlace}
                  term={book.data.term}
                  editable={
                    book.data.canEdit && book.data.term.state === "open"
                  }
                  row={grades.get(student.id)}
                  student={student}
                  onMessage={setMessage}
                />
              )}
          </section>
        );
      })}
    </div>
  );
}

const COMPONENT_NAMES = {
  course: "Course progress",
  growth: "Growth",
  practice: "Practice",
  retention: "Retention",
} as const;

/** A learner's grade for the open term, in one line: the suggestion and
 * what it rests on once there is enough work, and the final grade. */
function GradeLine({
  place,
  term,
  editable,
  row,
  student,
  onMessage,
}: {
  place: { org: string; class: string };
  term: { id: string; name: string };
  editable: boolean;
  row: GradeRow | undefined;
  student: MapStudent;
  onMessage: (message: string) => void;
}) {
  const session = useSession();
  const ready = row?.suggestion.status === "ready";
  // A final grade is a report-card entry: it appears once the term has work
  // to grade (or already has one), never as an empty box beside "Not enough
  // work yet".
  const final = ready || row?.final != null;
  return (
    <div className={styles.gradeLine} data-grade-line>
      <span className={styles.gradeTerm}>{term.name}</span>
      <span className={styles.gradeSuggested}>
        {row ? <Suggested suggestion={row.suggestion} /> : null}
        {ready && (
          <span className={styles.gradeParts}>
            {row!.suggestion.components
              .filter((part) => part.score !== null)
              .map(
                (part) =>
                  `${COMPONENT_NAMES[part.id]} ${Math.round(part.score!)}`,
              )
              .join(" · ")}
          </span>
        )}
      </span>
      {final && (
        <span className={styles.gradeFinal}>
          <span className={styles.gradeFinalLabel}>Final grade</span>
          <FinalField
            place={place}
            student={{
              id: student.id,
              name: student.name,
              first: student.first,
            }}
            term={term.id}
            final={row?.final ?? null}
            editable={editable}
            onError={onMessage}
            onSaved={onMessage}
          />
        </span>
      )}
    </div>
  );
}

function SortButton({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: "ascending" | "descending";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.sort}
      data-active={active || undefined}
      onClick={onClick}
    >
      {label}
      <svg
        viewBox="0 0 12 12"
        aria-hidden="true"
        className={styles.chevron}
        data-direction={active ? direction : undefined}
      >
        <path d="M3 4.5 6 7.5 9 4.5" />
      </svg>
    </button>
  );
}

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** What the marks mean. */
export function MapKey({
  data,
  words,
}: {
  data: MapResponse;
  /** The key's words in this space (features/spaces/words.ts). */
  words: Pick<SpaceWords, "ownGrade">;
}) {
  const { course } = data.class;
  return (
    <div className={styles.key}>
      <span className={styles.keyItem}>
        <span className={styles.keyCourse} />
        {course ? `${course.label}, this course` : words.ownGrade}
      </span>
      <span className={styles.keyItem}>
        <span className={styles.keyBand}>
          <span />
        </span>
        Likely range and best guess
      </span>
    </div>
  );
}
