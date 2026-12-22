/** AMP Weekly's words around an issue (issue.ts): one frame for every issue,
 * and the few lines that depend on the reader. */
import { renderEmail, type EmailBlock } from "../../email/email.js";
import { fundedPrograms } from "../../web/lib/funded-programs.js";
import {
  SIGNATURE,
  greeting,
  unsubscribeFooter,
  unsubscribeHeaders,
  type FollowupMail,
  type MailConfig,
} from "../mail.js";
import { WEEKLY_TIME_ZONE, type WeeklyIssue } from "./issue.js";

/** The weekly is the founder's letter and asks for replies: they go to the
 * founder, not to support. The address is public (versus/amp.ts). */
export const WEEKLY_REPLY_TO = "skylar@corpora.inc";

/** What a reader's copy depends on. */
export interface WeeklyReader {
  firstName: string | null;
  /** Whether the account's learners have answered a problem. */
  answered: boolean;
  /** How many, or null when the number may not go in a mail: a child's
   * learning numbers go only when the consent notice in force names the mail
   * provider (worker.ts `providerDisclosed`). */
  answers: number | null;
  /** The account's funds program (program.ts), or null. */
  fundsProgram: string | null;
}

const FOLLOW = [
  {
    label: "Instagram",
    url: "https://www.instagram.com/adaptivemathpathways/",
  },
  { label: "YouTube", url: "https://www.youtube.com/@corporainc" },
  { label: "TikTok", url: "https://www.tiktok.com/@adaptivemathpathways" },
  { label: "X", url: "https://x.com/corporainc" },
  { label: "Facebook", url: "https://www.facebook.com/1380767481789516" },
];

/** A link to our own sites names the issue it came from, so the funnel shows
 * what an issue brought. The issue, never the reader; and nobody else's site
 * gets a label. */
export function tagged(url: string, key: string) {
  const at = new URL(url);
  if (at.hostname !== "corpora.inc" && !at.hostname.endsWith(".corpora.inc"))
    return url;
  at.searchParams.set("utm_source", "email");
  at.searchParams.set("utm_medium", "weekly");
  at.searchParams.set("utm_campaign", key);
  return at.href;
}

/** Where the lead picture is served: a file of the web release. */
export const imageUrl = (origin: string, { content }: WeeklyIssue) =>
  content.image
    ? new URL(`/email/weekly/${content.date}/${content.image.file}`, origin)
        .href
    : null;

const dateline = ({ sendAt }: WeeklyIssue) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: WEEKLY_TIME_ZONE,
    month: "long",
    day: "numeric",
  }).format(sendAt);

export function weeklyMail(
  config: MailConfig,
  issue: WeeklyIssue,
  to: { email: string; token: string },
  { firstName, answered, answers, fundsProgram }: WeeklyReader,
): FollowupMail {
  const { content, key } = issue;
  const own = (url: string) => tagged(url, key);
  const turn = content.turn ?? {};
  const next = turn.cta ?? {
    label: answered ? "Pick up where you left off" : "Start a problem",
    url: new URL("/", config.origin).href,
  };
  const program = Object.values(fundedPrograms).find(
    ({ id }) => id === fundsProgram,
  );
  const picture = imageUrl(config.origin, issue);
  const body: EmailBlock[] = [
    ...(picture
      ? [
          {
            image: {
              src: picture,
              alt: content.image!.alt,
              url: own(content.image!.url),
            },
          },
        ]
      : []),
    ...(content.links.length
      ? [
          {
            section: {
              kicker: content.links_kicker,
              ...(content.links_title ? { title: content.links_title } : {}),
            },
          },
          {
            rows: content.links.map(({ label, line, url }) => ({
              label,
              line,
              url: own(url),
            })),
          },
        ]
      : []),
    {
      section: {
        kicker: turn.kicker ?? "Your turn",
        title: turn.title ?? "Put the time in",
      },
    },
    turn.body ??
      `${answers ? `You have answered ${answers} ${answers === 1 ? "problem" : "problems"} so far. ` : ""}A few minutes and the Next button. Every answer sets the next problem.`,
    {
      button: { label: next.label, url: own(next.url) },
      lead: `${next.label}:`,
    },
    ...(program
      ? [
          {
            section: {
              kicker: "Education funds",
              title: `Using your ${program.name}?`,
            },
          },
          "AMP is an approved vendor. You create the invoice yourself and pay from your balance through ClassWallet, nothing out of pocket.",
          {
            link: { label: "How it works", url: own(program.helpUrl) },
            lead: "How it works:",
          },
        ]
      : []),
    { section: { kicker: "A note from Skylar" } },
    `${content.question} Reply to this email and tell me. I read every reply.`,
    "If price is ever the only thing between a learner and AMP, tell me. We give out scholarships.",
    SIGNATURE,
  ];
  const email = renderEmail({
    origin: config.origin,
    subject: content.subject,
    preheader: content.preheader,
    hero: {
      kicker: `${content.kicker} · ${dateline(issue)}`,
      title: content.headline,
      body: [greeting(firstName), ...content.lead],
      button: {
        label: content.lead_cta.label,
        url: own(content.lead_cta.url),
      },
    },
    body,
    footer: [
      { lead: "A new film and a new challenge every day:", links: FOLLOW },
      ...unsubscribeFooter(config, to.token),
    ],
  });
  return {
    from: config.sender,
    to: to.email,
    reply_to: WEEKLY_REPLY_TO,
    ...email,
    headers: unsubscribeHeaders(config, to.token),
  };
}
