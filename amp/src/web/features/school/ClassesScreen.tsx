import { reportError } from "../../lib/report-error";
import {
  ClassList,
  classColumn,
  teacherColumn,
  TeacherNames,
  type ListFigure,
} from "./class-columns";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useSheet } from "../../nav/sheet";
import { useScreenView } from "./view-store";
import { useRef, useState } from "react";
import { divisionLabels, formatDay } from "../../../schools/calendar";
import type {
  ClassResource,
  GradingKind,
  StudentResource,
} from "../../../schools/contracts";
import { useLoggedError } from "../../feedback";
import { Button, buttonClass } from "../../ui/Button";
import type { DataGridColumn } from "../../ui/DataGrid";
import { EmptyState } from "../../ui/EmptyState";
import { Segmented } from "../../ui/Segmented";
import { Select } from "../../ui/Select";
import { meOptions } from "../../lib/query";
import { StudyPlaceCard } from "../research/StudyPlaceCard";
import { Sheet } from "../../ui/Sheet";
import { TextField } from "../../ui/TextField";
import { Toast } from "../../ui/Toast";
import {
  calendarOptions,
  classesOptions,
  currentSession,
  orgOptions,
  refreshSchool,
  school,
  schoolGradingOptions,
  staffOptions,
} from "./api";
import { SettingMeta } from "./classroom/SettingMeta";
import { FirstClasses } from "./FirstClasses";
import { OrgFrame } from "./OrgFrame";
import { YearCalendar } from "./CalendarScreen";
import { ClassTargetSection } from "./classroom/ClassTargetSection";
import { ClassExperienceSection } from "./classroom/ExperienceScreens";
import { useRewardsSections } from "../rewards/sections-slot";
import { FormNote, PageHead } from "./parts";
import { yearsOptions } from "./org/org-api";
import { classPath, orgPath } from "./paths";
import { schoolSettingsHeld } from "./school-settings-words";
import { overSchools, useSchoolNames } from "./school-names";
import { SmallClassGrades } from "./classes/SmallClassGrades";
import { AccessLine, AccessSheets } from "./pilots/ClassAccess";
import { SMALL_CLASS } from "../navigation/shell-frame";
import styles from "./School.module.css";
import { COURSE_OPTIONS, courseFromName, courseLabel } from "./courses";
import { useInvitedTeachers, type InvitedTeachers } from "./invited-teachers";
import { Form } from "../../ui/Form";

const GRADING: GradingKind[] = ["year", "semester", "trimester", "quarter"];
const gradingLabel = (kind: GradingKind) =>
  kind === "year"
    ? "Full year"
    : kind === "custom"
      ? "Custom"
      : divisionLabels[kind].plural;

/** Who teaches a new class: nobody yet, someone new by email, or the person
 * with this id. */
const LATER = "";
const SOMEONE_NEW = "new";

/** "Add class", from a screen that can offer it: its name, who teaches it and
 * its course. It starts on the school's grading periods, and its Settings
 * change them. */
