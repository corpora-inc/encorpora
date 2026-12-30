import { CHECKPOINTS } from "../../../learning/checkpoints";
import { useQuery } from "@tanstack/react-query";
import { practiceMinutes } from "../../lib/practice-minutes";
import { fundingRecordsOptions } from "../funding/records";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { TodayTodo } from "../../../schools/teacher-contracts";
import { EntityLink } from "../../nav/links";
import { Button, buttonClass } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";
import { Toast } from "../../ui/Toast";
import { rememberContinuation } from "../continue/memory";
import { lastPracticed, quietWeekWords } from "../learners/week-words";
import { AskCard, useCheckpointAskDecision } from "../ask/AskCard";
import { DataUseAsk } from "../research/DataUseAsk";
import { StudyPlaceCard } from "../research/StudyPlaceCard";
import { LearnerRow } from "../learners/LearnerRow";
import { SkillKey } from "../learners/SkillKey";
import { Feed, type FeedEntry } from "../school/classes/today/Feed";
import { useChecks } from "../school/classes/today/todo-entries";
import { useHandOver } from "../school/classes/today/use-hand-over";
import { fullDay } from "../school/classes/teacher-shared";
import { standing } from "../../lib/AppError";
import { classYearOptions } from "../school/core-api";
import { type FamilyChild } from "./api";
import { familyDashboardOptions } from "./dashboard-api";
import { FamilyLive, FamilyLiveStart } from "./FamilyLive";
import { AskLine } from "./insights/Entry";
import { readyQuestions, skillOf } from "./insights/ready";
import { ChildGames, FamilyGames, useFamilyGames } from "./TodayGames";
import { NameChildSheet } from "./NameChild";
import { PastSessions } from "./PastSessions";
import { peopleOf } from "./redirects";
import { selectLearner } from "../../learner-store";
import { noteHandOver, useHandBack } from "./hand-back";
import { useOpening } from "./opening";
import { useStartOwnPractice } from "../me/api";
import { rememberPlace } from "../onboarding/place-memory";
import { AddChildrenSheet } from "./AddChildren";
import { accessUntil, sharedAccessOf } from "./access";
import { ANOTHER_DEVICE, anotherDeviceLead, DevicesSheet } from "./Devices";
import {
  actionWidth,
  ChildDashboard,
  ChildLinks,
  ChildWeekFacts,
  FamilyHero,
  FamilyWeekSummary,
  FocusSheet,
  NotAskedSheet,
} from "./Dashboard";
import dash from "./Dashboard.module.css";
import { useOpenSheet, useSheet, useSheetNav } from "../../nav/sheet";
import { Sheet } from "../../ui/Sheet";
import { JoinWays } from "../school/join/JoinWays";
import { FamilyFrame, familyHref, useFamilyPlace } from "./FamilyFrame";
import styles from "./Family.module.css";
import { PayLink } from "../pay/link";
import { practiceParams } from "../spaces/identity";
import { FirstWorkbookUntilMade } from "../workbooks/FirstWorkbook";
import { startingPractice } from "../../lib/practice-starting";
import { canMakeWorkbook, canReadWorkbooks } from "../workbooks/model";
import { PlayGlyph } from "../../ui/PlayGlyph";

const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** One value over what it counts. */
export function Fact({
  value,
  label,
  wide = false,
  inline = false,
}: {
  value: string;
  label: string;
  /** Takes the two cells the week's figures will, so the row holds. */
  wide?: boolean;
  /** On one line, the value then its label (a line under a child's row). */
  inline?: boolean;
}) {
  return (
    <span
      className={`${styles.fact} ${wide ? styles.factWide : ""} ${inline ? styles.factInline : ""}`}
    >
      <span className={styles.factValue}>{value}</span>
      <span className={styles.factLabel}>{label}</span>
    </span>
  );
}

/** Access, or the free problems left: what lets this child practice. */
export function AccessFact({
  child,
  inline = false,
}: {
  child: FamilyChild;
  inline?: boolean;
}) {
  if (child.access.hasAccess) {
    const until = accessUntil(child);
    return (
      <Fact
        value="Active"
        label={until ? `through ${until}` : "access"}
        inline={inline}
      />
    );
  }
  const left = child.access.freeAllowance.problems.remaining;
  if (!left)
    return <Fact inline={inline} value="Free problems" label="all used" />;
  return (
    <Fact
      inline={inline}
      value={String(left)}
      label={left === 1 ? "free problem left" : "free problems left"}
    />
  );
}

/** A child's access, for the parent who buys: without it, Pay over Today;
 * with it (or an invoice waiting), Billing over the family's Settings, the
 * one place billing is. The child's practice stays primary. */
