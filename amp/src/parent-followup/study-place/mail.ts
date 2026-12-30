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
  /** Study access holds a class of the account open, one that is not
   * archived: after a lapse that class has at least 14 more days (migration
   * 0211), and the notice says so. */
  classHeld: boolean;
  /** A lapse note: the calendar day such a class can still practice
   * through, counted from when study access ended; null when there is no
   * such class or that day is past. */
  classThrough: string | null;
  /** The calendar day the place is held through. */
  until: string;
  /** A lapse note: the calendar day the place lapsed, where the reader
   * is. */
  lapsedOn: string | null;
  /** The account joined under the first words: its 30 days start with the
   * notice. */
  firstWords: boolean;
}

type Composed = { subject: string; body: EmailBlock[] };
const REPLY = "Reply with any question. I read every reply.";
const home = (origin: string) => new URL("/", origin).href;
/** What a lapse does to what the account holds, true of every account:
 * one that deleted its learning data has no progress for a mail to say is
 * kept. */
export const NOTHING_DELETED = "A lapse deletes nothing";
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
      // True whenever a notice goes: it goes after 16 quiet days, and is
      // not sent once anyone has practiced. It names no day: the day of
      // the last answer is the learner's, and a mail is kept after the
      // learner's data is gone.
      `Nobody ${who} has practiced in AMP in the last two weeks.`,
      `Your place is held until ${placeDate(content.until)}. One answered problem before then keeps it: ${home(origin)}`,
      `If the place lapses, free study access ends. ${NOTHING_DELETED}, sharing continues until you stop it, and you can take the place back with one click while places remain.`,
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
      `After that the place lapses and free study access ends. ${NOTHING_DELETED}, and you can take the place back while places remain.`,
      { lines: ["Skylar"] },
    ],
  };
}

/** True whenever it goes, however late: it says when the place lapsed and
 * why, not what has happened since, and the day a class can practice
 * through is the class's own. */
function lapsed(origin: string, content: PlaceMailContent): Composed {
  const on = content.lapsedOn ? ` on ${placeDate(content.lapsedOn)}` : "";
  return {
    subject: "Your study place has lapsed",
    body: [
      greeting(content.firstName),
      `Your place in the AMP study lapsed${on}, after 30 days without practice, and free study access has ended. ${NOTHING_DELETED}.`,
      ...(content.classThrough
        ? [
            `Your class can keep practicing through ${placeDate(content.classThrough)}.`,
          ]
        : []),
      // The way back is there only while a place is free (place.ts
      // `restorePlace`), and the note may be read weeks on.
      `To take the place back while places remain, sign in and choose Take your place back: ${home(origin)}`,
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
