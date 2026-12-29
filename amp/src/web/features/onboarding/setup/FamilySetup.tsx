import { spaceWords } from "../../spaces/words";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { create } from "zustand";
import type { SignedInMe } from "../../../../account/contracts";
import { childNameProblem, NICKNAME_MAX } from "../../../../learning/nickname";
import { studentGrantResource } from "../../../../schools/contracts";
import type { AuthSession } from "../../../auth";
import { request } from "../../../lib/api";
import { flush } from "../../../lib/analytics";
import { AppError } from "../../../lib/AppError";
import { meOptions, queryClient } from "../../../lib/query";
import { useSession } from "../../../lib/session";
import { chosenPlan } from "../../../lib/pending-trial";
import { setHome } from "../../../lib/home-place";
import { Button, buttonClass } from "../../../ui/Button";
import { QueryBlock } from "../../../ui/QueryBlock";
import { LoadingScreen } from "../../../ui/LoadingScreen";
import { RowButton, RowList } from "../../../ui/RowList";
import { JoinClass } from "../../school/join/JoinClass";
import { TextField } from "../../../ui/TextField";
import { Toast } from "../../../ui/Toast";
import { approvalsOptions } from "../../family-approval/api";
import { presenceOptions } from "../../school/classes/api";
import { finishingSignIn, useFinishSignIn } from "../../school/join/api";
import { handingOver } from "../../../lib/hand-over";
import { useFinishSetup, useStartPlace } from "../starter-api";
import { setupOf } from "../guard";
import { familyPlacesOptions, saveProfile } from "../../family/api";
import { DevicesSheet } from "../../family/Devices";
import { useFamilyPlaceOf } from "../../family/FamilyFrame";
import { useSheet } from "../../../nav/sheet";
import { payHref } from "../pay-link";
import { StepFrame } from "./StepFrame";
import { People } from "./PeopleRows";
import { AddChildren, useChildrenEditor } from "../../family/AddChildren";
import { setupStep } from "../activation";
import { RETIRED_STEPS, SETUP_STEPS, type SetupKind, type Step } from "./steps";
import styles from "./Setup.module.css";

/* A parent's or a tutor's first run (docs/product-model.md): a few calm steps,
   each its own URL. A parent: their kids, then who practices first, straight
   into that child's first problem; one child goes straight there. Nothing the
   law or a platform requires comes between (the restricted basis needs only
   the child's birth year: docs/parent-consent.md). Their name, their own
   devices and a second parent wait, optional, in Account, Today and People.
   A tutor's is one screen, then their class's Today; its later steps stay
   for addresses in flight. */

export type { SetupKind } from "./steps";
const STEPS = SETUP_STEPS;

/** The steps of this setup. A parent's name is never one of them: it is
 * asked where it is shown, in Account. */
export function setupSteps(
  kind: SetupKind,
  _me?: Pick<SignedInMe, "account">,
): readonly Step[] {
  return STEPS[kind];
}
/** Every step id a setup's address may name; an old name-step link
 * (`/start/parent/name`) resolves to the setup's first step. */
export const setupStepIds = (kind: SetupKind): readonly string[] => [
  ...(kind === "parent" ? ["name"] : []),
  ...STEPS[kind].map((step) => step.id),
];
/** A step's address: the path names the step, and nothing else rides
 * along (no query string). */
export const stepUrl = (kind: SetupKind, id: string) =>
  id ? `/start/${kind}/${id}` : `/start/${kind}`;
const todayUrl = (place: { orgId: string; classId: string }) =>
  `/school/${place.orgId}/classes/${place.classId}/today`;
/** A family's Today, at its own address (a family's id is its org's). */
export const familyToday = (place: { orgId: string }) =>
  `/family/${place.orgId}`;

/** Rows a parent or tutor is adding, kept in this tab's memory per account,
 * so Back, Forward and a refresh of the step keep what was typed. */
