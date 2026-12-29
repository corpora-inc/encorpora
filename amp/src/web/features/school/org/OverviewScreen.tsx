import {
  ClassList,
  classColumn,
  teacherColumn,
  TeacherNames,
  type ListFigure,
} from "../class-columns";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { sheetState, useSheet } from "../../../nav/sheet";
import { useOpenView } from "../view-store";
import { useMemo } from "react";
import { formatLastDay } from "../../../../schools/calendar";
import type {
  AttentionItem,
  ClassUsage,
  OverviewResponse,
  SchoolUsage,
} from "../../../../schools/org-contracts";
import { Button, buttonClass } from "../../../ui/Button";
import { DataGrid, type DataGridColumn } from "../../../ui/DataGrid";
import { EmptyState } from "../../../ui/EmptyState";
import { InfoPopover } from "../../../ui/InfoPopover";
import { RowLink, RowList } from "../../../ui/RowList";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { currentSession, orgOptions } from "../api";
import {
  FigureTip,
  fullDay,
  number,
  type TipCard,
} from "../classes/teacher-shared";
import { OrgFrame } from "../OrgFrame";
import { PageHead } from "../parts";
import { classPath, orgPath } from "../paths";
import { LeaderNote } from "./LeaderNote";
import { hasLeaderNote } from "./leader-note";
import { TrendChart } from "./charts";
import { gradeSize } from "../../../../learning/level-check";
import { growthRangeWords, growthShort, growthWords } from "./growth-words";
import { compareClassNames } from "../sort";
import { useInvitedTeachers, type InvitedTeachers } from "../invited-teachers";
import { PrintSchoolCards } from "../cards/SchoolCards";
import { FirstClasses } from "../FirstClasses";
import {
  practiceWords,
  StartSchoolPractice,
  useSchoolPractice,
} from "../pilots/SchoolPractice";
import { AddSchool } from "./AddSchool";
import { overviewOptions, practiceOptions, unlicensed } from "./org-api";
import { doingWell, halfHaveGrown, quietRows, type Quiet } from "./quiet";
import { institutionPilotView, pilotLeft } from "../pilots/presentation";
import styles from "./Org.module.css";

const DAY = 86_400_000;
const dayAt = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
/** "Quarter 2, week 3 of 9", when the term is a real one; a whole year is
 * its name alone. */
function termLine(view: OverviewResponse) {
  const { term, today } = view;
  const weeks = Math.max(
    1,
    Math.ceil((dayAt(term.endsOn) - dayAt(term.startsOn) + DAY) / (7 * DAY)),
  );
  const week = Math.min(
    weeks,
    Math.floor((dayAt(today) - dayAt(term.startsOn)) / (7 * DAY)) + 1,
  );
  return term.name === "Last 12 weeks"
    ? ""
    : weeks > 30
      ? term.name
      : `${term.name}, week ${week} of ${weeks}`;
}
/** Practiced this week: the share of the roster as a bar, then the count.
 * `compact`, on a phone: the count, the bar a hairline under it. */
function ActiveCell({
  active,
  students,
  compact = false,
}: {
  active: number;
  students: number;
  compact?: boolean;
}) {
  if (!students) return <span className={styles.activeWords}>—</span>;
  const share = (active / students) * 100;
  return (
    <span className={compact ? styles.activeCompact : styles.activeCell}>
      <span className={styles.activeTrack} aria-hidden="true">
        <span className={styles.activeFill} style={{ width: `${share}%` }} />
      </span>
      <span className={styles.activeWords}>
        {number(active)} of {number(students)}
      </span>
    </span>
  );
}

type Usage = {
  name: string;
  students: number;
  active: number;
  minutes: number;
  growth: number | null;
  growthLow: number | null;
  growthHigh: number | null;
  placed: number;
};
/** Growth as its median, in grade words; where it likely sits and how many
 * students it is from are a tap away. */
