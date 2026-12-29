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
 * think we maybe have 1000 slots ... We want 1000 active participants not
 * just unlimited dead licenses ... have ~1000 groups (we could count each
 * family or educator or classroom as a group) that are actually active."
 * The server counts and refuses (`src/research/places.ts`); the page's words
 * say the number (`pilotPage.places`, `src/research/report.ts`). */
export const STUDY_PLACES = 1000;

/** A place is kept by practice: someone on the account answers at least one
 * problem in this many days (the founder, 2026-12-29: "if you don't use it
 * every 30 days you lose your license"). Stated in the words from this
 * release; nothing ends anyone's access yet (docs/research-join.md,
 * "Keeping a place"). */
export const STUDY_PRACTICE_DAYS = 30;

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
 * a new `version`: a choice records the version it was made to, and the
 * server refuses a new agreement to any other. A choice already in force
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
    "Free study access lasts while the account takes part: someone practices at least once every 30 days. We write before access lapses.",
    "Taking part is voluntary. You can stop sharing at any time in Account, Privacy. Records shared before you stop stay with the researchers.",
  ],
  agree:
    "I’m 18 or older, and I agree to share the practice records of the learners on this account with the study.",
  action: "Join the study",
} as const;

export const joinRequestSchema = z.strictObject({
  application: joinApplicationSchema,
  consent: z.strictObject({
    version: z.string().min(1).max(80),
    agreed: z.literal(true),
  }),
});
export type JoinRequest = z.input<typeof joinRequestSchema>;