type Draft = {
  owner: string | null;
  rows: { name: string; year: string }[];
  /** New names for children already in the class, by learner. */
  renames: Record<string, string>;
  /** Corrected birth years for children already in the class, by learner. */
  years: Record<string, string>;
};
const useDraft = create<
  Draft & { set: (owner: string, change: Partial<Draft>) => void }
>((set) => ({
  owner: null,
  rows: [],
  renames: {},
  years: {},
  set: (owner, change) =>
    set((state) =>
      state.owner === owner
        ? change
        : { owner, rows: [], renames: {}, years: {}, ...change },
    ),
}));

/** One step of a parent's or a tutor's setup. The URL is the step; the
 * route guard (`routeFor`) already sent any other address where it belongs,
 * so this only draws the step it names. */
export function FamilySetup({ kind, step }: { kind: SetupKind; step: string }) {
  const session = useSession();
  const me = useQuery(meOptions(session)).data;
  // The handoff remounts setup with the child's session before navigating to
  // practice. That child's /me has no familyClass; it is not an incomplete
  // parent setup and must not draw over the pending practice navigation.
  if (finishingSignIn()) return <LoadingScreen />;
  const index = Math.max(
    0,
    STEPS[kind].findIndex((entry) => entry.id === step),
  );
  if (!me?.signedIn)
    return (
      <StepFrame
        steps={kind === "parent" ? STEPS.parent.slice(0, 1) : STEPS[kind]}
        index={kind === "parent" ? 0 : index}
        title={
          index === 0
            ? kind === "parent"
              ? "Add your kids"
              : "Your students"
            : ""
        }
        href={(id) => stepUrl(kind, id)}
      >
        <div className={styles.loading} aria-busy="true" />
      </StepFrame>
    );
  const steps = setupSteps(kind, me);
  const props = { me, kind, index, steps };
  if (index === 0)
    return kind === "parent" ? (
      <ChildrenStep {...props} />
    ) : (
      <StudentsStep {...props} />
    );
  if (steps[index]!.id === "join") return <JoinStep {...props} />;
  return <ReadyStep {...props} />;
}

type StepProps = {
  me: SignedInMe;
  kind: SetupKind;
  index: number;
  steps: readonly Step[];
};
/** The address of the step after this one. */
export const nextUrl = ({ kind, index, steps }: StepProps) =>
  stepUrl(kind, steps[index + 1]!.id);

/** One step of a parent's or tutor's setup, in the shared step frame. */
function Frame({
  kind,
  ...rest
}: Omit<Parameters<typeof StepFrame>[0], "href"> & { kind: SetupKind }) {
  // No stepper: a parent's next thing is their child's first problem, or one
  // question; a tutor's one screen opens their class.
  const at = { steps: [rest.steps[rest.index]!], index: 0 };
  return <StepFrame href={(id) => stepUrl(kind, id)} {...rest} {...at} />;
}

const reportSetupFailure = (failure: unknown, fallback: string) => {
  console.error(fallback, failure);
  return failure instanceof AppError && failure.message
    ? failure.message
    : fallback;
};

/** Each setup screen, measured once per tab: shown, by persona
 * (docs/engagement-measurement.md#activation-milestones). The persona is
 * also recorded by the server, once. */
const SETUP_EVENT_STEP = {
  parent: { "": "kids", ready: "ready", join: "join" },
  tutor: { "": "students", ready: "ready", join: "join" },
} as const;
const eventStep = (kind: SetupKind, steps: readonly Step[], index: number) =>
  SETUP_EVENT_STEP[kind][
    steps[index]!.id as keyof (typeof SETUP_EVENT_STEP)[SetupKind]
  ];
function useSetupView({ kind, steps, index }: StepProps) {
  const step = eventStep(kind, steps, index);
  useEffect(() => setupStep(step, "view", kind), [kind, step]);
}
const setupDone = ({ kind, steps, index }: StepProps) =>
  setupStep(eventStep(kind, steps, index), "complete", kind);