function AddClassSheet({
  orgId,
  open,
  assigns,
  onOpenChange,
}: {
  orgId: string;
  open: boolean;
  /** This person gives classes to teachers. */
  assigns: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const session = currentSession();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  // The course its name says, until someone picks one.
  const [picked, setPicked] = useState<string | null>(null);
  const course = picked ?? courseFromName(name) ?? "";
  const schoolGrading = useQuery(schoolGradingOptions(session, orgId)).data;
  const staff = useQuery({
    ...staffOptions(session, orgId),
    enabled: assigns && open,
  }).data;
  const teachers = (staff ?? [])
    .filter((person) =>
      person.roles.some((role) => role === "teacher" || role === "admin"),
    )
    .sort(
      (a, b) =>
        Number(b.self) - Number(a.self) || a.name.localeCompare(b.name, "en"),
    );
  const [teacher, setTeacher] = useState(LATER);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  // Made already, when giving it its teacher failed: a second try goes on
  // from there and never makes the class twice.
  const made = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  useLoggedError(error);
  const submit = async () => {
    if (!name.trim()) {
      setNameError("Enter a name for the class.");
      return;
    }
    const address = email.trim();
    if (
      teacher === SOMEONE_NEW &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
    ) {
      setEmailError("Enter their full email address.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      made.current ??= (
        await school.addClass(session, orgId, {
          name: name.trim(),
          gradingKind:
            schoolGrading && schoolGrading.kind !== "custom"
              ? schoolGrading.kind
              : "semester",
          ...(course ? { courseBands: [course] } : {}),
        })
      ).id;
      const person = teachers.find(({ id }) => id === teacher);
      if (teacher === SOMEONE_NEW)
        await school.invite(session, orgId, {
          email: address,
          role: "teacher",
          classIds: [made.current],
        });
      else if (person)
        await school.setStaffClasses(session, orgId, person.id, [
          ...person.classIds,
          made.current,
        ]);
      await refreshSchool(session);
      await navigate({
        to: "/$",
        params: { _splat: classPath(orgId, made.current) },
      });
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "save that class",
          fallback: made.current
            ? "The class is saved, its teacher isn’t. Try again."
            : "That class didn’t save. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Add a class">
      <Form
        className={styles.sheetForm}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="Class name"
          placeholder="Grade 5 Math"
          value={name}
          maxLength={100}
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            setNameError("");
          }}
        />
        {assigns && (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Teacher</span>
            <Select
              aria-label="Teacher"
              value={teacher}
              onValueChange={setTeacher}
            >
              <option value={LATER}>Choose later</option>
              {teachers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.self
                    ? "You"
                    : person.status === "invited"
                      ? `${person.email ?? person.name}, invited`
                      : person.name}
                </option>
              ))}
              <option value={SOMEONE_NEW}>Invite someone</option>
            </Select>
          </div>
        )}
        {assigns && teacher === SOMEONE_NEW && (
          <TextField
            label="Their email"
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder="teacher@school.example"
            value={email}
            error={emailError}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError("");
            }}
          />
        )}
        <div className={styles.field}>
          <span className={styles.fieldLabel}>Course</span>
          <Select aria-label="Course" value={course} onValueChange={setPicked}>
            {COURSE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <FormNote error={error} />
        <Button
          variant="primary"
          type="submit"
          aria-busy={busy}
          disabled={busy}
          className={styles.sheetAction}
        >
          Add class
        </Button>
      </Form>
    </Sheet>
  );
}

const classColumns = (
  orgId: string,
  earlier: boolean,
  self: string | null | undefined,
  invited: InvitedTeachers,
  /** Some class grades by other periods than the rest: worth a column. */
  mixed: boolean,
  /** Some class has a course: with none, every row would say the same. */
  taught: boolean,
  /** A district's schools, by id. */
  schools: ReadonlyMap<string, string>,
): DataGridColumn<ClassResource>[] => [
  // The same Class and Teacher columns as the Overview's table.
  classColumn<ClassResource>((row) => classHome(orgId, row.id, earlier)),
  ...(schools.size
    ? [
        {
          id: "school",
          header: "School",
          width: 180,
          compare: (a: ClassResource, b: ClassResource) =>
            (schools.get(a.orgId) ?? "").localeCompare(
              schools.get(b.orgId) ?? "",
              "en",
            ),
          cell: (row: ClassResource) => schools.get(row.orgId) ?? "",
        },
      ]
    : []),
  teacherColumn<ClassResource>(self, invited),
  // Who is in it today: an earlier year's class has nobody, and its gradebook
  // lists who was.
  ...(earlier
    ? []
    : [
        {
          id: "students",
          header: "Students",
          width: 90,
          align: "end" as const,
          firstSort: "descending" as const,
          compare: (a: ClassResource, b: ClassResource) =>
            a.studentCount - b.studentCount,
          cell: (row: ClassResource) => row.studentCount,
        },
      ]),
  ...(taught
    ? [
        {
          id: "course",
          header: "Course",
          width: 160,
          cell: (row: ClassResource) => courseLabel(row.courseBands),
        },
      ]
    : []),
  ...(mixed
    ? [
        {
          id: "grading",
          header: "Grading periods",
          width: 130,
          cell: (row: ClassResource) => gradingLabel(row.gradingKind),
        },
      ]
    : []),
];

/** On a phone: who's in it and what it teaches; its periods are in its
 * Settings. */
const classFigures: ListFigure<ClassResource>[] = [
  { column: "students", label: "Students", width: 60 },
  {
    column: "course",
    label: "Course",
    width: 92,
    cell: (row) => (
      <span className={styles.courseFigure}>
        {courseLabel(row.courseBands)}
      </span>
    ),
  },
];

