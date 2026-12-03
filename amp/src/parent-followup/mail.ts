import { renderEmail, type EmailBlock } from "../email/email.js";
import type { MailPersona } from "./contracts.js";
import type { FirstSession } from "./summary.js";
export interface FollowupMail {
  from: string;
  to: string;
  reply_to: string;
  subject: string;
  /** Both parts, from one content (src/email/email.ts). A payload stored
   * before 2026-11-17 has no HTML and is resent as it was. */
  html: string;
  text: string;
  headers: Record<string, string>;
}
export interface MailConfig {
  origin: string;
  sender: string;
  postalAddress: string;
  apiKey: string;
}

/** The one contact address every automatic mail shows, and its reply-to. */
export const SUPPORT_ADDRESS = "support@corpora.inc";

/** A funded program's short name, as its parents know it. */
export const PROGRAM_SHORT: Readonly<Record<string, string>> = {
  "ar-efa": "Arkansas EFA",
  "az-esa": "Arizona ESA",
  "nh-efa": "New Hampshire EFA",
};

/** A funded program's own address (web `lib/funded-programs.ts` `path`):
 * signed out, its invoice form; signed in, the pay sheet on Education funds,
 * or the program's first run for an account with no learner yet
 * (`features/pay/legacy.ts`). No query string. */
export const PROGRAM_PATH: Readonly<Record<string, string>> = {
  "ar-efa": "/purchase/arkansas-efa",
  "az-esa": "/purchase/arizona-esa",
  "nh-efa": "/purchase/new-hampshire-efa",
};

/**
 * What one automatic mail says, decided by the worker from the account:
 *
 * - `welcome`: the persona's one next step, the proof block, and the funds
 *   line, last, only for a prospect whose program is known (`fundsProgram`),
 *   with a link to that program's page (`PROGRAM_PATH`).
 * - `nudge`: one come-back line. `started` says whether the learner answered
 *   anything yet. No sales line.
 * - `first_result`: what the first session did. `session` is null when the
 *   numbers may not go in a mail (a child's, while the consent notice does
 *   not name the mail provider): the note then says only that it is done.
 *   No sales line.
 */
export type MailContent =
  | {
      stage: "welcome";
      persona: MailPersona;
      fundsProgram: string | null;
    }
  | { stage: "nudge"; persona: MailPersona; started: boolean }
  | {
      stage: "first_result";
      persona: MailPersona;
      /** The account's own learner (persona myself), not a child. */
      own: boolean;
      session: FirstSession | null;
      /** The learner's workbooks, when one is there to print. */
      workbookUrl: string | null;
    };

const home = (origin: string) => new URL("/", origin).href;

/** The next step a welcome leads with, by who the account is for. Only the
 * parent's says "your child"; everyone else's says "you" or names no one. */
const NEXT: Record<
  Exclude<MailPersona, null> | "unknown",
  { line: string; button: string }
> = {
  parent: {
    line: "Next: start your child’s first session. AMP finds the level as they answer, then picks each next step.",
    button: "Start the first session",
  },
  myself: {
    line: "Next: your first session. AMP starts near your level and adjusts with every answer.",
    button: "Start practicing",
  },
  teacher: {
    line: "Next: make your class. Students sign in with Clever, a class code or a printed card, and each works at their own level.",
    button: "Make your class",
  },
  tutor: {
    line: "Next: add your first student. AMP finds their level and plans each next step.",
    button: "Add a student",
  },
  school: {
    line: "Next: open the demo school to see what teachers and students see.",
    button: "Open the demo",
  },
  unknown: {
    line: "Next: tell us who is learning. Setup takes a minute.",
    button: "Finish setup",
  },
};

/** The proof under a welcome's next step. Every line is a fact the product
 * already states: the research page's ESSA Tier 4 rationale, the funded
 * programs' vendor approval (or, for schools, the `/schools` page's Clever
 * line, `web/features/schools/CleverCertified.tsx`), and the library's
 * range (`curriculum/catalog.ts`: counting, kindergarten, to precalculus). */
function proof(origin: string, persona: MailPersona): EmailBlock[] {
  const schools = persona === "teacher" || persona === "school";
  return [
    {
      link: {
        label: "Read the research",
        url: new URL("/research", origin).href,
      },
      lead: "Meets ESSA Tier 4. Our logic model is published, and an independent study begins in January 2027.",
    },
    schools
      ? "Rostering and sign-in through Clever."
      : "An approved vendor for Arizona ESA, Arkansas EFA and New Hampshire EFA.",
    {
      link: {
        label: "Open the library",
        url: new URL("/pathways", origin).href,
      },
      lead: "Every lesson, counting to precalculus, in one library.",
    },
  ];
}

