import * as RadixDialog from "@radix-ui/react-dialog";
import { useRef, type ReactNode } from "react";
import styles from "./Dialog.module.css";
import { CloseControl, useLayerEscape, useLayerPanel } from "./LayerControls";
import { SheetPanel } from "./Sheet";
import { scrimRef } from "./scrim";
/** A modal reading sheet: fixed overlay, scrollable body, never moves the page. */
export function Dialog(props: DialogProps) {
  // A layer inside a layer host's one overlay (ui/LayerFrame.tsx): its
  // panel there, never a second overlay and scrim.
  const panel = useLayerPanel();
  if (panel)
    return props.open ? (
      // Its own reading body (a lesson's prose, its type and spacing).
      <SheetPanel title={props.title} bodyClass={styles.body}>
        {props.children}
      </SheetPanel>
    ) : null;
  return <ModalDialog {...props} />;
}
type DialogProps = Parameters<typeof ModalDialog>[0];

function ModalDialog({
  open,
  onOpenChange,
  title,
  children,
  onCloseAutoFocus,
  aboveNavigation = false,
  fullOnPhone = false,
  tall = false,
  wide = false,
  compactHeader = false,
  initialFocus,
  container,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  onCloseAutoFocus?: (event: Event) => void;
  aboveNavigation?: boolean;
  /** At 390 px and below the sheet fills the screen, with its own close. */
  fullOnPhone?: boolean;
  /** Content that arrives after it opens and is longer than the screen (a
   * lesson): the sheet is its full height from the start, so nothing moves
   * when it lands. */
  tall?: boolean;
  /** A reading sheet with figures (a lesson): wider on a desktop, its prose
   * still at a reading measure. */
  wide?: boolean;
  /** The layer under this one. Close returns to that layer. */
  back?: string;
  /** One compact title row for a reading sheet. */
  compactHeader?: boolean;
  /** A selector inside the sheet to focus, and bring into view, on open (a
   * picker's chosen tile) in place of the first control. */
  initialFocus?: string;
  /** Where the sheet opens, in place of the page's body: a screen of its
   * own (a game's, turned on an upright phone) keeps it inside. */
  container?: HTMLElement | null;
}) {
  const opener = useRef<HTMLElement | null>(null);
  const escape = useLayerEscape();
  const content = useRef<HTMLDivElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal {...(container ? { container } : {})}>
        <RadixDialog.Overlay
          className={`${styles.overlay} ${aboveNavigation ? styles.aboveNavigation : ""}`}
          data-scrim=""
          ref={scrimRef}
        />
        <RadixDialog.Content
          className={`${styles.content} ${aboveNavigation ? styles.aboveNavigation : ""} ${fullOnPhone ? styles.fullOnPhone : ""} ${tall ? styles.tall : ""} ${wide ? styles.wide : ""}`}
          aria-describedby={undefined}
          onEscapeKeyDown={escape}
          // Focus goes back to what opened it, as a sheet's does, also when
          // it closes by its address (a layer popped by Back).
          ref={content}
          onOpenAutoFocus={(event) => {
            opener.current = document.activeElement as HTMLElement | null;
            const target = initialFocus
              ? content.current?.querySelector<HTMLElement>(initialFocus)
              : null;
            if (!target) return;
            event.preventDefault();
            target.focus();
            target.scrollIntoView({ block: "nearest" });
          }}
          onCloseAutoFocus={(event) => {
            onCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            event.preventDefault();
            const target = opener.current;
            if (target?.isConnected && target !== document.body)
              target.focus({ preventScroll: true });
          }}
        >
          <header
            className={`${styles.header} ${compactHeader ? styles.compact : ""}`}
          >
            <RadixDialog.Title className={styles.title}>
              {title}
            </RadixDialog.Title>
            <CloseControl />
          </header>
          <div className={styles.body} data-layer-body="">
            {children}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
