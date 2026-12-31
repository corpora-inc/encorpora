/**
 * Every automatic follow-up mail (src/parent-followup/mail.ts), rendered from
 * its real composer with synthetic data: each template for each persona and,
 * where the words differ, each audience. The free-start-finished note's
 * price comes from synthetic offers, never the configured price. Part of scripts/email-previews.ts,
 * so tests/email.test.ts checks every one; `render-emails.ts <dir> followup-`
 * writes just these for the founder's read.
 */
import type { Email } from "../src/email/email.js";
import type {
  MailPersona,
  StudyPlaceMailKind,
} from "../src/parent-followup/contracts.js";
import {
  placeMail,
  type PlaceMailContent,
} from "../src/parent-followup/study-place/mail.js";
import {
  followupMail,
  type MailConfig,
  type MailContent,
} from "../src/parent-followup/mail.js";
import type {
  FirstSession,
  LearnerProgress,
  ProgressArea,
} from "../src/parent-followup/summary.js";
import { levelName } from "../src/learning/practice-profiles.js";
import type { PlanOffers } from "../src/parent-followup/offers.js";

const origin = "https://amp.corpora.inc";
const config: MailConfig = {
  origin,
  sender: "AMP <hello@example.com>",
  postalAddress: "100 Example Street, Springfield, ST 00000",
  apiKey: "re_synthetic_preview_key",
};
const learner = "00000000-0000-4000-8000-0000000000aa";
const workbookUrl = `${origin}/learners/${learner}/workbooks`;
export const sampleSession: FirstSession = {
  answers: 8,
  correct: 6,
  minutes: 4.6,
  levels: [
    { area: "Operations", level: "Grade 3" },
    { area: "Fractions", level: "Grade 3" },
    { area: "Geometry", level: "Grade 4" },
  ],
};

/** An area's level for a fixture: the best guess, the likely range and the
 * answers behind it, with the first day's level when it rose a grade. */
const area = (
  id: ProgressArea["area"],
  title: string,
  [level, low, high]: [number, number, number],
  answered: number,
  then: number | null = null,
): ProgressArea => ({
  area: id,
  title,
  level: levelName(level),
  from: then === null ? null : levelName(then),
  estimate: { level, low, high, answered },
  then,
});

/** A learner halfway through the free start, and at its end; an adult
 * learning for themself, halfway and at the end. Synthetic. Three areas
 * (one risen, one with too few answers to be more than an estimate), then
 * all five (three risen), then an adult's two and five, wider apart. */
export const sampleProgress: LearnerProgress = {
  answers: 52,
  correct: 41,
  minutes: 47.3,
  days: 4,
  skills: 9,
  practiced: [
    "Comparing fractions",
    "Recognizing equivalent fractions",
    "Fractions on a number line",
  ],
  levels: [
    area("number", "Number & operations", [4.2, 3.4, 4.9], 30, 3.1),
    area("geometry", "Geometry", [3.1, 2.3, 3.9], 14),
    area("measurement", "Measurement", [3.6, 2.4, 4.7], 8),
  ],
  overall: { level: 3.8, low: 3.2, high: 4.4, answered: 52 },
};
const finished: LearnerProgress = {
  ...sampleProgress,
  answers: 100,
  correct: 81,
  minutes: 96.8,
  days: 9,
  skills: 17,
  levels: [
    area("number", "Number & operations", [4.6, 4.0, 5.2], 38, 3.1),
    area("algebra", "Algebra", [4.1, 3.3, 4.9], 18, 3.2),
    area("geometry", "Geometry", [4.0, 3.4, 4.7], 22, 3.3),
    area("measurement", "Measurement", [3.4, 2.6, 4.3], 14),
    area("data", "Data & probability", [5.0, 3.7, 6.2], 8),
  ],
  overall: { level: 4.3, low: 3.8, high: 4.8, answered: 100 },
};
const adultHalfway: LearnerProgress = {
  ...sampleProgress,
  practiced: [
    "Solving linear equations",
    "Slope as a rate of change",
    "Operations with integers",
  ],
  levels: [
    area("number", "Number & operations", [8.2, 7.4, 9.0], 24),
    area("algebra", "Algebra", [9.3, 8.4, 10.4], 28, 8.2),
  ],
  overall: { level: 8.8, low: 8.1, high: 9.5, answered: 52 },
};
const adultFinished: LearnerProgress = {
  ...finished,
  practiced: adultHalfway.practiced,
  levels: [
    area("number", "Number & operations", [8.4, 7.8, 9.0], 30),
    area("algebra", "Algebra", [9.6, 8.9, 10.4], 34, 8.2),
    area("geometry", "Geometry", [8.0, 7.1, 8.9], 16),
    area("measurement", "Measurement", [7.2, 6.0, 8.4], 12),
    area("data", "Data & probability", [6.1, 4.6, 7.5], 8),
  ],
  overall: { level: 8.5, low: 8.0, high: 9.0, answered: 100 },
};
/** Synthetic plans on sale, priced like the code's own example
 * (web features/plans/price-words.ts): never the configured price. */