/** A class from another year opens on its gradebook: there's no today in it. */
const classHome = (orgId: string, classId: string, earlier: boolean) =>
  earlier
    ? `${classPath(orgId, classId)}/gradebook`
    : classPath(orgId, classId);

/** The years to switch between. A district's schools each hold their own
 * "2026–27", and it is one year to whoever reads the list. */
type YearChoice = {
  id: string;
  ids: string[];
  name: string;
  startsOn: string;
  endsOn: string;
  inUse: boolean;
};
function yearsByName(years: readonly Omit<YearChoice, "ids">[]): YearChoice[] {
  const byName = new Map<string, YearChoice>();
  for (const year of years) {
    const same = byName.get(year.name);
    if (same) {
      same.ids.push(year.id);
      same.inUse ||= year.inUse;
    } else byName.set(year.name, { ...year, ids: [year.id] });
  }
  return [...byName.values()];
}

export function ClassesScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  // The year shown and the "own periods" filter: this screen's view, never
  // the address (view-store.ts).
  const [search, setView] = useScreenView<{
    year: string;
    periods: string;
  }>();
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  const years = yearsByName(useQuery(yearsOptions(session, orgId)).data ?? []);
  // From the school's Settings: only the classes with their own periods.
  const grading = useQuery({
    ...schoolGradingOptions(session, orgId),
    enabled: search.periods === "own",
  }).data;
  const inUse = years.find((entry) => entry.inUse);
  const asked = years.find((entry) => entry.ids.includes(search.year ?? ""));
  // The year in use is the plain address; anything else is a year someone chose.
  const year = asked && asked.id !== inUse?.id ? asked : undefined;
  const classes = useQueries({
    queries: (year?.ids ?? [undefined]).map((id) => ({
      ...classesOptions(session, orgId, id),
      placeholderData: keepPreviousData,
    })),
    combine: (reads) => ({
      data: reads.flatMap((read) => read.data ?? []),
      isError: reads.some((read) => read.isError),
      refetch: () => Promise.all(reads.map((read) => read.refetch())),
    }),
  });
  const district = overSchools(org);
  const schools = useSchoolNames(orgId, org);
  const ownPeriods = search.periods === "own" && !!grading;
  const rows = classes.data.filter(
    (row) => !ownPeriods || row.gradingKind !== grading!.kind,
  );
  const earlier = !!year && !!inUse && year.endsOn < inUse.startsOn;
  const canAdd = org?.can?.includes("classes.create") && !year && !district;
  const invited = useInvitedTeachers(orgId, org?.can);
  const { open: adding, onOpenChange: setAdding } = useSheet("add");
  // Already read by the shell: the account, for the study's word on its
  // place (features/research; docs/research-join.md, "Keeping a place").
  const me = useQuery(meOptions(session)).data;
  return (
    <OrgFrame orgId={orgId} nav="classes" title="Classes">
      <PageHead
        title="Classes"
        // A count only for a list that runs past the first screen. The
        // year is the switch's to say.
        detail={
          rows.length > SMALL_CLASS
            ? `${rows.length} ${rows.length === 1 ? "class" : "classes"}`
            : undefined
        }
      />
      {me?.signedIn && <StudyPlaceCard me={me} />}
      {years.length > 1 && (
        <div className={`${styles.toolbar} ${styles.years}`}>
          <Segmented
            label="School year"
            compact
            dense
            value={(year ?? inUse)?.id ?? null}
            onChange={(value) =>
              setView({ year: value === inUse?.id ? undefined : value })
            }
            options={years
              .slice(0, 4)
              .reverse()
              .map((entry) => ({ value: entry.id, label: entry.name }))}
          />
        </div>
      )}
      {ownPeriods && (
        <p className={styles.quiet} data-own-periods="">
          Classes with their own grading periods ·{" "}
          <Button
            variant="quiet"
            onClick={() => setView({ periods: undefined })}
          >
            Show all classes
          </Button>
        </p>
      )}
      {classes.isError ? (
        <EmptyState
          title="Your classes didn’t load"
          action={
            <Button variant="secondary" onClick={() => void classes.refetch()}>
              Try again
            </Button>
          }
        />
      ) : rows.length ? (
        <ClassList
          label="Classes"
          columns={classColumns(
            orgId,
            earlier,
            org?.personName,
            invited,
            new Set(rows.map((row) => row.gradingKind)).size > 1,
            rows.some((row) => row.courseBands.length > 0),
            schools,
          )}
          rows={rows}
          href={(row) => classHome(orgId, row.id, earlier)}
          detail={(row) => (
            <>
              {schools.has(row.orgId) && (
                <span className={styles.rowSchool}>
                  {schools.get(row.orgId)}
                </span>
              )}
              <TeacherNames
                teachers={row.teachers}
                self={org?.personName}
                invited={invited.get(row.id)}
              />
            </>
          )}
          figures={classFigures.filter(({ column }) =>
            column === "course"
              ? rows.some((row) => row.courseBands.length > 0)
              : !earlier,
          )}
          action={
            canAdd ? (
              <Button variant="primary" onClick={() => setAdding(true)}>
                Add class
              </Button>
            ) : undefined
          }
        />
      ) : district ? (
        <EmptyState
          title="No classes yet"
          action={
            <Link
              to="/$"
              params={{ _splat: orgPath(orgId) }}
              className={buttonClass("primary")}
            >
              See schools
            </Link>
          }
        >
          Each school brings in its own.
        </EmptyState>
      ) : canAdd ? (
        <FirstClasses
          orgId={orgId}
          canImport={org?.can?.includes("roster.import") === true}
          other={
            <Button variant="secondary" onClick={() => setAdding(true)}>
              Add one class
            </Button>
          }
        />
      ) : (
        <EmptyState title="You’re not on a class yet">
          Your school’s admin adds you to classes.
        </EmptyState>
      )}
      {canAdd && (
        <AddClassSheet
          orgId={orgId}
          open={adding}
          assigns={org?.can?.includes("staff.manage") === true}
          onOpenChange={setAdding}
        />
      )}
    </OrgFrame>
  );
}

