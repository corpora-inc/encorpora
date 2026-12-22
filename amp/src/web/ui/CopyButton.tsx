import type { ReactNode } from "react";
import { buttonClass } from "./Button";
import { useCopy } from "./copy";
import styles from "./CopyButton.module.css";
import { TextField } from "./TextField";

/** The one copy control (a link, a code, an address): copies, says so where
 * the button is, and never moves. `primary` when copying is the step's one
 * action. If the clipboard refuses, the text appears beside it, selected on
 * focus, so it can still be copied by hand. */
export function CopyButton({
  text,
  label,
  copied = "Copied",
  className,
  icon,
  primary = false,
  shareUrl,
}: {
  text: string;
  label: string;
  copied?: string;
  className?: string;
  /** A glyph before the words, kept through Copied. */
  icon?: ReactNode;
  primary?: boolean;
  /** The link this copies, kept on the button for assistive tools and tests. */
  shareUrl?: string;
}) {
  const { copy, done } = useCopy("the copy");
  return (
    <>
      <button
        type="button"
        className={`${primary ? buttonClass("primary", styles.primary) : styles.copy} ${className ?? ""}`}
        data-done={done === "copied" ? "copied" : undefined}
        data-share-url={shareUrl}
        onClick={() => void copy(text)}
      >
        <span className={styles.sizer} aria-hidden="true">
          {icon}
          {label.length > copied.length ? label : copied}
        </span>
        <span className={styles.text}>
          {icon}
          <span aria-live="polite">{done === "copied" ? copied : label}</span>
        </span>
      </button>
      {done === "refused" && (
        <TextField
          label="Select it and copy"
          readOnly
          value={text}
          onFocus={(event) => event.target.select()}
        />
      )}
    </>
  );
}