/** Hands this device to a child: their first problem opens here, and the
 * parent's view returns when they sign out. Setup's last step is done then,
 * and measured before the hand-off: a child's session measures nothing. */
export function usePracticeHere(
  session: AuthSession,
  kind: SetupKind,
  /** Where the device returns when the child is done: known only once the
   * family exists, so read when the handoff starts. */
  today: () => Promise<string>,
) {
  const finish = useFinishSignIn();
  return (learnerId: string) =>
    handingOver(async (turn) => {
      const grant = await request(
        `/family/learners/${learnerId}/practice-here`,
        studentGrantResource,
        { token: session.token, body: {}, signal: turn.signal },
      );
      setupStep("ready", "complete", kind);
      flush(true);
      await finish(grant, turn, await today(), undefined, learnerId);
    });
}

/** Step one for a parent: each child's name (optional) and birth year. The
 * kids are the server's, read from `/me`; every edit is a mutation, so Back,
 * Forward, a refresh and every other screen show the same kids. A new row
 * becomes a child when its year is chosen; a name is saved when its field is
 * left (and at Next); a year at once; Remove takes a child with nothing yet
 * in their name back out. What is typed but not yet saved is this screen's
 * own input, never a copy of the kids. */
function ChildrenStep(props: StepProps) {
  const { me, kind, index, steps } = props;
  const session = useSession();
  useSetupView(props);
  const navigate = useNavigate();
  const practiceHere = usePracticeHere(session, kind, async () => {
    const fresh = await queryClient.fetchQuery({
      ...meOptions(session),
      staleTime: 0,
    });
    if (!fresh.signedIn || !fresh.familyClass) return "/";
    // The family just made is this parent's home from now on.
    const today = familyToday(fresh.familyClass);
    setHome(session.accountId, today);
    return today;
  });
  // The kids, as the family's own capability (family/AddChildren): the
  // first child also records the first run's answer (a parent sent here by
  // a link), when it makes the family.
  const setup = setupOf(me);
  const editor = useChildrenEditor(session, me, {
    saved: true,
    answer: !setup.done && setup.persona !== kind ? kind : undefined,
  });
  const [leaving, setLeaving] = useState(false);
  const [asked, setAsked] = useState(false);
  const next = async () => {
    if (editor.missingYear) return setAsked(true);
    if (editor.hint || leaving) return;
    // A tap while a save is in flight is never refused: Next shows it is
    // working, waits for the saves, then goes on. If one failed, its own
    // message is up and the step stays.
    setLeaving(true);
    editor.setError("");
    try {
      if (!(await editor.settle())) return;
      // The kids as they are now, every save included.
      const latest = await queryClient.fetchQuery({
        ...meOptions(session),
        staleTime: 0,
      });
      const kids = latest.signedIn ? latest.learners : me.learners;
      setupDone(props);
      // A plan chosen on the pitch before signing up opens for the first
      // child; setup's next steps wait on Today.
      const plan = chosenPlan();
      const first = kids[0]!;
      if (plan) {
        await navigate({
          href: await payHref(session, first.id, {
            method: "card",
            interval: plan,
          }),
        });
        return;
      }
      // One child practices first by default: their first problem opens
      // now, with no "Who's practicing first?" to answer. If it can't (no
      // access yet), that step says why.
      if (kids.length === 1 && !setupOf(me).done) {
        try {
          await practiceHere(first.id);
          return;
        } catch (failure) {
          console.error("The first child's practice didn't open", failure);
        }
      }
      await navigate({ to: nextUrl(props) as never });
    } catch (failure) {
      editor.setError(
        reportSetupFailure(
          failure,
          "That didn’t save. Check your connection and try again.",
        ),
      );
    } finally {
      setLeaving(false);
    }
  };
  return (
    <Frame
      steps={steps}
      kind={kind}
      index={index}
      title="Add your kids"
      lede="The birth year sets where each child starts."
      next={
        <Button
          variant="primary"
          aria-busy={leaving || undefined}
          data-waiting={editor.missingYear || !!editor.hint || undefined}
          disabled={leaving}
          onClick={() => void next()}
        >
          {/* One child goes straight to their first problem. */}
          {editor.total === 1 && !setup.done ? "Start practice" : "Next"}
        </Button>
      }
    >
      <AddChildren editor={editor} asked={asked} disabled={leaving} />
    </Frame>
  );
}

