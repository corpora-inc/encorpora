import * as Popover from "@radix-ui/react-popover";
import { useId, useRef, useState } from "react";
import { birthYears } from "../lib/birth-years";
import { TilePicker } from "./TileChoice";
import { Button, buttonClass } from "./Button";
import { TextField } from "./TextField";
import { usePopover } from "./popover-owner";
import styles from "./YearField.module.css";
import { Form } from "./Form";

/**
 * A birth year, everywhere the app asks for one: adding a child, a child's
 * settings, a family's setup, an approval, keeping a visit, and an adult's
 * own start in Account. The field (the same field style as a text field
 * beside it, tokens.css --field-*, with ui/DatePicker's calendar mark), or a
 * secondary button where a row offers "Change birth year" (`button`), opens
 * the year tiles in a list anchored to it, as ui/Select opens its choices:
 * below it or above it, whichever has room, shifted to stay on screen, its
 * own scrolling when the room is short. Nothing dims and nothing moves.
 *
 * The tiles are a listbox (ui/TilePicker): arrows and typing move, Enter or
 * Space chooses, which closes the list and returns focus to the trigger,
 * which reads the year. Escape closes it the same way; a press outside, a
 * scroll or resize close it where focus went. "Earlier year…" (and four
 * typed digits outside the tiles) turns the list into an exact year's entry,
 * which stays open while a phone's keyboard comes and goes. It is one of
 * the app's popovers (`popover-owner`), portalled so a sheet's scrolling
 * body never clips it, and inside a native dialog it opens in that dialog's
 * top layer.
 */
export function YearField({
  value,
  onChange,
  label,
  placeholder = "Birth year",
  disabled = false,
  invalid = false,
  adult = false,
  earlier = false,
  youngest = 4,
  count = 16,
  button,
  busy = false,
}: {
  value: string;
  onChange: (year: string) => void;
  /** Names the field and its list for a screen reader: "Birth year, Child 2". */
  label: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Offer "Adult" before the school years. */
  adult?: boolean;
  /** Enter an exact birth year outside the quick school-year choices. */
  earlier?: boolean;
  /** The youngest age offered, and how many years: the tiles run oldest
   * first to `youngest` years ago (lib/birth-years.ts). */
  youngest?: number;
  count?: number;
  /** A secondary button with these words opens the years, in place of the
   * field ("Change birth year"). */
  button?: string;
  /** The year chosen is being saved: the trigger waits. */
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [entering, setEntering] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // A native dialog is the top layer: the list opens inside it.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const now = new Date().getFullYear();
  const years = birthYears(count, youngest);
  const adultYear = now - 25;
  const shown =
    value === ""
      ? null
      : adult && Number(value) === adultYear
        ? "Adult"
        : value;
  const show = (next: boolean) => {
    if (next) {
      setHost(trigger.current?.closest("dialog") ?? null);
      setEntering(earlier && !!value && Number(value) < years[0]!);
      setTyped(value);
      setError("");
    }
    setOpen(next);
  };
  /** Chosen, or Escape: closed, focus on the trigger in the same frame. */
  const settle = () => {
    trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  };
  const choose = (year: string) => {
    onChange(year);
    settle();
  };
  usePopover(open, {
    contains: (node) =>
      !!panel.current?.contains(node) || !!trigger.current?.contains(node),
    anchor: () => trigger.current,
    close: (reason) => (reason === "escape" ? settle() : setOpen(false)),
    // Typing an exact year: a phone's keyboard resizes and scrolls the page.
    keepOnScroll: () => entering,
  });
  const name = shown && !button ? `${label}: ${shown}` : label;
  return (
    <Popover.Root open={open} onOpenChange={show}>
      <Popover.Trigger asChild>
        <button
          type="button"
          ref={trigger}
          className={button ? buttonClass("secondary") : styles.field}
          aria-label={button ? undefined : name}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open && !entering ? listId : undefined}
          aria-invalid={invalid || undefined}
          aria-busy={busy || undefined}
          data-empty={shown || button ? undefined : ""}
          data-year-field=""
          disabled={disabled || busy}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              show(true);
            }
          }}
        >
          {button ?? (
            <>
              <span>{shown ?? placeholder}</span>
              {/* The calendar of ui/DatePicker: a year is a date, chosen
                  from the tiles it opens. */}
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 5.5h12v11H4v-11Zm0 3.5h12M7.5 3v3.5M12.5 3v3.5" />
              </svg>
            </>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={host ?? undefined}>
        <Popover.Content
          ref={panel}
          // The years are the listbox, named by `label`; this is its frame.
          role="presentation"
          className={styles.popover}
          data-year-list=""
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            // The years take focus, the chosen one (else the first) active;
            // an exact year's entry focuses its own field.
            panel.current
              ?.querySelector<HTMLElement>('[role="listbox"]')
              ?.focus({ preventScroll: true });
          }}
          // Focus has gone where it belongs already (`settle`); Radix's own
          // return would scroll the page to the trigger.
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {entering ? (
            <Form
              className={styles.earlier}
              onSubmit={(event) => {
                event.preventDefault();
                // Inside a page's form (a family's setup), never its submit.
                event.stopPropagation();
                const year = Number(typed);
                if (!/^\d{4}$/.test(typed) || year < 1900 || year > now - 2) {
                  setError(`Enter a year from 1900 to ${now - 2}.`);
                  return;
                }
                choose(String(year));
              }}
            >
              <TextField
                label="Birth year"
                autoFocus
                value={typed}
                inputMode="numeric"
                maxLength={4}
                error={error}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setError("");
                }}
              />
              <Button type="submit" variant="primary">
                Use this year
              </Button>
            </Form>
          ) : (
            <>
              <TilePicker
                id={listId}
                label={label}
                // Oldest first: "Adult" leads, then the years in reading order.
                tiles={[
                  ...(adult
                    ? [
                        {
                          value: adultYear,
                          label: "Adult",
                          span: "row" as const,
                        },
                      ]
                    : []),
                  ...years.map((year) => ({
                    value: year,
                    label: String(year),
                  })),
                ]}
                value={value ? Number(value) : null}
                onChange={(year) => choose(String(year))}
                columns={{ narrow: 4, wide: 4 }}
                onTypeUnmatched={
                  earlier
                    ? (year) => {
                        setTyped(year);
                        setError("");
                        setEntering(true);
                      }
                    : undefined
                }
              />
              {earlier && (
                <Button
                  variant="quiet"
                  className={styles.otherYear}
                  onClick={() => setEntering(true)}
                >
                  Earlier year…
                </Button>
              )}
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
