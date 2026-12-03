import { useEffect, useId, useRef, useState } from "react";
import type { Checkpoint } from "../../../learning/checkpoints";
import { buttonClass, Button } from "../../ui/Button";
import {
  GROWN_UP_MAIL,
  GROWN_UP_SHARE,
  GROWN_UP_TEXT,
} from "./grown-up-message";
import styles from "./FirstResult.module.css";

/** Whether this browser has a share sheet that takes the message. */
const shareSheet = () =>
  typeof navigator !== "undefined" &&
  typeof navigator.share === "function" &&
  (navigator.canShare?.(GROWN_UP_SHARE) ?? true);

/** Copy's three words, stacked in one cell: the widest holds its size, so
 * the button never moves when its word changes. */
const COPY_WORDS = [
  [null, "Copy"],
  ["copied", "Copied."],
  ["selected", "Selected."],
] as const;

/**
 * The child's view's one place beside "Show a grown-up", on the first
 * result and at each checkpoint (`at`): "Tell a grown-up", for the grown-up
 * who isn't in the room. It passes on one fixed message with AMP's home
 * page (grown-up-message.ts), through the device's share sheet, or where
 * there is none, a panel here with Copy and a draft in the child's own mail
 * app. The child types nothing and nothing goes to AMP: no address, no
 * app, no request at all, and no event: a child's practice runs in a
 * student's session (a device handed over, or their own), which sends no
 * funnel events (lib/analytics.ts `analyticsAllowed`). No
 * price, and it never says "Sent": AMP can't know. Only a child's view
 * renders it (FirstResult.tsx: `viewer` "child"); a school class's student
 * has no result sheet, so never sees it.
 * Its copy is its own, not the school screens' CopyButton: that would put a
 * shared chunk's names in the app's entry.
 */
export function GrownUpSlot(_: { learnerId: string; at?: Checkpoint }) {
  const [sheet, setSheet] = useState(shareSheet);
  const [open, setOpen] = useState(false);
  const [copy, setCopy] = useState<"copied" | "selected" | null>(null);
  const panel = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // The panel opens under the actions: bring it into view, moving the
    // sheet's scroll only as far as it needs.
    if (open) panelRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);
  useEffect(() => {
    if (copy !== "copied") return;
    const done = setTimeout(() => setCopy(null), 2400);
    return () => clearTimeout(done);
  }, [copy]);
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(GROWN_UP_TEXT);
    } catch (failure) {
      // The message is selected instead, to copy by hand.
      console.warn("The clipboard refused the grown-up's message", failure);
      if (message.current) getSelection()?.selectAllChildren(message.current);
      setCopy("selected");
      return;
    }
    setCopy("copied");
  };
  return (
    <>
      <Button
        variant="quiet"
        className={styles.grownUp}
        aria-expanded={sheet ? undefined : open}
        aria-controls={sheet ? undefined : panel}
        data-tell-grown-up=""
        onClick={() => {
          if (!sheet) return setOpen((now) => !now);
          // Whatever the sheet did, AMP says nothing after it.
          navigator.share(GROWN_UP_SHARE).catch((error: unknown) => {
            // Closing the sheet is a choice: nothing to say, nothing moves.
            if ((error as Error)?.name === "AbortError") return;
            // A sheet that won't open: the panel, from now on.
            console.error("The share sheet didn’t open", error);
            setSheet(false);
            setOpen(true);
          });
        }}
      >
        Tell a grown-up
      </Button>
      {open && (
        <div
          ref={panelRef}
          id={panel}
          className={styles.tell}
          data-tell-panel=""
        >
          <p ref={message} className={styles.tellMessage} data-tell-message="">
            {GROWN_UP_TEXT}
          </p>
          <div className={styles.tellActions}>
            <Button
              variant="secondary"
              data-tell-copy={copy ?? ""}
              onClick={() => void copyText()}
            >
              <span className={styles.tellWords}>
                {COPY_WORDS.map(([state, word]) => (
                  <span
                    key={word}
                    data-shown={copy === state || undefined}
                    aria-hidden={copy !== state || undefined}
                  >
                    {word}
                  </span>
                ))}
              </span>
            </Button>
            {/* What the copy did, said once to a screen reader. */}
            <span className={styles.srOnly} role="status">
              {copy === "copied"
                ? "Message copied"
                : copy === "selected"
                  ? "Message selected. Copy it."
                  : ""}
            </span>
            <a
              className={buttonClass("secondary")}
              href={GROWN_UP_MAIL}
              data-tell-mail=""
            >
              Open email
            </a>
          </div>
        </div>
      )}
    </>
  );
}