function GrowthCell({ row, short = false }: { row: Usage; short?: boolean }) {
  // No one there to grow, as the column beside it says.
  if (!row.students) return <span>—</span>;
  const words = short ? growthShort(row) : growthWords(row);
  // Nobody settled yet: there is no more to open.
  if (row.growth === null || !row.placed) return <span>{words}</span>;
  return <FigureTip tip={growthTip(row)}>{words}</FigureTip>;
}
const growthTip = (row: Usage): TipCard => {
  const range = growthRangeWords(row);
  return {
    title: `${row.name}, growth this term`,
    figure: growthWords(row),
    unit: "median student",
    stats: [
      ...(range ? [{ label: "Likely", value: range }] : []),
      {
        label: "Settled",
        value: `${number(row.placed)} of ${number(row.students)}`,
      },
    ],
  };
};
const growthLabel = (row: Usage) =>
  !row.students
    ? "No students yet"
    : row.growth === null || !row.placed
      ? growthWords(row)
      : `${growthWords(row)}, from ${number(row.placed)} settled ${row.placed === 1 ? "student" : "students"}`;
const usageColumns = <Row extends Usage>(): DataGridColumn<Row>[] => [
  {
    id: "students",
    header: "Students",
    width: 88,
    align: "end",
    firstSort: "descending",
    compare: (a, b) => a.students - b.students,
    cell: (row) => number(row.students),
  },
  {
    id: "active",
    header: "Practiced this week",
    width: 170,
    firstSort: "descending",
    compare: (a, b) =>
      a.active / Math.max(1, a.students) - b.active / Math.max(1, b.students),
    cell: (row) => <ActiveCell active={row.active} students={row.students} />,
    cellLabel: (row) => `${row.active} of ${row.students}`,
  },
  {
    id: "minutes",
    header: "Minutes",
    width: 88,
    align: "end",
    firstSort: "descending",
    compare: (a, b) => a.minutes - b.minutes,
    cell: (row) => number(row.minutes),
  },
  {
    id: "growth",
    header: "Growth this term",
    width: 156,
    align: "end",
    firstSort: "descending",
    compare: (a, b) => (a.growth ?? -99) - (b.growth ?? -99),
    cell: (row) => <GrowthCell row={row} />,
    cellLabel: growthLabel,
  },
];
/** On a phone: practiced, minutes and growth, each labelled once above. */
const usageFigures = <Row extends Usage>(): ListFigure<Row>[] => [
  {
    column: "active",
    label: "Practiced",
    width: 64,
    cell: (row) => (
      <ActiveCell active={row.active} students={row.students} compact />
    ),
  },
  { column: "minutes", label: "Minutes", width: 52 },
  {
    column: "growth",
    label: "Growth",
    width: 68,
    cell: (row) => <GrowthCell row={row} short />,
  },
];

function ClassTable({
  orgId,
  rows,
  self,
  invited,
}: {
  orgId: string;
  rows: ClassUsage[];
  self: string | null;
  invited: InvitedTeachers;
}) {
  const columns = useMemo<DataGridColumn<ClassUsage>[]>(
    () => [
      // The same Class and Teacher columns as the Classes tab's list.
      classColumn<ClassUsage>((row) => classPath(orgId, row.id)),
      teacherColumn<ClassUsage>(self, invited),
      ...usageColumns<ClassUsage>(),
    ],
    [orgId, self, invited],
  );
  return (
    <ClassList
      label="Classes"
      columns={columns}
      rows={rows}
      href={(row) => classPath(orgId, row.id)}
      detail={(row) => (
        <TeacherNames
          teachers={row.teachers}
          self={self}
          invited={invited.get(row.id)}
        />
      )}
      figures={usageFigures<ClassUsage>()}
    />
  );
}

function SchoolTable({ rows }: { rows: SchoolUsage[] }) {
  const columns = useMemo<DataGridColumn<SchoolUsage>[]>(
    () => [
      {
        id: "name",
        header: "School",
        width: 230,
        compare: (a, b) => compareClassNames(a.name, b.name),
        cell: (row) => (
          <Link
            to="/$"
            params={{ _splat: orgPath(row.id) }}
            className={styles.rowLink}
          >
            {row.name}
          </Link>
        ),
      },
      {
        id: "classes",
        header: "Classes",
        width: 76,
        align: "end",
        firstSort: "descending",
        compare: (a, b) => a.classes - b.classes,
        cell: (row) => number(row.classes),
      },
      ...usageColumns<SchoolUsage>(),
    ],
    [],
  );
  return (
    <ClassList
      label="Schools"
      columns={columns}
      rows={rows}
      href={(row) => orgPath(row.id)}
      detail={(row) =>
        `${number(row.classes)} ${row.classes === 1 ? "class" : "classes"}`
      }
      figures={usageFigures<SchoolUsage>()}
    />
  );
}

/** Everything that wants a look, one row each and the whole row the way
 * there: what the school must do, the classes practicing least, then the one
 * to praise. */
