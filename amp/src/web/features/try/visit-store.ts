import {
  isVisitStart,
  VISIT_ANSWERS,
  VISIT_DAYS,
  type VisitStart,
} from "../../../learning/visit-start";
import { VISIT_SLOT } from "../../lib/page-state-keys";

/*
 * A visit's answers, in this browser only (docs/parent-signup.md, "Answering
 * before an account"): where it started, the visit's name, each answer as
 * the server signed it, and the problem on screen. Nothing here identifies
 * anyone. It goes when the visit is kept, started over or 14 days old, and
 * when an existing account signs in here.
 *
 * No imports beyond the shared visit facts: the light pitch reads it too.
 */

const KEY = VISIT_SLOT;

/** One answer as the server signed it, with its problem sealed. */
export type VisitEntry = {
  problem: string;
  digest: string;
  record: string;
  mac: string;
};
export type HeldVisit = {
  start: VisitStart;
  /** The server's name for the visit, with when it began. */
  nonce: string;
  entries: VisitEntry[];
  /** The problem on screen, unanswered: as served, and sealed. */
  open: { served: unknown; sealed: string; index: number } | null;
  /** The problem its result named, sealed: practice opens on it once kept. */
  next?: string;
};

const began = (nonce: string) => parseInt(nonce.split(".")[1] ?? "", 36) * 1000;
const expired = (nonce: string, now: number) => {
  const at = began(nonce);
  return !Number.isFinite(at) || now - at > VISIT_DAYS * 86_400_000;
};
const isEntry = (value: unknown): value is VisitEntry => {
  const entry = value as Partial<VisitEntry> | null;
  return (
    !!entry &&
    typeof entry.problem === "string" &&
    typeof entry.digest === "string" &&
    typeof entry.record === "string" &&
    typeof entry.mac === "string"
  );
};

/** The visit this browser holds, if any and not past its days. */
export function heldVisit(now = Date.now()): HeldVisit | null {
  let text: string | null;
  try {
    text = localStorage.getItem(KEY);
  } catch (error) {
    console.warn("This browser's storage can't be read", error);
    return null;
  }
  if (!text) return null;
  try {
    const visit = JSON.parse(text) as Partial<HeldVisit>;
    if (
      !isVisitStart(visit.start) ||
      typeof visit.nonce !== "string" ||
      !Array.isArray(visit.entries) ||
      !visit.entries.every(isEntry) ||
      visit.entries.length > VISIT_ANSWERS
    )
      throw new Error("Not a visit");
    if (expired(visit.nonce, now)) {
      clearVisit();
      return null;
    }
    return {
      start: visit.start,
      nonce: visit.nonce,
      entries: visit.entries,
      open: visit.open ?? null,
      ...(typeof visit.next === "string" ? { next: visit.next } : {}),
    };
  } catch (error) {
    console.warn("A stored visit couldn't be read; it is cleared", error);
    clearVisit();
    return null;
  }
}

export function holdVisit(visit: HeldVisit) {
  try {
    localStorage.setItem(KEY, JSON.stringify(visit));
  } catch (error) {
    // Practice goes on in this page; a reload starts over.
    console.error("The visit couldn't be saved in this browser", error);
  }
}

export function clearVisit() {
  try {
    localStorage.removeItem(KEY);
  } catch (error) {
    console.warn("A stored visit couldn't be cleared", error);
  }
}

/** What the pitch says to a visitor who comes back: how far they got. */
export function visitPresence(now = Date.now()) {
  const visit = heldVisit(now);
  if (!visit || (!visit.entries.length && !visit.open)) return null;
  return {
    answered: visit.entries.length,
    done: visit.entries.length >= VISIT_ANSWERS,
    /** Each answer, right or not, as the server signed it. */
    right: visit.entries.map(answeredRight),
  };
}

/** Whether an answer was right, from its signed record. A record that can't
 * be read shows as not right; the server checks every record when kept. */
function answeredRight(entry: VisitEntry) {
  try {
    return (JSON.parse(entry.record) as { correct?: unknown }).correct === true;
  } catch (error) {
    console.warn("A stored answer's record couldn't be read", error);
    return false;
  }
}
