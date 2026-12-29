import { reportError } from "../../lib/report-error";
import { SMALL_CLASS } from "../navigation/shell-frame";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useOpenSheet, useSheetNav } from "../../nav/sheet";
import { useMemo, useState } from "react";
import type { StaffResource } from "../../../schools/setup-contracts";
import { useLoggedError } from "../../feedback";
import { Badge } from "../../ui/Badge";
import { Button, buttonClass } from "../../ui/Button";
import { Checkbox } from "../../ui/Checkbox";
import { DataGrid, type DataGridColumn } from "../../ui/DataGrid";
import { EmptyState } from "../../ui/EmptyState";
import { Segmented } from "../../ui/Segmented";
import { Sheet } from "../../ui/Sheet";
import { TextField } from "../../ui/TextField";
import {
  classesOptions,
  currentSession,
  orgOptions,
  refreshSchool,
  school,
  signInHelpOptions,
  staffOptions,
} from "./api";
import { OrgFrame } from "./OrgFrame";
import { CopyButton } from "../../ui/CopyButton";
import { FormNote, PageHead, roleNames } from "./parts";
import { INVITE, orgPath } from "./paths";
import styles from "./School.module.css";
import { classAt, useSchoolNames } from "./school-names";
import { compareClassNames } from "./sort";
import { Form } from "../../ui/Form";

/** A long school address breaks after its @, never inside a word. */
function Address({ email }: { email: string }) {
  const at = email.indexOf("@");
  return at < 0 ? (
    <>{email}</>
  ) : (
    <>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1)}
    </>
  );
}

const INVITE_ROLES = ["teacher", "aide", "admin", "viewer"] as const;
type InviteRole = (typeof INVITE_ROLES)[number];
const roleHelp: Record<InviteRole, string> = {
  teacher: "Sees and manages the classes you give them.",
  aide: "Sees the classes you give them. Can’t change them.",
  admin: "Runs the whole school, including this screen.",
  viewer: "Reads everything. Changes nothing.",
};

