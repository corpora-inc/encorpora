import { reportError } from "../../../lib/report-error";
import { useSession } from "../../../lib/session";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  gradebookColumns,
  type GradebookColumn,
  type GradebookResponse,
  type GradeRow,
  type SuggestionResource,
  type TermResource,
} from "../../../../schools/teacher-contracts";
import { AppError } from "../../../lib/AppError";
import { Badge } from "../../../ui/Badge";
import { Button, buttonClass } from "../../../ui/Button";
import { CheckboxControl } from "../../../ui/Checkbox";
import { DataGrid, type DataGridColumn } from "../../../ui/DataGrid";
import { Dialog } from "../../../ui/Dialog";
import { EmptyState } from "../../../ui/EmptyState";
import { Meter } from "../../../ui/Meter";
import { Segmented } from "../../../ui/Segmented";
import { Sheet } from "../../../ui/Sheet";
import { Stepper } from "../../../ui/Stepper";
import { Toast } from "../../../ui/Toast";
import { sheetState, useSheet } from "../../../nav/sheet";
import { currentSession, orgOptions } from "../api";
import { ViewLink } from "../ViewLink";
import { useStaffSession } from "./api";
import {
  keptPerson,
  offersWholeClass,
  peopleShown,
  useClassHost,
  wholeClass,
  type ClassHost,
} from "./host";
import { EvidenceSheet } from "./EvidenceSheet";
import { AcceptGrades } from "./AcceptGrades";
import { FinalField, Suggested } from "./grade-parts";
import { CurveSheet, CurveStrip } from "./GradeCurve";
import { LmsSheet, lmsLabel } from "./LmsSheet";
import {
  downloadGradebook,
  downloadOneRoster,
  failureMessage,
  gradebookOptions,
  useCloseTerm,
  useSetTarget,
  type Place,
} from "./teacher-api";
import {
  classUrl,
  dayRange,
  LoadFailed,
  longDay,
  parseSort,
  useClassView,
  useKeyedSheet,
  uuidOr,
} from "./teacher-shared";
import styles from "./Teacher.module.css";

const COMPONENTS = [
  { id: "course", label: "Course progress" },
  { id: "growth", label: "Growth" },
  { id: "practice", label: "Practice" },
  { id: "retention", label: "Retention" },
] as const;
const COLUMN_LABELS: Record<GradebookColumn, string> = {
  sis: "SIS ID",
  name: "Student name",
  final: "Final grade",
  low: "Suggested low",
  high: "Suggested high",
  course: "Course progress",
  growth: "Growth",
  practice: "Practice",
  retention: "Retention",
  minutes: "Active minutes",
};
const scoreOf = (
  suggestion: SuggestionResource,
  id: (typeof COMPONENTS)[number]["id"],
) => suggestion.components.find((entry) => entry.id === id)?.score ?? null;

/** "Q2" where a term's name allows it: a segment holds a few characters. */
function shortName(name: string) {
  const match = /^(Semester|Trimester|Quarter|Term)\s+(\d+)$/i.exec(name);
  return match ? `${match[1]![0]!.toUpperCase()}${match[2]}` : name;
}

