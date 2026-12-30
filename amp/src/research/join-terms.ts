/** Joining the AMP study from `/research/pilot` (docs/research-join.md):
 * the application, the data-sharing words a person agrees to, and the age
 * rule for agreeing. The page and the server share these, so what was shown
 * and what is recorded never drift apart. No server imports: the page
 * bundles this. */
import { z } from "zod";
import {
  choices,
  keys,
  line,
  pilotBands,
  pilotPlaces,
  pilotSettings,
  pilotTests,
} from "./pilot.js";

/** The study joining enrols in: the pilot (RR-3), as the export names it
 * (`--study rr3`, docs/research-export.md). */
export const JOIN_STUDY = "rr3";

/** How many accounts hold a place in the study at once (docs/research-join.md,
 * "Places"). A place is one account: one family, one adult learning for
 * themselves, or one educator with their class. The founder, 2026-12-29: "I
 * think we maybe have 1000 slots ... We want 1000 active participants ...
 * have ~1000 groups (we could count each family or educator or classroom
 * as a group) that are actually active."
 * The server counts and refuses (`src/research/places.ts`); the page's words
 * say the number (`pilotPage.places`, `src/research/report.ts`). */
export const STUDY_PLACES = 1000;

/** A place is kept by practice: someone on the account answers at least one
 * problem in this many days (the founder, 2026-12-29: "if you don't use it
 * every 30 days you lose your license"). Stated in the words from this
 * release that brought the cap; enforced by the place rule once its stage
 * is switched on (docs/research-join.md, "Keeping a place"). */
export const STUDY_PRACTICE_DAYS = 30;

/* The place rule's numbers (docs/research-join.md, "Keeping a place"; read
   by `src/research/place-rule.ts`). Days throughout. */
/** A notice goes when an account has been quiet this long: 14 days ahead. */
export const PLACE_NOTICE_AFTER_DAYS = 16;
/** From a notice to the earliest lapse, for a choice made to the words that state the rule. */
export const PLACE_NOTICE_DAYS = 14;
/** The same for a member who joined under the first words: the founder, 2026-12-29, their "30 day clock" starts "from the first nag". */
export const PLACE_NOTICE_DAYS_FIRST_WORDS = 30;
/** The last reminder goes this long before the lapse date. */
export const PLACE_REMINDER_DAYS = 3;
/** An account that can't be written to (its address was never confirmed) lapses no sooner than this long after its last activity, on the notice in the app alone, and no sooner than the notice's own days after that notice was first shown to it. */
export const PLACE_UNWRITTEN_LAPSE_DAYS = 44;
/** A notice whose mail could not be sent is made again at most this many times in 30 days; after that the account waits, and never lapses. */
export const PLACE_NOTICE_TRIES = 3;
/** A lapse happens only inside this many days after the day a mail named is over; missed (the rule was off, the job down, a mail held), the notice is void and the account gets a fresh one. */
export const PLACE_LAPSE_WINDOW_DAYS = 7;
/** After this many notices in a row that ran out without a lapse, in one quiet period, no more are written: the place stays held and a person looks. */
export const PLACE_EXPIRED_NOTICES = 2;
/** Where a last reminder is due, no lapse until the provider accepted it at least this long before. */
export const PLACE_REMINDER_AHEAD_DAYS = 2;
/** At most this many places lapse in any 24 hours, across all runs; the rest wait. */
export const PLACE_LAPSES_PER_DAY = 25;
/** The screens say "held until" only while a run had the rule on within this many hours. */
export const PLACE_RULE_FRESH_HOURS = 2;
/** The words a member's choice was made to before the rule was in them. */
export const FIRST_CONSENT_VERSION = "rr3-share-2026-12-v1";

/** Who is applying. An adult answers for the learners on their account; a
 * learner answers only for themselves, and only as an adult. */
export const joinRoles = {
  parent: "Parent",
  educator: "Educator",
  learner: "Learner",
} as const;
export type JoinRole = keyof typeof joinRoles;

/** A learner's own age, asked only of a learner. AMP keeps no birth date and
 * this answer is not stored: it decides only whether they may agree. */
export const learnerAges = {
  "under-13": "Under 13",
  "13-17": "13–17",
  adult: "18+",
} as const;
export type LearnerAge = keyof typeof learnerAges;

/** The youngest age at which a person agrees to share their own records.
 * Stricter than own practice (13, `OWN_PRACTICE_MIN_AGE`): research with a
 * minor asks a parent's permission, so anyone under 18, or of unknown age,
 * is sent to a parent instead. */
export const RESEARCH_CONSENT_MIN_AGE = 18;

/** Whether this applicant may agree for the learners on their account: an
 * adult (a parent, guardian, teacher or tutor holds the account, and account
 * holders are adults by the terms), or a learner who says they are 18 or
 * older. A learner under 18, or who gave no age, may not. */