/** Step one for a tutor: each student's nickname or initials and birth year.
 * Their own parent names them later, by a link from Today. */
function StudentsStep(props: StepProps) {
  const { me, kind, index, steps } = props;
  const session = useSession();
  useSetupView(props);
  const navigate = useNavigate();
  const start = useStartPlace(session);
  const finish = useFinishSetup(session);
  const draft = useDraft();
  const mine = draft.owner === session.accountId;
  const created = !!me.familyClass;
  const approvals = useQuery({
    ...approvalsOptions(session),
    enabled: created,
  });
  const rows = mine ? draft.rows : created ? [] : [{ name: "", year: "" }];
  const [saving, setSaving] = useState(false);
  // An account made with an email has no name yet, and a parent approves
  // who is asking: asked once, here, before any link goes out.
  const [unnamed] = useState(!me.account.displayName?.trim());
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const setRows = (next: Draft["rows"]) =>
    draft.set(session.accountId, { rows: next });
  let hint = "";
  let invalid = -1;
  for (const [at, row] of rows.entries()) {
    const problem = childNameProblem(row.name, NICKNAME_MAX);
    if (problem) {
      hint = problem;
      invalid = at;
      break;
    }
  }
  const missingYear = rows.some((row) => !row.year);
  const [asked, setAsked] = useState(false);
  const next = async () => {
    const nameless = unnamed && !created && !name.trim();
    if (missingYear || nameless) return setAsked(true);
    if (hint || saving) return;
    setSaving(true);
    setError("");
    try {
      // Students join once, when the class is made; later ones come by
      // their parent's link from Today.
      if (!created) {
        if (unnamed) {
          const words = name.trim().split(/\s+/);
          const last = words.length > 1 ? words.pop()! : null;
          await saveProfile(session, {
            givenName: words.join(" "),
            familyName: last,
          });
        }
        await start.mutateAsync({
          as: "tutor",
          students: rows.map((row) => ({
            birthYear: Number(row.year),
            ...(row.name.trim() ? { nickname: row.name.trim() } : {}),
          })),
        });
      }
      setupDone(props);
      draft.set(session.accountId, { rows: [] });
      // The class is made: its Today shows the code its students sign in
      // with and the parents to invite. That ends the first run; a failure
      // to record it is logged and keeps no one here.
      const fresh = await queryClient.fetchQuery({
        ...meOptions(session),
        staleTime: 0,
      });
      const place = fresh.signedIn ? fresh.familyClass : null;
      if (!place) return void (await navigate({ to: nextUrl(props) as never }));
      try {
        await finish.mutateAsync(kind);
      } catch (failure) {
        console.error("The first run wasn't marked done", failure);
      }
      const today = todayUrl(place);
      setHome(session.accountId, today);
      await navigate({ to: today as never });
    } catch (failure) {
      setError(
        reportSetupFailure(
          failure,
          "That didn’t save. Check your connection and try again.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };
  const students = (approvals.data ?? []).filter(
    (row) => row.status !== "expired",
  );
  return (
    <Frame
      steps={steps}
      kind={kind}
      index={index}
      title="Your students"
      lede={
        created
          ? "Your class is made. Children from other families join it by their parent’s approval, from Today."
          : "Each student’s own parent adds their name through a link you send."
      }
      next={
        <Button
          variant="primary"
          aria-busy={saving || undefined}
          data-waiting={
            missingYear ||
            !!hint ||
            (unnamed && !created && !name.trim()) ||
            undefined
          }
          disabled={saving}
          onClick={() => void next()}
        >
          {created
            ? "Open your class"
            : rows.length
              ? "Create class"
              : "Skip for now"}
        </Button>
      }
    >
      {created ? (
        students.length > 0 && (
          <ul className={styles.list}>
            {students.map((row) => (
              <li key={row.id}>{row.name}</li>
            ))}
          </ul>
        )
      ) : (
        <>
          {unnamed && (
            <TextField
              label="Your name"
              hint="Parents see it when you ask them to approve."
              autoComplete="name"
              value={name}
              maxLength={100}
              disabled={saving}
              error={asked && !name.trim() ? "Add your name." : undefined}
              onChange={(event) => setName(event.target.value)}
            />
          )}
          <People
            nameNote={hint}
            missingYear={asked}
            field={{
              label: "Nickname or initials",
              placeholder: "Optional",
              max: NICKNAME_MAX,
            }}
            invalid={invalid}
            disabled={saving}
            rows={rows.map((row, at) => ({
              key: `new-${at}`,
              label: `Student ${at + 1}`,
              name: row.name,
              year: row.year,
              onName: (name: string) =>
                setRows(rows.map((r, i) => (i === at ? { ...r, name } : r))),
              onYear: (year: string) =>
                setRows(rows.map((r, i) => (i === at ? { ...r, year } : r))),
              onRemove: () => setRows(rows.filter((_, i) => i !== at)),
            }))}
            add={
              rows.length < 30
                ? {
                    label: "Add a student",
                    onAdd: () => setRows([...rows, { name: "", year: "" }]),
                  }
                : null
            }
          />
        </>
      )}
      <Toast message={error} onDismiss={() => setError("")} />
    </Frame>
  );
}

/** How the children practice: handed this device, or on their own with the
 * class code and three pictures. Cards print a QR for each child. */
function JoinStep(props: StepProps) {
  const { me, kind, index, steps } = props;
  const session = useSession();
  useSetupView(props);
  const place = me.familyClass!;
  const presence = useQuery(
    presenceOptions(session, { org: place.orgId, class: place.classId }),
  );
  const first = me.learners[0]?.name;
  const parent = kind === "parent";
  return (
    <Frame
      steps={steps}
      kind={kind}
      index={index}
      title={parent ? "How they practice" : "How they join"}
      next={
        <Link
          to={nextUrl(props) as never}
          className={buttonClass("primary")}
          onClick={() => setupDone(props)}
        >
          Next
        </Link>
      }
    >
      <div className={styles.ways}>
        {parent && (
          <section className={styles.way} aria-labelledby="way-here">
            <svg
              viewBox="0 0 24 24"
              className={styles.wayIcon}
              aria-hidden="true"
            >
              <path d="M7 3h10v18H7zM11 18h2" />
            </svg>
            <h2 id="way-here">On this device</h2>
            <p>
              Hand them your phone or tablet. On Today, tap Practice beside{" "}
              {first ? `${first}’s name` : "their name"}. “Back to family” in
              the AMP menu makes it yours again.
            </p>
          </section>
        )}
        <section className={styles.way} aria-labelledby="join-class">
          <QueryBlock
            query={presence}
            what="The class code"
            className={styles.joinWait}
          >
            {(data) =>
              // A family's class always has its code (no practice gate).
              data.class.joinCode && (
                <JoinClass
                  code={data.class.joinCode}
                  place={{ org: place.orgId, class: place.classId }}
                  words={spaceWords(parent ? "family" : "classroom")}
                />
              )
            }
          </QueryBlock>
        </section>
      </div>
      {!parent && (
        <p className={styles.note}>
          Each student’s own parent approves by a link you send from Today
          (“Invite parent”). They add the child’s name there.
        </p>
      )}
    </Frame>
  );
}

/** The last step: who practices first, each child a large choice that
 * starts their first problem on this device (the parent's view returns with
 * the menu's Back to family), or Today for later. A tutor's in-flight setup ends on its
 * class's Today. */
function ReadyStep(props: StepProps) {
  const { me, kind, index, steps } = props;
  const session = useSession();
  useSetupView(props);
  const place = me.familyClass!;
  const parent = kind === "parent";
  const children = parent ? me.learners : [];
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState("");
  // An opened sheet is a history entry: Back closes it, a reload keeps it.
  const devices = useSheet("devices");
  const today = parent ? familyToday(place) : todayUrl(place);
  const practiceHere = usePracticeHere(session, kind, async () => today);
  const begin = async (learnerId: string) => {
    if (starting) return;
    setStarting(learnerId);
    try {
      if (!(await practiceHere(learnerId))) setStarting(null);
    } catch (failure) {
      setError(
        reportSetupFailure(
          failure,
          "Practice didn’t start. Try again in a moment.",
        ),
      );
      setStarting(null);
    }
  };
  const ready = children.filter((child) => child.entitlement.active);
  // Going to Today ends the first run (`me.setup`); a failure to record that
  // is logged and never keeps anyone here.
  const navigate = useNavigate();
  const finish = useFinishSetup(session);
  const [leaving, setLeaving] = useState(false);
  const toToday = (
    <Button
      variant={parent && ready.length ? "secondary" : "primary"}
      aria-busy={leaving || undefined}
      disabled={leaving}
      onClick={async () => {
        setLeaving(true);
        setupDone(props);
        try {
          await finish.mutateAsync(kind);
        } catch (failure) {
          console.error("The first run wasn't marked done", failure);
        }
        await navigate({ to: today as never });
      }}
    >
      Go to Today
    </Button>
  );
  if (parent && children.length > 0)
    return (
      <Frame
        steps={steps}
        kind={kind}
        index={index}
        title="Who’s practicing first?"
        lede="Hand them this device. “Back to family” in the AMP menu makes it yours again."
        next={toToday}
      >
        <RowList label="Your kids">
          {children.map((child) => (
            <RowButton
              key={child.id}
              title={child.name}
              meta={
                child.entitlement.active
                  ? child.birthYear
                    ? `Born ${child.birthYear}`
                    : undefined
                  : "Needs access first, from Today"
              }
              busy={starting === child.id}
              // A child without access can't start here; Today says why.
              disabled={
                !child.entitlement.active ||
                (starting !== null && starting !== child.id)
              }
              data-practice-here={child.id}
              onClick={() => void begin(child.id)}
            />
          ))}
        </RowList>
        {/* The shortcut to another device: the same sheet as
            Today's, ready before any practice. */}
        <RowList label="Other ways to practice">
          <RowButton
            title="On another device"
            data-own-devices=""
            onClick={devices.show}
          />
        </RowList>
        <SetupDevices
          place={place}
          open={devices.open}
          onOpenChange={devices.onOpenChange}
        />
        <Toast message={error} onDismiss={() => setError("")} />
      </Frame>
    );
  return (
    <Frame
      steps={steps}
      kind={kind}
      index={index}
      title={parent ? "Your family is ready" : "Your class is ready"}
      lede={
        parent
          ? "Today shows each child, this week, and what’s next."
          : "Today shows each child, what they’re working on, and who needs you."
      }
      next={toToday}
    >
      <Toast message={error} onDismiss={() => setError("")} />
    </Frame>
  );
}

/** "Practice on another device" from setup: the family's own sheet, for the family
 * this parent holds. */
function SetupDevices({
  place,
  open,
  onOpenChange,
}: {
  place: { orgId: string; classId: string; className: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const session = useSession();
  const places = useQuery(familyPlacesOptions(session));
  const family =
    places.data?.families.find((entry) => entry.role === "holder")?.familyId ??
    "";
  const found = useFamilyPlaceOf(family);
  return (
    <DevicesSheet
      place={{
        ...found,
        own: found.own ?? {
          id: place.classId,
          org: place.orgId,
          name: place.className,
        },
      }}
      classId={place.classId}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}
