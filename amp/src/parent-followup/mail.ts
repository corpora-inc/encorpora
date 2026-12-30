import { brand } from "../brand.js";
import {
  renderEmail,
  type EmailBlock,
  type EmailHero,
  type EmailRow,
} from "../email/email.js";
import { FREE_ONLINE_PROBLEMS } from "../learning/free-allowance.js";
import { fundedPrograms } from "../web/lib/funded-programs.js";
import { GUARANTEE_SHORT } from "../web/features/billing/guarantee.js";
import {
  annualOf,
  priceLine,
  programPriceLine,
  programRefundTerms,
} from "../web/features/plans/price-words.js";
import type { MailPersona } from "./contracts.js";
import type { PlanOffers } from "./offers.js";
import { levelPicture } from "./level-picture.js";
import type { FirstSession, LearnerProgress } from "./summary.js";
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
 * What one automatic mail says, decided by the worker from the account. Each
 * is signed by the founder and opens "Hi <first name>," when the account's
 * name has a clear one (`firstName`), else "Hi,".
 *
 * - `welcome`: the pitch and the one button, how AMP works, infinite
 *   workbooks, the Clever section for teachers and schools, the funds section
 *   for a prospect whose program is known (`fundsProgram`, `PROGRAM_PATH`),
 *   then "More about AMP" (research, lessons, comparisons). The free-start and
 *   scholarship lines go to a `prospect` only: never a paying, family, staff
 *   or internal account. `started` (answers given) and `hasClass` pick the
 *   button.
 * - `nudge`: come back and take the next step. `started` says whether the
 *   learner answered anything yet. No sales line.
 * - `first_result`: what the first session showed and what comes next.
 *   `session` is null when the numbers may not go in a mail (a child's, while
 *   the consent notice does not name the mail provider): the note then says
 *   only that it is done. No sales line.
 * - `progress`: half the free problems answered. The work so far, the level
 *   in each area and how it rose, what comes next; then, for a `prospect`,
 *   the free problems left, what a plan adds and the way to one (the funds
 *   program's pay page when it is known, else the plans). `progress` and
 *   `learnerName` are null under the same rule as `session`.
 * - `trial_end`: the free problems are used. Where the learner got to, what
 *   pauses and what a plan keeps going, the price and its terms from the
 *   offers on sale (`offers`, the asks' own words: web
 *   features/plans/price-words.ts), the one button to the funds program's
 *   pay page or the plans, and the scholarship line when the account has no
 *   program. Prospects only (worker.ts `stopReason`).
 * - `come_back`: three quiet days after a first result. Where the learner is
 *   working now (the counts and the level by area), the skill left off at, the
 *   free problems left, the one button. No sales line.
 * - `quiet_workbook`: seven quiet days. A workbook made for the learner at
 *   today's level, what is in one, entering results back in AMP, the one
 *   button to the learner's workbooks. Sent only with one free to print.
 * - `after_trial`: three days after the free-start-finished note. How to pay,
 *   step by step, for the account's way to pay (its funds program when on
 *   sale, else the card plans), the price as the asks write it, that the
 *   work stays, the one button. Prospects only.
 * - `welcome_study`: the welcome of an account already in the AMP study: what
 *   taking part gives, where to stop. No invitation to join, no sales line.
 * - `next_day`: the day after a learner's first day. The answers are kept and
 *   the next problem is ready. One wording for every reader; no sales line.
 */
export type MailContent =
  | {
      stage: "welcome";
      persona: MailPersona;
      firstName?: string | null;
      fundsProgram: string | null;
      prospect: boolean;
      started?: boolean;
      hasClass?: boolean;
    }
  | {
      stage: "nudge";
      persona: MailPersona;
      firstName?: string | null;
      started: boolean;
    }
  | {
      stage: "first_result";
      persona: MailPersona;
      firstName?: string | null;
      /** The account's own learner (persona myself), not a child. */
      own: boolean;
      session: FirstSession | null;
      /** The learner's workbooks, when one is there to print. */
      workbookUrl: string | null;
    }
  | ({
      stage: "progress";
      /** Free problems left on the free meter; null with no sales line or
       * no numbers. */
      freeLeft: number | null;
      /** The skill left off at (summary.ts `nextSkill`); null when none is open
       * or the numbers may not go in a mail. */
      next?: string | null;
      /** The plans on sale, read for a prospect: its price line and the way
       * to pay (the funds program's link shows only while that program is on
       * sale); else null. */
      offers: PlanOffers | null;
    } & LearnerNote)
  | ({ stage: "trial_end"; offers: PlanOffers } & LearnerNote)
  | ({
      stage: "come_back";
      /** The skill left off at (summary.ts `nextSkill`); null when none is open
       * or the numbers may not go in a mail. */
      next: string | null;
      /** Free problems left; null with no numbers. */
      freeLeft: number | null;
    } & LearnerNote)
  | {
      stage: "quiet_workbook";
      persona: MailPersona;
      firstName?: string | null;
      own: boolean;
      learnerName: string | null;
      /** Free workbooks left to print; null with no numbers. */
      workbooksLeft: number | null;
      /** The learner's workbooks, where one is made and printed. */
      workbookUrl: string;
      /** Access through the AMP study: no limit, so nothing "free" to count. */
      study?: boolean;
    }
  | { stage: "welcome_study"; firstName?: string | null }
  | { stage: "next_day"; firstName?: string | null }
  | ({
      stage: "after_trial";
      offers: PlanOffers;
      /** The account (or its address) is at the limit of unpaid access
       * while the program pays (funding-purchase/pending-access.ts):
       * practice starts when the program pays, not at the invoice. */
      bridgeUsed: boolean;
    } & LearnerNote);

/** What the progress and free-start-finished notes share. */
interface LearnerNote {
  persona: MailPersona;
  firstName?: string | null;
  /** The account's own learner (an adult's), read as "you". */
  own: boolean;
  /** A child's first name, when its numbers may go in a mail and it has a
   * clear one; else the note says "the learner". */
  learnerName: string | null;
  /** Null when the numbers may not go in a mail. */
  progress: LearnerProgress | null;
  /** Sales lines: never for a paying, family, staff or internal account. */
  prospect: boolean;
  fundsProgram: string | null;
}

