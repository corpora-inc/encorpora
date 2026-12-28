import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { AGREEMENT_VERSION } from "../../../../schools/agreement";
import { startSchoolClassSchema } from "../../../../schools/pilot-contracts";
import { AppError } from "../../../lib/AppError";
import { meOptions } from "../../../lib/query";
import { useLoggedError } from "../../../feedback";
import { Button, buttonClass } from "../../../ui/Button";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { Select } from "../../../ui/Select";
import { TextArea, TextField } from "../../../ui/TextField";
import { Toast } from "../../../ui/Toast";
import { deviceTimeZone, useStartDemo } from "../../onboarding/starter-api";
import { StepFrame } from "../../onboarding/setup/StepFrame";
import {
  classesOptions,
  currentSession,
  orgsOptions,
  refreshSchool,
  school as schoolApi,
} from "../api";
import { COURSE_OPTIONS, courseFromName } from "../courses";
import { Authorization, CoveredBySchool } from "./Authorization";
import { classAuthorizationOptions, pilotApi } from "./api";
import {
  draftFor,
  NEW_SCHOOL,
  parseNames,
  START_STEPS,
  startStepUrl,
  useStartDraft,
  type StartDraft,
  type StartMade,
  type StartStep,
} from "./start-steps";
import styles from "./Start.module.css";
import { Form } from "../../../ui/Form";
import { FileButton } from "../../../ui/FileButton";
import { RowButton, RowList } from "../../../ui/RowList";
import { Sheet } from "../../../ui/Sheet";
import { readTable } from "../../../../schools/sources/csv";
import { readRosterFile } from "../roster-file";
import { useFlash } from "../classes/flash";
import {
  classLists,
  listedRows,
  typedBeside,
  type ClassList,
  type IdConflict,
} from "./class-list";

/** The course picker before a course is chosen. */
const NO_COURSE_YET = "choose";
/** The most names one class takes at setup (the start contract's limit). */
const MAX_NAMES = 500;
const fieldOk = (
  field: "schoolName" | "className" | "signerName",
  value: string,
) => startSchoolClassSchema.shape[field].safeParse(value).success;

/** The teacher's draft and the account's schools, as each step reads them. */
function useStart() {
  const session = currentSession();
  const account = useQuery(meOptions(session));
  const orgs = useQuery(orgsOptions(session));
  const store = useStartDraft();
  const draft = draftFor(store, session.accountId);
  const schools = (orgs.data ?? []).filter(
    (org) => org.kind === "school" && !org.demo,
  );
  // Come from the demo: no need to offer it again.
  const explored = (orgs.data ?? []).some((org) => org.demo);
  const school =
    draft.school === NEW_SCHOOL
      ? null
      : (schools.find((org) => org.id === draft.school) ?? schools[0] ?? null);
  const edit = (change: Partial<StartDraft>) =>
    store.edit(session.accountId, change);
  // The class's course, suggested by its name until the teacher picks one.
  // Never assumed: names alone say no grade, and a class of no course opens
  // on kindergarten counting.
  const course = draft.course ?? courseFromName(draft.className);
  const named =
    !!draft.className.trim() && (!!school || !!draft.schoolName.trim());
  // What the first step needs before the students: a school, a class and
  // its course.
  const classReady = named && course !== null;
  // The class this setup made, as the server has it now: its name and its
  // students are read, never kept here. A class the server no longer lists
  // (archived, or this teacher left it) is not shown as made.
  const classes = useQuery({
    ...classesOptions(session, draft.made?.orgId ?? ""),
    enabled: !!draft.made,
  });
  const saved = classes.data?.find((entry) => entry.id === draft.made?.classId);
  const made =
    draft.made && !(classes.data && !saved)
      ? {
          ...draft.made,
          name: saved?.name ?? null,
          students: saved?.studentCount ?? null,
          schoolName:
            (orgs.data ?? []).find((org) => org.id === draft.made?.orgId)
              ?.name ?? null,
        }
      : null;
  return {
    session,
    loading:
      account.isPending ||
      orgs.isPending ||
      (!!draft.made && classes.isPending),
    draft,
    schools,
    explored,
    school,
    course,
    named,
    classReady,
    made,
    edit,
    finish: (created: StartMade) => store.finish(session.accountId, created),
  };
}

