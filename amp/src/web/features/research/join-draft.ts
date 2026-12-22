import type { JoinApplication } from "../../../research/join-terms";
import { RESEARCH_JOIN_SLOT } from "../../lib/page-state-keys";
import { asksTeaches } from "./asks-teaches";

/** The application, held in this browser between sending it and agreeing
 * (docs/research-join.md): through account creation and the email
 * confirmation, which may open in another tab. Its answers are facts about a
 * setting (role, counts, grades, state), never a name or contact. It goes
 * once the account joins, and after 14 days. */
const KEY = RESEARCH_JOIN_SLOT;
const KEEP_MS = 14 * 86_400_000;

export function heldApplication(): JoinApplication | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const held = JSON.parse(raw) as {
      application?: JoinApplication;
      savedAt?: number;
    };
    if (
      !held.application ||
      typeof held.savedAt !== "number" ||
      Date.now() - held.savedAt > KEEP_MS
    ) {
      localStorage.removeItem(KEY);
      return null;
    }
    // The question is off: an answer kept from when it was on isn't sent.
    if (!asksTeaches()) delete held.application.teaches;
    return held.application;
  } catch (error) {
    console.warn("The held study application couldn’t be read", error);
    return null;
  }
}

export function holdApplication(application: JoinApplication) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ application, savedAt: Date.now() }),
    );
  } catch (error) {
    // Private browsing can refuse storage: this tab still has it in memory.
    console.warn(
      "The study application couldn’t be kept in this browser",
      error,
    );
  }
}

export function dropApplication() {
  try {
    localStorage.removeItem(KEY);
  } catch (error) {
    console.warn("The held study application couldn’t be cleared", error);
  }
}