/** Names that are not a person's first name, as sign-up forms fill them. */
const NOT_A_NAME = new Set(
  "mom dad mum mama papa parent parents family home teacher tutor school student kid kids test user admin math amp me hello info".split(
    " ",
  ),
);

/** The first name to greet, or null when the account's name has no clear one:
 * its first word, a capital then lower case ("Skylar", "Anne-Marie",
 * "O’Neil"), not a role word. Anything else ("skyl", "SKYLAR", "Mom") greets
 * with "Hi,". */
export function clearFirstName(name: string | null | undefined) {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first.length >= 2 &&
    first.length <= 24 &&
    /^\p{Lu}\p{Ll}*(?:['’-]\p{Lu}?\p{Ll}+)*$/u.test(first) &&
    /\p{Ll}/u.test(first) &&
    !NOT_A_NAME.has(first.toLowerCase())
    ? first
    : null;
}

export const greeting = (firstName: string | null | undefined) =>
  firstName ? `Hi ${firstName},` : "Hi,";

const home = (origin: string) => new URL("/", origin).href;
const page = (origin: string, path: string) => new URL(path, origin).href;

type Persona = Exclude<MailPersona, null> | "unknown";
const schoolSide = (persona: Persona) =>
  persona === "teacher" || persona === "school";

/** The welcome's one button, by who the account is for and how far it got. */
function welcomeButton(
  persona: Persona,
  started: boolean,
  hasClass: boolean,
): string {
  if (persona === "teacher")
    return hasClass ? "Open your class" : "Make your class";
  if (persona === "school") return "Open the demo";
  if (persona === "unknown") return "Finish setup";
  if (started) return "Continue learning";
  return persona === "tutor" ? "Add a student" : "Start learning";
}

/** Who the pitch's "best in math education" waits for. */
const WAITING_FOR: Record<Persona, string> = {
  parent: "you",
  myself: "you",
  unknown: "you",
  tutor: "your students",
  teacher: "your class",
  school: "your school",
};

/** How it works, by persona: the first step, then what every answer does.
 * Only "myself" says "you"; families read "the learner". */
const FIRST_STEP =
  "Stuck? Open a hint or the lesson. Think it through, answer, and click Next.";
const HOW: Record<Persona, { title: string; body: string[] }> = {
  parent: {
    title: "The right next step, every time",
    body: [
      `Take the first step. ${FIRST_STEP}`,
      "Every answer tells AMP where the learner really is, so the next step is always the right one to work on, anywhere from counting to precalculus. A learner who keeps showing up moves through math as fast as they possibly can.",
    ],
  },
  unknown: {
    title: "The right next step, every time",
    body: [
      `Tell us who is learning. Setup takes a minute. Then take the first step. ${FIRST_STEP}`,
      "Every answer tells AMP where the learner really is, so the next step is always the right one to work on, anywhere from counting to precalculus. A learner who keeps showing up moves through math as fast as they possibly can.",
    ],
  },
  myself: {
    title: "The right next step, every time",
    body: [
      `Take the first step. ${FIRST_STEP}`,
      "Every answer tells AMP where you really are, so the next step is always the right one to work on, anywhere from counting to precalculus. Keep showing up, and you move through math as fast as you possibly can.",
    ],
  },
  tutor: {
    title: "The right next step for every student",
    body: [
      `Add your first student, then take the first step together. ${FIRST_STEP}`,
      "Every answer tells AMP where the student really is, so the next step is always the right one to work on, anywhere from counting to precalculus. A student who keeps showing up moves through math as fast as they possibly can.",
    ],
  },
  teacher: {
    title: "Every student at their own level",
    body: [
      "Make your class and share its code. Students sign in with Clever, a class code or a printed card.",
      "Every answer tells AMP where each student really is, so each one’s next step is the right one to work on, anywhere from counting to precalculus. Students who keep showing up move through math as fast as they possibly can.",
    ],
  },
  school: {
    title: "Every student at their own level",
    body: [
      "Open the demo school to see what teachers and students see: a class at work, every student at their own level.",
      "Every answer tells AMP where each student really is, so each one’s next step is the right one to work on, anywhere from counting to precalculus. Students who keep showing up move through math as fast as they possibly can.",
    ],
  },
};

/** The workbook section (founder, 2026-12-05: always "Infinite, personalized
 * workbooks", each made fresh for one learner, forever). The parts are
 * docs/daily-workbooks.md's: warm-up, today's idea, practice, review, a
 * challenge, and the answer key with worked steps. */
const PARTS =
  "a warm-up, a lesson, practice, review, a challenge, and worked answers";
const WORKBOOKS: Record<Persona, string> = {
  parent: `Need a break from the screen? Print a workbook. Each one is made fresh for one learner, at their exact level, with ${PARTS}.`,
  unknown: `Need a break from the screen? Print a workbook. Each one is made fresh for one learner, at their exact level, with ${PARTS}.`,
  myself: `Need a break from the screen? Print a workbook. Each one is made fresh for you, at your exact level, with ${PARTS}.`,
  tutor: `Need a break from the screen? Print a workbook for each student. Each one is made fresh for one student, at their exact level, with ${PARTS}.`,
  teacher: `Need a break from the screen? Print a stack for the whole class. Each workbook is made fresh for one student, at their exact level, with ${PARTS}.`,
  school: `Need a break from the screen? Print a stack for a whole class. Each workbook is made fresh for one student, at their exact level, with ${PARTS}.`,
};
const FOREVER = "Print as many as you like, forever. Every one is unique.";

/** The free start, as the product gives it: a learner's free assessment, with
 * a workbook before the first answer and another every 20 answers, five in
 * all (docs/daily-workbooks.md); a teacher's first class, free for 30 days
 * (docs/schools.md, the pilot). */
const FREE: Record<Persona, string> = {
  parent:
    "Get started with an assessment for free, and print 5 workbooks along the way.",
  unknown:
    "Get started with an assessment for free, and print 5 workbooks along the way.",
  myself:
    "Get started with an assessment for free, and print 5 workbooks along the way.",
  tutor:
    "Each student gets started with an assessment for free, and 5 workbooks to print along the way.",
  teacher:
    "Your first class is free for 30 days: every student practices at their own level, and you can print their workbooks.",
  school:
    "A teacher’s first class is free for 30 days: every student practices at their own level, with workbooks to print.",
};

/** The reply invitation, by who the account is for. */
const REPLY: Record<Persona, string> = {
  parent:
    "Reply to this email and tell me who you’re teaching: your own kids, a classroom, tutoring students, or yourself. I read every reply.",
  unknown:
    "Reply to this email and tell me who you’re teaching: your own kids, a classroom, tutoring students, or yourself. I read every reply.",
  myself:
    "Reply to this email and tell me what you’re working toward. I read every reply.",
  tutor:
    "Reply to this email and tell me about your students. I read every reply.",
  teacher:
    "Reply to this email and tell me about your class. I read every reply.",
  school:
    "Reply to this email and tell me about your school. I read every reply.",
};

const SCHOLARSHIP =
  "If cost is ever in the way, say so. I’m happy to give out scholarships.";
export const SIGNATURE: EmailBlock = { lines: ["Skylar", "Corpora Inc"] };

/** The funded programs AMP is an approved vendor for. */
const VENDOR =
  "AMP is an approved vendor for Arizona ESA, Arkansas EFA and New Hampshire EFA.";

/** "More about AMP": every line a fact the product states. ESSA Tier 4 is the
 * research page's rationale (never "certified"); the library's range is
 * `curriculum/catalog.ts`'s; the pilot study's offer is `/research/pilot`'s
 * (`research/report.ts` `pilotPage`); comparisons are `/versus`. */
function more(
  origin: string,
  persona: Persona,
  vendorRow: boolean,
): EmailRow[] {
  const school = schoolSide(persona);
  return [
    {
      label: "The research",
      line: "Meets ESSA Tier 4. Each part of AMP and the published evidence behind it.",
      link: { label: "Read the research", url: page(origin, "/research") },
    },
    {
      label: "Every lesson",
      line: "Counting to precalculus, in one library, free to read.",
      link: { label: "Open the lessons", url: page(origin, "/pathways") },
    },
    ...(school
      ? [
          {
            label: "The AMP study",
            line: "Use AMP free while we measure it. Tell us about your school.",
            link: {
              label: "Join the study",
              url: page(origin, "/schools/study"),
            },
          },
        ]
      : persona === "myself"
        ? []
        : [
            {
              label: "The pilot study",
              line: "Free AMP during the study, and a report on the learner’s growth.",
              link: {
                label: "Apply to join",
                url: page(origin, "/research/pilot"),
              },
            },
          ]),
    ...(school
      ? []
      : [
          {
            label: "Teachers and schools",
            line: "Every student at their own level, with rostering and sign-in through Clever.",
            link: { label: "AMP for schools", url: page(origin, "/schools") },
          },
          {
            label: "Tutors",
            line: "Practice and workbooks for every student you teach.",
            link: {
              label: "AMP for tutors",
              url: "https://corpora.inc/tutors/",
            },
          },
        ]),
    {
      label: "How AMP compares",
      line: "AMP beside the other math programs, with sources.",
      link: { label: "See the comparisons", url: page(origin, "/versus") },
    },
    ...(vendorRow ? [{ label: "Education funds", line: VENDOR }] : []),
  ];
}

/** For teachers and schools: the Clever and LMS facts
 * (`web/features/schools/CleverCertified.tsx`, docs/clever-lms-connect.md),
 * and anything else connected on request (founder, 2026-11-25). */
function clever(origin: string): EmailBlock[] {
  return [
    {
      section: {
        kicker: "For your classroom",
        title: "Clever Certified Partner",
      },
    },
    "AMP is a Clever Certified Partner. Classes roster and students sign in through Clever.",
    "Assignments and grades go straight to Google Classroom, Canvas and Schoology.",
    "On ClassLink, another LMS, or a spreadsheet? Tell us what your school uses, and we’ll connect AMP to it.",
    {
      link: { label: "AMP for schools", url: page(origin, "/schools") },
      lead: "AMP for schools:",
    },
  ];
}

interface Composed {
  subject: string;
  preheader: string;
  hero: EmailHero;
  body: EmailBlock[];
}

function welcome(
  origin: string,
  content: Extract<MailContent, { stage: "welcome" }>,
): Composed {
  const persona: Persona = content.persona ?? "unknown";
  const program = content.fundsProgram;
  const funds =
    content.prospect &&
    program &&
    PROGRAM_SHORT[program] &&
    PROGRAM_PATH[program]
      ? {
          name: PROGRAM_SHORT[program],
          url: page(origin, PROGRAM_PATH[program]),
        }
      : null;
  const school = schoolSide(persona);
  const how = HOW[persona];
  return {
    subject: "Your next step is waiting",
    preheader: `Thanks for signing up for ${brand.expansion}. The best in math education is waiting for ${WAITING_FOR[persona]}.`,
    hero: {
      kicker: "Welcome to AMP",
      title: "Your next step is waiting",
      body: [
        greeting(content.firstName),
        `Thanks for signing up for ${brand.expansion}. The best in math education is waiting for ${WAITING_FOR[persona]}, and the whole secret is to put the time in.`,
      ],
      button: {
        label: welcomeButton(
          persona,
          content.started ?? false,
          content.hasClass ?? false,
        ),
        url: home(origin),
      },
    },
    body: [
      { section: { kicker: "How it works", title: how.title } },
      ...how.body,
      {
        section: {
          kicker: "Workbooks",
          title: "Infinite, personalized workbooks",
        },
      },
      WORKBOOKS[persona],
      FOREVER,
      ...(content.prospect ? [FREE[persona]] : []),
      "A few minutes and the Next button. That’s all it takes.",
      ...(school ? clever(origin) : []),
      ...(funds
        ? [
            {
              section: {
                kicker: "Education funds",
                title: "An approved vendor",
              },
            },
            VENDOR,
            {
              link: { label: `Pay with ${funds.name}`, url: funds.url },
              lead: `Have ${funds.name} funds? They can pay for AMP.`,
            },
          ]
        : []),
      {
        section: { kicker: "More about AMP", title: "Whoever you’re teaching" },
      },
      { rows: more(origin, persona, !school && !funds) },
      { section: { kicker: "A note from Skylar" } },
      REPLY[persona],
      ...(content.prospect ? [SCHOLARSHIP] : []),
      SIGNATURE,
    ],
  };
}

function nudge(
  origin: string,
  content: Extract<MailContent, { stage: "nudge" }>,
): Composed {
  const hi = greeting(content.firstName);
  const reply =
    "Reply to this email if anything gets in the way. I read every reply.";
  if (content.persona === "teacher")
    return {
      subject: "Next: make your class",
      preheader:
        "Make your class and share its code. Each student starts at their own level.",
      hero: {
        kicker: "Your next step",
        title: "Make your class",
        body: [
          hi,
          "Make your class and share its code. Each student starts at their own level.",
        ],
        button: { label: "Make your class", url: home(origin) },
      },
      body: [
        "Students sign in with Clever, a class code or a printed card. Every answer tells AMP where each student really is, so each one’s next step is the right one to work on, anywhere from counting to precalculus.",
        "Need a break from the screen? Print a stack for the whole class: infinite, personalized workbooks, each made fresh for one student.",
        "A few minutes and the Next button. That’s all it takes.",
        reply,
        SIGNATURE,
      ],
    };
  const own = content.persona === "myself";
  const where = own
    ? "where you really are, so your next step is always the right one"
    : "where the learner really is, so the next step is always the right one";
  return {
    subject: content.started
      ? "Pick up where you left off"
      : "Your first session is ready",
    preheader: content.started
      ? "The first session is under way. A few more answers and it’s done."
      : "The first session is eight answers. It ends with a starting level and a workbook to print.",
    hero: {
      kicker: "Your next step",
      title: content.started
        ? "Pick up where you left off"
        : "Your first session is ready",
      body: [
        hi,
        content.started
          ? "The first session is under way. A few more answers and it’s done."
          : "Take the first step today. AMP starts working from the very first answer.",
      ],
      button: {
        label: content.started ? "Continue learning" : "Start learning",
        url: home(origin),
      },
    },
    body: [
      "The first session is eight answers. It ends with a starting level and a workbook to print.",
      `${FIRST_STEP} Every answer tells AMP ${where} to work on, anywhere from counting to precalculus.`,
      "A few minutes and the Next button. That’s all it takes.",
      reply,
      SIGNATURE,
    ],
  };
}

function firstResult(
  origin: string,
  content: Extract<MailContent, { stage: "first_result" }>,
): Composed {
  const parent = content.persona === "parent" && !content.own;
  const subject = parent
    ? "Your child’s first AMP session"
    : content.own
      ? "Your first AMP session"
      : "The first AMP session";
  const s = content.session;
  const answers = (n: number) => `${n} ${n === 1 ? "answer" : "answers"}`;
  const showed: EmailBlock[] = s
    ? (() => {
        const minutes = Math.max(1, Math.round(s.minutes));
        return [
          { section: { kicker: "The results", title: "What it showed" } },
          {
            list: [
              `${answers(s.answers)}, ${s.correct} right`,
              `${minutes} ${minutes === 1 ? "minute" : "minutes"}`,
            ],
          },
          ...(s.levels.length
            ? [
                "Starting level:",
                { list: s.levels.map((l) => `${l.area}: ${l.level}`) },
                `From ${answers(s.answers)}. It sharpens with practice.`,
              ]
            : []),
        ];
      })()
    : [];
  const where = content.own
    ? "where you really are, so your next step is always the right one"
    : "where the learner really is, so the next step is always the right one";
  return {
    subject,
    preheader: s
      ? "First session done. Here is what it showed, and what comes next."
      : "First session done. The starting level and what comes next are in AMP.",
    hero: {
      kicker: "First session done",
      title: subject,
      body: [
        greeting(content.firstName),
        s
          ? "First session done. Here is what it showed, and what comes next."
          : "First session done. The starting level and what comes next are in AMP.",
      ],
    },
    body: [
      ...showed,
      {
        section: { kicker: "What comes next", title: "The next step is ready" },
      },
      `The next session starts from here. Every answer tells AMP ${where} to work on, anywhere from counting to precalculus.`,
      "A few minutes and the Next button. That’s all it takes.",
      {
        button: { label: "Continue learning", url: home(origin) },
        lead: "Continue learning:",
      },
      ...(content.workbookUrl
        ? [
            {
              section: {
                kicker: "Workbooks",
                title: "Infinite, personalized workbooks",
              },
            },
            `Need a break from the screen? Print a workbook. Each one is made fresh for ${content.own ? "you, at your exact level" : "one learner, at their exact level"}, with ${PARTS}. Every one is unique.`,
            {
              link: { label: "Print a workbook", url: content.workbookUrl },
              lead: "Print a workbook:",
            },
          ]
        : []),
      `How did ${content.own ? "your" : "the"} first session go? Reply and tell me, even in one line. I read every reply.`,
      SIGNATURE,
    ],
  };
}

/** Who a learner note is about: "you" for the account's own learner, the
 * child's first name where it may go, else "the learner". */
function learnerWords(content: LearnerNote) {
  if (content.own)
    return {
      own: true,
      Name: "You",
      name: "you",
      their: "your",
      has: "You have",
      is: "You’re",
    };
  const name = content.learnerName ?? "the learner";
  const Name = content.learnerName ?? "The learner";
  return {
    own: false,
    Name,
    name,
    their: `${name}’s`,
    has: `${Name} has`,
    is: `${Name} is`,
  };
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const series = (items: readonly string[]) =>
  items.length < 3
    ? items.join(" and ")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** The work so far, in the learner's own numbers: the counts as a strip of
 * large numbers, then the level by area as a picture (`levelPicture`).
 * The plain text keeps both as lists. */
function work(
  p: LearnerProgress,
  who: ReturnType<typeof learnerWords>,
  title: string,
  /** The line under the bars, after "That is from N answers." */
  checks: string,
  /** Name the three skills practiced most (the shorter notes leave it out). */
  { practiced = true }: { practiced?: boolean } = {},
): EmailBlock[] {
  const minutes = Math.max(1, Math.round(p.minutes));
  const over = p.days > 1 ? `over ${count(p.days, "day")}` : undefined;
  const plural = (n: number, one: string) => (n === 1 ? one : `${one}s`);
  // "41 right" (founder's open choice, 2026-12-07): drop `right` here to
  // take it out of both parts.
  const right = `${p.correct.toLocaleString("en-US")} right`;
  return [
    { section: { kicker: "The work so far", title } },
    {
      stats: [
        {
          value: p.answers.toLocaleString("en-US"),
          label: plural(p.answers, "answer"),
          note: right,
          text: [count(p.answers, "answer"), right].join(", "),
        },
        {
          value: minutes.toLocaleString("en-US"),
          label: plural(minutes, "minute"),
          note: over,
          text: [count(minutes, "minute"), over].filter(Boolean).join(" "),
        },
        {
          value: p.skills.toLocaleString("en-US"),
          label: plural(p.skills, "skill"),
          note: "practiced",
          text: `${count(p.skills, "skill")} practiced`,
        },
      ],
    },
    ...(practiced && p.practiced.length
      ? [`Practiced most: ${series(p.practiced)}.`]
      : []),
    ...(p.levels.length
      ? [
          `Where ${who.own ? "you are" : `${who.name} is`} working now:`,
          {
            levels: levelPicture(
              p,
              (l) =>
                `${l.title}: ${l.level}${l.from ? `, up from ${l.from} on the first day` : ""}`,
            ),
          },
          `That is from ${count(p.answers, "answer")}. ${checks}`,
        ]
      : []),
  ];
}

/** What a plan adds, in the product's own terms (docs/commerce-experience.md,
 * "Asking"; the welcome's workbooks): every answer updates the level, the
 * next lesson is chosen each time, workbooks without end, earlier skills
 * come back. */
function planAdds(who: ReturnType<typeof learnerWords>): EmailBlock {
  const them = who.own ? "you" : who.name;
  return {
    list: [
      `Continuous assessment: every answer updates ${who.their} level in each part of math.`,
      "The right next lesson, chosen each time.",
      `Infinite, personalized workbooks, each one made on the spot for ${them} at today’s level. No two alike, and no limit.`,
      `Earlier skills come back for review, so they stay learned.`,
    ],
  };
}

/**
 * How the account pays, from one on-sale check, as the asks decide it (web
 * features/plans/offers.ts `useProgramOnSale`): its funds program when that
 * program has an offer on sale now, with the invoice price and the program's
 * refund terms; otherwise the card plans in full, with their price and the
 * guarantee. `price` is null when nothing at all is on sale.
 */
export function saleOf(offers: PlanOffers | null, programId: string | null) {
  const name = programId ? PROGRAM_SHORT[programId] : undefined;
  const path = programId ? PROGRAM_PATH[programId] : undefined;
  const annual =
    offers && name && path
      ? annualOf(offers.funding.filter((o) => o.programId === programId))
      : undefined;
  if (name && path && annual) {
    const terms = { name, annual };
    return {
      program: { name, path },
      price: [`${programPriceLine(terms)}.`, programRefundTerms(terms)],
    };
  }
  const line = offers ? priceLine(offers.card) : null;
  return {
    program: null,
    price: line
      ? [
          `${line[0]!.toUpperCase()}${line.slice(1)}.`,
          `Plans come with a ${GUARANTEE_SHORT} guarantee.`,
        ]
      : null,
  };
}

/** "Choose your plan" over the account (web app/legacy-aliases.ts
 * `/account/plans`, features/pay/legacy.ts `plansHop`). */
const PLANS_PATH = "/account/plans";

/** The skill the learner left off at (summary.ts `nextSkill`): where they
 * were, never a promise of the next problem. */
const leftOff = (who: ReturnType<typeof learnerWords>, skill: string) =>
  `${who.Name} left off at ${skill}.`;

const NEXT_STEP = (who: ReturnType<typeof learnerWords>) =>
  who.own
    ? "Every answer tells AMP where you really are, so your next step is always the right one to work on, anywhere from counting to precalculus."
    : `Every answer tells AMP where ${who.name} really is, so the next step is always the right one to work on, anywhere from counting to precalculus.`;

function progressNote(
  origin: string,
  content: Extract<MailContent, { stage: "progress" }>,
): Composed {
  const who = learnerWords(content);
  const p = content.progress;
  const all = FREE_ONLINE_PROBLEMS;
  const half = all / 2;
  const onSale = content.prospect
    ? saleOf(content.offers, content.fundsProgram)
    : null;
  const sale = onSale?.program ?? null;
  // The price once, in one plain line, as the asks write it: paying from
  // education funds takes days, so the price should not first appear when
  // practice pauses. A program on sale names its way to pay in it.
  const price = onSale?.price?.[0];
  // The moment is the free meter's (answers in the app and skips): half of
  // the free problems used.
  const subject = !content.prospect
    ? p
      ? `${who.own ? "Your" : who.their.replace(/^the/, "The")} progress in AMP`
      : "A progress note from AMP"
    : p
      ? `${who.is} halfway through the free problems`
      : "Halfway through the free problems";
  const opening = p
    ? content.prospect
      ? `${who.has} used ${half} of the ${all} free problems. Here is the work so far, and what comes next.`
      : `Here is ${who.own ? "your" : who.their} work so far, and what comes next.`
    : `${content.prospect ? `${who.is} halfway through the free problems. ` : ""}The answers, the level in each part of math and what comes next are in AMP.`;
  return {
    subject,
    preheader: opening,
    hero: {
      kicker: "Progress note",
      title: subject,
      body: [greeting(content.firstName), opening],
      button: { label: "Continue learning", url: home(origin) },
    },
    body: [
      ...(p
        ? work(
            p,
            who,
            who.own ? "What you have done" : `What ${who.name} has done`,
            who.own
              ? "AMP checks your level with every one, so the more you do, the better each lesson fits."
              : `AMP checks ${who.their} level with every one, so the more ${who.name} does, the better each lesson fits.`,
          )
        : []),
      {
        section: { kicker: "What comes next", title: "The next step is ready" },
      },
      NEXT_STEP(who),
      ...(content.next ? [leftOff(who, content.next)] : []),
      ...(content.prospect && p && content.freeLeft !== null
        ? [
            `${who.has} ${count(content.freeLeft, "free problem")} left. A plan keeps practice going after them.`,
          ]
        : []),
      "A few minutes and the Next button. That’s all it takes.",
      ...(content.prospect
        ? [
            { section: { kicker: "With a plan", title: "Unlimited practice" } },
            "A plan keeps all of it going, with no limit:",
            planAdds(who),
            ...(price ? [`A plan is ${price}`] : []),
            sale
              ? {
                  link: {
                    label: `Pay with ${sale.name}`,
                    url: page(origin, sale.path),
                  },
                  lead: `Have ${sale.name} funds? They can pay for AMP.`,
                }
              : {
                  link: {
                    label: "See the plans",
                    url: page(origin, PLANS_PATH),
                  },
                  lead: "See the plans:",
                },
          ]
        : []),
      { section: { kicker: "A note from Skylar" } },
      `Reply to this email with any question about ${who.own ? "your" : who.their} progress. I read every reply.`,
      SIGNATURE,
    ],
  };
}

function trialEnd(
  origin: string,
  content: Extract<MailContent, { stage: "trial_end" }>,
): Composed {
  const who = learnerWords(content);
  const p = content.progress;
  const all = FREE_ONLINE_PROBLEMS;
  // One check decides the button, the price, the terms and the scholarship
  // line. The worker never sends this note with nothing on sale.
  const sale = saleOf(content.offers, content.fundsProgram);
  const funds = sale.program;
  const subject = who.own
    ? `You’ve finished the ${all} free problems`
    : p
      ? `${who.Name} has finished the ${all} free problems`
      : `The ${all} free problems are done`;
  const opening = p
    ? `${who.has} used all ${all} free problems. Here is where ${who.name} got to, and how to keep going.`
    : `${who.has} used all ${all} free problems. The levels and everything practiced are in AMP.`;
  return {
    subject,
    preheader: opening,
    hero: {
      kicker: "Free start finished",
      title: subject,
      body: [greeting(content.firstName), opening],
      button: funds
        ? { label: `Pay with ${funds.name}`, url: page(origin, funds.path) }
        : { label: "Choose a plan", url: page(origin, PLANS_PATH) },
    },
    body: [
      ...(p
        ? work(
            p,
            who,
            who.own ? "What you reached" : `What ${who.name} reached`,
            `${content.prospect ? "With a plan, AMP" : "AMP"} keeps checking ${who.own ? "your" : who.their} level with every answer.`,
          )
        : []),
      {
        section: { kicker: "What happens now", title: "Practice pauses here" },
      },
      `Practice in AMP pauses here. A plan picks up right where ${who.name} stopped.`,
      { section: { kicker: "With a plan", title: "Unlimited practice" } },
      "A plan keeps all of it going, with no limit:",
      planAdds(who),
      ...(sale.price ?? []),
      { section: { kicker: "A note from Skylar" } },
      `Reply to this email with any question about plans, or about ${who.own ? "your" : who.their} math. I read every reply.`,
      ...(funds ? [] : [SCHOLARSHIP]),
      SIGNATURE,
    ],
  };
}

/** The come-back note (3 quiet days): the learner's own picture first, then
 * what comes next, named, and the free problems left. It reports and
 * invites: no sales line, nothing about time away. */
function comeBack(
  origin: string,
  content: Extract<MailContent, { stage: "come_back" }>,
): Composed {
  const who = learnerWords(content);
  const p = content.progress;
  const subject = p
    ? who.own
      ? "Where you’re working now, and what’s next"
      : `Where ${who.name} is working now, and what’s next`
    : "The next step in AMP is ready";
  const opening = p
    ? `Here is ${who.own ? "your" : who.their} work in AMP so far, and the next step.`
    : "The level in each area of math and the next step are in AMP.";
  return {
    subject,
    preheader: opening,
    hero: {
      kicker: "Next step",
      title: subject,
      body: [greeting(content.firstName), opening],
    },
    body: [
      ...(p
        ? work(
            p,
            who,
            who.own ? "What you have done" : `What ${who.name} has done`,
            who.own
              ? "AMP checks your level with every one, so the more you do, the better each lesson fits."
              : `AMP checks ${who.their} level with every one, so the more ${who.name} does, the better each lesson fits.`,
            { practiced: false },
          )
        : []),
      {
        section: { kicker: "What comes next", title: "The next step is ready" },
      },
      ...(content.next ? [leftOff(who, content.next)] : [NEXT_STEP(who)]),
      ...(p && content.freeLeft !== null
        ? [`${who.has} ${count(content.freeLeft, "free problem")} left.`]
        : []),
      "A few minutes and the Next button. That’s all it takes.",
      {
        button: { label: "Continue learning", url: home(origin) },
        lead: "Continue learning:",
      },
      { section: { kicker: "A note from Skylar" } },
      `What would make AMP better for ${who.own ? "you" : who.name}? Reply and tell me, even in one line. I read every reply.`,
      SIGNATURE,
    ],
  };
}

/** The study member's welcome. What the study gives is the study page's own
 * offer (web features/try/offer-words.ts `studyOffer`); how a place is kept
 * is the study page's too (research/report.ts `pilotPage.places`); where to
 * stop is the row's own title (web features/account/AccountSections.tsx). */
function welcomeStudy(
  origin: string,
  content: { firstName?: string | null },
): Composed {
  const opening = "Thanks for joining. AMP is free while you take part.";
  return {
    subject: "You’re in the AMP study",
    preheader: opening,
    hero: {
      kicker: "Welcome to AMP",
      title: "You’re in the AMP study",
      body: [
        greeting(content.firstName),
        opening,
        "To keep your place, someone on your account practices at least once every 30 days. We’ll write before a place lapses.",
      ],
      button: { label: "Open AMP", url: home(origin) },
    },
    body: [
      "You get every lesson and infinite, personalized workbooks, each one made fresh for one learner.",
      "Every answer helps AMP choose the next problem. A few minutes at a time is enough.",
      "You can stop sharing at any time under Privacy & data.",
      "Reply to this email with any question. I read every reply.",
      SIGNATURE,
    ],
  };
}

/** The next-day note. It never says the same problem is waiting: a new tab
 * plans a fresh one (docs/parent-signup.md, "Where the learner left off"). */
function nextDay(
  origin: string,
  content: { firstName?: string | null },
): Composed {
  const opening =
    "Every answer so far is saved, and the next problem is ready.";
  return {
    subject: "The next problem is ready",
    preheader: opening,
    hero: {
      kicker: "Next step",
      title: "The next problem is ready",
      body: [greeting(content.firstName), opening],
      button: { label: "Continue learning", url: home(origin) },
    },
    body: [
      "A few minutes is enough for a session. Every answer helps AMP choose the next problem.",
      "Prefer paper? AMP makes infinite, personalized workbooks, each one made fresh for one learner.",
      "Reply to this email if anything gets in the way. I read every reply.",
      SIGNATURE,
    ],
  };
}

/** What a workbook holds, in the order it prints (docs/daily-workbooks.md,
 * "Structure"; `composeWorkbook`). A lesson is a parent's choice, on by
 * default; review prints the skills that are due. */
const WORKBOOK_PARTS = [
  "A warm-up",
  "Today’s idea: a lesson taught on the page, with a worked example",
  "Practice at today’s level",
  "Review of earlier skills that are due",
  "A challenge, a step beyond today’s level",
  "An answer key with worked steps for every problem",
];

/** The workbook note (7 quiet days): something new, a workbook made for the
 * learner at today's level, and the one button to where it is made. */
function quietWorkbook(
  content: Extract<MailContent, { stage: "quiet_workbook" }>,
): Composed {
  const named = content.own || content.learnerName !== null;
  const name = content.own ? "you" : (content.learnerName ?? "the learner");
  const subject = content.own
    ? "A workbook made for you, at today’s level"
    : named
      ? `A workbook for ${name}, made at today’s level`
      : "A workbook made at today’s level";
  const left = content.workbooksLeft;
  const opening = content.study
    ? `A workbook is ready to print. AMP makes each one on the spot, for ${name}, at today’s level.`
    : left !== null
      ? `${content.own ? "You have" : `${name} has`} ${count(left, "free workbook")} to print. AMP makes each one on the spot, for ${name}, at today’s level.`
      : `A free workbook is ready to print. AMP makes each one on the spot, for ${name}, at today’s level.`;
  return {
    subject,
    preheader: opening,
    hero: {
      kicker: "Print at home",
      title: subject,
      body: [greeting(content.firstName), opening],
    },
    body: [
      {
        section: {
          kicker: "Workbooks",
          title: "Infinite, personalized workbooks",
        },
      },
      "Each one is made fresh for one learner. No two alike. Choose 30, 45 or 60 minutes of work. Each one has:",
      { list: WORKBOOK_PARTS },
      `When ${content.own ? "you’re" : `${name} is`} done, enter the results in AMP from the workbook’s results page. They count toward ${content.own ? "your" : `${name}’s`} level${content.study ? "" : ", and use no free problems"}.`,
      {
        button: { label: "Print a workbook", url: content.workbookUrl },
        lead: "Print a workbook:",
      },
      { section: { kicker: "A note from Skylar" } },
      "Reply to this email with any question about the workbooks. I read every reply.",
      SIGNATURE,
    ],
  };
}

/** The plan terms on sale, as a step names them: "a year or a month", or
 * the one there is. */
function terms(units: readonly string[]) {
  const year = units.includes("year");
  const month = units.includes("month");
  return year && month
    ? "a year or a month"
    : month
      ? "a month of AMP"
      : "a year of AMP";
}

/** A funded program's guide on corpora.inc (web lib/funded-programs.ts
 * `helpUrl`), or null for a program it does not list. */
function programGuide(programId: string | null) {
  return (
    Object.values(fundedPrograms).find((program) => program.id === programId)
      ?.helpUrl ?? null
  );
}

/** The note after a finished free start (3 days after it): how to pay, step
 * by step, for this account's way to pay, from the same on-sale check as the
 * free-start-finished note. Never sent with nothing on sale (worker.ts). */
function afterTrial(
  origin: string,
  content: Extract<MailContent, { stage: "after_trial" }>,
): Composed {
  const who = learnerWords(content);
  const sale = saleOf(content.offers, content.fundsProgram);
  const funds = sale.program;
  const guide = funds ? programGuide(content.fundsProgram) : null;
  const named = who.own || content.learnerName !== null;
  const subject = funds
    ? who.own
      ? `How to pay for your AMP plan with ${funds.name}`
      : named
        ? `How to pay for ${who.their} AMP plan with ${funds.name}`
        : `How to pay for AMP with ${funds.name}`
    : who.own
      ? "How to start your AMP plan"
      : named
        ? `How to start ${who.their} AMP plan`
        : "How to start an AMP plan";
  const opening = `Practice in AMP is paused at the end of the free problems. Here is how to start a plan, step by step.`;
  const learner = who.own ? "You get" : `${who.Name} gets`;
  // The terms on sale for this route: a year, a month, or either.
  const term = terms(
    funds
      ? content.offers.funding
          .filter((offer) => offer.programId === content.fundsProgram)
          .map((offer) => ((offer.termMonths ?? 12) === 1 ? "month" : "year"))
      : content.offers.card.map((offer) => offer.interval),
  );
  const bridge = funds && !content.bridgeUsed;
  const steps = funds
    ? [
        `Open Pay with ${funds.name}.`,
        `Choose ${term}, and enter ${who.own ? "your" : who.their} name as it appears in your ${funds.name} account.`,
        bridge
          ? `Create the invoice. ${learner} full access as soon as it’s created, and we email you the invoice.`
          : "Create the invoice. We email it to you.",
        `Submit the invoice to ${funds.name} as the invoice page shows. ${funds.name} pays it.`,
      ]
    : [
        "Open Choose a plan.",
        `Pick ${term}.`,
        "Continue to Stripe and pay by card. You return to AMP right after.",
        `Practice picks up right where ${who.name} stopped.`,
      ];
  return {
    subject,
    preheader: opening,
    hero: {
      kicker: "Plans",
      title: subject,
      body: [greeting(content.firstName), opening],
      button: funds
        ? { label: `Pay with ${funds.name}`, url: page(origin, funds.path) }
        : { label: "Choose a plan", url: page(origin, PLANS_PATH) },
    },
    body: [
      { section: { kicker: "Step by step", title: "Starting a plan" } },
      ...(sale.price ?? []),
      ...steps.map((step, at) => `${at + 1}. ${step}`),
      ...(funds
        ? [
            bridge
              ? `${funds.name} can take a few days to pay. Practice starts again as soon as the invoice is created, so it keeps going meanwhile.`
              : `${funds.name} can take a few days to pay. Practice starts again when it does.`,
            ...(guide
              ? [
                  {
                    link: { label: `Read the ${funds.name} guide`, url: guide },
                    lead: `Every step is in the ${funds.name} guide on corpora.inc.`,
                  },
                ]
              : []),
          ]
        : []),
      { section: { kicker: "The work so far", title: "Kept in AMP" } },
      `${who.own ? "Your" : `${who.Name}’s`} answers, levels and workbooks stay in AMP, ready for the next answer.`,
      { section: { kicker: "A note from Skylar" } },
      `Reply to this email with any question about plans or paying. I read every reply.`,
      ...(funds ? [] : [SCHOLARSHIP]),
      SIGNATURE,
    ],
  };
}

/** Every sentence of a newer note starts with a capital, whichever words
 * stand in for the learner ("the learner" opens one with no name). */
const upper = (text: string) =>
  text.replace(/^\p{Ll}/u, (first) => first.toUpperCase());
function capitalised(note: Composed): Composed {
  const block = (b: EmailBlock): EmailBlock =>
    typeof b === "string"
      ? upper(b)
      : "list" in b
        ? { list: b.list.map(upper) }
        : "lines" in b
          ? { lines: b.lines.map(upper) }
          : ("button" in b || "link" in b) && b.lead
            ? { ...b, lead: upper(b.lead) }
            : b;
  return {
    ...note,
    subject: upper(note.subject),
    preheader: upper(note.preheader),
    hero: {
      ...note.hero,
      title: upper(note.hero.title),
      body: note.hero.body.map(upper),
    },
    body: note.body.map(block),
  };
}

function body(origin: string, content: MailContent): Composed {
  if (content.stage === "welcome") return welcome(origin, content);
  if (content.stage === "nudge") return nudge(origin, content);
  if (content.stage === "welcome_study") return welcomeStudy(origin, content);
  if (content.stage === "next_day") return nextDay(origin, content);
  if (content.stage === "progress") return progressNote(origin, content);
  if (content.stage === "trial_end") return trialEnd(origin, content);
  if (content.stage === "come_back")
    return capitalised(comeBack(origin, content));
  if (content.stage === "quiet_workbook")
    return capitalised(quietWorkbook(content));
  if (content.stage === "after_trial")
    return capitalised(afterTrial(origin, content));
  return firstResult(origin, content);
}

const optout = (config: MailConfig, token: string) =>
  new URL(`/api/v1/parent-followup/unsubscribe/${token}`, config.origin).href;

/** How every optional mail ends: the postal address and the way out, one
 * opt-out for all of them. */
export const unsubscribeFooter = (
  config: MailConfig,
  token: string,
): EmailBlock[] => [
  // Commercial email: a valid postal address and a working opt-out
  // (CAN-SPAM, 15 U.S.C. 7704(a)(3), (a)(5)(A)(ii)-(iii)).
  { lines: ["Corpora Inc", config.postalAddress] },
  {
    link: { label: "Stop these emails", url: optout(config, token) },
    lead: "You get these emails because you made an AMP account. Stop these emails:",
  },
];
/** One-click unsubscribe (RFC 8058), required of bulk senders by Gmail's
 * and Yahoo's sender requirements (February 2024). */
export const unsubscribeHeaders = (config: MailConfig, token: string) => ({
  "List-Unsubscribe": `<${optout(config, token)}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

/** One automatic mail, both parts, with the support contact, the postal
 * address and a working one-click opt-out that stops all of them. */
export function followupMail(
  config: MailConfig,
  input: { email: string; token: string; content: MailContent },
): FollowupMail {
  const {
    subject,
    preheader,
    hero,
    body: blocks,
  } = body(config.origin, input.content);
  const email = renderEmail({
    origin: config.origin,
    subject,
    preheader,
    hero,
    body: blocks,
    footer: [
      `Questions? Reply, or write to ${SUPPORT_ADDRESS}.`,
      ...unsubscribeFooter(config, input.token),
    ],
  });
  return {
    from: config.sender,
    to: input.email,
    reply_to: SUPPORT_ADDRESS,
    ...email,
    headers: unsubscribeHeaders(config, input.token),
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
