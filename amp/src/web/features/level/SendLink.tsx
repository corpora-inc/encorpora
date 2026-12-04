import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
 * "Send a link" in the grown-up view of a child's result sheet (FirstResult
 * .tsx `GrownUpView`): one fixed message about AMP with its home page
 * (grown-up-message.ts), through the device's share sheet, or where there is
 * none, a panel with Copy and a draft in the device's own mail app. Nothing
 * is typed and nothing goes to AMP: no address, no app, no request at all,
 * and no event (a child's result sheet is a student's session, which sends
 * no funnel events: lib/analytics.ts `analyticsAllowed`). It never says
 * "Sent": AMP can't know.
 *
 * Returns the button and the panel apart, so the view puts the panel in its
 * content and the button where its actions are.
 */
export function useSendLink({
  label,
  variant = "quiet",
  className,
}: {
  label: string;
  variant?: "secondary" | "quiet";
  className?: string;
}): { button: ReactNode; panel: ReactNode } {
  const [sheet, setSheet] = useState(shareSheet);
  const [open, setOpen] = useState(false);
  const [copy, setCopy] = useState<"copied" | "selected" | null>(null);
  const panel = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // The panel opens in the view's content: bring it into view, moving the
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
      console.warn("The clipboard refused the link's message", failure);
      if (message.current) getSelection()?.selectAllChildren(message.current);
      setCopy("selected");
      return;
    }
    setCopy("copied");
  };
  const button = (
    <Button
      variant={variant}
      className={className}
      aria-expanded={sheet ? undefined : open}
      aria-controls={sheet ? undefined : panel}
      data-send-link=""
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
      {label}
    </Button>
  );
  const shown = open && (
    <div ref={panelRef} id={panel} className={styles.tell} data-send-panel="">
      <p ref={message} className={styles.tellMessage} data-send-message="">
        {GROWN_UP_TEXT}
      </p>
      <div className={styles.tellActions}>
        <Button
          variant="secondary"
          data-send-copy={copy ?? ""}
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
          data-send-mail=""
        >
          Open email
        </a>
      </div>
    </div>
  );
  return { button, panel: shown || null };
}