function ChildBillingLink({
  child,
  family,
  pending,
}: {
  child: FamilyChild;
  family: string;
  pending: boolean;
}) {
  const label = !child.access.hasAccess
    ? "See plans"
    : pending
      ? "View invoice"
      : "Manage access";
  const select = () => selectLearner(child.id);
  if (!child.access.hasAccess)
    return (
      <PayLink
        learnerId={child.id}
        className={styles.accessLink}
        aria-label={`${label} for ${child.name}`}
        data-child-billing={child.id}
        onClick={select}
      >
        {label}
      </PayLink>
    );
  return (
    <Link
      to="/$"
      params={{ _splat: familyHref(family, "settings/billing") }}
      className={styles.accessLink}
      aria-label={`${label} for ${child.name}`}
      data-child-billing={child.id}
      onClick={select}
    >
      {label}
    </Link>
  );
}

/** The figures of a child's week: minutes, problems and when they last
 * practiced, or that they haven't started. */
export function WeekFactsOf({
  child,
  today,
  steady = false,
}: {
  child: FamilyChild;
  today: string;
  /** Before any practice, hold the two cells its figures will take, so the
   * first answer moves nothing (a child's page; CP-5 r2 #2). */
  steady?: boolean;
}) {
  if (!child.week.lastPracticed)
    return <Fact value="Not started" label="no practice yet" wide={steady} />;
  // Nothing yet this week is one line, with the day it last was.
  if (!practiceMinutes(child.week.minutes, child.week.problems))
    return (
      <span className={`${styles.fact} ${styles.factWide}`} data-week-quiet="">
        <span className={styles.factLabel}>
          {quietWeekWords(child.week.lastPracticed, today)}
        </span>
      </span>
    );
  return (
    <>
      <WeekFact child={child} />
      <LastPracticedFact child={child} today={today} />
    </>
  );
}

/** A child's week on Today: minutes and problems, or that they haven't
 * started. */
export function WeekFact({ child }: { child: FamilyChild }) {
  const { week } = child;
  if (!week.lastPracticed)
    return <Fact value="Not started" label="no practice yet" />;
  const minutes = practiceMinutes(week.minutes, week.problems);
  // Practiced before, not yet this week: one quiet line, never "None".
  if (!minutes)
    return (
      <span className={styles.fact} data-week-quiet="">
        <span className={styles.factLabel}>No practice yet this week</span>
      </span>
    );
  return (
    <Fact
      value={minutes}
      label={
        week.minutes > 0 || week.problems > 0
          ? `${count(week.problems, "problem")} this week`
          : "this week"
      }
    />
  );
}
/** When a child last practiced; nothing before their first answer. */
export function LastPracticedFact({
  child,
  today,
}: {
  child: FamilyChild;
  today: string;
}) {
  const last = child.week.lastPracticed;
  return last ? (
    <Fact value={lastPracticed(last, today)} label="last practiced" />
  ) : null;
}
/**
 * The one action that works for a child now: their practice on this device
 * ("Practice"), else, for the parent who buys, "Continue with
 * AMP", which returns to the screen it was opened from with access active.
 * Never a button the server would refuse (premium rule 2).
 */
export function ChildAction({
  child,
  family,
  accountId,
  starting,
  onPracticeHere,
  primary = false,
}: {
  child: FamilyChild;
  family: string;
  /** Whose purchase this is: the continuation is kept for them alone. */
  accountId: string;
  starting: string | null;
  onPracticeHere: (learnerId: string) => void;
  primary?: boolean;
}) {
  if (child.capabilities.practiceHere && child.access.canPractice)
    return (
      <Button
        variant={primary ? "primary" : "secondary"}
        aria-busy={starting === child.id || undefined}
        disabled={starting !== null && starting !== child.id}
        onClick={() => onPracticeHere(child.id)}
        aria-label={`Practice with ${child.name}`}
        data-practice-here={child.id}
      >
        <PlayGlyph className={styles.play} />
        Practice
      </Button>
    );
  if (child.capabilities.continuePurchase && child.paths.continue)
    return (
      <PayLink
        learnerId={child.id}
        className={buttonClass("primary")}
        data-continue={child.id}
        // Back to the child's page, with access active, after the plan,
        // consent and payment.
        onClick={() =>
          rememberContinuation({
            accountId,
            learnerId: child.id,
            returnTo: `/${familyHref(family, `kids/${child.id}`)}`,
          })
        }
      >
        Continue with AMP
      </PayLink>
    );
  return (
    <span className={styles.actionNote}>
      {child.access.learningAllowed ? "Needs access" : "Paused"}
    </span>
  );
}

