/**
 * AMP Weekly (src/parent-followup/weekly/), rendered from its real composer:
 * every issue in the release and a synthetic sample, each in every copy a
 * reader can get (greeted by name or not; problems answered, with their
 * number or without it, or none; each funds program or none). Part of scripts/email-previews.ts, so
 * tests/email.test.ts checks every one;
 * `render-emails.ts <dir> weekly-<date>-` writes one issue's.
 */
import type { Email } from "../src/email/email.js";
import type { MailConfig } from "../src/parent-followup/mail.js";
import { fundedPrograms } from "../src/web/lib/funded-programs.js";
import {
  loadIssues,
  weeklyIssue,
  type WeeklyIssue,
} from "../src/parent-followup/weekly/issue.js";
import { weeklyMail } from "../src/parent-followup/weekly/mail.js";

const origin = "https://amp.corpora.inc";
const config: MailConfig = {
  origin,
  sender: "AMP <hello@example.com>",
  postalAddress: "100 Example Street, Springfield, ST 00000",
  apiKey: "re_synthetic_preview_key",
};

/** The shape of an issue, with every part in it. It is never in
 * weekly/issues/, so it is never sent. */
export const SAMPLE_ISSUE = {
  date: "2026-01-06",
  send_at: "10:17",
  subject: "A sample issue of AMP Weekly",
  preheader: "One line the inbox shows after the subject.",
  headline: "The one thing worth telling this week",
  lead: [
    "The first paragraph says what is new and who it is for.",
    "The second says what to do with it.",
  ],
  lead_cta: { label: "See it", url: `${origin}/films` },
  image: {
    file: "sample.png",
    alt: "What the picture shows, for a reader who can't see it",
    url: `${origin}/films`,
  },
  links_title: "Worth a look",
  links: [
    {
      label: "Infinite, personalized workbooks",
      url: `${origin}/worksheets`,
      line: "Math on paper, made fresh for one learner.",
    },
    {
      label: "A film",
      url: "https://www.youtube.com/@corporainc",
      line: "Another site's link carries no label of ours.",
    },
  ],
  question: "What should our next math film explain?",
};

const programs = [
  null,
  ...Object.values(fundedPrograms).map(({ id }) => id),
] as const;

const copies = (issue: WeeklyIssue, id: string) =>
  programs.flatMap((fundsProgram) =>
    (
      [
        ["new", 0, "no answers yet"],
        ["answered", 41, "41 answers"],
        // A child's number the consent notice does not cover (mail.ts).
        ["answered-no-number", null, "answers, their number withheld"],
      ] as const
    ).flatMap(([state, answers, words]) =>
      ["Jordan", null].map((firstName) => ({
        id: [
          id,
          fundsProgram ?? "no-program",
          state,
          firstName ? "named" : "unnamed",
        ].join("-"),
        title: `AMP Weekly, ${issue.content.date}: ${fundsProgram ?? "no program"}, ${words}, ${firstName ? "a clear first name" : "no clear first name"}`,
        email: weeklyMail(
          config,
          issue,
          { email: "reader@example.com", token: "SYNTHETIC-PREVIEW-TOKEN" },
          { firstName, answered: state !== "new", answers, fundsProgram },
        ),
      })),
    ),
  );

export function weeklyPreviews(): {
  id: string;
  title: string;
  email: Email;
}[] {
  return [
    ...copies(weeklyIssue(SAMPLE_ISSUE), "weekly-sample"),
    ...loadIssues().flatMap((issue) => copies(issue, issue.key)),
  ];
}