function WhereToLook({
  attention,
  quiet,
  hrefOf,
  about,
}: {
  attention: readonly AttentionItem[];
  quiet: readonly Quiet[];
  hrefOf: (row: Quiet) => string;
  /** Who to ask: a class's teachers. */
  about: (row: Quiet) => string;
}) {
  const open = useOpenView();
  if (!attention.length && !quiet.length) return null;
  const rules = [
    ...attention.flatMap((item) => item.rule ?? []),
    ...(quiet.some((row) => row.why === "quiet")
      ? [
          "Quiet means under half of the weekly target over the last four finished weeks, and well under everyone else here.",
        ]
      : []),
    ...(quiet.some((row) => row.why === "stopped")
      ? [
          "A class where nobody has practiced is shown from Wednesday, once a third of the students here have.",
        ]
      : []),
    ...(quiet.some((row) => row.why === "well")
      ? [
          "Doing well is the one furthest past its weekly target over the last four finished weeks, with most of its students practicing.",
        ]
      : []),
  ];
  return (
    <section aria-labelledby="overview-look" className={styles.look}>
      <div className={styles.usageHead}>
        <InfoPopover
          title="How this list is made"
          details={
            <div className={styles.lookRules}>
              {rules.map((rule) => (
                <p key={rule} className={styles.doseDetail}>
                  {rule}
                </p>
              ))}
            </div>
          }
        >
          <h2 id="overview-look" className={styles.usageTitle}>
            Where to look
          </h2>
        </InfoPopover>
      </div>
      <RowList label="Where to look">
        {attention.map((item) => {
          const to = orgPath(item.action.org, item.action.path);
          return (
            <RowLink
              key={item.id}
              title={item.title}
              meta={item.detail}
              to={to}
              onClick={() => open(to, item.action.search ?? {})}
            />
          );
        })}
        {quiet.map((row) => (
          <RowLink
            key={row.id}
            title={
              row.why === "quiet"
                ? `${row.name} is quiet`
                : row.why === "well"
                  ? `${row.name} is doing well`
                  : `Nobody in ${row.name} has practiced this week`
            }
            meta={[about(row), quietWords(row)].filter(Boolean).join(" · ")}
            to={hrefOf(row)}
          />
        ))}
      </RowList>
    </section>
  );
}
const quietWords = (row: Quiet) =>
  row.weeks
    ? `${number(Math.round(row.minutes))} minutes a student a week lately, target ${number(row.target)}`
    : `Target ${number(row.target)} minutes a student a week`;

/** The seats, in one quiet line at the foot; the license has the rest. Left
 * out while the list above already speaks of the license or of seats. */
function Seats({
  orgId,
  seats,
}: {
  orgId: string;
  seats: OverviewResponse["seats"];
}) {
  const zone =
    useQuery(orgOptions(currentSession(), orgId)).data?.timezone ?? "UTC";
  // No seats in force while the institution's pilot runs: the pilot is
  // what lets students practice, so the line says so.
  const pilot =
    seats.pilot && !seats.seats ? institutionPilotView(seats.pilot) : null;
  if (!pilot && !seats.endsAt) return null;
  return (
    <p className={styles.seatLine}>
      <Link to="/$" params={{ _splat: orgPath(orgId, "license") }}>
        {pilot
          ? `${pilotLeft(pilot)}, through ${formatLastDay(pilot.until, zone)}`
          : `${number(seats.used)} of ${number(seats.seats)} seats in use, ${seats.evaluation ? "evaluation " : ""}through ${formatLastDay(seats.endsAt!, zone)}`}
      </Link>
    </p>
  );
}
const ABOUT_SEATS = new Set(["no-license", "license-ending", "seats"]);

/** A head's morning read, or a superintendent's: whether AMP is being used,
 * whether it is working, where to look, then every class or school. The
 * charts behind it are the views beside this one (Practice, Levels). A
 * district's is the same screen rolled up. */
