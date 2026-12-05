/*
 * Why this tab is signing up (program-choice.ts tells the whole arrival
 * store): the pitch's Try it free or Buy, a partner's link. Kept per tab in
 * sessionStorage, never on an address. No imports: the open library's
 * small script sets it (web/library-entry.ts).
 */

/** Global Privacy Control: a binding opt-out of sale and sharing, so no
 * campaign label is kept (lib/funded-entry.ts measurementOptOut). */
export function optedOut() {
  return (
    typeof navigator !== "undefined" &&
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true
  );
}

/** Why a visitor signs up: what they chose on the pitch (`pitch-*`, a
 * choice that survives a privacy preference), or a partner's link label
 * (measurement, dropped under GPC). parent-followup/contracts.ts
 * `signupEntrySchema` is the server's list (lib/__tests__/program-choice.test.ts
 * keeps the two equal). */
export const SIGN_UP_ENTRIES = [
  "pitch-try",
  "pitch-workbook",
  "pitch-buy",
  "openai-math-path",
  "openai-math-plans",
] as const;
export type SignUpEntry = (typeof SIGN_UP_ENTRIES)[number];
export const isSignUpEntry = (value: unknown): value is SignUpEntry =>
  SIGN_UP_ENTRIES.includes(value as SignUpEntry);
const isPitchChoice = (value: SignUpEntry) => value.startsWith("pitch-");

/** What a sign-up is for: an entry, and whether it starts the free trial
 * (an older link's `return=free-practice`, the pitch's Try it free). */
export type SignUpIntent = { entry?: SignUpEntry; free?: boolean };
const ENTRY_KEY = "amp.sign-up-entry";
let intent: SignUpIntent | undefined;

/** Why this tab is signing up ({} for nothing in particular). */
export function signUpIntent(): SignUpIntent {
  if (intent !== undefined) return intent;
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(ENTRY_KEY) ?? "{}");
    intent = pickIntent(
      kept && typeof kept === "object" ? (kept as Record<string, unknown>) : {},
    );
  } catch (error) {
    console.warn("Why this tab is signing up couldn’t be read", error);
    intent = {};
  }
  return intent;
}

function pickIntent(value: Record<string, unknown>): SignUpIntent {
  const entry =
    isSignUpEntry(value.entry) && (isPitchChoice(value.entry) || !optedOut())
      ? value.entry
      : undefined;
  return {
    ...(entry ? { entry } : {}),
    ...(value.free === true || entry === "pitch-try" ? { free: true } : {}),
  };
}

/** Sets why this tab is signing up: the pitch's Try it free or Buy, before
 * it opens sign-up at its plain address. `null` forgets it (Sign in). */
export function keepSignUpIntent(next: SignUpIntent | null) {
  intent = next ? pickIntent(next) : {};
  try {
    if (Object.keys(intent).length)
      sessionStorage.setItem(ENTRY_KEY, JSON.stringify(intent));
    else sessionStorage.removeItem(ENTRY_KEY);
  } catch (error) {
    console.warn("Why this tab is signing up lasts for this page only", error);
  }
}

/** Forgets the cached copy (tests). */
export function resetSignUpIntentForTests() {
  intent = undefined;
}
