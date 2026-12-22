import { gaSignupContextSchema } from "../analytics/ga-signup-context.js";
import { z } from "zod";
import { fundedCampaignSchema } from "../analytics/funded-campaign.js";
/** What a parent chose on the signed-out pitch, or at a game's ask
 * (docs/public-arcade.md). A choice, not an ad label: it routes the parent
 * after sign-in even when measurement is declined. */
export const pitchEntries = [
  "pitch-try",
  "pitch-workbook",
  "pitch-buy",
  "pitch-arcade",
] as const;
export type PitchEntry = (typeof pitchEntries)[number];
export function isPitchEntry(value: unknown): value is PitchEntry {
  return (pitchEntries as readonly unknown[]).includes(value);
}
/** v1 offered an unchecked newsletter box; v2 opts new parents in with a one-line notice. */
export const explicitNewsletterNotice = "free-parent-account-v1";
export const signupNotice = "free-parent-account-v2";
/** An account made without a parent sign-up intent (a teacher from /schools,
 * an invited adult, a sign-in that skipped the pitch). It gets the row every
 * account has, opted in like a parent who left the default: US commercial
 * email is opt-out (CAN-SPAM, 15 U.S.C. 7704(a)(3)-(5)), so the duty is the
 * unsubscribe link and postal address in each message, not a prior consent.
 * The account's first intent later fills in its attribution
 * (repository.ts `completeSignup`). */
export const accountNotice = "account-default-v1";
export const signupEntrySchema = z.enum([
  "openai-math-path",
  "openai-math-plans",
  ...pitchEntries,
]);
export const signupIntentSchema = z.strictObject({
  program: z.enum(["ar-efa", "az-esa", "nh-efa"]).optional(),
  campaign: fundedCampaignSchema.optional(),
  newsletter: z.boolean(),
  analytics: z.optional(gaSignupContextSchema),
  entry: signupEntrySchema.optional(),
  // Pages loaded before a deploy still send the notice they showed.
  notice: z.enum([explicitNewsletterNotice, signupNotice]),
  /** Sent after the account was created: the intent couldn't be recorded
   * before sign-up (web/features/auth/signup-intent.ts), which never waits
   * on it. The account still counts as new if made just before. */
  late: z.literal(true).optional(),
});
export type SignupIntent = z.infer<typeof signupIntentSchema>;
/** `reminder` is the retired next-day stage: rows queued before automatic
 * mail stop unsent. The planner queues the others, each only while it is
 * switched on (`followupStages`). */
export type FollowupStage =
  | "welcome"
  | "reminder"
  | "nudge"
  | "first_result"
  | "progress"
  | "trial_end"
  | "come_back"
  | "quiet_workbook"
  | "after_trial";
export type AutomaticStage = Exclude<FollowupStage, "reminder">;
export const automaticStages = [
  "welcome",
  "nudge",
  "first_result",
  "progress",
  "trial_end",
  "come_back",
  "quiet_workbook",
  "after_trial",
] as const satisfies readonly AutomaticStage[];

/** The reminders: notes a quiet learner's account gets, and the one note
 * after a finished free start (docs/parent-signup.md, "Reminders"). Each is
 * held by the cap of `MAIL_CAP` messages in `MAIL_CAP_DAYS` (ledger.ts); the
 * milestone notes and the welcome are not. */
export const REMINDER_STAGES = [
  "come_back",
  "quiet_workbook",
  "after_trial",
] as const satisfies readonly AutomaticStage[];
export type ReminderStage = (typeof REMINDER_STAGES)[number];
export const isReminder = (stage: string): stage is ReminderStage =>
  (REMINDER_STAGES as readonly string[]).includes(stage);

/** The stages on when nothing names them: the three that went live with the
 * founder's go (docs/parent-signup.md, "Going live"). The progress note, the
 * free-start-finished note and the reminders stay off until the job's
 * `AMP_PARENT_FOLLOWUP_STAGES` names them. */
export const DEFAULT_STAGES: readonly AutomaticStage[] = [
  "welcome",
  "nudge",
  "first_result",
];

/** AMP Weekly (weekly/): its name in `AMP_PARENT_FOLLOWUP_STAGES`, and how
 * an issue's rows and ledger records start (`weekly-2026-12-29`). Off unless
 * the list names it. It is one mail to many people at a set time, not a note
 * about one account, so it is no `AutomaticStage`: it has its own audience,
 * words and pace. */