export const displayName = (row: StudentResource) =>
  row.displayName ??
  (row.familyName ? `${row.givenName} ${row.familyName}` : row.givenName);

/** A class's Settings: its year and grading, what its students see. Who is
 * in it and how they sign in are Students' (RosterScreen). */
export function ClassScreen() {
  const { org: orgId, class: classId } = useParams({ strict: false }) as {
    org: string;
    class: string;
  };
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  const classes = useQuery(classesOptions(session, orgId));
  const klass = classes.data?.find((entry) => entry.id === classId);
  const canEdit =
    org?.can?.includes("classes.update") || org?.teaches?.includes(classId);
  const family = org?.kind === "family";
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useLoggedError(error);
  const rewards = useRewardsSections();
  if (!klass)
    return (
      <OrgFrame orgId={orgId} nav="classes" title="Class">
        <EmptyState
          title="This class isn’t available"
          action={
            <Link
              to="/$"
              params={{ _splat: orgPath(orgId, "classes") }}
              className={buttonClass("secondary")}
            >
              See your classes
            </Link>
          }
        >
          It may have been archived, or it isn’t one of yours.
        </EmptyState>
      </OrgFrame>
    );
  const pick = (gradingKind: GradingKind) =>
    void school
      .updateClass(session, orgId, classId, { gradingKind })
      .then(() => refreshSchool(session))
      .then(() =>
        setNotice(
          `${klass.name} now uses ${gradingLabel(gradingKind).toLowerCase()}.`,
        ),
      )
      .catch((failure) =>
        setError(
          reportError(failure, {
            doing: "save that change",
            fallback: "That change didn’t save. Try again.",
          }),
        ),
      );
  // A family, a tutor or a lone class keeps its year here; a school's classes
  // pick only their grading periods, and the year is the school's
  // (docs/design/ia.md, "Where settings live").
  const small = org?.kind === "family" || org?.solo === true;
  const schoolSettings =
    !family &&
    ["calendar.read", "license.read", "privacy.read", "settings.read"].some(
      (permission) => org?.can?.includes(permission as never),
    );
  return (
    <OrgFrame
      orgId={orgId}
      nav={`class:${classId}`}
      title={klass.name}
      crumbs={[{ label: klass.name }]}
      narrow
    >
      <div className={styles.classSettings}>
        <PageHead
          title="Settings"
          detail={
            // Its course, where it has one: who is in it is Students'.
            family || !klass.courseBands.length
              ? undefined
              : courseLabel(klass.courseBands)
          }
        />
        <section className={styles.classMeta}>
          {!small && (
            <ClassGrading
              orgId={orgId}
              orgName={org?.name ?? "the school"}
              kind={klass.gradingKind}
              sessionId={klass.sessionId}
              canEdit={!!canEdit}
              onChange={pick}
            />
          )}
          {!family && <AccessLine place={{ org: orgId, class: classId }} />}
        </section>
        {/* A small family class sets it with its grades, below. */}
        {!family && <ClassTargetSection orgId={orgId} classId={classId} />}
        {rewards && (
          <rewards.ClassRewardsSection
            orgId={orgId}
            classId={classId}
            family={family}
          />
        )}
        <ClassExperienceSection classId={classId} family={family} />
        {small && org?.can?.includes("calendar.read") && (
          <YearCalendar
            orgId={orgId}
            compact
            grading={{
              value: klass.gradingKind,
              onChange: pick,
              disabled: !canEdit,
            }}
          />
        )}
        {schoolSettings && (
          <ul className={styles.settingsLinks}>
            {schoolSettings && (
              <li>
                <Link
                  to="/$"
                  params={{
                    _splat: orgPath(
                      orgId,
                      org?.can?.includes("settings.read")
                        ? "settings"
                        : "calendar",
                    ),
                  }}
                  className={styles.settingsLink}
                >
                  <span>
                    <strong>{org?.name ?? "School"} settings</strong>
                    <small>
                      For every class: {schoolSettingsHeld(org?.can ?? [])}
                    </small>
                  </span>
                  <span aria-hidden="true">›</span>
                </Link>
              </li>
            )}
          </ul>
        )}
        {/* A small class has no Grades tab: its target and records are here. */}
        {family && klass.studentCount <= SMALL_CLASS && (
          <SmallClassGrades orgId={orgId} classId={classId} />
        )}
      </div>
      {!family && <AccessSheets place={{ org: orgId, class: classId }} />}
      <Toast tone="status" message={notice} onDismiss={() => setNotice("")} />
      <Toast message={error} onDismiss={() => setError("")} />
    </OrgFrame>
  );
}