/** The family's week on this screen (Dashboard.tsx `FamilyWeekSummary`). */
const FAMILY_WEEK = "family-week";

/** Where a to-do's tab opens, straight there: a one-child family's child
 * page (practice time at its part). With several children, time is this
 * screen's own week; a tab that would only reopen this screen has nowhere
 * to go, and gets no button. */
function tabTarget(
  tab: string,
  only: string | null,
): { leaf: string; hash?: string } | null {
  if ((tab === "map" || tab === "time") && only)
    return {
      leaf: `kids/${only}`,
      ...(tab === "time" ? { hash: "child-time" } : {}),
    };
  if (tab === "time") return { leaf: "", hash: FAMILY_WEEK };
  return tab === "settings" ? { leaf: "settings" } : null;
}

/** The server's to-dos for the family's own children, in a parent's words:
 * a child opens their page, a skill or a lesson opens over Today. */
function familyEntries(
  tasks: readonly TodayTodo[],
  family: string,
  only: string | null,
  extra: (todo: TodayTodo) => ReactNode,
  /** Opens practice on another device over Today (a "start" to-do). */
  openDevices: () => void,
  /** The family's own child a to-do is about, when it names exactly one:
   * the lesson or skill it opens offers that child's practice. */
  about: (todo: TodayTodo) => string | undefined,
): FeedEntry[] {
  const action = (todo: TodayTodo, primary: boolean): ReactNode => {
    const look = primary ? "primary" : "secondary";
    const { action } = todo;
    if (action.kind === "lesson" || action.kind === "skill")
      return (
        <EntityLink
          entity={
            action.kind === "lesson"
              ? { kind: "lesson", id: action.templateId }
              : { kind: "skill", id: action.skillId }
          }
          with={{ for: about(todo) }}
          className={buttonClass(look)}
        >
          {action.label}
        </EntityLink>
      );
    if (action.kind === "student")
      return (
        <Link
          to="/$"
          params={{ _splat: familyHref(family, `kids/${action.personId}`) }}
          className={buttonClass(look)}
        >
          {action.label}
        </Link>
      );
    if (action.tab === "start")
      return (
        <Button variant={look} onClick={openDevices}>
          {action.label}
        </Button>
      );
    const target = tabTarget(action.tab, only);
    if (!target) return null;
    const { leaf, hash } = target;
    return (
      <Link
        to="/$"
        params={{ _splat: familyHref(family, leaf) }}
        hash={hash}
        className={buttonClass(look)}
      >
        {action.label}
      </Link>
    );
  };
  return tasks.map((todo, index) => ({
    id: todo.id,
    title: todo.title,
    detail: todo.detail,
    rule: todo.rule,
    mark: todo.kind === "start" ? "plain" : "check",
    actions: (
      <>
        {action(todo, index === 0)}
        {extra(todo)}
      </>
    ),
  }));
}

/**
 * A family's Today (`/family/<family>`), the parent's dashboard, one
 * column: the date, a practice session to start, what needs a parent today
 * (after the children until the family has a plan), then each of the
 * family's own children as one block. A child's block is everything of
 * theirs: their row (their page, this week, how many right, Practice on this
 * device), an offer or a request to the parent when one is due, the key to
 * the bars (once, over the first of them), what AMP is
 * working on with them and why, their five areas with what was checked
 * below each, and one last line of their own links (workbooks, reports,
 * skills by grade, practice on another device). After the children: what
 * prints for them all at once, the family's week and its past sessions.
 * Before any answer, a centred start (ia.md rule 7). Only the family's own
 * children: another family's child in a tutoring group is never here
 * (docs/architecture/family-api.md).
 */
