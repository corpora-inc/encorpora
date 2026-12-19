import { useState } from "react";
import { signOut } from "../../auth";
import { useAccountOnHand } from "../../lib/session";
import { handedStudentDevice, studentSession } from "../../lib/student-device";
import { FamilyWayHome } from "../practice/HandedHome";
import styles from "./SessionMark.module.css";

/** Whose school session this is, and the way out, at the bar's end: staff
 * signed in through their school (Clever), whose school computer is shared,
 * see their name and Sign out there. A student's name is the bar's own
 * (beside the logo) and their Sign out is the menu's last row, alone
 * (founder, 2026-12-18): Sign out in the bar read as the way back to
 * practice. A device a parent handed to their child keeps its way home.
 * Other adults' bars are unchanged. */
export function SessionMark({ named }: { named?: string | null }) {
  const account = useAccountOnHand();
  const [busy, setBusy] = useState(false);
  // A handed device's way home holds its place from the first paint,
  // before (or without) the child's account: their session is on this
  // device already.
  const student = !!studentSession();
  const kind = account?.account.kind ?? (student ? "student" : undefined);
  if (kind === "student")
    return handedStudentDevice() ? <FamilyWayHome inBar /> : null;
  if (kind !== "provider") return null;
  const name = account?.account.displayName;
  // Named once: not again when the bar already shows it at the start.
  const shown = name && name !== named ? name : null;
  return (
    <div className={styles.mark} data-session-mark={kind}>
      {shown && (
        <span className={styles.name} title={shown} data-session-name="">
          {shown}
        </span>
      )}
      <button
        type="button"
        className={styles.signOut}
        aria-label={name ? `Sign out ${name}` : "Sign out"}
        title={name ? `Sign out ${name}` : "Sign out"}
        disabled={busy}
        aria-busy={busy || undefined}
        data-session-sign-out=""
        onClick={() => {
          setBusy(true);
          void signOut().catch((failure) => {
            console.error("Sign out did not finish", failure);
            setBusy(false);
          });
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H10" />
        </svg>
        <span className={styles.label}>Sign out</span>
      </button>
    </div>
  );
}