/** A school's class: its grading periods are the school's, said in one line
 * with their dates; a quiet action reveals the picker for the rare class that
 * needs its own (a split calendar, a semester block). A class that has its
 * own shows them, with the way back to the school's (Q-43). */
function ClassGrading({
  orgId,
  orgName,
  kind,
  sessionId,
  canEdit,
  onChange,
}: {
  orgId: string;
  orgName: string;
  kind: GradingKind;
  /** The class's year (or a term of it): the calendar holds other years'. */
  sessionId: string;
  canEdit: boolean;
  onChange: (kind: GradingKind) => void;
}) {
  const session = currentSession();
  const grading = useQuery(schoolGradingOptions(session, orgId)).data;
  const sessions = useQuery(calendarOptions(session, orgId)).data ?? [];
  const [choosing, setChoosing] = useState(false);
  if (!grading) return null;
  const follows = kind === grading.kind;
  const own = sessions.find((session) => session.id === sessionId);
  const year = own?.parentId ?? own?.id;
  const terms = sessions
    .filter((term) => term.kind === kind && (!year || term.parentId === year))
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map(
      (term) =>
        `${formatDay(term.startsOn, false)}–${formatDay(term.endsOn, false)}`,
    )
    .join(", ");
  if (follows && !choosing)
    return (
      <div className={styles.field} data-class-grading="follows">
        <span className={styles.fieldLabel}>Grading periods</span>
        <p className={styles.gradingLine}>
          {gradingLabel(kind)}, from {orgName}
          {terms && <span className={styles.quiet}> · {terms}</span>}
        </p>
        {canEdit && (
          <Button
            variant="quiet"
            align="start"
            onClick={() => setChoosing(true)}
          >
            Use different periods for this class
          </Button>
        )}
      </div>
    );
  return (
    <div
      className={styles.field}
      data-class-grading={follows ? "choosing" : "own"}
    >
      <span className={styles.fieldLabel}>Grading periods</span>
      <Segmented
        label="Grading periods"
        compact
        dense
        disabled={!canEdit}
        value={kind}
        onChange={(next) => {
          onChange(next);
          if (next === grading.kind) setChoosing(false);
        }}
        options={GRADING.map((value) => ({
          value,
          label: gradingLabel(value),
        }))}
      />
      <SettingMeta
        scope="class"
        own={!follows}
        setBy={null}
        lockedAbove={null}
        reset={
          canEdit && !follows
            ? {
                label: `Use ${orgName}’s`,
                onClick: () => {
                  onChange(grading.kind);
                  setChoosing(false);
                },
              }
            : undefined
        }
      />
    </div>
  );
}
