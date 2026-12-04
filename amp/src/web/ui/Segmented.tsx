import {
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useFieldControl } from "./field-control";
import styles from "./Segmented.module.css";
export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  detail?: ReactNode;
  badge?: string;
};
/** A single-choice radio group drawn as equal, large segments. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  compact = false,
  dense = false,
}: {
  label: string;
  options: SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Short choices (30/45/60 min, Letter/A4): content centred in equal
   * cells, one line each, with type that steps down on the narrowest
   * phones. */
  compact?: boolean;
  /** With `compact`, for a toolbar: one 44 px line per segment. */
  dense?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // A form field's control: the field's height (ui/field-control.ts).
  const field =
    useFieldControl() &&
    compact &&
    !dense &&
    !options.some((option) => option.badge || option.detail);
  // Four or more longer names can't share a phone's width in one row: below
  // 480 px they take two rows instead of spilling over each other, in a
  // dense toolbar group as much as anywhere.
  const crowded =
    compact &&
    options.length >= 4 &&
    options.length * Math.max(...options.map((o) => o.label.length)) > 32;
  const current = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  function move(event: KeyboardEvent, index: number) {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`${styles.group} ${compact ? styles.compact : ""} ${dense ? styles.dense : ""} ${field ? styles.field : ""} ${crowded ? styles.crowded : ""}`}
      style={{ "--segments": options.length } as CSSProperties}
    >
      {options.map((option, index) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={index === current ? 0 : -1}
            disabled={disabled}
            className={styles.segment}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => move(event, index)}
          >
            <span className={styles.label}>{option.label}</span>
            {option.detail !== undefined && (
              <span className={styles.detail}>{option.detail}</span>
            )}
            {/* Badges keep one height across a group; a compact group with
                no badge draws no empty row. */}
            {(!compact || options.some((o) => o.badge)) && (
              <span className={styles.badge} aria-hidden={!option.badge}>
                {option.badge ?? "\u00a0"}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
