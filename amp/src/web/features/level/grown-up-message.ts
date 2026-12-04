import { publicOrigin } from "../../app/route-head";

/*
 * What "Send a link" passes on (SendLink.tsx), from the grown-up view of a
 * child's result sheet: one fixed message about AMP, for the adult holding
 * the device to send to themselves or to another adult. It carries no
 * result, no level and no name, and its link is AMP's home page with
 * nothing after it. The device sends it (a share sheet, a copy, its own
 * mail app); AMP never sees where.
 */

/** The home page, production's, whatever host the device is on. */
export const GROWN_UP_LINK = `${publicOrigin}/`;
export const GROWN_UP_SUBJECT = "AMP math practice";
export const GROWN_UP_MESSAGE =
  "AMP finds a learner’s level in each part of math and picks every next problem from it.";
/** The message with its link, as copied and as an email's body. */
export const GROWN_UP_TEXT = `${GROWN_UP_MESSAGE} ${GROWN_UP_LINK}`;
/** A draft in the device's own mail app, with no address. */
export const GROWN_UP_MAIL = `mailto:?subject=${encodeURIComponent(GROWN_UP_SUBJECT)}&body=${encodeURIComponent(GROWN_UP_TEXT)}`;
/** For a device's share sheet: the link on its own, so an app that adds it
 * to the text never shows it twice. */
export const GROWN_UP_SHARE: ShareData = {
  title: GROWN_UP_SUBJECT,
  text: GROWN_UP_MESSAGE,
  url: GROWN_UP_LINK,
};
