import { Link, useParams, useRouterState } from "@tanstack/react-router";
import type { CSSProperties, ReactNode } from "react";
import { practiceMinutes } from "../../lib/practice-minutes";
import { EntityLink } from "../../nav/links";
import { sheetOf, useSheetNav } from "../../nav/sheet";
import { Button } from "../../ui/Button";
import { LevelBar } from "../../ui/level-range";
import { Sheet } from "../../ui/Sheet";
import { AreaRows, gradeSpan, type AreaRow } from "../learners/AreaRows";
import { FocusLine, FocusSkills } from "../learners/FocusMix";
import { WeekDots } from "../learners/WeekSummary";
import { WeekSummary } from "../learners/WeekSummary";
import { lastPracticed, percentRight } from "../learners/week-words";
import { showByGrade } from "../inventory/inventory-view";
import { childPath } from "../spaces/identity";
import type { PracticeFilter } from "../practice/curriculum-filter";
import type {
  DashboardArea,
  DashboardChild,
  FamilyChild,
  FamilyDashboard,
} from "./api";
import styles from "./Dashboard.module.css";

/*
 * The parts of a family's Today that read the dashboard (family/api.ts
 * `familyDashboardOptions`): each child's week on their row, what AMP is
 * working on with them, their five areas with what was checked below, the
 * skills not asked yet (one tap to practice one), each child's own links
 * (workbooks, reports, skills by grade, another device) and the family's
 * week. The screen composes them (Today.tsx).
 */

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** How long since a child practiced, as a parent counts it: "5 days ago" up
 * to two weeks, then the date. */
function sinceWords(last: string, today: string) {
  const days = Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000);
  return days >= 2 && days <= 14
    ? `${days} days ago`
    : lastPracticed(last, today).replace(/^(Today|Yesterday)$/, (day) =>
        day.toLowerCase(),
      );
}

/** A child's week on their row: seven dots, then minutes, problems and how
 * many were right; in a quiet week the empty dots say so and the words say
 * when they last practiced (short enough never to be cut). */
export function ChildWeekFacts({
  child,
  board,
  today,
  from,
}: {
  child: FamilyChild;
  /** Their dashboard block; absent while it failed to load. */
  board: DashboardChild | undefined;
  today: string;
  from: string | undefined;
}) {
  const last = board?.week.lastPracticed ?? child.week.lastPracticed;
  if (!last)
    return (
      <span className={styles.facts} data-week-quiet="">
        Not started
      </span>
    );
  const minutes = board?.week.minutes ?? child.week.minutes;
  const problems = board?.week.problems ?? child.week.problems;
  const time = practiceMinutes(minutes, problems);
  const right = board ? percentRight(board.week.correct, problems) : null;
  return (
    <span className={styles.facts}>
      {board && from && (
        <WeekDots from={from} today={today} daily={board.daily} />
      )}
      {time ? (
        <span className={styles.figures} data-week-figures="">
          <strong>{time}</strong>
          <span aria-hidden="true"> · </span>
          <strong>{problems}</strong> {problems === 1 ? "problem" : "problems"}
          {right !== null && (
            <>
              <span aria-hidden="true"> · </span>
              <strong>{right}%</strong> right
            </>
          )}
        </span>
      ) : (
        <span className={styles.figures} data-week-quiet="">
          Last practiced {sinceWords(last, today)}
        </span>
      )}
    </span>
  );
}

/** The address of the sheet listing one area's skills not asked yet. */
const notAskedSheet = (learner: string, area: string) =>
  `not-asked:${learner}:${area}`;
/** The address of the sheet listing the skills behind a child's last
 * problems. */
const focusSheet = (learner: string) => `focus:${learner}`;
/** What a child's line counts: "Last 20 problems". */
const focusLabel = (answered: number) =>
  answered === 1 ? "Last problem" : `Last ${answered} problems`;

/** What a child is catching up on and what is new to them, by name, each one
 * tap from its practice on this device, as their row's Practice is. */
