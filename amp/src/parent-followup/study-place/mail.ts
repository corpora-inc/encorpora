/**
 * The place rule's three mails (docs/research-join.md, "Keeping a place"):
 * the notice that a quiet account's place will lapse, the last reminder,
 * and the note once it has lapsed. Each is a template of its own with the
 * founder's approval (contracts.ts `STUDY_PLACE_TEMPLATES`); a change to a
 * word is a new version.
 *
 * The notice and the lapse note are notices about the account's access, not
 * marketing: a message whose primary purpose is to tell the recipient of a
 * change in their standing in an ongoing relationship is a "transactional
 * or relationship message" (CAN-SPAM, 15 U.S.C. 7702(17)(A)(iii)), which the
 * opt-out duty of 15 U.S.C. 7704(a)(3)-(5) does not reach. So they go to an
 * account that stopped the optional mail too, carry no offer, say why the
 * person gets them, keep the postal address, and have no line that would
 * stop them. The last reminder is optional: it carries the usual way out
 * and never goes to an account that took it.
 *
 * Every date is a calendar date in the reader's time zone, never "in 14
 * days": a mail is read later than it is sent.
 */
import { renderEmail, type EmailBlock } from "../../email/email.js";
import type { StudyPlaceMailKind } from "../contracts.js";
import {
  SUPPORT_ADDRESS,
  greeting,
  unsubscribeFooter,
  unsubscribeHeaders,
  type FollowupMail,
  type MailConfig,
} from "../mail.js";

/** "January 28", from a calendar day (`dayIn`): the day itself, whatever
 * zone this process runs in. */
export function placeDate(day: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
}

export interface PlaceMailContent {
  firstName: string | null;
  /** The member joined the study as an educator and teaches a class of
   * others: "in your class". Anyone else, a parent above all (who is the
   * teacher of the family's own class in the roster): "on your account". */
  inClass: boolean;
  /** Study access holds a class of the account open: after a lapse that
   * class has 14 more days (migration 0211), and the mail says so. */
  classHeld: boolean;
  /** The calendar day of the account's last activity, where the reader is
   * (`dayIn`): the newest of an answer, a removal of learning data, and
   * the day it took its place. The mail says nobody has practiced since
   * it, which is true whichever of the three it is. It never says when
   * anyone practiced, and never that nobody has. */
  since: string;
  /** The calendar day the place is held through. */
  until: string;
  /** The account joined under the first words: its 30 days start with the
   * notice. */
  firstWords: boolean;
}

type Composed = { subject: string; body: EmailBlock[] };
const REPLY = "Reply with any question. I read every reply.";
const home = (origin: string) => new URL("/", origin).href;
/** `STUDY_CLASS_GRACE_DAYS` (schools/pilot-access.ts): never less than this. */
const CLASS_AFTER_A_LAPSE =
  "Your class can keep practicing for 14 days after a lapse.";

function notice(origin: string, content: PlaceMailContent): Composed {
  const who = content.inClass ? "in your class" : "on your account";
  return {
    subject: "Keep your place in the AMP study",
    body: [
      greeting(content.firstName),
      "The AMP study has 1,000 places, and we keep them for accounts that are practicing. To keep a place, someone on the account practices at least once every 30 days. One answered problem counts.",
      ...(content.firstWords
        ? ["This is new since you joined, so your 30 days start today."]
        : []),
      `Nobody ${who} has practiced in AMP since ${placeDate(content.since)}.`,
      `Your place is held until ${placeDate(content.until)}. One answered problem before then keeps it: ${home(origin)}`,
      "If the place lapses, free study access ends. Progress stays, sharing continues until you stop it, and you can take the place back with one click while places remain.",
      ...(content.classHeld ? [CLASS_AFTER_A_LAPSE] : []),
      REPLY,
      { lines: ["Skylar", "founder"] },
    ],
  };
}

function reminder(origin: string, content: PlaceMailContent): Composed {
  const until = placeDate(content.until);
  return {
    subject: `Your study place is held until ${until}`,
    body: [
      greeting(content.firstName),
      `One answered problem by ${until} keeps your place in the AMP study: ${home(origin)}`,
      "After that the place lapses and free study access ends. Progress stays, and you can take the place back while places remain.",
      { lines: ["Skylar"] },
    ],
  };
}

function lapsed(origin: string, content: PlaceMailContent): Composed {
  const who = content.inClass ? "in your class" : "on your account";
  return {
    subject: "Your study place has lapsed",
    body: [
      greeting(content.firstName),
      `Nobody ${who} practiced in the last 30 days, so your place in the AMP study has lapsed and free study access has ended. Progress is kept.`,
      ...(content.classHeld
        ? ["Your class can keep practicing for 14 more days."]
        : []),
      `To take the place back, sign in and choose Take your place back: ${home(origin)}`,
      REPLY,
      { lines: ["Skylar"] },
    ],
  };
}

/** Why the person gets a notice about their access, in place of the line
 * that stops optional mail. */
export const PLACE_NOTICE_REASON =
  "You get this email because your account is in the AMP study. It is about your account’s access.";

/** One of the rule's mails, both parts. The notice and the lapse note end
 * with the contact, the postal address and why the person gets them; the
 * reminder ends as every optional mail does, with the way out. */
export function placeMail(
  config: MailConfig,
  input: {
    kind: StudyPlaceMailKind;
    email: string;
    /** The account's opt-out token: used by the reminder alone. */
    token: string;
    content: PlaceMailContent;
  },
): FollowupMail {
  const { subject, body } = (
    input.kind === "notice"
      ? notice
      : input.kind === "reminder"
        ? reminder
        : lapsed
  )(config.origin, input.content);
  const optional = input.kind === "reminder";
  const email = renderEmail({
    origin: config.origin,
    subject,
    heading: subject,
    body,
    footer: [
      `Questions? Reply, or write to ${SUPPORT_ADDRESS}.`,
      ...(optional
        ? unsubscribeFooter(config, input.token)
        : [
            { lines: ["Corpora Inc", config.postalAddress] },
            PLACE_NOTICE_REASON,
          ]),
    ],
  });
  return {
    from: config.sender,
    to: input.email,
    reply_to: SUPPORT_ADDRESS,
    ...email,
    headers: optional ? unsubscribeHeaders(config, input.token) : {},
  };
}