const sampleOffers: PlanOffers = {
  card: [
    {
      id: "y".repeat(64),
      mode: "test",
      currency: "USD",
      amountMinor: 59_900,
      formattedAmount: "$599.00",
      interval: "year",
      learnerCount: 1,
    },
    {
      id: "m".repeat(64),
      mode: "test",
      currency: "USD",
      amountMinor: 5_900,
      formattedAmount: "$59.00",
      interval: "month",
      learnerCount: 1,
    },
  ],
  funding: [
    {
      programId: "az-esa",
      totalMinor: 59_900,
      termMonths: 12,
      refundPolicy: "full-to-account",
      refundSummary:
        "Refunds within 30 days go back to the Arizona ESA account.",
    },
  ],
};

const personas: [MailPersona, string][] = [
  ["parent", "parent"],
  ["myself", "myself"],
  ["teacher", "teacher"],
  ["tutor", "tutor"],
  ["school", "school"],
  [null, "no answer"],
];
const slug = (persona: MailPersona) => persona ?? "unknown";

export function followupPreviews(): {
  id: string;
  title: string;
  email: Email;
}[] {
  const mail = (content: MailContent) =>
    followupMail(config, {
      email: "reader@example.com",
      token: "SYNTHETIC-PREVIEW-TOKEN",
      content,
    });
  // A prospect has not started yet (the first button); a paying account has
  // (Continue learning, Open your class). The founder's own first name shows
  // the greeting on the parent and teacher previews; the rest read "Hi,".
  const welcome = personas.flatMap(([persona, name]) =>
    (
      [
        ["program", "prospect with Arizona ESA", "az-esa", true],
        ["no-program", "prospect, no program", null, true],
        ["paying", "paying, started (no sales lines)", null, false],
      ] as const
    ).map(([key, audience, program, prospect]) => ({
      id: `followup-welcome-${slug(persona)}-${key}`,
      title: `Welcome · ${name} · ${audience}`,
      email: mail({
        stage: "welcome",
        persona,
        firstName:
          persona === "parent" || persona === "teacher" ? "Skylar" : null,
        fundsProgram: program,
        prospect,
        started: !prospect,
        hasClass: !prospect,
      }),
    })),
  );
  // The two variants: one wording each, with a first name and without.
  const variants = (
    [
      ["welcome_study", "study-member", "Welcome · already in the AMP study"],
      ["next_day", "next-day", "Next-day note (23 hours after the first day)"],
    ] as const
  ).flatMap(([stage, key, title]) =>
    (["Jordan", null] as const).map((firstName) => ({
      id: `followup-${key}-${firstName ? "named" : "unnamed"}`,
      title: `${title} · ${firstName ? "first name" : "no clear first name"}`,
      email: mail({ stage, firstName }),
    })),
  );
  // No sales line: the same words for every audience.
  const nudge = personas
    .filter(([persona]) => persona !== "school")
    .flatMap(([persona, name]) =>
      persona === "teacher"
        ? [
            {
              id: "followup-nudge-teacher",
              title: "Nudge · teacher · every audience",
              email: mail({
                stage: "nudge",
                persona,
                firstName: "Skylar",
                started: false,
              }),
            },
          ]
        : [false, true].map((started) => ({
            id: `followup-nudge-${slug(persona)}-${started ? "started" : "not-started"}`,
            title: `Nudge · ${name} · ${started ? "answered a few" : "answered none"} · every audience`,
            email: mail({ stage: "nudge", persona, started }),
          })),
    );
  const firstResult = [
    {
      id: "followup-first-result-parent",
      title:
        "First result · parent, child learner · numbers (notice names the provider)",
      email: mail({
        stage: "first_result",
        persona: "parent",
        firstName: "Skylar",
        own: false,
        session: sampleSession,
        workbookUrl,
      }),
    },
    {
      id: "followup-first-result-parent-no-numbers",
      title:
        "First result · parent, child learner · no numbers (notice does not name the provider)",
      email: mail({
        stage: "first_result",
        persona: "parent",
        own: false,
        session: null,
        workbookUrl,
      }),
    },
    {
      id: "followup-first-result-myself",
      title: "First result · myself, own learner",
      email: mail({
        stage: "first_result",
        persona: "myself",
        own: true,
        session: sampleSession,
        workbookUrl,
      }),
    },
    {
      id: "followup-first-result-myself-no-workbook",
      title: "First result · myself · no workbook left to print",
      email: mail({
        stage: "first_result",
        persona: "myself",
        own: true,
        session: sampleSession,
        workbookUrl: null,
      }),
    },
    {
      id: "followup-first-result-unknown",
      title: "First result · no answer to the persona question, child learner",
      email: mail({
        stage: "first_result",
        persona: null,
        own: false,
        session: sampleSession,
        workbookUrl,
      }),
    },
  ];
  // The progress note and the free-start-finished note: a parent whose
  // child's numbers may go (the notice names the provider), the same parent
  // when they may not, an adult learning for themself, with a funds program
  // and without. Account and learner names are synthetic.
  const note = {
    persona: "parent" as MailPersona,
    firstName: "Jordan",
    own: false,
    learnerName: "Maya",
    prospect: true,
    fundsProgram: null as string | null,
  };
  const withheld = { ...note, learnerName: null, progress: null };
  const myself = {
    ...note,
    persona: "myself" as MailPersona,
    own: true,
    learnerName: null,
  };
  const progress = [
    {
      id: "followup-progress-parent-named",
      title:
        "Progress · parent, child learner · name and numbers (notice names the provider) · no program",
      content: {
        ...note,
        progress: sampleProgress,
        freeLeft: 48,
        next: "Comparing fractions",
      },
    },
    {
      id: "followup-progress-parent-named-program",
      title:
        "Progress · parent, child learner · name and numbers · Arizona ESA program",
      content: {
        ...note,
        fundsProgram: "az-esa",
        progress: sampleProgress,
        freeLeft: 48,
        next: "Comparing fractions",
      },
    },
    {
      id: "followup-progress-parent-no-numbers",
      title:
        "Progress · parent, child learner · no name or numbers (notice does not name the provider)",
      content: { ...withheld, freeLeft: null },
    },
    {
      id: "followup-progress-myself",
      title: "Progress · myself, own learner · no program",
      content: {
        ...myself,
        progress: adultHalfway,
        freeLeft: 48,
        next: "Solving linear equations",
      },
    },
    {
      id: "followup-progress-parent-paying",
      title: "Progress · parent, paying or family account (no sales lines)",
      content: {
        ...note,
        prospect: false,
        progress: sampleProgress,
        freeLeft: null,
      },
    },
  ].map(({ id, title, content }) => ({
    id,
    title,
    // The offers are read for a prospect (worker.ts).
    email: mail({
      stage: "progress",
      ...content,
      offers: content.prospect ? sampleOffers : null,
    }),
  }));
  const trialEnd = [
    {
      id: "followup-trial-end-parent-named",
      title:
        "Free start finished · parent, child learner · name and numbers · card plans (synthetic price)",
      content: { ...note, progress: finished },
    },
    {
      id: "followup-trial-end-parent-named-program",
      title:
        "Free start finished · parent, child learner · name and numbers · Arizona ESA program (synthetic price)",
      content: { ...note, fundsProgram: "az-esa", progress: finished },
    },
    {
      id: "followup-trial-end-parent-no-numbers",
      title:
        "Free start finished · parent, child learner · no name or numbers · card plans (synthetic price)",
      content: withheld,
    },
    {
      id: "followup-trial-end-myself",
      title:
        "Free start finished · myself, own learner · card plans (synthetic price)",
      content: { ...myself, progress: adultFinished },
    },
  ].map(({ id, title, content }) => ({
    id,
    title,
    email: mail({ stage: "trial_end", ...content, offers: sampleOffers }),
  }));
  // The reminders: the come-back note (3 quiet days), the workbook note (7)
  // and the note after the free start. A parent whose child's name and
  // numbers may go, the same parent when they may not, an adult learning for
  // themself, and an account with a funds program on sale.
  const quiet: LearnerProgress = {
    ...sampleProgress,
    answers: 23,
    correct: 17,
    minutes: 21.4,
    days: 2,
    skills: 5,
    levels: [
      area("number", "Number & operations", [3.9, 3.1, 4.7], 15, 2.8),
      area("geometry", "Geometry", [3.2, 2.2, 4.2], 8),
    ],
    overall: { level: 3.6, low: 2.9, high: 4.3, answered: 23 },
  };
  const adultQuiet: LearnerProgress = {
    ...quiet,
    levels: [
      area("number", "Number & operations", [8.1, 7.2, 9.0], 11),
      area("algebra", "Algebra", [9.0, 8.0, 10.1], 12),
    ],
    overall: { level: 8.6, low: 7.8, high: 9.4, answered: 23 },
  };
  const comeBack = [
    {
      id: "followup-come-back-parent-named",
      title:
        "Come-back note (3 quiet days) · parent, child learner · name and numbers",
      content: {
        ...note,
        progress: quiet,
        next: "Comparing fractions",
        freeLeft: 77,
      },
    },
    {
      id: "followup-come-back-parent-no-numbers",
      title:
        "Come-back note · parent, child learner · no name or numbers (notice does not name the provider)",
      content: { ...withheld, next: null, freeLeft: null },
    },
    {
      id: "followup-come-back-myself",
      title: "Come-back note · myself, own learner",
      content: {
        ...myself,
        progress: adultQuiet,
        next: "Solving linear equations",
        freeLeft: 77,
      },
    },
    {
      id: "followup-come-back-parent-named-no-next",
      title:
        "Come-back note · parent, child learner · nothing open in practice (no skill to name)",
      content: { ...note, progress: quiet, next: null, freeLeft: 77 },
    },
    {
      id: "followup-come-back-parent-study",
      title:
        "Come-back note · parent, child learner · in the AMP study (no free problems to count)",
      content: {
        ...note,
        progress: quiet,
        next: "Comparing fractions",
        freeLeft: null,
      },
    },
    {
      id: "followup-come-back-parent-name-pending",
      title:
        "Come-back note · parent, child learner · numbers, name not yet shown (name pending)",
      content: {
        ...note,
        learnerName: null,
        progress: quiet,
        next: "Comparing fractions",
        freeLeft: 77,
      },
    },
  ].map(({ id, title, content }) => ({
    id,
    title,
    email: mail({ stage: "come_back", ...content }),
  }));
  const workbook = {
    persona: "parent" as MailPersona,
    firstName: "Jordan",
    own: false,
    learnerName: "Maya",
    workbooksLeft: 4,
    workbookUrl,
  };
  const quietWorkbook = [
    {
      id: "followup-quiet-workbook-parent-named",
      title: "Workbook note (7 quiet days) · parent, child learner · name",
      content: workbook,
    },
    {
      id: "followup-quiet-workbook-parent-no-numbers",
      title:
        "Workbook note · parent, child learner · no name or numbers (notice does not name the provider)",
      content: { ...workbook, learnerName: null, workbooksLeft: null },
    },
    {
      id: "followup-quiet-workbook-parent-name-pending",
      title:
        "Workbook note · parent, child learner · numbers, name not yet shown (name pending)",
      content: { ...workbook, learnerName: null },
    },
    {
      id: "followup-quiet-workbook-parent-study",
      title:
        "Workbook note · parent, child learner · in the AMP study (no free workbooks to count)",
      content: { ...workbook, workbooksLeft: null, study: true },
    },
    {
      id: "followup-quiet-workbook-myself",
      title: "Workbook note · myself, own learner",
      content: {
        ...workbook,
        persona: "myself" as MailPersona,
        own: true,
        learnerName: null,
        workbooksLeft: 3,
      },
    },
  ].map(({ id, title, content }) => ({
    id,
    title,
    email: mail({ stage: "quiet_workbook", ...content }),
  }));
  const afterTrial = [
    {
      id: "followup-after-trial-parent-named",
      title:
        "After the free start (3 days after it) · parent, child learner · name · card plans (synthetic price)",
      content: { ...note, progress: null },
    },
    {
      id: "followup-after-trial-parent-named-program",
      title:
        "After the free start · parent, child learner · name · Arizona ESA on sale (synthetic price)",
      content: { ...note, fundsProgram: "az-esa", progress: null },
    },
    {
      id: "followup-after-trial-parent-named-program-bridge-used",
      title:
        "After the free start · parent · name · Arizona ESA on sale · access while the program pays already used",
      content: {
        ...note,
        fundsProgram: "az-esa",
        progress: null,
        bridgeUsed: true,
      },
    },
    {
      id: "followup-after-trial-parent-no-numbers",
      title:
        "After the free start · parent, child learner · no name · card plans (synthetic price)",
      content: withheld,
    },
    {
      id: "followup-after-trial-myself",
      title:
        "After the free start · myself, own learner · card plans (synthetic price)",
      content: { ...myself, progress: null },
    },
  ].map(({ id, title, content }) => ({
    id,
    title,
    email: mail({
      stage: "after_trial",
      bridgeUsed: false,
      ...content,
      offers: sampleOffers,
    }),
  }));
  return [
    ...welcome,
    ...variants,
    ...nudge,
    ...firstResult,
    ...progress,
    ...trialEnd,
    ...comeBack,
    ...quietWorkbook,
    ...afterTrial,
  ];
}

