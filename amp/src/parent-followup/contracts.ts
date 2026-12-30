import { gaSignupContextSchema } from "../analytics/ga-signup-context.js";
import { z } from "zod";
import { fundedCampaignSchema } from "../analytics/funded-campaign.js";
import {
  CAMPAIGN_MEDIA,
  CAMPAIGN_SOURCES,
  PROGRAMLESS_CAMPAIGN_NAMES,
} from "../analytics/campaign-names.js";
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
/** A sign-up on a screen that showed no email line (the study, /schools, a
 * place's link, a plain /sign-up). It carries the attribution and never a
 * newsletter opt-in, and applies only to an account it finds new
 * (repository.ts `completeSignup`). */
export const quietSignupNotice = "account-signup-v1";
/** The arrival's label when its campaign has no funding program. Kept with
 * the sign-up; funded attribution reads only `fundedCampaignSchema`. */
export const arrivalCampaignSchema = /* @__PURE__ */ (() =>
  z.strictObject({
    campaign: z.enum(PROGRAMLESS_CAMPAIGN_NAMES),
    source: z.enum(CAMPAIGN_SOURCES).optional(),
    medium: z.enum(CAMPAIGN_MEDIA).optional(),
  }))();
export const signupEntrySchema = z.enum([
  "openai-math-path",
  "openai-math-plans",
  ...pitchEntries,
]);
/** Marked pure, like `templateVersions`: only the server reads it, so the
 * web app, which reads this module's names, leaves it out of its bundle. */
export const signupIntentSchema = /* @__PURE__ */ (() =>
  z
    .strictObject({
      program: z.enum(["ar-efa", "az-esa", "nh-efa"]).optional(),
      campaign: z
        .union([fundedCampaignSchema, arrivalCampaignSchema])
        .optional(),
      newsletter: z.boolean(),
      analytics: z.optional(gaSignupContextSchema),
      entry: signupEntrySchema.optional(),
      // Pages loaded before a deploy still send the notice they showed.
      notice: z.enum([
        explicitNewsletterNotice,
        signupNotice,
        quietSignupNotice,
      ]),
      /** Sent after the account was created: the intent couldn't be recorded
       * before sign-up (web/features/auth/signup-intent.ts), which never waits
       * on it. The account still counts as new if made just before. */
      late: z.literal(true).optional(),
      /** The tab came from the children's games (web/lib/clean-arrival.ts):
       * this sign-up is tied to no ad click, campaign or analytics id. */
      fromGames: z.literal(true).optional(),
    })
    .refine(
      (intent) => intent.notice !== quietSignupNotice || !intent.newsletter,
      { message: "An opt-in needs the email line on the screen" },
    ))();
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

/** Changes to who gets a stage and which words it carries, each off until
 * `AMP_PARENT_FOLLOWUP_STAGES` names it (docs/parent-signup.md, "Variants"):
 * - `study_reminders`: the two quiet reminders also go to an account whose
 *   only access is the AMP study;
 * - `welcome_study`: the welcome of an account already in the study;
 * - `next_day`: a note the day after a learner's first day, in the nudge's
 *   place once anything was answered. */
export const stageVariants = [
  "study_reminders",
  "welcome_study",
  "next_day",
] as const;
export type StageVariant = (typeof stageVariants)[number];
/** Every name `AMP_PARENT_FOLLOWUP_STAGES` may hold. */
export type FollowupSwitch = AutomaticStage | StageVariant;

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

/** The AMP study's place rule (docs/research-join.md, "Keeping a place"):
 * its name in `AMP_PARENT_FOLLOWUP_STAGES`. Off unless the list names it:
 * then no study account is told, mailed or lapsed. Like the weekly it is no
 * `AutomaticStage`: it has a lane of its own in the job
 * (study-place/run.ts), and it ends people's access, so it is named only on
 * the founder's word. */
export const STUDY_LAPSE_STAGE = "study_lapse";
export const studyLapseSwitchedOn = (env: NodeJS.ProcessEnv) =>
  stageNames(env).includes(STUDY_LAPSE_STAGE);

