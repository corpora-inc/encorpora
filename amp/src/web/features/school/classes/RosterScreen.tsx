import { reportError } from "../../../lib/report-error";
import { spaceWords } from "../../spaces/words";
import { EntityLink } from "../../../nav/links";
import { ScreenTitle } from "../../../ui/ScreenTitle";
import { SMALL_CLASS } from "../../navigation/shell-frame";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import type { SignInRoster } from "../../../../schools/contracts";
import { Badge } from "../../../ui/Badge";
import { Button, buttonClass } from "../../../ui/Button";
import { DataGrid, type DataGridColumn } from "../../../ui/DataGrid";
import { Dialog } from "../../../ui/Dialog";
import { EmptyState } from "../../../ui/EmptyState";
import { Menu, MenuItem } from "../../../ui/Menu";
import { Toast } from "../../../ui/Toast";
import { downloadParentLinks } from "../../schools/share-api";
import { say, useLeaveOff } from "../classroom/api";
import { useClassExperience } from "../classroom/ExperienceSettings";
import { JoinClass } from "../join/JoinClass";
import {
  rosterOptions,
  useResetPictures,
  useRevokeSessions,
  useStaffSession,
} from "./api";
import { ClassFrame } from "./ClassFrame";
import { PracticeAs, useDemoOrg } from "../demo/DemoPlace";
import { meOptions } from "../../../lib/query";
import { classesOptions, currentSession, orgOptions } from "../api";
import { ClassPeople } from "./people/ClassPeople";
import { canAddStudents } from "../permissions";
import { classUrl } from "./teacher-shared";
import { inviteSheet } from "../paths";
import { sheetState } from "../../../nav/sheet";
import { approvalsOptions } from "../../family-approval/api";
import { secondParentOptions } from "../../second-parent/api";
import styles from "./Roster.module.css";
import { useSchoolNavigation } from "../../navigation/school-navigation";
import {
  AccessHeaderAction,
  AccessSheets,
  useClassAccess,
} from "../pilots/ClassAccess";
import { useFlash } from "./flash";

type Row = SignInRoster["students"][number];
const shortDate = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
function lastSeen(iso: string | null) {
  if (!iso) return "Not yet";
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString()
    ? `Today, ${clock.format(date)}`
    : shortDate.format(date);
}
const time = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);
function PicturesBadge({ row }: { row: Row }) {
  if (row.locked) return <Badge tone="warning">Locked for now</Badge>;
  // Set is how it should be: only what isn't is marked.
  return row.picturesSet ? <>Set</> : <Badge>Not yet</Badge>;
}

/** One made-up line of sign-in status, for an empty class. */
function ExampleSignIn() {
  return (
    <dl className={styles.example}>
      <div className={styles.exampleName}>
        <dt>Name</dt>
        <dd>A student</dd>
      </div>
      <div>
        <dt>Card</dt>
        <dd>Issued Sep 3</dd>
      </div>
      <div>
        <dt>Pictures</dt>
        <dd>Set</dd>
      </div>
      <div>
        <dt>Last seen</dt>
        <dd>Today, 9:12 AM</dd>
      </div>
    </dl>
  );
}

type Pending =
  | { kind: "links" }
  | { kind: "reset"; row: Row }
  | { kind: "revoke"; row: Row };