/** The AMP study's place rule (docs/research-join.md, "Keeping a place"):
 * its three mails, each a template of its own, for each reader the words
 * differ for. Apart from `followupPreviews`: the notice and the lapse note
 * are notices about the account's access and carry no opt-out
 * (src/parent-followup/study-place/mail.ts), so the optional mail's copy
 * rules are not theirs; tests/study-place-rule.test.ts holds their own.
 * `render-emails.ts <dir> study-place-` writes these for the founder's read. */
export function studyPlacePreviews(): {
  id: string;
  title: string;
  email: Email;
}[] {
  const place = (
    kind: StudyPlaceMailKind,
    content: Partial<PlaceMailContent> = {},
  ) =>
    placeMail(config, {
      kind,
      email: "reader@example.com",
      token: "SYNTHETIC-PREVIEW-TOKEN",
      content: {
        firstName: "Jordan",
        inClass: false,
        classHeld: false,
        classThrough: null,
        until: "2027-02-11",
        lapsedOn: null,
        firstWords: false,
        ...content,
      },
    });
  return [
    {
      id: "study-place-notice-family",
      title: "Study place · notice · a family",
      email: place("notice"),
    },
    {
      id: "study-place-notice-no-name",
      title: "Study place · notice · no clear first name",
      email: place("notice", { firstName: null }),
    },
    {
      id: "study-place-notice-educator",
      title: "Study place · notice · an educator with a class",
      email: place("notice", { inClass: true, classHeld: true }),
    },
    {
      id: "study-place-notice-first-words",
      title:
        "Study place · notice · a member from before the rule (30 days from the notice)",
      email: place("notice", { firstWords: true, until: "2027-02-27" }),
    },
    {
      id: "study-place-reminder",
      title: "Study place · last reminder (3 days before)",
      email: place("reminder"),
    },
    {
      id: "study-place-lapsed-family",
      title: "Study place · lapsed · a family",
      email: place("lapsed", { lapsedOn: "2027-02-12" }),
    },
    {
      id: "study-place-lapsed-educator",
      title: "Study place · lapsed · an educator with a class",
      email: place("lapsed", {
        inClass: true,
        classHeld: true,
        lapsedOn: "2027-02-12",
        classThrough: "2027-02-25",
      }),
    },
  ];
}
