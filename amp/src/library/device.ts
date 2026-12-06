import {
  SIGNED_IN_KEY,
  STUDENT_KEY,
  TAB_KEY,
} from "../web/lib/device-keys";
import type { Device } from "./ask-rule";

/*
 * Who this device is, as a library page can tell without the app or a
 * request: its storage keys only (web/lib/device-keys.ts). It errs toward
 * a student's device, which only hides the ask and stops measurement. Kept
 * small: the pre-paint gate runs it.
 */
/** Throws where storage can't be read; the caller treats that as a
 * student's device. */
export function deviceHere(): Device {
  // The app's `isStudentDevice`, from its keys: a sign-in held in this tab
  // or remembered by the browser, or a tab that is a student's (`amp.tab`
  // holds `{"student":{…}}`; an adult's holds `"student":null`).
  return sessionStorage.getItem(STUDENT_KEY) ||
    localStorage.getItem(STUDENT_KEY) ||
    /"student":\{/.test(sessionStorage.getItem(TAB_KEY)!)
    ? "student"
    : localStorage.getItem(SIGNED_IN_KEY) === "1"
      ? "member"
      : "reader";
}

/** A student's device, or one whose storage can't be read. */
export function studentDevice(): boolean {
  try {
    return deviceHere() === "student";
  } catch (error) {
    console.warn("AMP library: storage", error);
    return true;
  }
}
