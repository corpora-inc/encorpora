import * as Popover from "@radix-ui/react-popover";
import { useRef, useState, type ReactNode } from "react";
import { buttonClass } from "./Button";
import { useCopy } from "./copy";
import styles from "./CopyButton.module.css";
import { usePopover } from "./popover-owner";
import { TextField } from "./TextField";

/** The one copy control (a link, a code, an address): copies, says so where
 * the button is, and never moves. `primary` when copying is the step's one
 * action. If the clipboard refuses, the text opens over the page under the
 * button, selected, so it can still be copied by hand, and nothing on the
 * page moves for it. It opens as ui/Select's list does: a Radix Popover
 * anchored to the button, portalled so a dialog's body never clips it, and
 * one of the app's popovers (`popover-owner`), so a press outside, a scroll
 * or Escape closes it. */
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
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [byHand, setByHand] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  /** Closed, with focus back on the button (never the page's top). */
  const settle = () => {
    button.current?.focus({ preventScroll: true });
    setByHand(false);
  };
  usePopover(byHand, {
    contains: (node) =>
      !!button.current?.contains(node) || !!panel.current?.contains(node),
    anchor: () => button.current,
    close: (reason) =>
      reason === "escape" || panel.current?.contains(document.activeElement)
        ? settle()
        : setByHand(false),
  });
  return (
    <Popover.Root
      open={byHand}
      onOpenChange={(open) => {
        if (!open) setByHand(false);
      }}
    >
      <Popover.Anchor asChild>
        <button
          ref={button}
          type="button"
          className={`${primary ? buttonClass("primary", styles.primary) : styles.copy} ${className ?? ""}`}
          data-done={done === "copied" ? "copied" : undefined}
          data-share-url={shareUrl}
          onClick={() =>
            void copy(text).then((took) => {
              if (!took) setHost(button.current?.closest("dialog") ?? null);
              setByHand(!took);
            })
          }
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
      </Popover.Anchor>
      <Popover.Portal container={host ?? undefined}>
        <Popover.Content
          ref={panel}
          className={styles.byHand}
          aria-label="Copy it by hand"
          data-copy-by-hand=""
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={8}
          // The text is selected as it opens (the field selects on focus).
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            panel.current
              ?.querySelector("input")
              ?.focus({ preventScroll: true });
          }}
          // Focus has gone where it belongs already (`settle`).
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            event.preventDefault();
            settle();
          }}
        >
          <TextField
            label="Select it and copy"
            readOnly
            value={text}
            onFocus={(event) => event.target.select()}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