export function ChildFocus({
  child,
  board,
  starting,
  onPractice,
}: {
  child: FamilyChild;
  board: DashboardChild;
  /** The one child whose practice is starting. */
  starting: string | null;
  onPractice: (learnerId: string, filter: PracticeFilter) => void;
}) {
  return (
    <FocusLine
      answered={board.focus.answered}
      mix={board.focus.mix}
      name={child.name}
      disabled={starting !== null}
      onPractice={
        child.capabilities.practiceHere && child.access.canPractice
          ? (skill) => onPractice(child.id, { skill })
          : undefined
      }
    />
  );
}

/** The way to every skill behind a child's last problems (`FocusSheet`). */
export function LastProblems({
  child,
  answered,
}: {
  child: FamilyChild;
  answered: number;
}) {
  const sheets = useSheetNav();
  if (!answered) return null;
  return (
    <button
      type="button"
      className={`${styles.notAsked} ${styles.more}`}
      aria-label={`${child.name}’s ${focusLabel(answered).toLowerCase()}`}
      aria-haspopup="dialog"
      data-focus-line=""
      onClick={() => sheets.show(focusSheet(child.id))}
    >
      Recent skills
      <Chevron />
    </button>
  );
}

/**
 * What AMP is working on with a child and where they are, under their row:
 * the skill they are catching up on and the newest, each one tap from its
 * practice, then the five areas
 * with what was checked below each and a way to the skills not asked yet.
 * Before the first answer, one line instead.
 */
export function ChildDashboard({
  child,
  board,
  areas = true,
  levels = true,
  first = false,
  starting = null,
  onPractice,
}: {
  child: FamilyChild;
  board: DashboardChild;
  /** Their five areas under the line; a list of several children leaves
   * them to each child's page. */
  areas?: boolean;
  /** Each area's level, under the line of their last problems. The child's
   * page has both already (This week, Current estimates). */
  levels?: boolean;
  /** The first answers: where they start in each area, and nothing else yet. */
  first?: boolean;
  /** The one child whose practice is starting. */
  starting?: string | null;
  /** Starts their practice on this device, held to a skill. */
  onPractice?: (learnerId: string, filter: PracticeFilter) => void;
}) {
  const sheets = useSheetNav();
  if (!board.level)
    return (
      <p className={styles.notYet} data-child-not-started="">
        AMP finds {child.name}’s level in a few minutes of practice.
      </p>
    );
  // A grown-up reads grades, whatever the child's own switch shows the child.
  // Not from the first few answers: practice starts easier on purpose, and a
  // grade there reads as a verdict (docs/parent-signup.md).
  const numbers = !first;
  const action = (row: AreaRow) => {
    const checked = row.checked;
    if (!checked?.skills) return null;
    if (!checked.notAsked)
      return <span className={styles.allAsked}>All asked</span>;
    return (
      <button
        type="button"
        className={styles.notAsked}
        data-not-asked={row.area}
        aria-label={`${row.title}: ${plural(checked.notAsked, "skill")} not asked yet. See them`}
        onClick={() => sheets.show(notAskedSheet(child.id, row.area))}
      >
        {checked.notAsked} not asked
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
        </svg>
      </button>
    );
  };
  return (
    <div className={styles.child}>
      {/* An only child's first look is where they start, below; in a list this
          line is all that says what they are on. */}
      {levels && onPractice && !(first && areas) && (
        <ChildFocus
          child={child}
          board={board}
          starting={starting}
          onPractice={onPractice}
        />
      )}
      {areas && (
        <AreaRows
          areas={
            first
              ? board.areas.map((area) => ({ ...area, checked: null }))
              : levels
                ? board.areas
                : // Only what was checked: an area with nothing below it has
                  // nothing to say here.
                  board.areas.filter((area) => area.checked?.skills)
          }
          overall={board.level}
          numbers={numbers}
          label={`${child.name}’s math areas`}
          action={action}
          levels={levels}
          caption={
            levels
              ? `Levels from ${plural(board.level.answered, "answer")}.`
              : undefined
          }
        />
      )}
    </div>
  );
}

const Chevron = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
  </svg>
);

/** The way to a child's Pathways: every skill by grade, and which they have
 * earned. One tap from their block on Today and from the top of their own
 * page (founder, 2026-12-29: "a parent specifically wanted to be able to
 * get here easily", "you sort of have to hunt for this nice simple list"). */