export function OverviewScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  const session = currentSession();
  const overview = useQuery(overviewOptions(session, orgId));
  const practice = useQuery(practiceOptions(session, orgId)).data;
  const org = useQuery(orgOptions(session, orgId)).data;
  const invited = useInvitedTeachers(orgId, org?.can);
  const canImport = org?.can?.includes("roster.import") === true;
  const view = overview.data;
  const district = view ? view.org.kind !== "school" : false;
  const quiet = useMemo(() => {
    if (!practice) return [];
    const well = doingWell(practice);
    return [...quietRows(practice), ...(well ? [well] : [])];
  }, [practice]);
  const grown = practice ? halfHaveGrown(practice) : null;
  const placed = [...(view?.classes ?? []), ...(view?.schools ?? [])].reduce(
    (sum, row) => sum + row.placed,
    0,
  );
  // A school's first day: nothing here until it has a class.
  const first =
    !!view && !district && !view.classes?.length && !view.week.students;
  // A district's: nothing until it has a school.
  const noSchools = !!view && district && !view.schools?.length;
  // With no license, its classes' own free days decide who can practice:
  // they say so, in place of the lines about a license and seats.
  const practiceDays = useSchoolPractice(
    (view?.classes ?? [])
      .filter((row) => row.students > 0)
      .map((row) => row.id),
    !!view &&
      !district &&
      unlicensed(view) &&
      org?.can?.includes("pilot.read") === true,
  );
  const free =
    practiceDays.kind === "start" ||
    practiceDays.kind === "active" ||
    practiceDays.kind === "ending"
      ? practiceDays
      : null;
  // Nobody has practiced yet: the screen says what comes next, and leaves
  // out who hasn't signed in, since that is everyone.
  const unbegun =
    !!view &&
    view.week.students > 0 &&
    view.trend.every((week) => week.minutes === 0) &&
    !view.week.active;
  // A new year on a new roster: the classes came over empty, and nobody is
  // in one until this year's list comes in.
  const empty =
    !!view?.classes?.length &&
    view.week.students > 0 &&
    view.classes.every((row) => !row.students) &&
    canImport;
  const unseated = view?.attention.some((item) => item.id === "no-license");
  const attention: AttentionItem[] = [
    ...(empty
      ? [
          {
            id: "empty-classes",
            title: "This year’s classes are empty",
            detail: "Import the roster to put students in them.",
            action: { label: "Import", org: orgId, path: "import" },
          },
        ]
      : []),
    ...(view?.attention ?? []),
  ].filter(
    (item) =>
      // With no license, everyone waits for a seat: said once.
      (!unseated || item.id !== "seats") &&
      (!free || (item.id !== "no-license" && item.id !== "seats")) &&
      (!unbegun || district || item.id !== "never-signed-in"),
  );
  // Adding a school is a sheet over the district's list (nav/sheet.ts).
  const canAdd = district && org?.can?.includes("schools.add") === true;
  const { open: adding, onOpenChange: setAdding } = useSheet("add");
  const addSchool = canAdd ? (
    <Button variant="primary" onClick={() => setAdding(true)}>
      Add school
    </Button>
  ) : undefined;
  const canPractice = !!free || (!!view && !unlicensed(view));
  const teachersOf = (row: Quiet) =>
    (view?.classes?.find((item) => item.id === row.id)?.teachers ?? [])
      .filter((name) => name !== view?.personName)
      .join(", ");
  return (
    <OrgFrame orgId={orgId} nav="overview" title="Overview">
      {overview.isPending ? (
        <LoadingScreen overlay />
      ) : !view ? (
        <EmptyState
          title="This overview didn’t load"
          action={
            <Button variant="primary" onClick={() => void overview.refetch()}>
              Try again
            </Button>
          }
        >
          Check your connection, then try again.
        </EmptyState>
      ) : (
        <div className={styles.overview}>
          {(first || noSchools) && <PageHead title="Overview" />}
          {noSchools ? (
            <EmptyState title="No schools yet" action={addSchool}>
              Each one keeps its own classes, students and staff. You see how
              all of them are doing here.
            </EmptyState>
          ) : first ? (
            <FirstClasses
              orgId={orgId}
              canImport={canImport}
              other={
                org?.can?.includes("classes.create") ? (
                  <Link
                    to="/$"
                    params={{ _splat: orgPath(orgId, "classes") }}
                    state={sheetState("add") as never}
                    className={buttonClass("secondary")}
                  >
                    Add one class
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className={styles.read}>
                <div className={styles.lede}>
                  {/* The answer is the screen's title; the bar above says
                      whose it is. */}
                  <h1 className={styles.ledeFigures}>
                    {!view.week.students
                      ? "No students yet"
                      : free?.kind === "start" && !view.week.active
                        ? `${number(view.week.students)} ${view.week.students === 1 ? "student is" : "students are"} ready to start`
                        : unbegun && canPractice && !district
                          ? `Practice is on for ${number(view.week.students)} ${view.week.students === 1 ? "student" : "students"}`
                          : `${number(view.week.active)} of ${number(view.week.students)} ${view.week.students === 1 ? "student has" : "students have"} practiced this week`}
                  </h1>
                  <p className={styles.ledeDay}>
                    {fullDay(view.today)}
                    {termLine(view) ? ` · ${termLine(view)}` : ""}
                  </p>
                  {free && (
                    <p className={styles.ledeGrowth}>{practiceWords(free)}</p>
                  )}
                  {free?.kind === "start" &&
                    org?.can?.includes("pilot.manage") && (
                      <div className={styles.ledeAction}>
                        <StartSchoolPractice classIds={free.classIds} />
                      </div>
                    )}
                  {/* Practice is on and nobody has begun: their cards are
                      what gets them in. */}
                  {unbegun &&
                    !district &&
                    canPractice &&
                    free?.kind !== "start" &&
                    org?.can?.includes("signin.manage") && (
                      <div className={styles.ledeAction}>
                        <PrintSchoolCards
                          orgId={orgId}
                          classIds={(view.classes ?? [])
                            .filter((row) => row.students > 0)
                            .map((row) => row.id)}
                        />
                      </div>
                    )}
                  {(view.week.lastActive > 0 || grown !== null) && (
                    <p className={styles.ledeMore}>
                      {[
                        view.week.lastActive > 0 &&
                          `Last week, ${number(view.week.lastActive)} did.`,
                        grown !== null &&
                          `Half the students have grown at least ${gradeSize(grown)} this term.`,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    </p>
                  )}
                  {hasLeaderNote(view) && (
                    <div className={styles.ledeAction}>
                      <LeaderNote
                        view={view}
                        practice={practice}
                        demo={org?.demo === true}
                      />
                    </div>
                  )}
                </div>
                <WhereToLook
                  attention={attention}
                  quiet={quiet}
                  hrefOf={(row) =>
                    district
                      ? orgPath(row.id)
                      : `${classPath(orgId, row.id)}/time`
                  }
                  about={teachersOf}
                />
                {view.trend.filter((week) => week.minutes > 0).length > 1 && (
                  <section
                    aria-labelledby="overview-trend"
                    className={styles.glance}
                  >
                    <h2 id="overview-trend" className={styles.glanceTitle}>
                      Minutes a week
                    </h2>
                    <TrendChart weeks={view.trend} today={view.today} small />
                  </section>
                )}
              </div>
              <section aria-labelledby="overview-usage">
                {/* How the list's figures are made: a tap away, never a
                    paragraph under the table. */}
                <div className={styles.usageHead}>
                  <InfoPopover
                    title={`${district ? "Schools" : "Classes"}, how the figures are made`}
                    details={
                      <p className={styles.doseDetail}>
                        Growth is each {district ? "school" : "class"}’s median
                        pace of level on the days its uncertainty was at most
                        0.6 grades, across the days the term has run, from{" "}
                        {number(placed)} {placed === 1 ? "student" : "students"}
                        . It is said to the nearest half grade, and opens where
                        it likely sits (95%). Practiced means at least 5 active
                        minutes or 5 problems this week.
                      </p>
                    }
                  >
                    <h2 id="overview-usage" className={styles.usageTitle}>
                      {district ? "Schools" : "Classes"}
                    </h2>
                  </InfoPopover>
                  {addSchool}
                </div>
                {view.schools?.length ? (
                  <SchoolTable rows={view.schools} />
                ) : view.classes?.length ? (
                  <ClassTable
                    orgId={orgId}
                    rows={view.classes}
                    self={view.personName}
                    invited={invited}
                  />
                ) : (
                  <p className={styles.quiet}>
                    No classes yet.{" "}
                    <Link
                      to="/$"
                      params={{ _splat: orgPath(orgId, "classes") }}
                      state={sheetState("add") as never}
                    >
                      Add a class
                    </Link>
                  </p>
                )}
              </section>
              {!view.attention.some((item) => ABOUT_SEATS.has(item.id)) && (
                <Seats orgId={orgId} seats={view.seats} />
              )}
            </>
          )}
          {canAdd && org && (
            <AddSchool
              orgId={orgId}
              timezone={org.timezone}
              adopts={org.kind === "district"}
              open={adding}
              onOpenChange={setAdding}
            />
          )}
        </div>
      )}
    </OrgFrame>
  );
}