/** The stages the follow-up job plans and sends: `AMP_PARENT_FOLLOWUP_STAGES`,
 * a comma-separated list of stage names, or `DEFAULT_STAGES` when it is unset
 * or empty. The variable adds stages; it never takes a live one away: a list
 * that leaves out any of `DEFAULT_STAGES`, or names an unknown stage, fails
 * the job rather than silently stopping mail. `weekly` in the list is AMP
 * Weekly's own switch (`weeklySwitchedOn`), and `study_lapse` the study's
 * place rule's (`studyLapseSwitchedOn`). (The job's own switch is
 * `AMP_PARENT_FOLLOWUP`, mail.ts `followupConfiguration`.) */
export function followupStages(
  env: NodeJS.ProcessEnv,
): readonly FollowupSwitch[] {
  const named = stageNames(env);
  if (!named.length) return DEFAULT_STAGES;
  const known: readonly FollowupSwitch[] = [
    ...automaticStages,
    ...stageVariants,
  ];
  for (const name of named)
    if (
      name !== WEEKLY_STAGE &&
      name !== STUDY_LAPSE_STAGE &&
      !(known as readonly string[]).includes(name)
    )
      throw new Error(
        `AMP_PARENT_FOLLOWUP_STAGES names an unknown stage: ${name}`,
      );
  const missing = DEFAULT_STAGES.filter((stage) => !named.includes(stage));
  if (missing.length)
    throw new Error(
      `AMP_PARENT_FOLLOWUP_STAGES must keep the live stages; it leaves out: ${missing.join(", ")}`,
    );
  return known.filter((stage) => named.includes(stage));
}

/** The template each automatic stage renders. A row sends only when its
 * version has the founder's approval (`amp_mail_template_approvals`), so a
 * change to a template's words is a new version and needs a new read. A row
 * queued under any other version (v1, rejected 2026-12-05 and never sent)
 * stops unsent as `retired` (worker.ts `stopReason`). */
export const TEMPLATE_VERSIONS = {
  welcome: "welcome-v2",
  nudge: "nudge-v2",
  first_result: "first-result-v3",
  progress: "progress-v1",
  trial_end: "trial-end-v1",
  come_back: "come-back-v2",
  quiet_workbook: "quiet-workbook-v1",
  after_trial: "after-trial-v1",
} as const satisfies Record<AutomaticStage, string>;

/** The variants with words of their own. Each is queued as a row of the
 * stage it stands in for, so an account gets one or the other, never both,
 * and the ledger files it under that stage's intent. The row's template
 * version tells them apart. */
export const VARIANT_TEMPLATES = {
  welcome_study: { stage: "welcome", version: "welcome-study-v2" },
  next_day: { stage: "nudge", version: "next-day-v1" },
} as const satisfies Partial<
  Record<StageVariant, { stage: AutomaticStage; version: string }>
>;
export type TemplateVariant = keyof typeof VARIANT_TEMPLATES;
/** The place rule's three mails (study-place/mail.ts), each its own
 * template. Their rows are queued under a stage of their own,
 * `study-place-<kind>-<notice>` (`STUDY_PLACE_PREFIX`), one per notice.
 * A version names its words: all three were reworded (no day of a last
 * answer; a lapse note true whenever it goes; what a lapse does said in
 * words true of an account that deleted its learning data), so they are
 * `v2` and an approval of the earlier words does not cover them. */
export const STUDY_PLACE_TEMPLATES = {
  notice: "study-place-notice-v2",
  reminder: "study-place-reminder-v2",
  lapsed: "study-place-lapsed-v2",
} as const;
export type StudyPlaceMailKind = keyof typeof STUDY_PLACE_TEMPLATES;
export const STUDY_PLACE_PREFIX = "study-place-";
/** Every version that can be approved. Marked pure so the web app, which
 * reads this module's sign-up schema, leaves it out of its bundle. */
export const templateVersions = /* @__PURE__ */ (() => [
  ...Object.values(TEMPLATE_VERSIONS),
  ...Object.values(VARIANT_TEMPLATES).map(({ version }) => version),
  ...Object.values(STUDY_PLACE_TEMPLATES),
])();
/** The switch a queued row runs under: its stage's, or its variant's; null
 * when its template is no longer one of the stage's. */
export function rowSwitch(
  stage: string,
  version: string | null | undefined,
): AutomaticStage | TemplateVariant | null {
  for (const variant of Object.keys(VARIANT_TEMPLATES) as TemplateVariant[]) {
    const template = VARIANT_TEMPLATES[variant];
    if (template.stage === stage && template.version === version)
      return variant;
  }
  const current = automaticStages.find((name) => name === stage);
  return current && TEMPLATE_VERSIONS[current] === version ? current : null;
}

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