export function FamilyTodayScreen() {
  const place = useFamilyPlace();
  const { data, family, session, me } = place;
  const dashboard = useQuery(familyDashboardOptions(session, family));
  const board =
    dashboard.data?.familyId === family ? dashboard.data : undefined;
  const billing = useQuery({
    ...fundingRecordsOptions(session),
    enabled:
      !!data?.capabilities.manageBilling &&
      data.children.some((child) => child.access.hasAccess),
  });
  const navigate = useNavigate();
  const hands = useHandOver(session);
  const { starting, error, clearError } = hands;
  const handOver: typeof hands.handOver = (learner, ...rest) => {
    noteHandOver(board, learner);
    return hands.handOver(learner, ...rest);
  };
  // A child’s latest checkpoint in the free problems (features/ask), beside the week.
  const { ask: checkpoint, deciding } = useCheckpointAskDecision(me);
  const [done, setDone] = useChecks(`family.${family}`, data?.today.date ?? "");
  // Practice on another device and adding a child: sheets over Today, in
  // history state (nav/sheet.ts), never an address key. Opened from one
  // child's block the sheet is theirs (`devices:<learner>`), and says so.
  const sheetNav = useSheetNav();
  const openSheet = useOpenSheet();
  const adding = useSheet("add-children");
  const children = data?.children ?? [];
  const sharedAccess = sharedAccessOf(children);
  const byId = new Map(children.map((child) => [child.id, child]));
  const [sheetKind, sheetLearner] = (openSheet ?? "").split(":");
  const naming = sheetKind === "name" ? sheetLearner : undefined;
  const devicesOpen = sheetKind === "devices";
  const devicesFor = devicesOpen
    ? byId.get(sheetLearner ?? "")?.name
    : undefined;
  // Whose it was stays while it closes: its words never change on the way out.
  const [about, setAbout] = useState<string>();
  if (devicesOpen && about !== devicesFor) setAbout(devicesFor);
  const showDevices = (learner?: string) =>
    sheetNav.show(learner ? `devices:${learner}` : "devices");
  const onDevicesChange = (next: boolean) => {
    if (!next && openSheet) sheetNav.close(openSheet);
  };
  const boards = new Map(board?.children.map((child) => [child.id, child]));
  const own = place.own;
  // The family's class is where its practice sessions live (the live
  // section, the past sessions): its `can` says what this parent may do.
  const classPlace = own ? { org: own.org, class: own.id } : null;
  const can = new Set(
    standing(
      useQuery({
        ...classYearOptions(session, own?.id ?? ""),
        enabled: !!own,
        refetchOnMount: false,
      }),
    )?.can ?? [],
  );
  const watch = !!classPlace && can.has("session.read");
  // A new family (no plan, and no child at the first checkpoint yet) sees its
  // children and where they start. What only means something later waits for
  // later: a live session to run, the offer card, the key and what is not
  // asked yet, the last problems by reason, a week with one day in it.
  const newNow = children.every(
    (child) =>
      !child.access.hasAccess &&
      (child.access.freeAllowance?.problems.used ?? 0) < CHECKPOINTS[0],
  );
  const live = watch && classPlace && (
    <FamilyLive
      family={family}
      place={classPlace}
      can={{
        resolve: can.has("signal.resolve"),
        resetPictures: can.has("signin.manage"),
      }}
      people={peopleOf(children, classPlace.class)}
    />
  );
  const games = useFamilyGames(own?.id ?? "", board?.week);
  const manageDevices = children.some(
    (child) => child.capabilities.manageDevices,
  );
  const startOwn = useStartOwnPractice(session);
  const [ownError, setOwnError] = useState("");
  const practiceSelf = !!me?.adultPractice?.learner;
  const startSelf = !practiceSelf && me?.adultPractice?.eligible === true;
  const today = data?.today.date ?? "";
  // Day 0: no child has answered anything yet.
  const dayZeroNow =
    children.length > 0 &&
    children.every(
      (child) =>
        !child.week.lastPracticed &&
        !(boards.get(child.id)?.level ?? null) &&
        !boards.get(child.id)?.week.lastPracticed,
    );
  const settled =
    !!data && !!board && !place.query.isFetching && !dashboard.isFetching;
  // Which screen this is, and which sections it has, is what it opened with:
  // an answer from another device fills it in and moves nothing.
  const {
    dayZero,
    isNew,
    several: severalPracticed,
    reopen,
  } = useOpening(`${family} ${today} ${children.length}`, settled, {
    dayZero: dayZeroNow,
    isNew: newNow,
    // A total says something once two have practiced; until then it is the
    // one child's row again.
    several:
      (board?.children.filter((kid) => kid.week.problems > 0).length ?? 0) > 1,
  });
  const sofar =
    board?.children.reduce((sum, child) => sum + child.week.problems, 0) ?? 0;
  const handBack = useHandBack(board, settled);
  const checking = !!board?.children.some((child) =>
    child.areas.some((area) => area.checked),
  );
  const entries = data
    ? familyEntries(
        // That a child practiced is on their own row, with how it went.
        data.today.tasks.filter((todo) => todo.kind !== "good-day"),
        family,
        data.children.length === 1 ? data.children[0]!.id : null,
        (todo) => {
          if (todo.kind === "good-day" || todo.students.length !== 1)
            return null;
          const child = byId.get(todo.students[0]!.id);
          return child &&
            child.capabilities.practiceHere &&
            child.access.canPractice ? (
            <ChildAction
              child={child}
              family={family}
              accountId={session.accountId}
              starting={starting}
              // What the card is about: the skill they keep missing.
              onPracticeHere={(id) => {
                const skill = skillOf(todo);
                void handOver(id, skill ? { skill } : undefined);
              }}
            />
          ) : null;
        },
        () => showDevices(),
        (todo) =>
          todo.students.length === 1
            ? byId.get(todo.students[0]!.id)?.id
            : undefined,
      )
    : [];
  const action = (child: FamilyChild) => (
    <span className={styles.action}>
      <ChildAction
        child={child}
        family={family}
        accountId={session.accountId}
        starting={starting}
        onPracticeHere={(id) => void handOver(id)}
        primary
      />
    </span>
  );
  const name = (child: FamilyChild) => (
    <Link
      to="/$"
      params={{ _splat: familyHref(family, `kids/${child.id}`) }}
      className={styles.kidName}
      data-child-link={child.id}
    >
      {child.name}
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
      </svg>
    </Link>
  );
  // Several children read as a list: each one's week, what AMP is working on
  // and their own links. Their areas are their page's (Child.tsx), a tap on
  // the name. An only child's are here: the whole answer fits one screen.
  const only = children.length === 1;
  // Another device: the whole sheet (cards, a new code) for the parent who
  // manages sign-in; for anyone else the dashboard's own code, its QR and
  // its link.
  const manages = !!own && manageDevices;
  const join = !manages ? (board?.join ?? null) : null;
  const onDevice = (child: FamilyChild) =>
    (manages && child.capabilities.manageDevices) || join
      ? () => showDevices(child.id)
      : undefined;
  // This reader reads a child's workbooks, as their page decides (Child.tsx).
  const readsWorkbooks = (child: FamilyChild) => {
    const learner = me?.family.learners.find(
      (entry) => entry.id === child.id && !entry.deletedAt,
    );
    return (
      child.capabilities.readWorkbooks && !!learner && canReadWorkbooks(learner)
    );
  };
  const links = (child: FamilyChild) => {
    const level = boards.get(child.id)?.level;
    return (
      <ChildLinks
        child={child}
        workbooks={readsWorkbooks(child)}
        // What their page's Reports holds, once there is an answer to report:
        // a progress report, or the family's grades to decide.
        reports={
          (level?.answered ?? 0) > 0 &&
          (child.capabilities.readProgress ||
            (!!own && child.capabilities.editGrades))
        }
        // Beside the skills it is one step past; a new family's first look
        // is where the child starts, and nothing else yet.
        recent={isNew && only ? 0 : boards.get(child.id)?.focus.answered}
        // Every skill and which they have earned, one tap from Today for
        // each child (founder, 2026-12-29: "a parent specifically wanted to
        // be able to get here easily").
        pathways={!!level}
        // An only child's block is their whole page; in a list these two are
        // on the child's own page, and another device is once, for them all.
        skills={only && !!level}
        onDevice={only ? onDevice(child) : undefined}
      />
    );
  };
  const pendingFor = (child: FamilyChild) =>
    billing.data?.requests.some(
      (invoice) =>
        invoice.learnerId === child.id &&
        invoice.fundedPending?.status === "funded-pending",
    ) ?? false;
  // A child who still goes by their number, for the parent who names them.
  const unnamed = (child: FamilyChild) =>
    !!place.holder &&
    !!me?.learners.find((entry) => entry.id === child.id)?.defaultName;
  const addName = (child: FamilyChild) =>
    unnamed(child) && (
      <button
        type="button"
        className={styles.accessLink}
        aria-label={`Add a name for ${child.name}`}
        data-name-child={child.id}
        onClick={() => sheetNav.show(`name:${child.id}`)}
      >
        Add a name
      </button>
    );
  // With one access for all, Billing is one link on that line; a child's
  // own line only says what is theirs alone (an invoice waiting).
  const accessLine = (child: FamilyChild) =>
    !sharedAccess ||
    unnamed(child) ||
    (data?.capabilities.manageBilling && pendingFor(child)) ? (
      <p className={dash.access}>
        {!sharedAccess && <AccessFact child={child} inline />}
        {data?.capabilities.manageBilling &&
          (!sharedAccess || pendingFor(child)) &&
          // Never a second way to the same plans in one block: the paused
          // child's button, or the plan card under this line.
          (child.access.hasAccess ||
            (child.access.canPractice && !carded(child))) && (
            <ChildBillingLink
              child={child}
              family={family}
              pending={pendingFor(child)}
            />
          )}
        {addName(child)}
      </p>
    ) : null;
  // The children's access, dated once when they share it: on Day 0 too, so
  // a parent who just paid sees it from the first visit.
  const sharedLine = sharedAccess && data && (
    <p className={styles.shared} data-shared-access="">
      {children.length === 2 ? "Both have" : "All have"} AMP through{" "}
      {sharedAccess}
      {data.capabilities.manageBilling && (
        <>
          {" "}
          <Link
            to="/$"
            params={{ _splat: familyHref(family, "settings/billing") }}
            className={styles.accessLink}
            data-shared-billing=""
          >
            Manage access
          </Link>
        </>
      )}
    </p>
  );
  // The parent's own row, an item of the children's list like theirs: on
  // Today's list a block under its hairline (`dash.block`), so its button
  // starts the same distance below the line as every child's.
  const selfRow = (practiceSelf || startSelf) && (
    <LearnerRow
      name={<span className={styles.kidName}>You</span>}
      action={
        practiceSelf ? (
          <Link
            to="/$"
            params={practiceParams(me!.adultPractice!.learner!.id)}
            className={buttonClass("secondary")}
            aria-label="Practice as yourself"
            onClick={() => rememberPlace(session.accountId, "home")}
          >
            Practice
          </Link>
        ) : (
          <Button
            variant="secondary"
            aria-label="Practice as yourself"
            aria-busy={startOwn.isPending || undefined}
            onClick={() => {
              if (startOwn.isPending) return;
              setOwnError("");
              // Practice is starting from here (lib/practice-starting.ts).
              void startingPractice(() =>
                startOwn.mutateAsync(undefined).then((learner) => {
                  rememberPlace(session.accountId, "home");
                  return navigate({
                    to: "/$",
                    params: practiceParams(learner),
                  });
                }),
              ).catch((failure: unknown) => {
                console.error("Own practice didn’t start", failure);
                setOwnError("Practice didn’t start. Try again.");
              });
            }}
          >
            Practice
          </Button>
        )
      }
    />
  );
  const self = (block: boolean) =>
    selfRow && (
      <li className={block ? dash.block : undefined} data-family-self="">
        {selfRow}
      </li>
    );
  // Under a child's row, never above it: the plan offer about them. The
  // one-time research request is the family's, after the children.
  const firstChild = children[0]?.id;
  const askedAbout = checkpoint
    ? byId.has(checkpoint.learnerId)
      ? checkpoint.learnerId
      : firstChild
    : undefined;
  // A new family has its free problems and "See plans" on the row, and no card.
  const carded = (child: FamilyChild) =>
    !!checkpoint && !isNew && child.id === askedAbout;
  const asks = (child: FamilyChild) =>
    checkpoint &&
    carded(child) && (
      <div className={dash.asks}>
        <AskCard
          moment={checkpoint.moment}
          learnerId={checkpoint.learnerId}
          // Practice, on the row above, is the one filled button.
          quiet
          progress
        />
      </div>
    );
  // The key to the bars, once, right over the first of them.
  const keyed = children.find((child) => boards.has(child.id))?.id;
  // A new family opens on its children; after that the day opens on what it
  // asks of the parent.
  const addAnother = place.holder && (
    <button
      type="button"
      className={`${dash.notAsked} ${dash.more}`}
      data-add-child=""
      onClick={adding.show}
    >
      Add another child
    </button>
  );
  const feed = entries.length > 0 && (
    <section aria-labelledby="family-feed">
      <h2 id="family-feed" className={styles.sectionTitle}>
        For today
      </h2>
      <Feed entries={entries} done={done} onDone={setDone} />
    </section>
  );
  const sheets = (
    <>
      {own && manages && (
        <DevicesSheet
          place={place}
          classId={own.id}
          open={devicesOpen}
          onOpenChange={onDevicesChange}
          about={about}
        />
      )}
      {join && (
        <Sheet
          open={devicesOpen}
          onOpenChange={onDevicesChange}
          title={ANOTHER_DEVICE}
          tall
        >
          <div className={styles.devices} data-devices-sheet="">
            <JoinWays
              code={join.code}
              words={place.words}
              lead={anotherDeviceLead(about)}
            />
          </div>
        </Sheet>
      )}
      {place.holder && (
        <AddChildrenSheet
          open={adding.open}
          onOpenChange={adding.onOpenChange}
        />
      )}
      <NameChildSheet
        child={byId.get(naming ?? "")}
        open={sheetKind === "name"}
        onOpenChange={(next) => {
          if (!next && openSheet) sheetNav.close(openSheet);
        }}
      />
      <NotAskedSheet
        dashboard={board}
        children={children}
        starting={starting}
        onPractice={(learner, filter) => void handOver(learner, filter)}
      />
      <FocusSheet dashboard={board} children={children} />
    </>
  );
  // The study's word on the account's place: held, or lapsed with the way
  // back (features/research; docs/research-join.md, "Keeping a place"). On
  // every Today: an account that never added or started a child is the one
  // most likely to be told. It leads a family's Today, since after a lapse
  // it is why practice stopped.
  const studyPlace = me && <StudyPlaceCard me={me} />;
  return (
    <FamilyFrame
      place={place}
      // The dashboard arrives with the route (its loader); a cold visit
      // waits for it whole rather than drawing the children twice, and for
      // a due checkpoint's card, which would otherwise push the side down.
      loading={children.length > 0 && (dashboard.isPending || deciding)}
      // The children, and beside them what is for all of them.
      width={children.length > 0 && !dayZero ? "wide" : undefined}
      title={data && <span data-today-title="">{fullDay(today)}</span>}
    >
      {data && (
        <div className={styles.page}>
          {children.length === 0 ? (
            <>
              {place.holder ? (
                <EmptyState
                  title="Add your kids"
                  action={
                    <Button
                      variant="primary"
                      data-add-child=""
                      onClick={adding.show}
                    >
                      Add your kids
                    </Button>
                  }
                />
              ) : (
                <EmptyState title="No children here yet">
                  The parent who invited you adds the children.
                </EmptyState>
              )}
              {studyPlace}
            </>
          ) : dayZero ? (
            <FamilyHero
              single={
                children.length !== 1
                  ? null
                  : unnamed(children[0]!)
                    ? "your child"
                    : children[0]!.name
              }
              sofar={dayZeroNow ? 0 : sofar}
              onSee={reopen}
            >
              <ul
                className={dash.heroKids}
                aria-label={children.length === 1 ? "Your child" : "Your kids"}
                style={actionWidth(children)}
                data-family-kids=""
              >
                {children.map((child) => (
                  <li key={child.id} data-child={child.id}>
                    {/* Free problems are not counted down before the first. */}
                    <LearnerRow
                      name={name(child)}
                      facts={!child.access.hasAccess && addName(child)}
                      action={action(child)}
                    />
                    {(child.access.hasAccess || !child.access.canPractice) &&
                      accessLine(child)}
                  </li>
                ))}
                {self(false)}
              </ul>
              <div className={`${dash.links} ${dash.heroMore}`}>
                {(manages || join) && (
                  <button
                    type="button"
                    className={`${dash.notAsked} ${dash.more}`}
                    data-own-devices=""
                    onClick={() => showDevices()}
                  >
                    {ANOTHER_DEVICE}
                  </button>
                )}
                {addAnother}
                {/* Ready to buy before the first problem: one way there. */}
                {data.capabilities.manageBilling &&
                  children[0] &&
                  !children.some((child) => child.access.hasAccess) && (
                    <PayLink
                      learnerId={children[0].id}
                      className={`${dash.notAsked} ${dash.more}`}
                      onClick={() => selectLearner(children[0]!.id)}
                    >
                      See plans
                    </PayLink>
                  )}
              </div>
              {sharedLine}
              {live}
              {studyPlace}
            </FamilyHero>
          ) : (
            <div className={dash.layout}>
              <div className={dash.main}>
                {studyPlace}
                <div className={dash.first}>
                  {live}
                  {data.capabilities.askInsights && (
                    <AskLine
                      family={family}
                      only={only}
                      ready={
                        isNew
                          ? undefined
                          : readyQuestions(
                              board?.children ?? [],
                              data.today.tasks,
                              data.today.date,
                            )
                      }
                    />
                  )}
                </div>
                {!isNew && feed}
                <section aria-labelledby="family-kids" className={dash.kids}>
                  <div className={dash.kidsHead}>
                    <h2 id="family-kids" className={dash.kidsTitle}>
                      {children.length === 1 ? "Your child" : "Your kids"}
                    </h2>
                  </div>
                  {dashboard.isError && (
                    <p role="alert" className={dash.failed}>
                      The week and levels didn’t load.{" "}
                      <Button
                        variant="quiet"
                        onClick={() => void dashboard.refetch()}
                      >
                        Try again
                      </Button>
                    </p>
                  )}
                  <ul
                    className={dash.list}
                    aria-label={
                      children.length === 1 ? "Your child" : "Your kids"
                    }
                    style={actionWidth(children)}
                    data-family-kids=""
                  >
                    {children.map((child) => {
                      const childBoard = boards.get(child.id);
                      return (
                        <li
                          key={child.id}
                          className={dash.block}
                          data-child={child.id}
                        >
                          <LearnerRow
                            name={name(child)}
                            facts={
                              <ChildWeekFacts
                                child={child}
                                board={childBoard}
                                today={today}
                                from={board?.week.from}
                              />
                            }
                            action={action(child)}
                          />
                          {accessLine(child)}
                          {asks(child)}
                          {only && !isNew && checking && child.id === keyed && (
                            <div className={dash.key}>
                              <SkillKey level="Likely level" />
                            </div>
                          )}
                          {childBoard && (
                            <ChildDashboard
                              child={child}
                              board={childBoard}
                              areas={only}
                              first={isNew}
                              starting={starting}
                              onPractice={(learner, filter) =>
                                void handOver(learner, filter)
                              }
                            />
                          )}
                          <ChildGames
                            state={games}
                            child={child}
                            classId={own?.id}
                            family={family}
                            starting={starting}
                            // The family's own notice waits under it all.
                            first={isNew && child.id === firstChild}
                            onPlay={(id) =>
                              void handOver(id, undefined, undefined, "games")
                            }
                          />
                          {only && (
                            <FirstWorkbookUntilMade
                              inRow
                              learnerId={child.id}
                              answered={childBoard?.level?.answered}
                              canMake={
                                child.capabilities.createWorkbook &&
                                canMakeWorkbook(child.access)
                              }
                            />
                          )}
                          {links(child)}
                        </li>
                      );
                    })}
                    {self(true)}
                  </ul>
                  {isNew && addAnother && (
                    <div className={dash.links}>{addAnother}</div>
                  )}
                </section>
                {board && severalPracticed && (
                  <FamilyWeekSummary
                    dashboard={board}
                    objectives={data.today.week.objectives}
                  />
                )}
                {isNew && feed && <div className={dash.last}>{feed}</div>}
                {watch && classPlace && (
                  <PastSessions family={family} place={classPlace} />
                )}
              </div>
              <div className={dash.side}>
                <FamilyGames
                  state={games}
                  classId={own?.id}
                  family={family}
                  // A new family opens on where its child starts.
                  lead={!isNew}
                />
                <ForAllKids
                  place={place}
                  onDevices={
                    !only && (manages || join) ? () => showDevices() : undefined
                  }
                  start={
                    !isNew &&
                    watch &&
                    classPlace && (
                      <FamilyLiveStart
                        place={classPlace}
                        quiet={`${dash.notAsked} ${dash.more}`}
                      />
                    )
                  }
                />
                {sharedLine}
                {me && (
                  <DataUseAsk
                    me={me}
                    privacy={familyHref(family, "settings/privacy")}
                  />
                )}
              </div>
            </div>
          )}
          {sheets}
        </div>
      )}
      <Toast
        message={error || ownError ? "" : handBack.words}
        tone="status"
        onDismiss={handBack.done}
      />
      <Toast
        message={error || ownError}
        onDismiss={() => {
          clearError();
          setOwnError("");
        }}
      />
    </FamilyFrame>
  );
}