export function mayAgree(role: JoinRole, age?: LearnerAge | null) {
  return role !== "learner" || age === "adult";
}

export const joinApplicationSchema = z
  .strictObject({
    role: z.enum(keys(joinRoles)),
    /** Only a learner gives it. */
    age: z.enum(keys(learnerAges)).optional(),
    learners: z.number().int().min(1).max(100_000),
    bands: choices(pilotBands, 0),
    setting: z.enum(keys(pilotSettings)),
    place: z.enum(keys(pilotPlaces)),
    tests: choices(pilotTests, 0),
    source: line(300).optional(),
  })
  .refine((a) => (a.role === "learner") === (a.age !== undefined), {
    path: ["age"],
    message: "A learner gives their age; no one else does",
  })
  .refine((a) => a.role === "learner" || a.bands.length > 0, {
    path: ["bands"],
    message: "Choose at least one grade",
  })
  .refine((a) => a.role !== "learner" || a.learners === 1, {
    path: ["learners"],
    message: "A learner applies for themselves",
  });
export type JoinApplication = z.input<typeof joinApplicationSchema>;

/**
 * The data-sharing words, as shown and as recorded. A change to any word is
 * a new `version`: a choice records the version it was made to, the one the
 * person was shown, and the server refuses a new agreement to a version it
 * does not accept (`ACCEPTED_CONSENT_VERSIONS`). A choice already in force
 * keeps the version it was made to and stays in force: nothing reads a
 * version to decide whether a choice counts.
 *
 * - `rr3-share-2026-12-v1` (founder, 2026-12-13): these words without the
 *   paragraph on how long free study access lasts.
 * - `rr3-share-2026-12-v2` (founder, 2026-12-29): that paragraph added,
 *   every other word kept.
 */
export const researchConsent = {
  version: "rr3-share-2026-12-v2",
  heading: "Share practice records with the study",
  paragraphs: [
    "AMP’s study looks at how practice in AMP helps learners grow in math. University researchers who study how AMP works use the records.",
    "If you agree, AMP shares the practice records of the learners on this account: their answers, time spent, help used and workbooks. This includes learners you add later.",
    "Shared records carry a study ID, never a name, email or other contact details.",
    "Free study access lasts while someone on the account, or in an educator’s class, practices at least once every 30 days. We write before access lapses. Sharing continues until you stop it.",
    "Taking part is voluntary. You can stop sharing at any time in Account, Privacy. Records shared before you stop stay with the researchers.",
  ],
  agree:
    "I’m 18 or older, and I agree to share the practice records of the learners on this account with the study.",
  action: "Join the study",
} as const;

/** The versions a new choice may be made to. The page shows and sends the
 * current one. The first words are still accepted: the current words went
 * live hours before this release, and a page left open from before then
 * sends the words it showed; it is not refused. The choice records the
 * version sent. Take `rr3-share-2026-12-v1` out in the release after this
 * one. */
export const ACCEPTED_CONSENT_VERSIONS: readonly string[] = [
  researchConsent.version,
  FIRST_CONSENT_VERSION,
];

/** What `POST /api/v1/research/join` answers, for the server that sends it
 * and the page that reads it: the account's place in the study, or, with
 * every place taken, that (src/research/join.ts `JoinOutcome`). */
/** What the place rule says to the account (src/research/place.ts), as
 * calendar days, `YYYY-MM-DD`: held through one, or lapsed on one. */
export const placeStandingSchema = z.union([
  z.object({
    held: z.string(),
    /** A notice in the app that no screen has shown yet: the card that
     * shows it says so (`POST /api/v1/research/place/shown`), and the
     * notice's days run from then. */
    unseen: z.literal(true).optional(),
  }),
  z.object({ lapsed: z.string() }),
]);
export const studyStateSchema = z.object({
  study: z.string(),
  sharing: z.boolean(),
  since: z.string(),
  stoppedAt: z.string().nullable(),
  access: z.boolean(),
  place: placeStandingSchema.optional(),
});
/** What `POST /api/v1/research/place/restore` answers: the account's place
 * in the study, its own again, or that every place is taken. */
export const restoreAnswerSchema = z.union([
  z.object({ study: z.string(), full: z.literal(true), places: z.number() }),
  studyStateSchema,
]);
export const studyFullSchema = z.object({
  study: z.string(),
  full: z.literal(true),
  places: z.number(),
});
export const joinAnswerSchema = z.union([studyFullSchema, studyStateSchema]);

export const joinRequestSchema = z.strictObject({
  application: joinApplicationSchema,
  consent: z.strictObject({
    version: z.string().min(1).max(80),
    agreed: z.literal(true),
  }),
});
export type JoinRequest = z.input<typeof joinRequestSchema>;
