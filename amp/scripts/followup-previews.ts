/**
 * Every automatic follow-up mail (src/parent-followup/mail.ts), rendered from
 * its real composer with synthetic data: each template for each persona and,
 * where the words differ, each audience. Part of scripts/email-previews.ts,
 * so tests/email.test.ts checks every one; `render-emails.ts <dir> followup-`
 * writes just these for the founder's read.
 */
import type { Email } from "../src/email/email.js";
import type { MailPersona } from "../src/parent-followup/contracts.js";
import {
  followupMail,
  type MailConfig,
  type MailContent,
} from "../src/parent-followup/mail.js";
import type { FirstSession } from "../src/parent-followup/summary.js";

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
  return [...welcome, ...nudge, ...firstResult];
}