/** `/school/start`: a teacher's class, in two calm steps (docs/product-model.md,
 * founder ruling 2026-11-15): no confirmed mailbox, contract, card or operator
 * first. Step one names the class; step two adds its students and accepts the
 * student data agreement, which is the one tick a class needs, inside the
 * flow. The class's 30-day pilot starts as it is made. */
export function SchoolStartScreen() {
  return <TeacherStart step="" />;
}
/** `/school/start/students`: the class's students, then the class is made. */
export function SchoolStartStudentsScreen() {
  return <TeacherStart step="students" />;
}

function TeacherStart({ step }: { step: StartStep }) {
  const start = useStart();
  if (start.loading) return <LoadingScreen overlay />;
  // The class is made: every step of its setup says so.
  if (start.made) return <MadeStep start={start} step={step} />;
  return step === "students" ? (
    // Another account's step is its own: no list waits from the one before.
    <StudentsStep key={start.session.accountId} start={start} />
  ) : (
    <ClassStep start={start} />
  );
}

type Start = ReturnType<typeof useStart>;
const steps = START_STEPS;
const index = (id: StartStep) => steps.findIndex((step) => step.id === id);

/** Where a class opens: on Today with its students, and without any on its
 * Students, whose first action adds them (a file, Clever, a paste). */
const classHome = (students: number) =>
  students
    ? "/school/$org/classes/$class/today"
    : "/school/$org/classes/$class/roster";

/** A finished setup has one screen, so no progress to show. */
const MADE_STEPS = [{ id: "", label: "Your class" }] as const;

/** The class is made. Its setup's steps stay in the tab's history behind
 * the class, so the browser's Back from the class lands on one. It shows the
 * class, saved, and the way into it: never an empty setup, which reads as if
 * nothing was kept and asks for the class again. Another class is one press
 * away. */
function MadeStep({ start, step }: { start: Start; step: StartStep }) {
  const made = start.made!;
  const navigate = useNavigate();
  const count = made.students;
  return (
    <StepFrame
      steps={MADE_STEPS}
      index={0}
      title={made.name ? `${made.name} is set up` : "Your class is set up"}
      lede={
        count === null || !made.schoolName
          ? undefined
          : count === 0
            ? `No students yet at ${made.schoolName}`
            : `${count} ${count === 1 ? "student" : "students"} at ${made.schoolName}`
      }
      next={
        <>
          <Button
            type="button"
            variant="quiet"
            onClick={async () => {
              // To the first step, then the empty setup: this screen is the
              // same on both steps, so nothing else shows on the way.
              if (step !== "")
                await navigate({ to: startStepUrl("") as never });
              start.edit({ made: null });
            }}
          >
            Set up another class
          </Button>
          <Link
            to={classHome(count ?? 1)}
            params={{ org: made.orgId, class: made.classId }}
            className={buttonClass("primary")}
            data-primary
          >
            Open your class
          </Link>
        </>
      }
    >
      {null}
    </StepFrame>
  );
}

/** Step one: the school (a teacher's own, or a new one), the class and its
 * course. Nothing is saved until the class is made. */