function ExportSheet({
  open,
  onOpenChange,
  place,
  term,
  onMessage,
  onError,
  words,
  school,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  place: Place;
  term: TermResource;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
  /** What the page calls the people in it. */
  words: ClassHost["words"];
  /** A school's class: its SIS ID and a OneRoster file. Elsewhere, a plain
   * spreadsheet of the grades. */
  school: boolean;
}) {
  const session = useSession();
  const offered = gradebookColumns.filter(
    (column) => school || column !== "sis",
  );
  const [columns, setColumns] = useState<ReadonlySet<GradebookColumn>>(
    () => new Set(offered),
  );
  const [busy, setBusy] = useState<"csv" | "zip" | null>(null);
  const run = (kind: "csv" | "zip") => {
    setBusy(kind);
    (kind === "csv"
      ? downloadGradebook(
          session,
          place,
          term.id,
          offered.filter((column) => columns.has(column)),
        )
      : downloadOneRoster(session, place, term.id)
    )
      .then((name) => {
        onMessage(`Downloaded ${name}.`);
        onOpenChange(false);
      })
      .catch((error) =>
        onError(
          reportError(error, {
            doing: "download that file",
            fallback:
              "That file didn’t download. Check your connection and try again.",
          }),
        ),
      )
      .finally(() => setBusy(null));
  };
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Export grades"
      description={term.name}
    >
      <div className={styles.exportSheet}>
        <section>
          <h3>{school ? "Gradebook CSV" : "A spreadsheet of the grades"}</h3>
          <div className={styles.columnPicks}>
            {offered.map((column) => (
              <label key={column} className={styles.columnPick}>
                <CheckboxControl
                  checked={columns.has(column)}
                  onChange={(event) => {
                    const next = new Set(columns);
                    if (event.target.checked) next.add(column);
                    else next.delete(column);
                    setColumns(next);
                  }}
                />
                <span>
                  {column === "name"
                    ? `${words.Learner} name`
                    : COLUMN_LABELS[column]}
                </span>
              </label>
            ))}
          </div>
          {columns.size > 0 ? (
            <Button
              variant="primary"
              aria-busy={busy === "csv" || undefined}
              disabled={busy !== null}
              onClick={() => run("csv")}
            >
              Download CSV
            </Button>
          ) : (
            <p className={styles.exportHint}>
              Choose at least one column to download.
            </p>
          )}
        </section>
        {school && (
          <section>
            <h3>OneRoster 1.2</h3>
            <p className={styles.exportHint}>
              Only final grades you’ve entered are sent.
            </p>
            <Button
              variant="secondary"
              aria-busy={busy === "zip" || undefined}
              disabled={busy !== null}
              onClick={() => run("zip")}
            >
              Download ZIP
            </Button>
          </section>
        )}
      </div>
    </Sheet>
  );
}

/** The one number a teacher sets. A school class starts at its school's target,
 * and stepping back to it follows the school again; a family's starts at "Not
 * set". Changes settle before they save, so stepping isn't a stream of
 * writes. */
/** Used by a class's Settings. */
export function WeeklyTarget({
  place,
  book,
  onError,
  hideLabel = false,
}: {
  place: Place;
  book: GradebookResponse;
  onError: (message: string) => void;
  hideLabel?: boolean;
}) {
  const session = useSession();
  const save = useSetTarget(session, place);
  const stored = book.weeklyTargetMinutes ?? 0;
  const inherited = book.inheritedTargetMinutes;
  const [value, setValue] = useState(stored);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!timer.current && !save.isPending) setValue(stored);
  }, [stored, save.isPending]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (book.targetLocked)
    return (
      <span className={styles.lockedTarget}>
        Weekly target {book.weeklyTargetMinutes} min, set by your school
      </span>
    );
  return (
    <Stepper
      label="Weekly target"
      hideLabel={hideLabel}
      value={value}
      min={inherited === null ? 0 : 15}
      max={300}
      step={15}
      format={(minutes) => (minutes === 0 ? "Not set" : `${minutes} min`)}
      onChange={(next) => {
        setValue(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = undefined;
          save.mutate(next === 0 || next === inherited ? null : next, {
            onError: (error) => {
              setValue(stored);
              onError(
                failureMessage(
                  error,
                  "The weekly target didn’t save. Check your connection and try again.",
                ),
              );
            },
          });
        }, 400);
      }}
    />
  );
}

/** One made-up line of the gradebook, for the empty state: what a suggested
 * range and its four parts look like once there's work. */
