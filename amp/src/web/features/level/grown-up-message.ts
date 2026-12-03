import { publicOrigin } from "../../app/route-head";

/*
 * What "Tell a grown-up" passes on (GrownUpSlot.tsx): one fixed message in
 * the learner's voice, for whoever they choose (a parent, a grandparent, a
 * teacher, a tutor). It carries no result, no level and no name, and its
 * link is AMP's home page with nothing after it. The child's own device
 * sends it (a share sheet, a copy, their mail app); AMP never sees where.
 */

/** The home page, production's, whatever host the child is on. */
export const GROWN_UP_LINK = `${publicOrigin}/`;
export const GROWN_UP_SUBJECT = "Practicing math on AMP";
export const GROWN_UP_MESSAGE =
  "I’m practicing math on AMP. Can we look at it together?";
/** The message with its link, as copied and as an email's body. */
export const GROWN_UP_TEXT = `${GROWN_UP_MESSAGE} ${GROWN_UP_LINK}`;
/** A draft in the child's own mail app, with no address. */
export const GROWN_UP_MAIL = `mailto:?subject=${encodeURIComponent(GROWN_UP_SUBJECT)}&body=${encodeURIComponent(GROWN_UP_TEXT)}`;
/** For a device's share sheet: the link on its own, so an app that adds it
 * to the text never shows it twice. */
export const GROWN_UP_SHARE: ShareData = {
  title: GROWN_UP_SUBJECT,
  text: GROWN_UP_MESSAGE,
  url: GROWN_UP_LINK,
};
