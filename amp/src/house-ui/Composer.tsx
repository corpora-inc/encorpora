// Generated from ui/parts/src/Composer.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type ReactNode, useLayoutEffect, useRef } from "react";

/** The field things are said in, and its one button. What every such field owes its writer is here once.
 *  - Return sends, and so does the send key of a phone's keyboard (enterkeyhint); Shift and Return breaks a line; nothing is sent while a word is being composed.
 *  - The field grows with its words to the limit its style sets, then scrolls inside itself.
 *  - The button does not take the focus from the field when it is touched, so a keyboard stays up and the next line can be typed at once.
 *  - A fast double tap sends once: the second tap, within 0.6 s, does not stop what the first began. A product that keeps the words in the field
 *    until they are taken says `waiting` meanwhile, and nothing is sent twice.
 *  - Return only sends. What is under way is stopped by the button, never by a Return in an empty field.
 *  - Sentences begin with a capital and are corrected as the device does; nothing offers a name, an address or a password. */
export function Composer({ label, placeholder, value, onChange, onSend, onStop, waiting = false, rows = 1, button, name, stopName = "Stop", first = false, className, buttonClass }: {
  /** What a screen reader calls the field. */ label: string; placeholder: string; value: string; onChange: (text: string) => void; onSend: () => void;
  /** With no words in the field, the button stops what is under way. */ onStop?: (() => void) | undefined; /** Nothing can be sent now. */ waiting?: boolean | undefined;
  rows?: number | undefined; /** What the button shows. */ button: (stops: boolean) => ReactNode; /** What a screen reader calls the button, when it shows no words. */ name?: string | undefined; /** And when it stops what is under way. */ stopName?: string | undefined;
  /** The field takes the focus when its sheet opens. */ first?: boolean | undefined; className?: string | undefined; /** The product's class for the button. */ buttonClass?: string | undefined }) {
  const field = useRef<HTMLTextAreaElement>(null), pressed = useRef(Number.NEGATIVE_INFINITY);
  const stops = !!onStop && !value.trim(), can = stops || (!!value.trim() && !waiting);
  // As high as its words, to the limit; then it scrolls. Measured again when the words, the hint or the width change (a phone turned).
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words and the hint are what the height is measured from
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    let wide = el.clientWidth;
    const size = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    size();
    const turned = new ResizeObserver(() => {
      if (el.clientWidth === wide) return;
      wide = el.clientWidth;
      size();
    });
    turned.observe(el);
    return () => turned.disconnect();
  }, [value, placeholder]);
  const act = (by: "key" | "button") => {
    if (!can) return;
    const now = performance.now(), again = now - pressed.current < 600;
    if (!stops) {
      pressed.current = now;
      onSend();
    } else if (by === "button" && !again) onStop?.(); // the second tap of a double tap is not a wish to stop what the first began
  };
  return (
    <form data-ui="composer" className={className} onSubmit={(e) => {
      e.preventDefault();
      act("button");
    }}>
      <textarea ref={field} rows={rows} data-focus={first || undefined} aria-label={label} placeholder={placeholder} value={value} enterKeyHint="send" autoCapitalize="sentences" autoCorrect="on" autoComplete="off" spellCheck
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // 229: a word is still being composed, on a browser that says so only by this number.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
          e.preventDefault();
          act("key");
        }} />
      <button type="submit" className={buttonClass} aria-label={stops ? stopName : name} aria-disabled={!can || undefined} onPointerDown={(e) => e.preventDefault()}>{button(stops)}</button>
    </form>
  );
}