function PathwaysLink({
  family,
  child,
}: {
  family: string;
  child: FamilyChild;
}) {
  return (
    <Link
      to="/$"
      params={{ _splat: childPath(family, child.id, "pathways").slice(1) }}
      className={`${styles.notAsked} ${styles.more}`}
      aria-label={`${child.name}’s Pathways: every skill, and the ones earned`}
      data-child-pathways-link={child.id}
    >
      Pathways
      <Chevron />
    </Link>
  );
}

/** A child's other two screens, first under their name on their own page:
 * their Pathways and their Inventory, at their own addresses. */
export function ChildRecordLinks({
  family,
  child,
}: {
  family: string;
  child: FamilyChild;
}) {
  if (!child.capabilities.readProgress) return null;
  return (
    <nav
      className={styles.links}
      aria-label={`${child.name}’s skills`}
      data-child-record-links={child.id}
    >
      <PathwaysLink family={family} child={child} />
      <Link
        to="/$"
        params={{ _splat: childPath(family, child.id, "inventory").slice(1) }}
        className={`${styles.notAsked} ${styles.more}`}
        aria-label={`${child.name}’s Inventory`}
        data-child-inventory-link={child.id}
      >
        Inventory
        <Chevron />
      </Link>
    </nav>
  );
}

/**
 * What else is a child's, the last line of their block on Today, each only
 * where this reader has it: their workbooks and their reports (parts of
 * their page), their Pathways (every skill, and the ones earned), the
 * skills behind their last problems (`FocusSheet`), every
 * skill of their own grade with where they stand on each
 * (their Inventory, by grade), and practice on another device (a sheet over
 * Today). Practice on this device is their row's button. Nothing when none.
 */
export function ChildLinks({
  child,
  workbooks,
  reports,
  recent = 0,
  pathways = false,
  skills,
  onDevice,
}: {
  child: FamilyChild;
  /** This reader reads their workbooks. */
  workbooks: boolean;
  /** Their page has a report to download or a grade to decide. */
  reports: boolean;
  /** How many of their last problems there are skills to list for. */
  recent?: number;
  /** They have a level: every skill and which they have earned (Pathways). */
  pathways?: boolean;
  /** They have a level, so a grade of their own to open on. */
  skills: boolean;
  /** Opens practice on another device, where this reader may. */
  onDevice?: () => void;
}) {
  const { family = "" } = useParams({ strict: false }) as { family?: string };
  if (!family) return null;
  const page = childPath(family, child.id).slice(1);
  const inventory = childPath(family, child.id, "inventory");
  const byGrade = skills && child.capabilities.readProgress;
  const map = pathways && child.capabilities.readProgress;
  if (!map && !workbooks && !reports && !recent && !byGrade && !onDevice)
    return null;
  const link = `${styles.notAsked} ${styles.more}`;
  return (
    <nav
      className={styles.links}
      aria-label={`More for ${child.name}`}
      data-child-links={child.id}
    >
      {map && <PathwaysLink family={family} child={child} />}
      {workbooks && (
        <Link
          to="/$"
          params={{ _splat: page }}
          hash="child-workbooks"
          className={link}
          aria-label={`${child.name}’s workbooks`}
          data-child-workbooks-link={child.id}
        >
          Workbooks
          <Chevron />
        </Link>
      )}
      {reports && (
        <Link
          to="/$"
          params={{ _splat: page }}
          hash="child-reports"
          className={link}
          aria-label={`${child.name}’s reports`}
          data-child-reports-link={child.id}
        >
          Reports
          <Chevron />
        </Link>
      )}
      <LastProblems child={child} answered={recent} />
      {byGrade && (
        <Link
          to="/$"
          params={{ _splat: inventory.slice(1) }}
          className={link}
          aria-label={`${child.name}’s skills by grade`}
          data-skills-by-grade={child.id}
          // The address names the screen; its view opens on their own grade.
          onClick={() => showByGrade(inventory)}
        >
          Skills by grade
          <Chevron />
        </Link>
      )}
      {onDevice && (
        <button
          type="button"
          className={link}
          aria-label={`Practice on another device with ${child.name}`}
          data-own-devices={child.id}
          onClick={onDevice}
        >
          Practice on another device
          <Chevron />
        </button>
      )}
    </nav>
  );
}

