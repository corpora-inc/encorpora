import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { buttonClass } from "./Button";
import { useCopy } from "./copy";
import styles from "./CopyButton.module.css";
import { usePopover } from "./popover-owner";
import { TextField } from "./TextField";

/** The one copy control (a link, a code, an address): copies, says so where
 * the button is, and never moves. `primary` when copying is the step's one
 * action. If the clipboard refuses, the text opens over the page under the
 * button, selected, so it can still be copied by hand: one of the app's
 * popovers (`popover-owner`), so a press outside, a scroll or Escape closes
 * it, and nothing on the page moves for it. */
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
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [byHand, setByHand] = useState(false);
  const [place, setPlace] = useState<{ x: number; y: number } | null>(null);
  usePopover(byHand, {
    contains: (node) =>
      !!button.current?.contains(node) || !!panel.current?.contains(node),
    anchor: () => button.current,
    close: (reason) => {
      // Escape, or focus inside: back to the button, never the page's top.
      if (
        reason === "escape" ||
        panel.current?.contains(document.activeElement)
      )
        button.current?.focus({ preventScroll: true });
      setByHand(false);
    },
  });
  // Placed before paint: under the button, or over it, wherever it fits.
  useLayoutEffect(() => {
    const element = panel.current;
    const from = button.current;
    if (!byHand || !element || !from) return setPlace(null);
    const gap = 8;
    const edge = 8;
    const box = from.getBoundingClientRect();
    // Measured at left 0, top 0: where its containing block starts on the
    // screen. In a dialog that is the dialog (it is transformed to its
    // place), not the window.
    const { left, top, width, height } = element.getBoundingClientRect();
    const below = box.bottom + gap;
    const above = box.top - gap - height;
    setPlace({
      x: Math.max(edge, Math.min(box.left, innerWidth - edge - width)) - left,
      y:
        (below + height <= innerHeight - edge
          ? below
          : above >= edge
            ? above
            : Math.max(edge, innerHeight - edge - height)) - top,
    });
  }, [byHand]);
  // Once placed (a hidden field takes no focus), the text is selected.
  const placed = place !== null;
  useEffect(() => {
    if (byHand && placed)
      panel.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [byHand, placed]);
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-controls={byHand ? id : undefined}
        className={`${primary ? buttonClass("primary", styles.primary) : styles.copy} ${className ?? ""}`}
        data-done={done === "copied" ? "copied" : undefined}
        data-share-url={shareUrl}
        onClick={() => void copy(text).then((took) => setByHand(!took))}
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
      {byHand && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label="Copy it by hand"
          className={styles.byHand}
          data-copy-by-hand=""
          style={{
            left: place?.x ?? 0,
            top: place?.y ?? 0,
            visibility: place ? undefined : "hidden",
          }}
        >
          <TextField
            label="Select it and copy"
            readOnly
            value={text}
            onFocus={(event) => event.target.select()}
          />
        </div>
      )}
    </>
  );
}