function body(
  origin: string,
  content: MailContent,
): { subject: string; heading?: string; body: EmailBlock[] } {
  const open = home(origin);
  if (content.stage === "welcome") {
    const next = NEXT[content.persona ?? "unknown"];
    const program = content.fundsProgram;
    const funds =
      program && PROGRAM_SHORT[program] && PROGRAM_PATH[program]
        ? {
            name: PROGRAM_SHORT[program],
            url: new URL(PROGRAM_PATH[program], origin).href,
          }
        : null;
    return {
      subject: "Your AMP account is ready",
      heading: "Your AMP account is ready",
      body: [
        { button: { label: next.button, url: open }, lead: next.line },
        ...proof(origin, content.persona),
        ...(funds
          ? [
              {
                link: { label: `Pay with ${funds.name}`, url: funds.url },
                lead: `Have ${funds.name} funds? They can pay for AMP.`,
              },
            ]
          : []),
      ],
    };
  }
  if (content.stage === "nudge") {
    if (content.persona === "teacher")
      return {
        subject: "Next: make your class",
        body: [
          {
            button: { label: "Open AMP", url: open },
            lead: "Make your class and share its code. Each student starts at their own level.",
          },
        ],
      };
    return {
      subject: content.started
        ? "Pick up where you left off"
        : "Your first session is ready",
      body: [
        {
          button: { label: "Open AMP", url: open },
          lead: "The first session is eight answers. It ends with a starting level and a workbook to print.",
        },
      ],
    };
  }
  const parent = content.persona === "parent" && !content.own;
  const subject = parent
    ? "Your child’s first AMP session"
    : content.own
      ? "Your first AMP session"
      : "The first AMP session";
  const workbook: EmailBlock[] = content.workbookUrl
    ? [
        {
          link: { label: "Print a workbook", url: content.workbookUrl },
          lead: "Print a workbook:",
        },
      ]
    : [];
  const s = content.session;
  if (!s)
    return {
      subject,
      body: [
        "First session done. The starting level and what comes next are in AMP.",
        { button: { label: "Open AMP", url: open } },
        ...workbook,
      ],
    };
  const answers = `${s.answers} ${s.answers === 1 ? "answer" : "answers"}, ${s.correct} right`;
  const minutes = Math.max(1, Math.round(s.minutes));
  return {
    subject,
    body: [
      "First session done.",
      { list: [answers, `${minutes} ${minutes === 1 ? "minute" : "minutes"}`] },
      ...(s.levels.length
        ? [
            "Starting level:",
            { list: s.levels.map((l) => `${l.area}: ${l.level}`) },
            `From ${s.answers} ${s.answers === 1 ? "answer" : "answers"}. It sharpens with practice.`,
          ]
        : []),
      "Next: the next session starts from here and adjusts with every answer.",
      { button: { label: "Continue", url: open } },
      ...workbook,
    ],
  };
}

/** One automatic mail, both parts, with the support contact, the postal
 * address and a working one-click opt-out that stops all of them. */
export function followupMail(
  config: MailConfig,
  input: { email: string; token: string; content: MailContent },
): FollowupMail {
  const optout = new URL(
    `/api/v1/parent-followup/unsubscribe/${input.token}`,
    config.origin,
  ).href;
  const { subject, heading, body: blocks } = body(config.origin, input.content);
  const email = renderEmail({
    origin: config.origin,
    subject,
    ...(heading ? { heading } : {}),
    body: blocks,
    footer: [
      `Questions? Reply, or write to ${SUPPORT_ADDRESS}.`,
      // Commercial email: a valid postal address and a working opt-out
      // (CAN-SPAM, 15 U.S.C. 7704(a)(3), (a)(5)(A)(ii)-(iii)).
      { lines: ["Corpora Inc", config.postalAddress] },
      {
        link: { label: "Stop these emails", url: optout },
        lead: "You get these emails because you made an AMP account. Stop these emails:",
      },
    ],
  });
  return {
    from: config.sender,
    to: input.email,
    reply_to: SUPPORT_ADDRESS,
    ...email,
    // One-click unsubscribe (RFC 8058), required of bulk senders by Gmail's
    // and Yahoo's sender requirements (February 2024).
    headers: {
      "List-Unsubscribe": `<${optout}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

export function followupConfiguration(
  env: NodeJS.ProcessEnv,
): MailConfig | null {
  if (env.AMP_PARENT_FOLLOWUP !== "enabled") return null;
  const origin = env.AMP_ACCOUNTS_URL;
  const sender = env.AMP_MAIL_FROM;
  const apiKey = env.AMP_MAIL_RESEND_API_KEY;
  const postalAddress = env.AMP_PARENT_FOLLOWUP_POSTAL_ADDRESS?.trim();
  if (
    !origin ||
    new URL(origin).origin !== origin ||
    !origin.startsWith("https:") ||
    !sender ||
    /[\r\n]/.test(sender) ||
    !apiKey ||
    !postalAddress
  )
    throw new Error("Parent follow-up mail configuration is incomplete");
  return { origin, sender, apiKey, postalAddress };
}
