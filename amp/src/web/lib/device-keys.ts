/**
 * Storage keys that say who this device is, for pages that can't load the
 * app: the open library's pre-paint gate reads them (web/library-gate.ts).
 * The modules that own them (lib/student-device.ts, lib/session-hint.ts)
 * take their names from here, so a rename moves both. No imports.
 */

/** A school student's sign-in: session storage on a shared device, local
 * storage on a personal one (lib/student-device.ts). */
export const STUDENT_KEY = "amp.student";
/** Which student sign-in is this tab's: `{ student }` (a personal one, made
 * or found here), `{ student: null }` (none: an adult's tab, or signed out
 * here), or `{ student: null, load }` (none was remembered when this page
 * loaded; the next load looks again). lib/student-device.ts. */
export const TAB_KEY = "amp.tab";
/** This browser's last session check found someone signed in
 * (lib/session-hint.ts). */
export const SIGNED_IN_KEY = "amp.signed-in";
