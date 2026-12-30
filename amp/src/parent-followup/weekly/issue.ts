/**
 * One issue of AMP Weekly: a JSON file beside this one, `issues/<date>.json`,
 * reviewed in its pull request like any other copy. Adding the file, and its
 * picture in `public/email/weekly/<date>/`, is all it takes to ship an issue
 * (issues/README.md). The follow-up job reads the files of its own release,
 * so an issue goes only after the release that holds it is live.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { z } from "zod";
import { WEEKLY_PREFIX } from "../contracts.js";

/** An issue's date and time are this zone's, summer and winter. */
export const WEEKLY_TIME_ZONE = "America/New_York";

/** This file is public: an address in an issue is refused, so a private one
 * cannot slip in with the copy. */
const words = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !/[^\s@]@[^\s@]/.test(text), "No email addresses")
    .refine((text) => !/[\r\n]/.test(text), "One line each");
const link = z.url({ protocol: /^https$/ }).max(500);
const action = z.strictObject({ label: words(40), url: link });

export const weeklyIssueSchema = z.strictObject({
  /** The issue's day, the file's own name. */
  date: z.iso.date(),
  /** When it goes, New York time: "10:17". */
  send_at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  subject: words(120),
  /** The inbox's preview line. */
  preheader: words(160),
  kicker: words(40).default("AMP Weekly"),
  headline: words(120),
  /** The lead story, a paragraph each. */
  lead: z.array(words(600)).min(1).max(4),
  lead_cta: action,
  /** The lead picture, `public/email/weekly/<date>/<file>`: PNG or JPEG,
   * which every mail client draws. */
  image: z
    .strictObject({
      file: z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}\.(png|jpg)$/),
      alt: words(200),
      url: link,
    })
    .optional(),
  links_kicker: words(40).default("Also from AMP"),
  links_title: words(80).optional(),
  links: z
    .array(z.strictObject({ label: words(80), url: link, line: words(300) }))
    .max(6)
    .default([]),
  /** The one question a reader may reply to. */
  question: words(200),
  /** The closing section that leads back to AMP: a seasonal note, or the
   * standing words with the reader's own count (mail.ts). */
  turn: z
    .strictObject({
      kicker: words(40).optional(),
      title: words(80).optional(),
      body: words(600).optional(),
      cta: action.optional(),
    })
    .optional(),
});
export type WeeklyContent = z.infer<typeof weeklyIssueSchema>;

export interface WeeklyIssue {
  /** `weekly-<date>`: its rows' stage in the outbox and its intent in the
   * founder's record, the same key a hand-sent issue is recorded under. */
  key: string;
  sendAt: Date;
  content: WeeklyContent;
  /** Which words went out, for the record: a digest of the content. */
  digest: string;
}

/** The instant a wall clock in `timeZone` shows `date` and `time`. */
export function zonedInstant(date: string, time: string, timeZone: string) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  /** How far the zone's clock is ahead of UTC at an instant. */
  const ahead = (at: number) => {
    const part = Object.fromEntries(
      clock.formatToParts(at).map(({ type, value }) => [type, Number(value)]),
    );
    return (
      Date.UTC(
        part.year!,
        part.month! - 1,
        part.day!,
        part.hour!,
        part.minute!,
        part.second!,
      ) - at
    );
  };
  // Twice: the first guess may fall on the other side of a clock change.
  return new Date(wall - ahead(wall - ahead(wall)));
}

export function weeklyIssue(input: unknown): WeeklyIssue {
  const content = weeklyIssueSchema.parse(input);
  return {
    key: `${WEEKLY_PREFIX}${content.date}`,
    sendAt: zonedInstant(content.date, content.send_at, WEEKLY_TIME_ZONE),
    content,
    digest: createHash("sha256")
      .update(JSON.stringify(content))
      .digest("hex")
      .slice(0, 12),
  };
}

export const ISSUES = new URL("./issues/", import.meta.url);

/** Every issue in the release, oldest first. A file that is not an issue, or
 * is not named for its date, fails by name (tests/weekly-mail.test.ts reads
 * them all in every pull request). */
export function loadIssues(from: URL = ISSUES): WeeklyIssue[] {
  const files = readdirSync(from).filter((name) => name.endsWith(".json"));
  const issues: WeeklyIssue[] = [];
  for (const name of files.sort()) {
    let issue: WeeklyIssue;
    try {
      issue = weeklyIssue(
        JSON.parse(readFileSync(new URL(name, from), "utf8")),
      );
    } catch (error) {
      throw new Error(
        `Weekly issue ${name}: ${error instanceof Error ? error.message : "unreadable"}`,
      );
    }
    if (name !== `${issue.content.date}.json`)
      throw new Error(`Weekly issue ${name} is dated ${issue.content.date}`);
    issues.push(issue);
  }
  return issues;
}
