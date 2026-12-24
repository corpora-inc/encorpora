// Generated from ui/parts/src/TextField.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type InputHTMLAttributes, type Ref, useId } from "react";

/** What is wrong, said in the line kept for it under a field or a form (styles/field.css). The line is there before anything is wrong, so an error
 *  that comes moves nothing; and it is read out when it comes, because the part that says it was already on the page. A message longer than the
 *  line makes its own room. */
export function FieldError({ id, message, className }: { id?: string | undefined; /** Nothing wrong: empty. */ message?: string | undefined; className?: string | undefined }) {
  return <p id={id} data-ui="error" className={className} role="alert">{message}</p>;
}

/** One line of text asked of a person. What every such field owes them is here once (styles/field.css).
 *  - It has a name that is always there: a label above it (`hideLabel` keeps it for a screen reader only), never a hint that goes when typing begins.
 *  - Its text is 16 px or more, so a phone does not enlarge the page when it takes the focus, and a finger gets 48 px.
 *  - `error`: what is wrong is said under it, in a line kept for it, so nothing moves; the field is marked as wrong and the words are tied to it.
 *    `hint` is said in the same line until something is wrong, and is still read with the field after. An error longer than one line makes
 *    its own room: keep it to a line.
 *  - `onEnter`: the keyboard's own key does what the form does (`enterKeyHint` names it: go, next, search, send, done). Never while a word is composed.
 *  - Everything else an `input` takes goes to it: `type`, `inputMode`, `autoComplete`, `name`, `required`. */
export function TextField({ ref, label, hideLabel = false, value, onChange, error, hint, onEnter, first = false, className, id, "aria-describedby": more, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className" | "id"> & {
  ref?: Ref<HTMLInputElement> | undefined; label: string; /** The label is for a screen reader only. */ hideLabel?: boolean | undefined; value: string; onChange: (text: string) => void;
  /** What is wrong with what was typed. */ error?: string | undefined; /** What to type, in a few words. */ hint?: string | undefined; onEnter?: (() => void) | undefined;
  /** The field takes the focus when its dialog or sheet opens. */ first?: boolean | undefined; className?: string | undefined; id?: string | undefined }) {
  const made = useId(), field = id ?? made, note = `${field}-note`, wrong = `${field}-error`;
  return (
    <div data-ui="field" className={className} data-wrong={error ? "" : undefined}>
      <label data-ui={hideLabel ? "field-label unseen" : "field-label"} htmlFor={field}>{label}</label>
      <input type="text" {...rest} ref={ref} id={field} data-focus={first || undefined} value={value} aria-invalid={error ? true : undefined} aria-describedby={[error ? wrong : "", hint ? note : "", more ?? ""].filter(Boolean).join(" ") || undefined}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          rest.onKeyDown?.(e);
          // 229: a word is still being composed, on a browser that says so only by this number.
          if (e.defaultPrevented || !onEnter || e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          onEnter();
        }} />
      <div data-ui="field-note">
        {/* With something wrong the line is the error's; the hint is still said to a screen reader. */}
        {hint && <p id={note} data-ui={error ? "field-hint unseen" : "field-hint"}>{hint}</p>}
        <FieldError id={wrong} message={error} />
      </div>
    </div>
  );
}
