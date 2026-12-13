import { VISIT_ANSWERS } from "../../../learning/visit-start";
import { fetchAuthConfig } from "../../auth-config";
import { track } from "../../lib/analytics";
import { keepSignUpIntent } from "../../lib/program-choice";
import { visitAvailable } from "../pitch/visit-available";
import { heldVisit } from "./visit-store";

/**
 * Where a signed-out arrival at `/try-it` belongs, decided before the screen
 * loads: its problems where this server takes answers before an account
 * (`AMP_VISITS=on`), else sign-up, the free account first, as Try it free
 * was before 2026-12-05. The open library's Try it free and older links come
 * here; the sign-in configuration the app reads as it starts says which.
 *
 * A browser holding a finished visit sees its result either way, and keeps
 * it with the new account. One part-way goes to sign-up, and the new account
 * keeps its answers ("Who answered these?", KeepVisit.tsx).
 *
 * A preload (the pitch loads `/try-it` ahead while idle) decides the same
 * and records nothing: no `visit_unavailable`, no reason to sign up, until
 * someone actually arrives.
 */
export async function tryItEntry({
  preload = false,
}: { preload?: boolean } = {}): Promise<"try" | "sign-up"> {
  const held = heldVisit();
  if (held && held.entries.length >= VISIT_ANSWERS) return "try";
  // The sign-in configuration carries the answer (auth-config.ts); without
  // it, `/api/v1/visit` is asked.
  await fetchAuthConfig().catch((error: unknown) =>
    console.warn(
      "`/try-it` asks about visits without the configuration",
      error,
    ),
  );
  const answer = await visitAvailable();
  if (answer.available) return "try";
  if (preload) return "sign-up";
  track("visit_unavailable", { reason: answer.reason });
  keepSignUpIntent({ entry: "pitch-try" });
  return "sign-up";
}
