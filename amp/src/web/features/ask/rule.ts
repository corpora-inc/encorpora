import type { SignedInMe } from "../../../account/contracts";
import { checkpointAt, type Checkpoint } from "../../../learning/checkpoints";
import { firstResultReached } from "../../../learning/first-result";

/*
 * Who is asked to buy, and when (docs/commerce-experience.md, "Asking"). One
 * owner for the rule: the menu's Plans entry, every ask card and the
 * allowance pause read it. Pure, and its imports (the first result's count
 * and the checkpoints', learning/first-result.ts and checkpoints.ts) are
 * pure data: the menu is in the app's entry (scripts/check-bundle-budget.ts).
 *
 * - Only an adult's own session is asked: never a school student's, never a
 *   parent's device handed to a child (`child` below). One place differs:
 *   a family's child's result sheet turned to its grown-up view ("Show a
 *   grown-up"), where an adult asked to see it, shows the plan and its
 *   price (`grownUpOffer`). The child's own view never shows a price or a
 *   grade number, and a school class's student has no result sheet.
 * - Only a trial account: no learner of it has access (a card plan, a gift,
 *   an invoice's funded access). A paying family is never asked again, nor
 *   a family's second parent (the holder buys).
 * - Never an account the operator marked internal or friends and family
 *   (`account.asks` "none"); one marked school staff sees only the school
 *   ask (`asks` "school").
 * - No ask before the account's first result (the eighth answer): the
 *   first-result screen is the first place anyone sees one. Then one at
 *   each checkpoint (learning/checkpoints.ts), each saying one thing.
 */

export type AskPersona = "parent" | "adult" | "tutor" | "teacher";
/** A checkpoint's ask: "20" … "90". */
export type CheckpointMoment = `${Checkpoint}`;
export type AskMoment = "first-result" | "workbook" | CheckpointMoment | "100";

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
  return buyableLearners(me).some((entry) => !entry.adult) ? "parent" : "adult";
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

/**
 * The plan in the grown-up view of a family's child's result sheet (the
 * first result's or a checkpoint's, turned by "Show a grown-up"): an adult
 * is looking, so the plan and its price show, and how it is reached depends
 * on the device. `take-back`: a parent's device handed to the child, which
 * goes back to the parent on the way to paying. `link`: the child's own
 * sign-in, with no adult's session on this device: where plans are, and a
 * link to send. Null: no plan here (a school's student, a covered learner,
 * an account the operator marked for no asks).
 */
export function grownUpOffer(
  me: SignedInMe,
  learner: Pick<Learner, "hasAccess">,
  { handed }: { handed: boolean },
): "take-back" | "link" | null {
  if (me.account.kind !== "student" || !me.school?.family) return null;
  if (me.account.asks || learner.hasAccess) return null;
  return handed ? "take-back" : "link";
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

/** The checkpoint card a screen an adult reads shows for a learner: the
 * first result's from it until 20 free problems, then the latest
 * checkpoint's, until the pause at 100 says it. */
export function checkpointOf(
  learner: Pick<Learner, "freeAllowance" | "hasAccess">,
): "first-result" | CheckpointMoment | null {
  const problems = learner.freeAllowance?.problems;
  if (learner.hasAccess || !problems || problems.used >= problems.total)
    return null;
  const at = checkpointAt(problems.used, problems.total);
  return at
    ? `${at}`
    : firstResultReached(problems.used)
      ? "first-result"
      : null;
}

/** A local calendar day ("2026-12-02"): a dismissed ask returns the next. */
export function localDay(at = new Date()): string {
  // The local date's fields, read as UTC from a time shifted by the offset:
  // short, since the library's pre-paint gate runs it too.
  return new Date(+at - at.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}