/**
 * For all the kids at once (several children): the workbook print for them
 * all (the family's workbooks address), practice on another device, and a
 * live session to start. Quiet links, the weight of a child's own: none is
 * what this screen is for. Report cards are with each child's Reports and,
 * for them all, with the family's grades. Nothing until one applies.
 */
function ForAllKids({
  place,
  onDevices,
  start,
}: {
  place: ReturnType<typeof useFamilyPlace>;
  /** Opens practice on another device, whichever child it is. */
  onDevices?: () => void;
  /** Start a live session, where this parent may. */
  start: ReactNode;
}) {
  const children = place.data?.children ?? [];
  const several =
    children.length > 1 &&
    !!place.own &&
    children.some((child) => child.capabilities.createWorkbook);
  if (!several && !onDevices && !start) return null;
  return (
    <div
      className={dash.all}
      role="group"
      aria-label="For all your kids"
      data-all-kids=""
    >
      {several && (
        <Link
          to="/$"
          params={{ _splat: familyHref(place.family, "workbooks") }}
          className={`${dash.notAsked} ${dash.more}`}
          data-workbooks-several=""
        >
          Workbooks for all kids
        </Link>
      )}
      {onDevices && (
        <button
          type="button"
          className={`${dash.notAsked} ${dash.more}`}
          data-own-devices=""
          onClick={onDevices}
        >
          {ANOTHER_DEVICE}
        </button>
      )}
      {start}
    </div>
  );
}
