import {
  ASK_QUIET_DAYS,
  LIBRARY_STORAGE_KEY,
  type AskState,
} from "./contract";
import { deviceHere } from "./device";

/*
 * The library's one ask, and when it shows (design §4.3, "occasional"). The
 * library asks for answering, never paying: its card leads to `/try-it`.
 *
 * - At most one page a day: the first library page this browser opens that
 *   day. A reload of that page keeps it.
 * - "Not now" quiets it for ASK_QUIET_DAYS days.
 * - Never on a student's device, never as an ask to a signed-in session
 *   (they get a plain link instead), never when storage can't be read.
 *
 * Its memory (`amp.library`) is this browser's alone and is never sent. It
 * is separate from the app's `amp.asks`, which is keyed by account and
 * holds the app's asks to buy.
 *
 * Decided once, before first paint (web/library-gate.ts), so nothing moves.
 * The gate's budget is half a kilobyte, so this is written small.
 */

/** Days are local day numbers (`localDayNumber`): whole days since 1970 in
 * this browser's time zone, so "Not now" is plain addition. */
export type AskMemory = {
  /** The day the card last showed. */
  shownDay?: number;
  /** The page it showed on that day: a reload there keeps it. */
  shownPath?: string;
  /** No card before this day ("Not now"). */
  quietUntil?: number;
};

/** This browser's local day, as a number: whole days since 1970-01-01. */
export const localDayNumber = (at = new Date()) =>
  Math.floor((+at - at.getTimezoneOffset() * 60_000) / 86_400_000);

/** Who this device is (library/device.ts): a school student's or a child's
 * handed device, a browser whose last session check found someone signed
 * in, or a reader. */
export type Device = "student" | "member" | "reader";

/** What the slot shows on this page today. */
export function decideAsk(
  memory: AskMemory,
  device: Device,
  today: number,
  path: string,
): AskState {
  return device === "member"
    ? "member"
    : device === "student" ||
        (memory.quietUntil ?? 0) > today ||
        (memory.shownDay === today && memory.shownPath !== path)
      ? "off"
      : "card";
}

/** The memory in storage. Storage that throws, or text that isn't JSON,
 * throws: the caller logs it and asks nothing (asking less is the safe
 * side). Anything else it holds reads as missing fields. */
export const readAskMemory = (storage: Pick<Storage, "getItem">): AskMemory =>
  (JSON.parse(storage.getItem(LIBRARY_STORAGE_KEY)!) as AskMemory | null) ?? {};

/** The gate's whole decision against real storage: read, decide, and
 * remember a card shown. A storage failure hides the card and logs. */
export function askGate(path: string, now?: Date): AskState {
  try {
    // Inside the try: even reaching `localStorage` can throw.
    const storage = localStorage;
    const device = deviceHere();
    const memory = readAskMemory(storage);
    const today = localDayNumber(now);
    const state = decideAsk(memory, device, today, path);
    if (state === "card")
      storage.setItem(
        LIBRARY_STORAGE_KEY,
        JSON.stringify({ ...memory, shownDay: today, shownPath: path }),
      );
    return state;
  } catch (error) {
    // Named by the memory it couldn't use.
    console.warn(LIBRARY_STORAGE_KEY, error);
    return "off";
  }
}

/** "Not now": the card stays quiet for ASK_QUIET_DAYS days. Returns
 * whether that was kept. */
export function dismissAsk(now = new Date()): boolean {
  try {
    const storage = localStorage;
    storage.setItem(
      LIBRARY_STORAGE_KEY,
      JSON.stringify({
        ...readAskMemory(storage),
        quietUntil: localDayNumber(now) + ASK_QUIET_DAYS,
      }),
    );
    return true;
  } catch (error) {
    console.warn("AMP library: “Not now” wasn’t kept", error);
    return false;
  }
}