function InviteForm({
  orgId,
  classId,
  first = false,
}: {
  orgId: string;
  /** Nobody is here yet: the first person is the one who runs the school. */
  first?: boolean;
  /** The class it was opened from, already chosen. */
  classId?: string;
}) {
  const session = currentSession();
  const classes = [
    ...(useQuery(classesOptions(session, orgId)).data ?? []),
  ].sort((a, b) => compareClassNames(a.name, b.name));
  const schools = useSchoolNames(
    orgId,
    useQuery(orgOptions(session, orgId)).data,
  );
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<InviteRole>(first ? "admin" : "teacher");
  const [classIds, setClassIds] = useState<string[]>(classId ? [classId] : []);
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  // Whose email didn't go out: their link is copied from here instead.
  const [unsent, setUnsent] = useState("");
  const link = (useQuery(staffOptions(session, orgId)).data ?? []).find(
    (person) => person.id === unsent,
  )?.inviteUrl;
  useLoggedError(error);
  const teaches = role === "teacher" || role === "aide";
  const submit = async () => {
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setEmailError("Enter their full email address.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    setUnsent("");
    try {
      const sent = await school.invite(session, orgId, {
        email: address,
        role,
        ...(teaches && classIds.length ? { classIds } : {}),
      });
      await refreshSchool(session);
      const said = sent.linked
        ? `${address} already has an account here, so the role applies now.`
        : sent.mailed
          ? `Invitation sent to ${address}.`
          : `Invitation ready for ${address}. The email didn’t send, so copy the link and send it yourself.`;
      setStatus(
        teaches && classes.length > 0 && !classIds.length && !sent.linked
          ? `${said} They have no class yet: open their row to choose one.`
          : said,
      );
      if (!sent.linked && !sent.mailed) setUnsent(sent.personId);
      setEmail("");
      setClassIds([]);
    } catch (failure) {
      setError(
        reportError(failure, {
          doing: "save that invitation",
          fallback: "That invitation didn’t save. Try again.",
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Form
      className={styles.sheetForm}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField
        label="Email"
        type="email"
        autoComplete="off"
        inputMode="email"
        placeholder="teacher@school.example"
        value={email}
        error={emailError}
        onChange={(event) => {
          setEmail(event.target.value);
          setEmailError("");
        }}
      />
      <div className={styles.field}>
        <span className={styles.fieldLabel}>Role</span>
        <Segmented
          label="Role"
          compact
          dense
          value={role}
          onChange={setRole}
          options={INVITE_ROLES.map((value) => ({
            value,
            label: roleNames[value]!,
          }))}
        />
        <span className={styles.fieldHelp}>{roleHelp[role]}</span>
      </div>
      {teaches && classes.length > 0 && (
        <fieldset className={styles.classChecks}>
          <legend className={styles.fieldLabel}>Classes</legend>
          <div className={styles.classCheckList}>
            {classes.slice(0, 40).map((klass) => (
              <Checkbox
                key={klass.id}
                checked={classIds.includes(klass.id)}
                onChange={(checked) =>
                  setClassIds((prior) =>
                    checked
                      ? [...prior, klass.id]
                      : prior.filter((id) => id !== klass.id),
                  )
                }
              >
                {classAt(klass, schools)}
              </Checkbox>
            ))}
          </div>
        </fieldset>
      )}
      <Button
        variant="primary"
        type="submit"
        aria-busy={busy}
        disabled={busy}
        className={styles.sheetAction}
      >
        Send invitation
      </Button>
      <FormNote error={error} status={status} />
      {link && (
        <CopyButton text={link} label="Copy invite link" copied="Link copied" />
      )}
    </Form>
  );
}

/** Until they accept, an invited person has no name but their address (a
 * roster file gives none at all). */
const nameOf = (person: StaffResource) =>
  person.email &&
  (!person.name.trim() ||
    (person.status === "invited" && person.email.split("@")[0] === person.name))
    ? person.email
    : person.name;
const rolesOf = (person: StaffResource) =>
  person.roles.map((role) => roleNames[role]).join(", ");
/** An admin can take classes too, and teaches them from then on. */
const canTeach = (person: StaffResource) =>
  person.roles.some((role) => ["teacher", "aide", "admin"].includes(role));

/** One person: how they get in, what they teach, and the way to end it. */
function PersonSheet({
  orgId,
  person,
  canEnd,
  onClose,
}: {
  orgId: string;
  person: StaffResource;
  canEnd: boolean;
  onClose: () => void;
}) {
  const session = currentSession();
  const classes = [
    ...(useQuery(classesOptions(session, orgId)).data ?? []),
  ].sort((a, b) => compareClassNames(a.name, b.name));
  const schools = useSchoolNames(
    orgId,
    useQuery(orgOptions(session, orgId)).data,
  );
  const [classIds, setClassIds] = useState(person.classIds);
  const [busy, setBusy] = useState<"save" | "resend" | "end" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  useLoggedError(error);
  const invited = person.status === "invited";
  const changed =
    classIds.length !== person.classIds.length ||
    classIds.some((id) => !person.classIds.includes(id));
  /** One change at a time: what went wrong is said in the sheet. */
  const run = async (
    kind: NonNullable<typeof busy>,
    doing: string,
    fallback: string,
    change: () => Promise<void>,
  ) => {
    setBusy(kind);
    setError("");
    setNote("");
    try {
      await change();
    } catch (failure) {
      setError(reportError(failure, { doing, fallback }));
    } finally {
      setBusy(null);
    }
  };
  const resend = () =>
    run(
      "resend",
      "resend a staff invitation",
      "That didn’t send. Try again.",
      async () => {
        const sent = await school.resendInvite(session, orgId, person.id);
        await refreshSchool(session);
        setNote(
          sent.mailed
            ? "Sent again."
            : "The email didn’t send. Copy the link and send it yourself.",
        );
      },
    );
  const save = () =>
    run(
      "save",
      "save a staff member's classes",
      "That didn’t save. Try again.",
      async () => {
        await school.setStaffClasses(session, orgId, person.id, classIds);
        await refreshSchool(session);
        onClose();
      },
    );
  const end = () =>
    run(
      "end",
      "end a staff member's access",
      "That didn’t save. Try again.",
      async () => {
        await school.endStaff(session, orgId, person.id);
        await refreshSchool(session);
        onClose();
      },
    );
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={person.self ? "You" : nameOf(person)}
      description={invited ? `${rolesOf(person)}, invited` : rolesOf(person)}
    >
      <div className={styles.sheetForm}>
        {invited ? (
          <>
            <p className={styles.quiet}>
              They get in with the link in their invitation. If the email didn’t
              reach them, send the link another way.
            </p>
            <div className={styles.emptyActions}>
              {person.inviteUrl && (
                <CopyButton
                  text={person.inviteUrl}
                  label="Copy invite link"
                  copied="Link copied"
                />
              )}
              {person.email && (
                <Button
                  variant="secondary"
                  aria-busy={busy === "resend"}
                  disabled={!!busy}
                  onClick={() => void resend()}
                >
                  {person.inviteUrl ? "Send again" : "Send a new invitation"}
                </Button>
              )}
            </div>
          </>
        ) : (
          person.email &&
          !person.self && (
            <p className={styles.quiet}>
              Signs in as <Address email={person.email} />
            </p>
          )
        )}
        {canTeach(person) && classes.length > 0 && (
          <fieldset className={styles.classChecks}>
            <legend className={styles.fieldLabel}>Classes</legend>
            <div className={styles.classCheckList}>
              {classes.map((klass) => (
                <Checkbox
                  key={klass.id}
                  checked={classIds.includes(klass.id)}
                  onChange={(checked) =>
                    setClassIds((prior) =>
                      checked
                        ? [...prior, klass.id]
                        : prior.filter((id) => id !== klass.id),
                    )
                  }
                >
                  {classAt(klass, schools)}
                </Checkbox>
              ))}
            </div>
          </fieldset>
        )}
        <FormNote error={error} status={note} />
        {canTeach(person) && classes.length > 0 && (
          <Button
            variant="primary"
            className={styles.sheetAction}
            aria-busy={busy === "save"}
            disabled={!!busy || !changed}
            onClick={() => void save()}
          >
            Save classes
          </Button>
        )}
        {canEnd && !person.self && (
          <div className={styles.dangerZone}>
            <h3>{invited ? "End the invitation" : "Leaving the school"}</h3>
            <p>
              {invited
                ? "The link stops working. You can invite them again."
                : "They can’t open this school anymore. Their classes, students and grades stay."}
            </p>
            {confirming ? (
              <div className={styles.dangerActions}>
                <Button
                  variant="secondary"
                  disabled={!!busy}
                  onClick={() => setConfirming(false)}
                >
                  Keep
                </Button>
                <button
                  type="button"
                  className={styles.danger}
                  aria-busy={busy === "end"}
                  disabled={!!busy}
                  onClick={() => void end()}
                >
                  End {invited ? "invitation" : "access"} now
                </button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirming(true)}>
                End {invited ? "invitation" : "access"}
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Staff: who has access and who is still invited, one row each. A person's
 * row opens them; inviting is the list's one action. */
export function StaffScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  // The invitation, and one person, are sheets over the list (nav/sheet.ts).
  const sheets = useSheetNav();
  const openSheet = useOpenSheet();
  const inviting = openSheet?.split(":")[0] === INVITE ? openSheet : null;
  const session = currentSession();
  const org = useQuery(orgOptions(session, orgId)).data;
  const staff = useQuery(staffOptions(session, orgId));
  const classes = useQuery(classesOptions(session, orgId)).data;
  const schools = useSchoolNames(orgId, org);
  const manages = org?.can?.includes("staff.manage") === true;
  const rows = staff.data ?? [];
  const admins = rows.filter(
    (person) => person.roles.includes("admin") && person.status === "active",
  );
  const editing = manages
    ? rows.find((person) => openSheet === `person:${person.id}`)
    : undefined;
  const classNames = useMemo(
    () => new Map(classes?.map((klass) => [klass.id, classAt(klass, schools)])),
    [classes, schools],
  );
  const taught = (person: StaffResource) =>
    canTeach(person)
      ? person.classIds
          .map((id) => classNames.get(id))
          .filter((name) => name !== undefined)
          .sort(compareClassNames)
          .join(", ") ||
        // An admin needs none.
        (person.roles.includes("admin") ? "" : "No classes yet")
      : "";
  const standing = (person: StaffResource) => (
    <>
      {rolesOf(person)}
      {person.status === "invited" && (
        <>
          {" "}
          <Badge tone="warning">Invited</Badge>
        </>
      )}
    </>
  );
  const columns: DataGridColumn<StaffResource>[] = [
    {
      id: "name",
      header: "Name",
      width: 260,
      compare: (a, b) => nameOf(a).localeCompare(nameOf(b), "en"),
      cell: (person) => (
        <strong className={styles.staffName}>
          {person.self ? "You" : <Address email={nameOf(person)} />}
        </strong>
      ),
    },
    { id: "classes", header: "Classes", width: 260, cell: taught },
    { id: "role", header: "Role", width: 180, cell: standing },
  ];
  const open = (person: StaffResource) => sheets.show(`person:${person.id}`);
  return (
    <OrgFrame orgId={orgId} nav="staff" title="Staff">
      <PageHead
        title="Staff"
        // A count only for a list that runs past the first screen.
        detail={
          rows.length > SMALL_CLASS
            ? `${rows.length} ${rows.length === 1 ? "person" : "people"}`
            : undefined
        }
      />
      {staff.isError ? (
        <EmptyState
          title="The staff list didn’t load"
          action={
            <Button variant="secondary" onClick={() => void staff.refetch()}>
              Try again
            </Button>
          }
        />
      ) : staff.data?.length === 0 ? (
        // A school its district runs, before anyone is invited to it.
        <EmptyState
          title="No staff yet"
          action={
            manages ? (
              <Button variant="primary" onClick={() => sheets.show(INVITE)}>
                Invite someone
              </Button>
            ) : undefined
          }
        >
          {manages
            ? "Start with whoever runs the school. They can invite its teachers."
            : "Teachers and admins are listed here once they’re invited."}
        </EmptyState>
      ) : (
        <DataGrid
          label="Staff"
          columns={columns}
          rows={rows}
          rowKey={(person) => person.id}
          defaultSort={{ column: "name", direction: "ascending" }}
          onRowActivate={manages ? open : undefined}
          action={
            manages ? (
              <Button variant="primary" onClick={() => sheets.show(INVITE)}>
                Invite someone
              </Button>
            ) : undefined
          }
          cardLayout="row"
          cardEstimate={72}
          card={(person) => {
            const words = (
              <span className={styles.studentCardText}>
                <strong>
                  {person.self ? "You" : <Address email={nameOf(person)} />}
                </strong>
                <span>
                  {[rolesOf(person), taught(person)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            );
            const badge = person.status === "invited" && (
              <Badge tone="warning">Invited</Badge>
            );
            return manages ? (
              <button
                type="button"
                className={`${styles.studentCard} ${styles.staffCard}`}
                onClick={() => open(person)}
              >
                {words}
                {badge}
              </button>
            ) : (
              <div className={`${styles.studentCard} ${styles.staffCard}`}>
                {words}
                {badge}
              </div>
            );
          }}
        />
      )}
      {manages && (
        <Sheet
          open={inviting !== null}
          onOpenChange={(next) =>
            next ? sheets.show(INVITE) : sheets.close(inviting ?? INVITE)
          }
          title="Invite someone"
        >
          <InviteForm
            orgId={orgId}
            classId={inviting?.slice(INVITE.length + 1) || undefined}
            first={staff.data?.length === 0}
          />
        </Sheet>
      )}
      {editing && (
        <PersonSheet
          key={editing.id}
          orgId={orgId}
          person={editing}
          canEnd={
            !(
              editing.roles.includes("admin") &&
              editing.status === "active" &&
              admins.length <= 1
            )
          }
          onClose={() => sheets.close(`person:${editing.id}`)}
        />
      )}
    </OrgFrame>
  );
}

/** Someone can't get in: what to do for a teacher and for a student, then
 * the page to send to IT, with the values to paste. Nothing here is secret,
 * and a school with no IT department can skip that half: cards and class codes
 * need none of it. */
export function SignInHelpScreen() {
  const { org: orgId } = useParams({ strict: false }) as { org: string };
  const session = currentSession();
  const help = useQuery(signInHelpOptions(session, orgId));
  const data = help.data;
  const sso = !!data?.google || !!data?.microsoft;
  return (
    <OrgFrame orgId={orgId} nav="sign-in-help" title="Sign-in help">
      <PageHead title="Sign-in help" />
      <div className={styles.helpBody}>
        <section className={styles.helpSection}>
          <h2>A teacher can’t get in</h2>
          <ul className={styles.helpPoints}>
            <li>
              <strong>Never signed in.</strong> Open them in{" "}
              <Link to="/$" params={{ _splat: orgPath(orgId, "staff") }}>
                All staff
              </Link>{" "}
              and send their invitation again, or copy its link.
            </li>
            <li>
              <strong>Forgot their password.</strong> “Forgot password?” on the
              sign-in screen emails them a link to set a new one.
            </li>
            <li>
              <strong>Signed in, but sees no school.</strong> They used another
              address. Theirs is in All staff.
            </li>
          </ul>
        </section>
        <section className={styles.helpSection}>
          <h2>A student can’t get in</h2>
          <ul className={styles.helpPoints}>
            <li>
              <strong>Lost their card.</strong> The class’s Roster prints a new
              one.
            </li>
            <li>
              <strong>Forgot their pictures.</strong> The class’s Roster lets
              them choose new ones.
            </li>
          </ul>
        </section>
        <section className={styles.helpSection}>
          <div className={styles.helpHead}>
            <h2>For your IT team</h2>
            <CopyButton
              text={typeof location === "undefined" ? "" : location.href}
              label="Copy link to this page"
            />
          </div>
          <p>
            Cards, class codes and email sign-in need no IT setup.
            {sso &&
              " If your school limits which apps can use its accounts, allow AMP here."}
          </p>
        </section>
        {help.isError && (
          <EmptyState
            title="These details didn’t load"
            action={
              <Button variant="secondary" onClick={() => void help.refetch()}>
                Try again
              </Button>
            }
          />
        )}
        {data?.google && (
          <section className={styles.helpSection}>
            <h3>Google Workspace</h3>
            <ol className={styles.helpSteps}>
              <li>
                In the Google Admin console, open Security, then Access and data
                control, then API controls.
              </li>
              <li>
                Choose Manage third-party app access, then Add app, then OAuth
                app name or client ID.
              </li>
              <li>Paste the client ID below and set AMP to Trusted.</li>
              <li>
                For students under 18, keep it Trusted: Google blocks them from
                any app that isn’t.
              </li>
              <li>
                Tell your AMP admin it’s done. They turn Google on under
                Integrations, and the button appears on each class’s join page.
              </li>
            </ol>
            <div className={styles.helpValue}>
              <span className={styles.fieldLabel}>Client ID</span>
              <code>{data.google}</code>
              <CopyButton text={data.google} label="Copy client ID" />
            </div>
          </section>
        )}
        {data?.microsoft && (
          <section className={styles.helpSection}>
            <h3>Microsoft 365</h3>
            <ol className={styles.helpSteps}>
              <li>Sign in as a Microsoft Entra administrator.</li>
              <li>Open the admin-consent link below and approve AMP.</li>
              <li>
                In Microsoft Entra, under Enterprise applications, check that
                AMP’s “Assignment required” setting allows your students, or
                assign their group to it.
              </li>
              <li>
                AMP asks only for each person’s name and email. It doesn’t read
                mail, files or anything else.
              </li>
              <li>
                Tell your AMP admin it’s done. They turn Microsoft on under
                Integrations, and the button appears on each class’s join page.
              </li>
            </ol>
            <div className={styles.helpValue}>
              <span className={styles.fieldLabel}>Client ID</span>
              <code>{data.microsoft.clientId}</code>
              <CopyButton
                text={data.microsoft.clientId}
                label="Copy client ID"
              />
            </div>
            <a
              className={buttonClass("primary")}
              href={data.microsoft.adminConsentUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open admin consent
            </a>
            <p className={styles.quiet}>
              If Microsoft doesn’t confirm a person’s email address, AMP asks
              staff to use email sign-in and students to use their card or class
              code.
            </p>
          </section>
        )}
        <section className={styles.helpSection}>
          <h3>Mail and web filters</h3>
          <p>
            If a mail filter holds invitations, copy the link from All staff
            instead. Allow <code>{data?.origin || location.origin}</code>{" "}
            through any web filter.
          </p>
        </section>
      </div>
    </OrgFrame>
  );
}