/** `.../roster`: every student's way in, and what a teacher can do about it. */
export function RosterScreen() {
  const params = useParams({ from: "/school/$org/classes/$class/roster" });
  const place = { org: params.org, class: params.class };
  const { start: canStart } = useSchoolNavigation({
    kind: "class",
    org: params.org,
    classId: params.class,
    active: "roster",
    leaf: "roster",
    board: false,
  });
  const access = useClassAccess(place);
  // Practice is over: sign-in tools lead nowhere until seats arrive.
  const ended = access.practice === "ended";
  // Before practice starts, and after it ends, no one signs in.
  const closed = access.closed;
  const flash = useFlash((state) => state.message);
  const clearFlash = useFlash((state) => state.clear);
  const navigate = useNavigate();
  const session = useStaffSession();
  const roster = useQuery({
    ...rosterOptions(session, place),
    refetchInterval: 15_000,
  });
  const reset = useResetPictures(session, place);
  const revoke = useRevokeSessions(session, place);
  const experience = useClassExperience(session, params.class);
  const leaveOff = useLeaveOff(session, params.class);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const data = roster.data;
  const canManage = data?.canManage ?? false;
  const leftOff = useMemo(
    () =>
      new Set(
        experience.data?.students
          ?.filter((student) => student.leftOff)
          .map((student) => student.id),
      ),
    [experience.data],
  );
  const [making, setMaking] = useState(false);
  // A demo's owner can open practice as any of its made-up students.
  const demo = useDemoOrg(params.org);
  // A family's class is its people: the children, then (for the account
  // holder) the grown-ups who teach it and children from other families.
  const account = currentSession();
  const org = useQuery({
    ...orgOptions(account, params.org),
    refetchOnMount: false,
  }).data;
  // A family-kind class at its class address is a tutoring group (a
  // parent's own family class opens at /family): students in a classroom's
  // words, with its other families' approvals and co-teachers.
  const group = org?.kind === "family";
  const family = false;
  const me = useQuery(meOptions(account)).data;
  const holder = !!me?.signedIn && me.familyClass?.classId === params.class;
  const who = family ? "child" : "student";
  // Its lists start loading with the page; they sit at its foot, so
  // nothing moves when they arrive, and a list that fails says so in its
  // place rather than holding the page (a query refetched after an error
  // is pending again, which would loop the page through its wait).
  useQuery({ ...approvalsOptions(account), enabled: holder && group });
  const busy = making || reset.isPending || revoke.isPending;
  const canAdd = !family && !demo && canAddStudents(org, params.class);
  const dayZero = !family && data?.students.length === 0;

  const columns = useMemo<DataGridColumn<Row>[]>(
    () => [
      {
        id: "name",
        header: family ? "Child" : "Student",
        width: 200,
        compare: (a, b) => a.name.localeCompare(b.name),
        // A student opens over the roster, which stays (nav/entities.ts).
        cell: (row) => (
          <EntityLink
            entity={{ kind: "student", id: row.id }}
            className={`${styles.student} ${styles.studentLink}`}
          >
            <span>{row.name}</span>
          </EntityLink>
        ),
      },
      {
        id: "card",
        header: "Card",
        width: 130,
        compare: (a, b) => time(a.cardIssuedAt) - time(b.cardIssuedAt),
        cell: (row) =>
          row.cardIssuedAt ? (
            `Issued ${shortDate.format(new Date(row.cardIssuedAt))}`
          ) : (
            <span className={styles.none}>No card</span>
          ),
      },
      {
        id: "pictures",
        header: "Pictures",
        width: 130,
        compare: (a, b) => Number(a.picturesSet) - Number(b.picturesSet),
        cell: (row) => <PicturesBadge row={row} />,
      },
      {
        id: "seen",
        header: "Last seen",
        width: 140,
        firstSort: "descending",
        compare: (a, b) => time(a.lastSeenAt) - time(b.lastSeenAt),
        cell: (row) =>
          row.lastSeenAt ? (
            lastSeen(row.lastSeenAt)
          ) : (
            <span className={styles.none}>Not yet</span>
          ),
      },
      ...(demo && canManage
        ? ([
            {
              id: "practice",
              header: "Student view",
              width: 150,
              cell: (row) => (
                <PracticeAs student={row} returnName={data?.class.name} />
              ),
            },
          ] satisfies DataGridColumn<Row>[])
        : []),
      ...(canManage
        ? ([
            {
              id: "actions",
              header: "Actions",
              width: 120,
              align: "end",
              cell: (row) => (
                <Menu
                  label="Manage"
                  aria-label={`Manage ${row.name}`}
                  // Quiet: a column of outlined buttons outweighs the names.
                  variant="quiet"
                >
                  <MenuItem
                    onSelect={() => {
                      // One student's card: the cards page, at its own
                      // address (`cards/<student>`).
                      void navigate({
                        to: "/$",
                        params: {
                          _splat: `school/${params.org}/classes/${params.class}/cards/${row.id}`,
                        },
                      });
                    }}
                  >
                    {row.cardIssuedAt ? "Print a new card" : "Print a card"}
                  </MenuItem>
                  {row.picturesSet && (
                    <MenuItem
                      onSelect={() => setPending({ kind: "reset", row })}
                    >
                      Reset pictures
                    </MenuItem>
                  )}
                  {row.activeSessions > 0 && (
                    <MenuItem
                      onSelect={() => setPending({ kind: "revoke", row })}
                    >
                      Sign out everywhere
                    </MenuItem>
                  )}
                  {experience.data?.canEdit && (
                    <MenuItem
                      onSelect={() =>
                        leaveOff.mutate(
                          { id: row.id, leftOff: !leftOff.has(row.id) },
                          {
                            onSuccess: () =>
                              setStatus(
                                leftOff.has(row.id)
                                  ? `${row.name} is back on standings.`
                                  : `${row.name} is off standings.`,
                              ),
                            onError: (failure) =>
                              setError(
                                say(failure, "That change didn’t save."),
                              ),
                          },
                        )
                      }
                    >
                      {leftOff.has(row.id)
                        ? "Put back on standings"
                        : "Leave off standings"}
                    </MenuItem>
                  )}
                </Menu>
              ),
            },
          ] satisfies DataGridColumn<Row>[])
        : []),
    ],
    [
      canManage,
      demo,
      family,
      navigate,
      params,
      experience.data?.canEdit,
      leaveOff,
      leftOff,
    ],
  );

  async function confirm() {
    if (!pending) return;
    try {
      if (pending.kind === "links") {
        setMaking(true);
        await downloadParentLinks(session, params.class);
        setStatus("Family links downloaded. Earlier links no longer work.");
      } else if (pending.kind === "reset") {
        await reset.mutateAsync(pending.row.id);
        setStatus(
          `${pending.row.name} picks new pictures at the next sign-in.`,
        );
      } else {
        await revoke.mutateAsync(pending.row.id);
        setStatus(`${pending.row.name} is signed out on every device.`);
      }
    } catch (failure) {
      setError(
        reportError(failure, {
          doing:
            pending.kind === "links"
              ? "download family links"
              : pending.kind === "reset"
                ? "reset a student's pictures"
                : "sign a student out everywhere",
          fallback: "That didn’t go through. Try again.",
        }),
      );
    } finally {
      setMaking(false);
      setPending(null);
    }
  }

  return (
    <ClassFrame
      org={params.org}
      classId={params.class}
      className={data?.class.name}
      loading={roster.isPending || access.pending}
      tab="roster"
    >
      {!data ? (
        <EmptyState title="This roster didn’t load">
          {roster.error?.message}
        </EmptyState>
      ) : (
        <div className={styles.page}>
          <header className={styles.head}>
            <div>
              <ScreenTitle>{family ? "People" : "Students"}</ScreenTitle>
              {/* A count only for a list that runs past the first screen;
                  a short one shows its own size. */}
              {data.students.length > SMALL_CLASS && (
                <p className={styles.count}>
                  {data.students.length === 1
                    ? `1 ${who}`
                    : `${data.students.length} ${family ? "children" : "students"}`}
                </p>
              )}
            </div>
            <div className={styles.actions}>
              {canAdd && !ended && data.students.length > 0 && (
                <Link
                  to="/school/$org/classes/$class/import"
                  params={params}
                  className={buttonClass("secondary")}
                >
                  Add students
                </Link>
              )}
              {/* One slot: Start practice before the pilot, the sign-in
                  board while it runs (the bar's Start class starts a
                  session), Request seats after. */}
              {!family && canStart && !closed ? (
                <Link
                  to="/school/$org/classes/$class/start"
                  params={params}
                  className={buttonClass("secondary")}
                >
                  Sign-in board
                </Link>
              ) : (
                !family &&
                canManage && (
                  <AccessHeaderAction
                    view={access.view}
                    place={place}
                    pilot={access.pilot}
                  />
                )
              )}
              {canManage && data.students.length > 0 && !closed && (
                <Link
                  to="/school/$org/classes/$class/cards"
                  params={params}
                  search={{}}
                  className={buttonClass("secondary")}
                >
                  Print cards
                </Link>
              )}
              {/* A family's own class has no parent links: its parents
                  see the children's progress themselves. */}
              {data.canShare === true && data.students.length > 0 && !ended && (
                <Button
                  variant="secondary"
                  onClick={() => setPending({ kind: "links" })}
                >
                  Parent links
                </Button>
              )}
            </div>
          </header>
          {family && <h2 className={styles.sectionTitle}>Children</h2>}
          {/* Day 0 of a school class is its one step; the code waits for a
              roster, and for practice: none before it starts or after. */}
          {!dayZero && !closed && data.class.joinCode && (
            <section className={styles.code} aria-label="Class code">
              <div className={styles.codeText}>
                <h2>Class code</h2>
                <p>
                  {data.class.joinLockedUntil
                    ? "Sign-in is paused after many wrong pictures. A new code opens it now."
                    : family
                      ? "Children type this at /join on a device of their own. Printed cards don’t need it."
                      : "Students type this at /join. Printed cards don’t need it."}
                </p>
              </div>
              {/* The compact form of the one Join element: the code in its one
                face, then Copy link, the board, the QR and More (New code). */}
              <JoinClass
                compact
                code={data.class.joinCode}
                place={params}
                words={spaceWords(family ? "family" : "classroom")}
                boardLink={family}
                label={false}
                manage={data.canNewCode ?? canManage}
                locked={!!data.class.joinLockedUntil}
              />
            </section>
          )}
          {dayZero && canAdd ? (
            <section
              className={styles.dayZero}
              aria-labelledby="roster-day-zero"
            >
              <div className={styles.dayZeroRows} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <h2 id="roster-day-zero">Add your students</h2>
              <p>Paste names, or import Excel or CSV.</p>
              <Link
                to="/school/$org/classes/$class/import"
                params={params}
                className={buttonClass("primary")}
              >
                Add students
              </Link>
            </section>
          ) : data.students.length ? (
            <DataGrid
              label={`Sign-in for ${data.class.name}`}
              columns={columns}
              rows={data.students}
              rowKey={(row) => row.id}
              rowHeight={52}
              defaultSort={{ column: "name", direction: "ascending" }}
              cardLayout="list"
              cardsSort={data.students.length > 6}
              cardEstimate={demo && canManage ? 122 : 70}
              card={(row) => (
                <div className={styles.card}>
                  <EntityLink
                    entity={{ kind: "student", id: row.id }}
                    className={`${styles.cardName} ${styles.studentLink}`}
                  >
                    {row.name}
                  </EntityLink>
                  {canManage && (
                    <span className={styles.cardAction}>
                      {columns
                        .find((column) => column.id === "actions")
                        ?.cell(row)}
                    </span>
                  )}
                  <span className={styles.cardFacts}>
                    <span>
                      {row.lastSeenAt
                        ? `Seen ${lastSeen(row.lastSeenAt).replace("Today", "today")}`
                        : "Not signed in yet"}
                    </span>
                    {/* A card and pictures are how it should be: only what
                        is missing is marked. */}
                    {!row.cardIssuedAt && <Badge>No card</Badge>}
                    {row.locked ? (
                      <Badge tone="warning">Pictures locked for now</Badge>
                    ) : (
                      !row.picturesSet && <Badge>No pictures yet</Badge>
                    )}
                  </span>
                  {/* A demo's student view, on a phone too: the table's
                      "Student view" column, on its own line. */}
                  {demo && canManage && (
                    <span className={styles.cardPractice}>
                      <PracticeAs student={row} returnName={data?.class.name} />
                    </span>
                  )}
                </div>
              )}
            />
          ) : (
            <EmptyState
              title={family ? "No children yet" : "No students yet"}
              example={<ExampleSignIn />}
              action={
                family && holder ? (
                  <Link
                    to="/$"
                    params={{ _splat: "family/learners" }}
                    className={buttonClass("primary")}
                  >
                    Add a child
                  </Link>
                ) : undefined
              }
            />
          )}
          {!group && <ClassTeachers org={params.org} classId={params.class} />}
          {group && holder && (
            <ClassPeople
              secondParent={false}

              orgId={params.org}
              classId={params.class}
            />
          )}
        </div>
      )}
      <Dialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!open && !busy) setPending(null);
        }}
        title={
          pending?.kind === "links"
            ? "Download new family links?"
            : pending?.kind === "reset"
              ? `Reset pictures for ${pending.row.name}?`
              : pending?.kind === "revoke"
                ? `Sign out ${pending.row.name} everywhere?`
                : ""
        }
      >
        <div className={styles.dialog}>
          <p>
            {pending?.kind === "links"
              ? "You’ll get a CSV of each student’s name and a new read-only link, ready for your school’s mail system. Links sent before stop working."
              : pending?.kind === "reset"
                ? "New pictures get chosen at the next sign-in. Devices already signed in stay signed in."
                : "Every device signed in as this student signs out on its next step. Cards and pictures keep working."}
          </p>
          <div className={styles.dialogActions}>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              aria-busy={busy}
              disabled={busy}
              onClick={() => void confirm()}
            >
              {pending?.kind === "links"
                ? "Download new links"
                : pending?.kind === "reset"
                  ? "Reset pictures"
                  : "Sign out everywhere"}
            </Button>
          </div>
        </div>
      </Dialog>
      <Toast message={status} tone="status" onDismiss={() => setStatus("")} />
      {/* Someone was just added: their way in, at once. */}
      <Toast
        message={flash}
        tone="status"
        onDismiss={clearFlash}
        action={
          canManage && !closed && data?.students.some((s) => !s.cardIssuedAt)
            ? {
                label: "Print cards",
                onClick: () => {
                  clearFlash();
                  void navigate({
                    to: "/school/$org/classes/$class/cards",
                    params,
                    search: {},
                  });
                },
              }
            : undefined
        }
      />
      {!family && <AccessSheets place={place} />}
      <Toast message={error} onDismiss={() => setError("")} />
    </ClassFrame>
  );
}

/** Who teaches the class, by the names the school knows them by (R12),
 * and, for someone who manages the school's staff, the way to add a
 * co-teacher: the school's own invitation, this class already chosen. A
 * teacher sees their colleagues; inviting is the school's. */
function ClassTeachers({ org, classId }: { org: string; classId: string }) {
  const session = currentSession();
  const school = useQuery({
    ...orgOptions(session, org),
    refetchOnMount: false,
  }).data;
  const klass = useQuery({
    ...classesOptions(session, org),
    refetchOnMount: false,
  }).data?.find((entry) => entry.id === classId);
  const invites = !!school?.can?.includes("staff.manage") && !school.demo;
  if (!klass || (!klass.teachers.length && !invites)) return null;
  return (
    <section className={styles.teachers} aria-labelledby="class-teachers">
      <h2 id="class-teachers">Teachers</h2>
      {klass.teachers.length > 0 && (
        <ul>
          {klass.teachers.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      )}
      {invites && (
        <Link
          to="/$"
          params={{ _splat: `school/${org}/staff` }}
          state={sheetState(inviteSheet(classId)) as never}
          className={buttonClass("quiet", "", "start")}
        >
          Invite a co-teacher
        </Link>
      )}
    </section>
  );
}
