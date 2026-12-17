import type { AskState } from "./contract";
import { deviceHere } from "./device";

/*
 * Who a library page asks (design §4.3). Every lesson and film page carries
 * one standing pitch (library/pitch.tsx): what AMP adds to the free page,
 * its terms, and the hand-off to `/try-it`. It is part of the page, in the
 * flow, never dismissed, so it needs no memory.
 *
 * - A reader gets the pitch.
 * - A browser signed in on this device gets a plain "Practice in AMP"
 *   instead: no price, no ask.
 * - A student's device gets neither: no price, no ask. So does a browser
 *   whose storage can't be read (it errs toward a student's).
 *
 * Decided once, before first paint (web/library-gate.ts), so nothing moves.
 * The gate's budget is half a kilobyte, so this is written small.
 */

/** Who this device is (library/device.ts): a school student's or a child's
 * handed device, a browser whose last session check found someone signed
 * in, or a reader. */
export type Device = "student" | "member" | "reader";

/** What the page offers this device. */
export const askFor = (device: Device): AskState =>
  device === "student" ? "off" : device;

/** The gate's whole decision against real storage. A storage failure asks
 * nothing and logs. */
export function askGate(): AskState {
  try {
    return askFor(deviceHere());
  } catch (error) {
    console.warn("AMP library: storage", error);
    return "off";
  }
}
