// Generated from ui/parts/src/Button.tsx by `npm run vendor` in ui/parts. Do not edit.
import type { ButtonHTMLAttributes } from "react";

/** A button. What every button owes the person who presses it is here once (styles/button.css).
 *  - It says what it is: the screen's one main action (`main`), another (`plain`), or one that stays out of the way (`quiet`). There is no unmarked button.
 *  - A finger gets 44 px each way (48 for the main one), and a double tap does not enlarge the page.
 *  - `busy`: what it began is under way. It keeps its width, its place and the focus, says so to a screen reader, and a second press does nothing.
 *  - `off`: it cannot be pressed now. It stays where it is and keeps the focus (a `disabled` button drops it, and with it a keyboard's place on the
 *    page); a press does nothing, and it sends no form.
 *    A caller's own `disabled` or `aria-disabled` means `off` too. The press is not handed up to what the button is in.
 *  - It is `type="button"` unless it says otherwise: no button sends a form by accident.
 *  - Words that do not fit go to a second line. Nothing is cut off. */
export function Button({ kind = "plain", busy = false, off = false, type = "button", onClick, children, "aria-disabled": said, ...all }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled"> & {
  kind?: "main" | "plain" | "quiet" | undefined; /** What it began is under way. */ busy?: boolean | undefined; /** It cannot be pressed now. */ off?: boolean | undefined }) {
  // `disabled` handed in from a spread is taken as `off`, and never reaches the button: it would drop the focus.
  const { disabled, ...rest } = all as typeof all & { disabled?: boolean | undefined };
  const out = off || busy || disabled === true || said === true || said === "true";
  return (
    <button {...rest} type={type} data-ui="button" data-kind={kind} aria-disabled={out || undefined} aria-busy={busy || undefined}
      onClick={(e) => {
        if (out) {
          e.preventDefault(); // a submit button that is off sends nothing
          e.stopPropagation(); // and what the button is in (a row that can be pressed) hears nothing
          return;
        }
        onClick?.(e);
      }}>
      {children}
    </button>
  );
}