export const WEEKLY_STAGE = "weekly";
export const WEEKLY_PREFIX = "weekly-";
const stageNames = (env: NodeJS.ProcessEnv) =>
  (env.AMP_PARENT_FOLLOWUP_STAGES ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
export const weeklySwitchedOn = (env: NodeJS.ProcessEnv) =>
  stageNames(env).includes(WEEKLY_STAGE);

/** The stages the follow-up job plans and sends: `AMP_PARENT_FOLLOWUP_STAGES`,
 * a comma-separated list of stage names, or `DEFAULT_STAGES` when it is unset
 * or empty. The variable adds stages; it never takes a live one away: a list
 * that leaves out any of `DEFAULT_STAGES`, or names an unknown stage, fails
 * the job rather than silently stopping mail. `weekly` in the list is AMP
 * Weekly's own switch (`weeklySwitchedOn`). (The job's own switch is
 * `AMP_PARENT_FOLLOWUP`, mail.ts `followupConfiguration`.) */
export function followupStages(
  env: NodeJS.ProcessEnv,
): readonly AutomaticStage[] {
  const named = stageNames(env);
  if (!named.length) return DEFAULT_STAGES;
  for (const name of named)
    if (
      name !== WEEKLY_STAGE &&
      !(automaticStages as readonly string[]).includes(name)
    )
      throw new Error(
        `AMP_PARENT_FOLLOWUP_STAGES names an unknown stage: ${name}`,
      );
  const missing = DEFAULT_STAGES.filter((stage) => !named.includes(stage));
  if (missing.length)
    throw new Error(
      `AMP_PARENT_FOLLOWUP_STAGES must keep the live stages; it leaves out: ${missing.join(", ")}`,
    );
  return automaticStages.filter((stage) => named.includes(stage));
}

/** The template each automatic stage renders. A row sends only when its
 * version has the founder's approval (`amp_mail_template_approvals`), so a
 * change to a template's words is a new version and needs a new read. A row
 * queued under any other version (v1, rejected 2026-12-05 and never sent)
 * stops unsent as `retired` (worker.ts `stopReason`). */
export const TEMPLATE_VERSIONS = {
  welcome: "welcome-v2",
  nudge: "nudge-v2",
  first_result: "first-result-v2",
  progress: "progress-v1",
  trial_end: "trial-end-v1",
  come_back: "come-back-v1",
  quiet_workbook: "quiet-workbook-v1",
  after_trial: "after-trial-v1",
} as const satisfies Record<AutomaticStage, string>;
export const templateVersions = Object.values(TEMPLATE_VERSIONS);

/** Where each automatic send lands in the founder's record
 * (`amp_acquisition_messages`): the hand tools read the same intent keys. */
export const ACQUISITION_INTENTS = {
  welcome: { purpose: "welcome", intentKey: "welcome" },
  nudge: { purpose: "followup", intentKey: "nudge" },
  first_result: { purpose: "followup", intentKey: "first-result" },
  progress: { purpose: "followup", intentKey: "progress" },
  trial_end: { purpose: "followup", intentKey: "trial-end" },
  come_back: { purpose: "followup", intentKey: "come-back" },
  quiet_workbook: { purpose: "followup", intentKey: "quiet-workbook" },
  after_trial: { purpose: "followup", intentKey: "after-trial" },
} as const satisfies Record<
  AutomaticStage,
  { purpose: "welcome" | "followup"; intentKey: string }
>;

/** The answer to "What brings you to AMP?" (`amp_first_runs`), or null when
 * the account never chose. */
export type MailPersona =
  "parent" | "myself" | "tutor" | "teacher" | "school" | null;

/** Possibly a child's own account: it first answered "I'm learning for
 * myself", then has no adult learner of its own, which is what the starter's
 * under-13 answer leads to ("Under 13, a parent sets up AMP for you"). No
 * automatic mail goes to it. A later notice to the child's parent would
 * start from this test. */
export const POSSIBLY_A_CHILD = (account: string) =>
  `(EXISTS(SELECT 1 FROM amp_activation_milestones m WHERE m.account_id=${account}
      AND m.step='persona_chosen' AND m.persona='myself')
    AND NOT EXISTS(SELECT 1 FROM amp_learners l WHERE l.account_id=${account}
      AND l.adult AND NOT l.simulation AND l.deleted_at IS NULL))`;
