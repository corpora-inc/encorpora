import { useEffect, useRef, useState } from "react";
import { evaluate, formatResult } from "../math/calculator";
import {
  clearField,
  insertText,
  deleteBackward,
  negateExpression,
  useKeypadCaret,
  type Field,
} from "./lib/keypadEdit";
import { AnswerInput } from "./ui/AnswerInput";

const KEYS = [
  ["(", ")", "^", "√", "AC"],
  ["7", "8", "9", "÷", "⌫"],
  ["4", "5", "6", "×", "π"],
  ["1", "2", "3", "−", "±"],
  ["0", ".", "=", "+", "Use"],
] as const;

/** How the calculator was dismissed: a tap or click outside, or a key. */
export type CalculatorDismissal = "pointer" | "keyboard";

type Props = {
  close: (via: CalculatorDismissal) => void;
  /** Puts the current result into the answer field. */
  use: (value: string) => void;
};

/** How far, in pixels, a press may slip and still count as a press. */
const SLIP = 24;

/** A touch browser hit-tests a tap's click after the calculator has already
 * closed on pointerup, so a tap outside would also press whatever lies
 * beneath. Swallow that one click: a tap outside only closes the calculator. */
function swallowNextClick() {
  const swallow = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    release();
  };
  const release = () => {
    window.removeEventListener("click", swallow, true);
    window.clearTimeout(timer);
  };
  window.addEventListener("click", swallow, true);
  const timer = window.setTimeout(release, 700);
}

/** A scientific calculator for problems that allow one (as the SAT does). It
 * sits over the answer area, leaving the question visible. A tap outside or
 * Escape closes it. */
/** The expression's value as shown, or null while it isn't one yet (the
 * display then says "Check the expression"). Its reason goes to the debug
 * log, never what the learner typed. */
function calculate(expression: string): string | null {
  try {
    return formatResult(evaluate(expression));
  } catch (error) {
    console.debug(
      "Calculator: not a complete expression",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

export function Calculator(props: Props) {
  const [expression, setExpression] = useState("");
  const [result, setResult] = useState<string | null>(null);
  /** The expression the result came from: it stays on the expression line
   * (muted, as the field's placeholder) while the result shows below. */
  const [evaluated, setEvaluated] = useState("");
  const [error, setError] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const display = useRef<HTMLInputElement>(null);
  const caret = useKeypadCaret(display);
  const close = useRef(props.close);
  close.current = props.close;
  useEffect(() => display.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // Where a press outside began. It closes on release, so moving away (or
    // onto the calculator) before letting go takes it back.
    let pressed: { x: number; y: number } | null = null;
    function pointerDown(event: PointerEvent) {
      pressed = null;
      if (panel.current?.contains(event.target as Node)) return;
      // No focus change or text selection under the calculator either.
      event.preventDefault();
      pressed = { x: event.clientX, y: event.clientY };
    }
    function pointerCancel() {
      pressed = null;
    }
    function pointerUp(event: PointerEvent) {
      const from = pressed;
      pressed = null;
      if (!from) return;
      // Closing or taken back, the press never reaches what lies beneath.
      swallowNextClick();
      const under = document.elementFromPoint?.(event.clientX, event.clientY);
      if (
        Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLIP ||
        panel.current?.contains(under ?? null)
      )
        return;
      // A pointer dismissal hands focus back without a keyboard focus ring.
      if (
        document.activeElement instanceof HTMLElement &&
        panel.current?.contains(document.activeElement)
      )
        document.activeElement.blur();
      close.current("pointer");
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      close.current("keyboard");
    }
    document.addEventListener("pointerdown", pointerDown, true);
    document.addEventListener("pointerup", pointerUp, true);
    document.addEventListener("pointercancel", pointerCancel, true);
    document.addEventListener("keydown", keyDown);
    return () => {
      document.removeEventListener("pointerdown", pointerDown, true);
      document.removeEventListener("pointerup", pointerUp, true);
      document.removeEventListener("pointercancel", pointerCancel, true);
      document.removeEventListener("keydown", keyDown);
    };
  }, []);

  const preview = (expression && calculate(expression)) || "";
  /** After =, the next operator or ± continues from the result. */
  const continuing = (): Field | null =>
    result !== null && expression === ""
      ? { value: result, start: result.length, end: result.length }
      : null;
  function press(key: string) {
    setError(false);
    const field = caret.read(expression);
    if (key === "AC") {
      setResult(null);
      caret.commit(clearField(), setExpression);
    } else if (key === "⌫") caret.commit(deleteBackward(field), setExpression);
    else if (key === "=") equals();
    else if (key === "Use") useResult();
    else if (key === "±") {
      caret.commit(negateExpression(continuing() ?? field), setExpression);
      setResult(null);
    } else {
      const text = key === "−" ? "-" : key === "√" ? "√(" : key;
      const from = /^[-+×÷^]$/.test(text) ? continuing() : null;
      caret.commit(insertText(from ?? field, text), setExpression);
      setResult(null);
    }
  }
  function useResult() {
    if (expression) {
      const value = calculate(expression);
      if (value === null) setError(true);
      else props.use(value);
    } else if (result !== null) props.use(result);
  }
  function equals() {
    const value = calculate(expression);
    if (value === null) return setError(true);
    setResult(value);
    setEvaluated(expression);
    caret.commit(clearField(), setExpression);
  }
  return (
    <section className="calculator" aria-label="Calculator" ref={panel}>
      <button
        type="button"
        className="calculator-close"
        aria-label="Close calculator"
        onClick={() => close.current("keyboard")}
      >
        ✕
      </button>
      <div className="calculator-display" data-error={error || undefined}>
        <AnswerInput
          ref={display}
          aria-label="Calculator expression"
          value={expression}
          placeholder={result === null ? "0" : evaluated || result}
          keypad
          onChange={(event) => {
            setExpression(event.target.value);
            setResult(null);
            setError(false);
          }}
          onKeyDown={(event) => {
            // Enter uses the result as the answer: what the calculator
            // was opened for. = still evaluates without using.
            if (event.key === "Enter") {
              event.preventDefault();
              useResult();
            }
          }}
        />
        <output aria-live="polite">
          {error ? "Check the expression" : expression ? preview : result}
        </output>
      </div>
      <div className="calculator-keys">
        {KEYS.flat().map((key) => (
          <button
            type="button"
            key={key}
            className={
              key === "="
                ? "equals"
                : key === "Use"
                  ? "use"
                  : /^[\d.]$/.test(key)
                    ? "digit"
                    : "operator"
            }
            aria-label={
              {
                "^": "power",
                "√": "square root",
                "⌫": "delete",
                "±": "negate",
                AC: "clear",
                Use: "Use result as answer",
              }[key as string] ?? key
            }
            // Keys keep focus, and the caret, in the expression.
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => press(key)}
          >
            {key}
          </button>
        ))}
      </div>
    </section>
  );
}