/**
 * The skills behind a child's last problems, by the reason AMP chose each:
 * every skill, each opening as it does anywhere on Today. Opened from the
 * child's line over Today; the sheet lives in the history entry
 * (nav/sheet.ts), so Back, ✕ and Escape close it to Today.
 */
export function FocusSheet({
  dashboard,
  children,
}: {
  dashboard: FamilyDashboard | undefined;
  children: readonly FamilyChild[];
}) {
  const sheets = useSheetNav();
  const open = useRouterState({
    select: (state) => sheetOf(state.location.state),
  });
  const [kind, learner] = (open ?? "").split(":");
  const child = children.find((entry) => entry.id === learner);
  const board = dashboard?.children.find((entry) => entry.id === learner);
  const focus = board?.focus;
  const shown = kind === "focus" && !!child && !!focus?.answered;
  const name = focusSheet(learner ?? "");
  return (
    <Sheet
      open={shown}
      onOpenChange={(next) => (next ? sheets.show(name) : sheets.close(name))}
      title={
        child && focus
          ? `${child.name}’s ${focusLabel(focus.answered).toLowerCase()}`
          : "Last problems"
      }
    >
      {child && focus && (
        <div data-focus-sheet={child.id}>
          <FocusSkills
            mix={focus.mix}
            skill={(skill) => (
              <EntityLink
                entity={{ kind: "skill", id: skill.id }}
                // This child's sheet: the skill, and what opens over it,
                // offers their practice, whoever was last selected here.
                with={{ for: child.id }}
                className={styles.sheetSkill}
              >
                {skill.title}
              </EntityLink>
            )}
          />
        </div>
      )}
    </Sheet>
  );
}

/**
 * The skills of one area AMP hasn't asked a child yet, nearest their level
 * first, each one tap from practice on this device (the child's own session,
 * held to that skill). Opened from an area's "not asked" over Today; the
 * sheet lives in the history entry (nav/sheet.ts).
 */