function ClassStep({ start }: { start: Start }) {
  const { draft, schools, explored, school, course, named, classReady, edit } =
    start;
  const navigate = useNavigate();
  const demo = useStartDemo(start.session);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"schoolName" | "className", string>>
  >({});
  useLoggedError(error);
  useLoggedError(Object.values(fieldErrors).filter(Boolean).join(" "));
  const formId = useId();
  const next = () => {
    const errors: typeof fieldErrors = {};
    if (!school && !fieldOk("schoolName", draft.schoolName))
      errors.schoolName = "Use letters, numbers and spaces.";
    if (!fieldOk("className", draft.className))
      errors.className = "Use letters, numbers and spaces.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    void navigate({ to: startStepUrl("students") as never });
  };
  return (
    <>
      <StepFrame
        steps={steps}
        index={index("")}
        title="Set up your class"
        href={startStepUrl}
        hint={
          classReady
            ? ""
            : named
              ? "Choose the course practice starts from."
              : school
                ? "Name your class to go on."
                : "Name your school and class to go on."
        }
        next={
          <>
            {!schools.length && !explored && (
              <Button
                type="button"
                variant="quiet"
                aria-busy={demo.isPending}
                disabled={demo.isPending}
                onClick={() =>
                  demo.mutate("class", {
                    onSuccess: (path) => void navigate({ href: `/${path}` }),
                    onError: (failure) => {
                      console.error("The demo class didn’t open", failure);
                      setError(failure.message);
                    },
                  })
                }
              >
                Explore a demo first
              </Button>
            )}
            <Button
              type="submit"
              form={formId}
              variant="primary"
              data-primary
              disabled={!classReady}
            >
              Next
            </Button>
          </>
        }
      >
        <Form
          id={formId}
          className={styles.fields}
          onSubmit={(event) => {
            event.preventDefault();
            next();
          }}
        >
          {schools.length > 0 && (
            <div className={styles.field}>
              <span className={styles.label} aria-hidden="true">
                School
              </span>
              <Select
                aria-label="School"
                value={school?.id ?? NEW_SCHOOL}
                onValueChange={(value) =>
                  // Another school has its own agreement: tick it again.
                  edit({ school: value, authorized: false, signerName: null })
                }
              >
                {schools.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
                <option value={NEW_SCHOOL}>A new school</option>
              </Select>
            </div>
          )}
          {!school && (
            <TextField
              label="School name"
              value={draft.schoolName}
              onChange={(event) => edit({ schoolName: event.target.value })}
              maxLength={200}
              autoComplete="organization"
              error={fieldErrors.schoolName}
            />
          )}
          <TextField
            label="Class name"
            value={draft.className}
            onChange={(event) => edit({ className: event.target.value })}
            maxLength={100}
            placeholder="Grade 3 Math"
            error={fieldErrors.className}
          />
          {/* Where its students begin: a grade 4 class starts at grade 4,
              never at the bottom of the curriculum (R14). */}
          <div className={styles.field}>
            <span className={styles.label} aria-hidden="true">
              Course
            </span>
            <Select
              aria-label="Course"
              value={course ?? NO_COURSE_YET}
              onValueChange={(value) =>
                value !== NO_COURSE_YET && edit({ course: value })
              }
            >
              {course === null && (
                <option value={NO_COURSE_YET}>Choose a course</option>
              )}
              {[...COURSE_OPTIONS.slice(1), ["", "Mixed grades"] as const].map(
                ([option, label]) => (
                  <option key={option} value={option}>
                    {label}
                  </option>
                ),
              )}
            </Select>
          </div>
        </Form>
      </StepFrame>
      <Toast message={error} onDismiss={() => setError("")} />
    </>
  );
}

/** What a file or a paste put in the box: "24 names, IDs and emails read." */
function readWords(names: number, listed: StartDraft["listed"]) {
  const what = [
    names === 1 ? "name" : "names",
    ...(listed.some(({ identifier }) => identifier) ? ["IDs"] : []),
    ...(listed.some(({ email }) => email) ? ["emails"] : []),
  ];
  const said =
    what.length > 1
      ? `${what.slice(0, -1).join(", ")} and ${what.at(-1)}`
      : what[0];
  return `${names} ${said} read. Fix any name here.`;
}

/** "Student ID 7 has two names (rows 2 and 5)." The words are the school
 * import's own (ImportScreen's `conflicting_identity`). */
const twoNames = ({ id, rows }: IdConflict) =>
  `Student ID ${id} has ${rows.length === 2 ? "two" : rows.length} names`;
function putAwayWords([first, ...more]: IdConflict[]) {
  const rows = first!.rows.map(({ row }) => row);
  const others = more.length
    ? ` So ${more.length === 1 ? "does 1 other ID" : `do ${more.length} other IDs`}.`
    : "";
  return `${twoNames(first!)} (rows ${rows.slice(0, -1).join(", ")} and ${rows.at(-1)}).${others} That list wasn’t added.`;
}

/** Step two: the students' names (optional: they can come later, from a
 * file or Clever), the signer, and the agreement's one tick. Then the class
 * is made, with its students. */
function StudentsStep({ start }: { start: Start }) {
  const { session, draft, schools, school, course, classReady, edit } = start;
  const navigate = useNavigate();
  const prior = useQuery({
    ...classAuthorizationOptions(session, school?.id ?? ""),
    enabled: !!school,
  });
  // The agreement this teacher accepted here, at whichever version, already
  // authorizes their classes: no second tick, unless the signer changes.
  const reused = prior.data?.authorization ?? null;
  // The school's or district's own agreement covers the class: nothing to
  // sign, whatever its version.
  const institution = prior.data?.institution ?? null;
  const signerName =
    draft.signerName ?? reused?.signerName ?? session.name ?? "";
  const covered = draft.signerName === null ? reused : null;
  const authorized = !!covered || draft.authorized;
  const names = parseNames(draft.names);
  // Every name the last list put in the box is still there as it came.
  const inBox = new Set(draft.names.split("\n").map((line) => line.trim()));
  const allListed =
    draft.listed.length > 0 &&
    draft.listed.every(({ name }) => inBox.has(name));
  const formId = useId();
  const showFlash = useFlash((state) => state.show);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"signerName" | "names", string>>
  >({});
  const [reading, setReading] = useState(false);
  // The read under way. Leaving the step forgets it, so a file that is read
  // after that changes nothing.
  const readNow = useRef<File | null>(null);
  useEffect(
    () => () => {
      readNow.current = null;
    },
    [],
  );
  // What waits for the teacher: a file's several classes, or sheets, and
  // which one is this class; or one list whose IDs name two students.
  const [lists, setLists] = useState<ClassList[] | null>(null);
  const clash = lists?.length === 1 ? lists[0]! : null;
  // Until the file is read and the teacher has answered, the names hold
  // still and the class isn't made.
  const held = busy || reading || !!lists;
  useLoggedError(error);
  useLoggedError(prior.error?.message ?? "");
  useLoggedError(Object.values(fieldErrors).filter(Boolean).join(" "));
  if (school && prior.isPending) return <LoadingScreen overlay />;
  const tooMany = names.length > MAX_NAMES;
  const ready =
    classReady &&
    (!!institution || (authorized && !!signerName.trim())) &&
    !tooMany &&
    !held;
  const namesProblem = (names: string) => setFieldErrors({ names });
  /** The list's names go in the box: they take the place of the last
   * list's, and names typed by hand stay. */
  const place = (list: ClassList) => {
    const typed = typedBeside(draft.names, draft.listed);
    edit({
      names: [typed, ...list.names].filter(Boolean).join("\n"),
      listed: list.listed,
    });
    setFieldErrors({});
    setLists(null);
  };
  const choose = (found: ClassList[]) => {
    if (!found.length)
      namesProblem("No student names found. Choose a file with one a row.");
    else if (found.length === 1 && !found[0]!.conflicts.length)
      place(found[0]!);
    else setLists(found);
  };
  const putAway = () => {
    if (clash) namesProblem(putAwayWords(clash.conflicts));
    setLists(null);
  };
  async function readFile(file: File) {
    if (held) return;
    readNow.current = file;
    const wanted = () =>
      readNow.current === file &&
      currentSession()?.accountId === session.accountId;
    setReading(true);
    setFieldErrors({});
    try {
      const read = await readRosterFile(file);
      if (!wanted()) return;
      if (read.kind === "problem") namesProblem(read.message);
      else if (read.kind === "oneroster")
        namesProblem(
          "That ZIP is a whole school. Choose an Excel or CSV list.",
        );
      else
        choose(
          read.sheets.flatMap(({ name, table }) => classLists(table, name)),
        );
    } catch (failure) {
      console.error("The class list could not be read", failure);
      if (!wanted()) return;
      namesProblem("That file can’t be read. Try Excel or CSV, or paste it.");
    } finally {
      setReading(false);
    }
  }
  /** The list's student IDs and email addresses, through the class's own
   * import. The class is made either way: false when any wasn't kept. */
  async function keepListed(created: StartMade) {
    const rows = listedRows(names, draft.listed);
    if (!rows.length) return true;
    try {
      const { results } = await schoolApi.apply(
        session,
        created.orgId,
        "csv",
        rows,
        // Each is the student just made under that name.
        Object.fromEntries(rows.map(({ line }) => [line, "same" as const])),
        created.classId,
      );
      return results.every(
        ({ status }) => status !== "held" && status !== "failed",
      );
    } catch (failure) {
      console.error("The list’s IDs and addresses didn’t save", failure);
      return false;
    }
  }
  async function create() {
    if (!ready) return;
    const requestId = draft.requestId ?? crypto.randomUUID();
    if (!draft.requestId) edit({ requestId });
    const parsed = startSchoolClassSchema.safeParse({
      requestId,
      schoolName: school?.name ?? draft.schoolName,
      ...(school ? { orgId: school.id } : {}),
      // Only an explicit "A new school" makes a second school.
      newSchool: !school && schools.length > 0,
      className: draft.className,
      timezone: deviceTimeZone(),
      ...(institution
        ? {}
        : {
            signerName,
            agreementVersion: covered?.version ?? AGREEMENT_VERSION,
            authorized,
          }),
      names,
      ...(course ? { courseBands: [course] } : {}),
    });
    if (!parsed.success) {
      const errors: typeof fieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "signerName")
          errors.signerName = "Use letters, numbers and spaces.";
        else if (field === "names")
          errors.names = `Line ${Number(issue.path[1] ?? 0) + 1}: a name of up to 100 letters.`;
      }
      if (!Object.keys(errors).length)
        setError("The class didn’t save. Check its name, then try again.");
      setFieldErrors(errors);
      return;
    }
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const created = await pilotApi.start(session, parsed.data);
      const kept = await keepListed(created);
      await refreshSchool(session);
      if (!kept)
        showFlash(
          "Some student IDs or email addresses weren’t saved. Add the file here to try again.",
        );
      await navigate({
        // Something to mend is said on Students, where the file goes.
        to: classHome(kept ? names.length : 0),
        params: { org: created.orgId, class: created.classId },
      });
      // The setup is done once the class is on screen: what was typed is
      // spent, and its steps (still behind the class, for Back) show the
      // class it made. After the move, so the form never changes under the
      // press that sent it.
      start.finish(created);
    } catch (failure) {
      console.error("The class didn’t save", failure);
      setError(
        failure instanceof AppError
          ? failure.message
          : "The class didn’t save. Check your connection and try again.",
      );
      setBusy(false);
    }
  }
  return (
    <>
      <StepFrame
        steps={steps}
        index={index("students")}
        title="Your students"
        lede={
          classReady
            ? `${draft.className.trim()}${school ? ` at ${school.name}` : draft.schoolName.trim() ? ` at ${draft.schoolName.trim()}` : ""}`
            : undefined
        }
        href={startStepUrl}
        // What went wrong sits under the action that failed, in the line it
        // keeps, so nothing moves and nothing covers the action.
        hintLines={2}
        hint={
          !classReady
            ? ""
            : error
              ? error
              : tooMany
                ? `Up to ${MAX_NAMES} students here; add the rest from the class.`
                : institution
                  ? ""
                  : !signerName.trim()
                    ? "Add your name to accept the student data agreement."
                    : !authorized
                      ? "Accept the student data agreement to create the class."
                      : ""
        }
        next={
          classReady ? (
            <Button
              type="submit"
              form={formId}
              variant="primary"
              data-primary
              aria-busy={busy}
              disabled={!ready}
            >
              {names.length
                ? `Create class with ${names.length} ${names.length === 1 ? "student" : "students"}`
                : "Create class"}
            </Button>
          ) : (
            // Opened without a class named (a new tab): the step that names it.
            <Link
              to={startStepUrl("") as never}
              className={buttonClass("primary")}
            >
              Name your class
            </Link>
          )
        }
      >
        <Form
          id={formId}
          className={`${styles.fields} ${styles.students}`}
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <div className={styles.names}>
            <TextArea
              label="Student names"
              value={draft.names}
              onChange={(event) => edit({ names: event.target.value })}
              maxLength={20_000}
              rows={6}
              hint={
                allListed
                  ? readWords(draft.listed.length, draft.listed)
                  : "One per line, or paste your class list."
              }
              disabled={busy}
              readOnly={held}
              // Cells copied from a spreadsheet: the names, not the columns
              // beside them.
              onPaste={(event) => {
                const text = event.clipboardData.getData("text/plain");
                if (held || !text.includes("\t")) return;
                const found = classLists(readTable(text), "");
                if (!found.length) return;
                event.preventDefault();
                setFieldErrors({});
                choose(found);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                const file = event.dataTransfer.files[0];
                if (!file) return;
                event.preventDefault();
                void readFile(file);
              }}
              action={
                <span className={styles.file}>
                  <FileButton
                    label="Choose a class list"
                    accept=".xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onFile={(file) => void readFile(file)}
                    variant="quiet"
                    busy={reading}
                    disabled={held}
                  >
                    Choose a file
                  </FileButton>
                </span>
              }
            />
            <p className={styles.error} aria-live="polite">
              {fieldErrors.names ?? ""}
            </p>
          </div>
          <div className={styles.signer}>
            {institution ? (
              <CoveredBySchool acceptedAt={institution.acceptedAt} />
            ) : (
              <Authorization
                key={school?.id ?? NEW_SCHOOL}
                acceptedAt={reused?.acceptedAt}
                name={signerName}
                authorized={authorized}
                // Changing who signs asks for the agreement again.
                onName={(value) =>
                  edit({
                    signerName: value,
                    ...(reused && draft.signerName === null
                      ? { authorized: false }
                      : {}),
                  })
                }
                onAuthorized={(value) => edit({ authorized: value })}
                errors={{ name: fieldErrors.signerName }}
                disabled={busy}
              />
            )}
          </div>
        </Form>
      </StepFrame>
      <Sheet
        open={!!lists}
        onOpenChange={(open) => !open && putAway()}
        title={
          clash
            ? "Two names, one student ID"
            : `Which one is ${draft.className.trim() || "your class"}?`
        }
      >
        {clash ? (
          <div className={styles.clash}>
            {clash.conflicts.map((conflict) => (
              <section key={conflict.id}>
                <h3>{twoNames(conflict)}.</h3>
                <ul>
                  {conflict.rows.map(({ row, name }) => (
                    <li key={row}>
                      <span>{name}</span>
                      <span>Row {row}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p>
              Correct the list and choose it again, or add the students now and
              their IDs later.
            </p>
            <Button
              type="button"
              variant="primary"
              onClick={() => place(clash)}
            >
              {`Add ${clash.names.length} students without ${clash.conflicts.length === 1 ? "that ID" : "those IDs"}`}
            </Button>
          </div>
        ) : (
          <RowList label="Classes in this file">
            {(lists ?? []).map((list) => (
              <RowButton
                key={list.label}
                title={list.label || "No class named"}
                meta={`${list.names.length} ${list.names.length === 1 ? "student" : "students"}`}
                onClick={() => choose([list])}
              />
            ))}
          </RowList>
        )}
      </Sheet>
    </>
  );
}
