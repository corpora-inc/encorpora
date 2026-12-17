import { ANOTHER_DEVICE } from "./Devices";

/** The button that leads to a family's live session, at rest. */
export const FAMILY_START = "Start live session";

/** What a family's live session is, said before one starts. */
export const AboutFamilySession = () => (
  <>
    <p>
      Watch from here while your kids work on other devices. To set one up, use
      “{ANOTHER_DEVICE}” under their name.
    </p>
    <ul>
      <li>See each answer, and who needs help.</li>
      <li>Stop any time, or set a length. You get a report at the end.</li>
    </ul>
  </>
);
