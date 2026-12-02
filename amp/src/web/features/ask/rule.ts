import type { SignedInMe } from "../../../account/contracts";
import { firstResultReached } from "../../../learning/first-result";

/*
 * Who is asked to buy, and when (docs/commerce-experience.md, "Asking"). One
 * owner for the rule: the menu's Plans entry, every ask card and the
 * allowance pause read it. Pure, and its one import (the first result's
 * count, learning/first-result.ts) imports nothing: the menu is in the app's
 * entry (scripts/check-bundle-budget.ts).
 *
 * - Only an adult's own session is asked: never a school student's, never a
 *   parent's device handed to a child (`child` below).
 * - Only a trial account: no learner of it has access (a card plan, a gift,
 *   an invoice's funded access). A paying family is never asked again, nor
 *   a family's second parent (the holder buys).
 * - Never an account the operator marked internal or friends and family
 *   (`account.asks` "none"); one marked school staff sees only the school
 *   ask (`asks` "school").
 * - No ask before the account's first result (the eighth answer): the
 *   first-result screen is the first place anyone sees one.
 */

export type AskPersona = "parent" | "adult" | "tutor" | "teacher";
export type AskMoment = "first-result" | "workbook" | "25" | "50" | "100";

/** The milestones a card marks, highest first. */
const MILESTONES = [50, 25] as const;

type Learner = SignedInMe["family"]["learners"][number];

/** The account's own learners a plan is bought for: its children, else its
 * own adult learner (never a practice profile). */
export function buyableLearners(me: SignedInMe): Learner[] {
  const all = me.family.learners.filter(
    (entry) => !entry.deletedAt && !entry.simulation,
  );
  const children = all.filter((entry) => !entry.adult);
  return children.length ? children : all;
}

/** A trial account: an adult's, with learners of its own and none of them
 * with access yet, or a tutor's (whose students are their own families',
 * outside `/me`). Plans is in its menu. A family's second parent is not:
 * the family's plan is its account holder's to buy (docs/families.md). */
export function trialAccount(me: SignedInMe): boolean {
  if (me.account.kind === "student" || me.secondParentOf?.length) return false;
  const live = me.family.learners.filter(
    (entry) => !entry.deletedAt && !entry.simulation,
  );
  if (live.some((entry) => entry.hasAccess)) return false;
  return live.length > 0 || me.setup?.persona === "tutor";
}

/** Who the account's asks speak to: a tutor (their first-run answer), a
 * parent (a child of their own), or an adult learning for themselves. */
export function accountPersona(me: SignedInMe): AskPersona {
  if (me.setup?.persona === "tutor") return "tutor";
  return buyableLearners(me).some((entry) => !entry.adult)
    ? "parent"
    : "adult";
}

/** Some learner of the account has reached their first result. */
export function pastFirstResult(me: SignedInMe): boolean {
  return me.family.learners.some(
    (entry) =>
      !entry.deletedAt &&
      firstResultReached(entry.freeAllowance?.problems.used ?? 0),
  );
}

/**
 * The persona a plan ask speaks to here, or null when this account and
 * screen are never asked. `child`: a child is the one looking (their own
 * session, or a parent's device handed to them).
 */
export function planAskPersona(
  me: SignedInMe,
  { child }: { child: boolean },
): AskPersona | null {
  if (child || me.account.kind === "student") return null;
  if (me.account.asks) return null;
  if (!trialAccount(me) || !pastFirstResult(me)) return null;
  return accountPersona(me);
}

/** Whether the school ask ("Bring AMP to your school") is shown to this
 * account, for a class it teaches in a school (never a demo). */
export function schoolAskShown(
  me: SignedInMe,
  { child, demo }: { child: boolean; demo: boolean },
): boolean {
  if (child || demo || me.account.kind === "student") return false;
  return me.account.asks !== "none";
}

/** The milestone a learner's free problems have reached: 50, 25, or none. */
export function milestoneOf(
  learner: Pick<Learner, "freeAllowance" | "hasAccess">,
): "25" | "50" | null {
  if (learner.hasAccess) return null;
  const used = learner.freeAllowance?.problems.used ?? 0;
  const reached = MILESTONES.find((mark) => used >= mark);
  // The pause at 100 says it, in place of a card.
  return reached && used < (learner.freeAllowance?.problems.total ?? 100)
    ? (String(reached) as "25" | "50")
    : null;
}

/** A local calendar day ("2026-12-02"): a dismissed ask returns the next. */
export function localDay(at = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}
