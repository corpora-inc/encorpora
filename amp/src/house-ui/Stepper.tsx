// Generated from ui/parts/src/Stepper.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type MouseEvent, useId } from "react";

/** A number chosen in steps: less, the number, more (styles/stepper.css).
 *  - The number is the one stop for a keyboard: the arrows step, Page Up and Page Down take four steps, Home and End go to the limits.
 *  - The two buttons are for a finger, 44 px each way. They do not move as the number changes: it keeps the width of its widest value.
 *    A press on one does not take the focus from where it is.
 *  - At a limit a button stays where it is and reads as off; pressing it does nothing. It is never removed, so a finger that is tapping does not
 *    fall through to what is under it.
 *  - A screen reader hears the label, the number as `format` writes it, and the limits. */
export function Stepper({ label, hideLabel = false, value, onChange, min, max, step = 1, format = String, less, more, className }: {
  label: string; /** The label is for a screen reader only. */ hideLabel?: boolean | undefined; value: number; onChange: (value: number) => void; min: number; max: number; step?: number | undefined;
  /** The number as it is shown and read: `(n) => n + " W"`. */ format?: ((value: number) => string) | undefined;
  /** What a screen reader calls the two buttons. Default: "Less: " and "More: " before the label. */ less?: string | undefined; more?: string | undefined; className?: string | undefined }) {
  const name = useId();
  // The values are `min`, `min + step`, and so on, and `max`. A value off that grid steps onto it; a step of 0.1 gives 0.3, not 0.30000000000000004.
  const places = Math.max(...[step, min].map((n) => (String(n).split(".")[1] ?? "").length));
  const set = (next: number) => {
    const kept = Number(Math.min(max, Math.max(min, next)).toFixed(places));
    if (kept !== value) onChange(kept);
  };
  const by = (steps: number) => {
    const at = (value - min) / step;
    set(min + (steps > 0 ? Math.floor(at + 1e-9) : Math.ceil(at - 1e-9)) * step + steps * step);
  };
  const wide = Math.max(format(min).length, format(max).length);
  // A press on a button leaves the focus where it was: on the number, so the arrows go on from there, or in a field, so its keyboard stays up.
  const keep = (e: MouseEvent) => e.preventDefault();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of three controls, not a form's fieldset
    <div data-ui="stepper" className={className} role="group" aria-labelledby={name}>
      <span id={name} data-ui={hideLabel ? "field-label unseen" : "field-label"}>{label}</span>
      <div data-ui="stepper-row">
        <button type="button" data-ui="stepper-step" tabIndex={-1} onMouseDown={keep} aria-label={less ?? `Less: ${label}`} aria-disabled={value <= min || undefined} onClick={() => by(-1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9" /></svg>
        </button>
        <span data-ui="stepper-value" style={{ minWidth: `max(${wide + 2}ch, var(--ui-target))` }} role="spinbutton" tabIndex={0} aria-labelledby={name} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={format(value)}
          onKeyDown={(e) => {
            const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 4, PageDown: -4 }[e.key];
            if (steps === undefined && e.key !== "Home" && e.key !== "End") return;
            e.preventDefault();
            if (steps !== undefined) by(steps);
            else set(e.key === "Home" ? min : max);
          }}>
          {format(value)}
        </span>
        <button type="button" data-ui="stepper-step" tabIndex={-1} onMouseDown={keep} aria-label={more ?? `More: ${label}`} aria-disabled={value >= max || undefined} onClick={() => by(1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9" /></svg>
        </button>
      </div>
    </div>
  );
}