function ExampleGrade({ name }: { name: string }) {
  const parts = [
    ["Course progress", 92],
    ["Growth", 100],
    ["Practice", 56],
    ["Retention", 96],
  ] as const;
  return (
    <div className={styles.exampleGrade}>
      <div className={styles.exampleGradeTop}>
        <span className={styles.exampleName}>{name}</span>
        <Suggested
          suggestion={{
            status: "ready",
            low: 85,
            high: 90,
            letters: "B to A−",
            letter: "B+",
            components: [],
            curve: null,
          }}
        />
      </div>
      <dl className={styles.gradeCardMeters}>
        {parts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <Meter value={value} label={label} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A class's term: a suggested range and four components per student, and a
 * final grade the teacher decides. Every row opens to its evidence. */
export function GradebookScreen({ host: given }: { host?: ClassHost } = {}) {
  const host = useClassHost(given);
  const place = host.place;
  const session = useStaffSession();
  const [search, set] = useClassView();
  const evidence = useKeyedSheet("student");
  const curveSheet = useSheet("curve");
  const exportSheet = useSheet("export");
  const lmsSheet = useSheet("lms");
  // Settings of a small class opens this with its close sheet.
  const closeSheet = useSheet("close");
  const requested = uuidOr(search.term);
  const book = useQuery(gradebookOptions(session, place, requested));
  const family =
    useQuery({
      ...orgOptions(currentSession(), place.org),
      refetchOnMount: false,
    }).data?.kind === "family";
  // What this page calls the people in it: its host's words, or a family
  // class's own at its class address.
  const words =
    given || !family
      ? host.words
      : {
          learner: "child",
          learners: "children",
          Learner: "Child",
          group: "your children",
        };
  const close = useCloseTerm(session, place);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [closingHere, setClosing] = useState(false);
  const closing = (closingHere || closeSheet.open) && offersWholeClass(host);
  const stopClosing = () => {
    setClosing(false);
    if (closeSheet.open) closeSheet.close();
  };
  const [announcement, setAnnouncement] = useState("");
  const data = book.data;
  const term = data?.term ?? null;
  // A shared link to a term that isn't this class's: the class's current term.
  const unknownTerm =
    !!requested && book.error instanceof AppError && book.error.status === 404;
  useEffect(() => {
    if (unknownTerm) set({ term: undefined });
    // `set` changes each render; this is about the failure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unknownTerm]);
  // Only a person this page shows ever opens, whatever the address says.
  const open = keptPerson(host, uuidOr(evidence.id));
  const editable = !!data?.canEdit && term?.state === "open";
  const rows = peopleShown(host, data?.students ?? []);
  // Whatever acts on the whole class (export, closing the term, the curve)
  // is offered only where this page shows the whole class, so what it says
  // it will change is exactly what the server changes.
  const whole = wholeClass(host, rows.length, data?.students.length ?? 0);
  // The curve and every figure read the people shown, never the others.
  const shown = data && host.keep ? { ...data, students: rows } : data;
  const entered = rows.filter((row) => row.final).length;
  // Who the sheet showed last, once the URL has already moved on.
  const lastOpen = useRef(open);
  if (open) lastOpen.current = open;

  const final = (row: GradeRow) => (
    <FinalField
      place={place}
      student={row}
      term={term?.id ?? ""}
      final={row.final}
      editable={editable}
      onError={setError}
      onSaved={setAnnouncement}
    />
  );
  const name = (row: GradeRow) => (
    <button
      type="button"
      className={styles.student}
      data-student={row.id}
      onClick={() => evidence.show(row.id)}
    >
      <span>{row.name}</span>
    </button>
  );
  const meter = (row: GradeRow, id: (typeof COMPONENTS)[number]["id"]) => {
    const score = scoreOf(row.suggestion, id);
    const label = COMPONENTS.find((entry) => entry.id === id)!.label;
    return score === null ? (
      <span className={styles.noScore} aria-label={`${label}: not yet`}>
        —
      </span>
    ) : (
      <Meter value={score} label={`${label} for ${row.name}`} />
    );
  };
  const columns = useMemo<DataGridColumn<GradeRow>[]>(
    () => [
      {
        id: "student",
        header: words.Learner,
        width: 160,
        compare: (a, b) => a.name.localeCompare(b.name, "en"),
        cell: name,
      },
      {
        id: "suggested",
        header: "Suggested",
        width: 130,
        firstSort: "descending",
        compare: (a, b) => (a.suggestion.low ?? -1) - (b.suggestion.low ?? -1),
        cell: (row) => <Suggested suggestion={row.suggestion} />,
      },
      ...COMPONENTS.map(({ id, label }): DataGridColumn<GradeRow> => ({
        id,
        header: label,
        // Room for "Course progress" and its sort chevron on one line.
        width: 96,
        firstSort: "descending",
        compare: (a, b) =>
          (scoreOf(a.suggestion, id) ?? -1) - (scoreOf(b.suggestion, id) ?? -1),
        cell: (row) => meter(row, id),
      })),
      {
        id: "final",
        header: "Final",
        width: 96,
        cell: final,
      },
    ],
    // Cells read the current row and term; a row only changes with new data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [term?.id, editable, session, place.class, words.Learner],
  );
  const card = (row: GradeRow) => (
    <div className={styles.gradeCard}>
      <div className={styles.gradeCardTop}>
        {name(row)}
        <div className={styles.gradeCardFinal}>
          <span aria-hidden="true">Final</span>
          {final(row)}
        </div>
      </div>
      <div className={styles.gradeCardSuggested}>
        <Suggested suggestion={row.suggestion} />
      </div>
      {row.suggestion.status === "ready" && (
        <dl className={styles.gradeCardMeters}>
          {COMPONENTS.map(({ id, label }) => (
            <div key={id}>
              <dt>{label}</dt>
              <dd>{meter(row, id)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
  const missing = rows.length - entered;
  // A curve ranks a class, so it needs one with a letter to give.
  const curved =
    !!data?.curve &&
    rows.length > 1 &&
    !rows.some((row) => row.suggestion.status === "facts-only");
  const curveOpen = curved && editable && whole && curveSheet.open;
  // Nobody has a week's work yet: what a grade will look like, not a table of
  // dashes.
  const waiting =
    rows.length > 0 &&
    rows.every(
      (row) => row.suggestion.status === "not-enough-work" && !row.final,
    );
  return (
    <host.Frame
      className={data?.class.name}
      loading={book.isPending}
      tab="gradebook"
    >
      {!data ? (
        <LoadFailed what="The gradebook" onRetry={() => void book.refetch()} />
      ) : !term ? (
        <EmptyState
          title={
            given
              ? "No grading periods yet"
              : "This class has no grading periods yet"
          }
          action={
            <Link
              to="/$"
              params={{
                // A family's calendar is a section of its class's Settings.
                _splat: given
                  ? host.href("report-cards")
                  : family
                    ? host.href("settings")
                    : `school/${place.org}/calendar`,
              }}
              className={buttonClass("primary")}
            >
              {given ? "Set grading periods" : "Open the calendar"}
            </Link>
          }
        >
          {given
            ? "Set the grading periods under Report cards."
            : "Add the school year and its terms."}
        </EmptyState>
      ) : (
        <div className={styles.gradePage} aria-busy={book.isFetching}>
          <div className={styles.gradeHead}>
            <div className={styles.gradeTitle}>
              <h1>{term.name} grades</h1>
              <p>{dayRange(term.startsOn, term.endsOn)}</p>
            </div>
            <div className={styles.gradeControls}>
              {data.terms.length > 1 && (
                <div className={styles.term}>
                  <Segmented<string>
                    compact
                    dense
                    label="Term"
                    value={requested ?? term.id}
                    options={data.terms.map((entry) => ({
                      value: entry.id,
                      label: shortName(entry.name),
                    }))}
                    onChange={(value) => set({ term: value })}
                  />
                </div>
              )}
            </div>
          </div>
          {term.state === "upcoming" ? (
            <div className={styles.gradeEmpty}>
              <EmptyState
                title={`${term.name} starts ${longDay(term.startsOn)}`}
              >
                Suggested ranges appear here once {words.learners} have work in
                this term.
              </EmptyState>
            </div>
          ) : rows.length === 0 ? (
            <div className={styles.gradeEmpty}>
              <EmptyState
                title={`No ${words.learners} in this term`}
                example={<ExampleGrade name={`A ${words.learner}`} />}
                action={
                  <Link
                    to="/$"
                    params={{
                      _splat: given
                        ? host.href("today")
                        : family
                          ? "family/learners"
                          : classUrl(place.org, place.class, "import"),
                    }}
                    // A family's own children: the add sheet opens over the
                    // screen it lands on.
                    state={
                      (given ? sheetState("add-children") : undefined) as never
                    }
                    className={buttonClass("primary")}
                  >
                    {given || family ? "Add a child" : "Add students"}
                  </Link>
                }
              />
            </div>
          ) : waiting ? (
            <div className={styles.gradeEmpty}>
              <EmptyState
                title="Suggested grades appear after a week of work"
                example={<ExampleGrade name={`A ${words.learner}`} />}
                action={
                  // A week of work starts with class: the bar's Start class.
                  // A family's Today is its tab, in the bar. A class with an
                  // LMS can publish its first assignment before any work.
                  given || family || !(whole && data.lms) ? undefined : (
                    <div className={styles.emptyActions}>
                      <Button variant="secondary" onClick={lmsSheet.show}>
                        {lmsLabel(data.lms)}
                      </Button>
                    </div>
                  )
                }
              >
                You decide every final grade.
              </EmptyState>
            </div>
          ) : (
            <>
              <div className={styles.toolbar}>
                <div className={styles.toolbarMain}>
                  {term.state === "closed" ? (
                    <Badge>Closed</Badge>
                  ) : data.canEdit && whole && (given || family) ? (
                    // A family sets it here; it grades everyone in the
                    // class, so only where all of them are shown.
                    <WeeklyTarget
                      place={place}
                      book={data}
                      onError={setError}
                    />
                  ) : data.canEdit && whole && !data.targetLocked ? (
                    // A school class sets it in its Settings.
                    <Link
                      to="/$"
                      params={{
                        _splat: classUrl(place.org, place.class, "settings"),
                      }}
                      className={buttonClass("quiet", "", "start")}
                    >
                      {data.weeklyTargetMinutes
                        ? `Weekly target: ${data.weeklyTargetMinutes} min`
                        : "Set a weekly target"}
                    </Link>
                  ) : (
                    <span className={styles.lockedTarget}>
                      {data.weeklyTargetMinutes
                        ? `Weekly target ${data.weeklyTargetMinutes} min`
                        : "No weekly target"}
                    </span>
                  )}
                </div>
                <span className={styles.count}>
                  {term.state === "closed"
                    ? "Grades in a closed term are frozen."
                    : `${entered} of ${rows.length} final grades entered`}
                </span>
                {editable && whole && (
                  <AcceptGrades
                    // Another term has its own step to take back.
                    key={term.id}
                    place={place}
                    term={term.id}
                    rows={rows}
                    words={words}
                    onMessage={setMessage}
                    onError={setError}
                  />
                )}
                <div className={styles.toolbarActions}>
                  {whole && (
                    <Button variant="quiet" onClick={exportSheet.show}>
                      Export
                    </Button>
                  )}
                  {whole && data.lms && (
                    // The class's LMS through Clever, by its own name.
                    <Button variant="quiet" onClick={lmsSheet.show}>
                      {lmsLabel(data.lms)}
                    </Button>
                  )}
                  {given && curved && editable && whole && (
                    <Button variant="quiet" onClick={curveSheet.show}>
                      Grading scale
                    </Button>
                  )}
                  {host.reportCards !== undefined ? (
                    host.reportCards
                  ) : (
                    <ViewLink
                      to={host.href("report-cards")}
                      view={{ term: term.id }}
                      // Beside Export, never pulled over it: a start-aligned
                      // quiet button lines up with a column, and this one sits
                      // in a row.
                      className={buttonClass("quiet")}
                    >
                      Report cards
                    </ViewLink>
                  )}
                  {editable && whole && (
                    <Button
                      variant="secondary"
                      onClick={() => setClosing(true)}
                    >
                      Close term
                    </Button>
                  )}
                </div>
              </div>
              {/* How a few siblings spread over the letters says nothing. */}
              {curved && !given && (
                <CurveStrip
                  book={shown!}
                  term={term}
                  onEdit={editable && whole ? curveSheet.show : null}
                />
              )}
              <DataGrid
                label={`${term.name} grades`}
                columns={columns}
                rows={rows}
                rowKey={(row) => row.id}
                sort={
                  parseSort(search.sort) ??
                  // A host's own order (a family's children) until sorted.
                  (host.order
                    ? undefined
                    : { column: "student", direction: "ascending" })
                }
                onSortChange={(next) =>
                  set({ sort: `${next.column}:${next.direction}` })
                }
                onRowActivate={(row) => evidence.show(row.id)}
                rowHeight={52}
                rules={false}
                cardLayout="list"
                cardsSort={rows.length > 6}
                cardEstimate={200}
                card={card}
              />
            </>
          )}
        </div>
      )}
      {term && data && (
        <>
          <EvidenceSheet
            place={place}

            term={term.id}
            student={open}
            returnFocus={lastOpen.current}
            onClose={evidence.close}
            onError={setError}
            onSaved={setAnnouncement}
            links={
              given && host.record
                ? {
                    record: host.record,
                    reportCard: host.href("report-cards"),
                  }
                : undefined
            }
          />
          {curved && editable && whole && (
            <CurveSheet
              words={words}
              open={curveOpen}
              onOpenChange={(next) => {
                if (!next) curveSheet.close();
              }}

              place={place}
              book={data}
              term={term}
              onSaved={setMessage}
              onError={setError}
            />
          )}
          {whole && (
            <ExportSheet
              words={words}
              school={!given && !family}
              open={exportSheet.open}
              onOpenChange={(next) => {
                if (!next) exportSheet.close();
              }}

              place={place}
              term={term}
              onMessage={setMessage}
              onError={setError}
            />
          )}
          {whole && data.lms && (
            <LmsSheet
              open={lmsSheet.open}
              onOpenChange={(next) => {
                if (!next) lmsSheet.close();
              }}
              place={place}
              lms={data.lms}
              weeklyTargetMinutes={data.weeklyTargetMinutes}
            />
          )}
          <Dialog
            open={closing}
            onOpenChange={(next) => {
              if (!next && !close.isPending) stopClosing();
            }}
            title={`Close ${term.name}?`}
          >
            <div className={styles.dialog}>
              <p>
                This freezes every suggested range with the evidence behind it,
                and final grades can no longer change.
                {missing > 0
                  ? ` ${missing === 1 ? `1 ${words.learner} has` : `${missing} ${words.learners} have`} no final grade yet.`
                  : ""}
              </p>
              <div className={styles.dialogActions}>
                <Button
                  variant="secondary"
                  disabled={close.isPending}
                  onClick={stopClosing}
                >
                  Keep it open
                </Button>
                <Button
                  variant="primary"
                  aria-busy={close.isPending || undefined}
                  disabled={close.isPending}
                  onClick={() =>
                    close.mutate(term.id, {
                      onSuccess: () => {
                        stopClosing();
                        setMessage(`${term.name} is closed.`);
                      },
                      onError: (failure) => {
                        stopClosing();
                        setError(
                          failureMessage(
                            failure,
                            "The term didn’t close. Check your connection and try again.",
                          ),
                        );
                      },
                    })
                  }
                >
                  Close {term.name}
                </Button>
              </div>
            </div>
          </Dialog>
        </>
      )}
      <span className={styles.liveRegion} role="status">
        {announcement}
      </span>
      <Toast tone="status" message={message} onDismiss={() => setMessage("")} />
      <Toast message={error} onDismiss={() => setError("")} />
    </host.Frame>
  );
}