export function NotAskedSheet({
  dashboard,
  children,
  starting,
  onPractice,
}: {
  dashboard: FamilyDashboard | undefined;
  children: readonly FamilyChild[];
  starting: string | null;
  onPractice: (learnerId: string, filter: PracticeFilter) => void;
}) {
  const sheets = useSheetNav();
  const open = useRouterState({
    select: (state) => sheetOf(state.location.state),
  });
  const [kind, learner, area] = (open ?? "").split(":");
  const child = children.find((entry) => entry.id === learner);
  const board = dashboard?.children.find((entry) => entry.id === learner);
  const row: DashboardArea | undefined = board?.areas.find(
    (entry) => entry.area === area,
  );
  const shown = kind === "not-asked" && !!child && !!row?.checked;
  const checked = row?.checked;
  const name = notAskedSheet(learner ?? "", area ?? "");
  const canPractice =
    !!child?.capabilities.practiceHere && !!child.access.canPractice;
  const grades = checked ? gradeSpan(checked.from, checked.to) : "";
  return (
    <Sheet
      open={shown}
      onOpenChange={(next) => (next ? sheets.show(name) : sheets.close(name))}
      title={row ? `${row.title}: not asked yet` : "Not asked yet"}
      description={
        child && checked
          ? `${child.name}’s skills in ${grades} with no problem so far, nearest first.`
          : undefined
      }
    >
      {child && checked && (
        <div className={styles.sheet} data-not-asked-sheet="">
          <ul className={styles.skills}>
            {checked.nearestNotAsked.map((skill) => (
              <li key={skill.id} className={styles.skillRow}>
                <span>{skill.title}</span>
                {canPractice && (
                  <Button
                    variant="secondary"
                    aria-label={`Practice ${skill.title} with ${child.name}`}
                    aria-busy={starting === child.id || undefined}
                    disabled={starting !== null}
                    data-practice-skill={skill.id}
                    onClick={() => onPractice(child.id, { skill: skill.id })}
                  >
                    Practice
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {checked.notAsked > checked.nearestNotAsked.length && (
            <p className={styles.sheetNote}>
              The nearest {checked.nearestNotAsked.length} of {checked.notAsked}
              .
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** The family's week: every child's minutes each day, with the week's
 * totals. Nothing before the week's first practice. */
export function FamilyWeekSummary({
  dashboard,
  objectives,
}: {
  dashboard: FamilyDashboard;
  /** Skills earned this week, every child's (the projection's). */
  objectives: number;
}) {
  const days = new Map<string, { minutes: number; problems: number }>();
  let minutes = 0,
    problems = 0,
    correct = 0;
  for (const child of dashboard.children) {
    minutes += child.week.minutes;
    problems += child.week.problems;
    correct += child.week.correct;
    for (const day of child.daily) {
      const sum = days.get(day.day) ?? { minutes: 0, problems: 0 };
      sum.minutes += day.minutes;
      sum.problems += day.problems;
      days.set(day.day, sum);
    }
  }
  const time = practiceMinutes(minutes, problems);
  if (!time) return null;
  const right = percentRight(correct, problems);
  const practicedDays = [...days.values()].filter(
    (day) => day.minutes > 0 || day.problems > 0,
  ).length;
  return (
    <WeekSummary
      headingId="family-week"
      data-family-week=""
      facts={[
        { value: time, label: "practice" },
        { value: problems.toLocaleString("en-US"), label: "problems" },
        ...(right !== null ? [{ value: `${right}%`, label: "right" }] : []),
        ...(objectives > 0
          ? [
              {
                value: objectives.toLocaleString("en-US"),
                label: objectives === 1 ? "skill earned" : "skills earned",
              },
            ]
          : []),
      ]}
      // One day of practice is a fact, not a chart (ia.md rule 1).
      days={
        practicedDays > 1
          ? {
              from: dashboard.week.from,
              today: dashboard.today,
              daily: [...days].map(([day, sum]) => ({ day, ...sum })),
            }
          : undefined
      }
    />
  );
}

/**
 * Day 0 (docs/design/ia.md rule 7): before any child has answered, Today is
 * one centred column. The level scale every child will fill, one sentence,
 * and each child with Practice on this device; practice on another device
 * is one quiet button below them (Today.tsx).
 */
export function FamilyHero({
  single,
  sofar = 0,
  onSee,
  children,
}: {
  /** The one child's name, when there is one. */
  single: string | null;
  /** Problems done since this screen opened (practice on another device):
   * said in the sentence's own place. */
  sofar?: number;
  /** Opens the Today those problems make. */
  onSee?: () => void;
  /** The children's rows, each with Practice, and what follows them. */
  children: ReactNode;
}) {
  return (
    <section
      className={styles.hero}
      aria-labelledby="family-start"
      data-family-hero=""
    >
      <span className={styles.heroScale} aria-hidden="true">
        <LevelBar
          estimate={null}
          scale={{ lo: 0, hi: 12 }}
          size="large"
          moving
        />
      </span>
      <h2 id="family-start">
        {single ? `Where ${single} starts` : "Where your kids start"}
      </h2>
      <div className={styles.heroLead}>
        <p data-shown={!sofar}>
          {single
            ? `AMP finds ${single}’s level in a few minutes of practice.`
            : "AMP finds each child’s level in a few minutes of practice."}
        </p>
        <p data-shown={!!sofar} role="status">
          {!!sofar && (
            <button type="button" className={styles.notAsked} onClick={onSee}>
              {plural(sofar, "problem")} done. See how it’s going
              <Chevron />
            </button>
          )}
        </p>
      </div>
      {children}
    </section>
  );
}

/** The width every child's action takes, so their buttons line up. */
export const actionWidth = (children: readonly FamilyChild[]) =>
  ({
    "--learner-action": children.some(
      (child) =>
        !(child.capabilities.practiceHere && child.access.canPractice) &&
        child.capabilities.continuePurchase,
    )
      ? "11.5rem"
      : "8.5rem",
  }) as CSSProperties;
