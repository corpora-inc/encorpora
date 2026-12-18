import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useWindowSize } from "./lib/layout-measure";

/**
 * The problem and its figure at the top of a single choice's answer sheet.
 * They show whole when every option and Check fit under them. On a phone
 * too short for that (four statements and a figure at 320×568), they fold
 * behind "Problem and diagram", as a multi-select's do, so the options and
 * Check show whole and the figure is one tap away.
 *
 * Decided once per problem and window size, before the sheet's first frame:
 * the sheet opens in its dialog's own layout effect, after this one, and its
 * options take their columns (ChoiceList) in the same task; measured once
 * they have them. The decision outlives the sheet, so opening it again for
 * the same problem (after a wrong answer, say) folds it the same way at
 * once, whatever the answer or its feedback.
 */
let decided: { key: string; folded: boolean } | null = null;

export function ChoiceSheetContext({
  problemId,
  children,
}: {
  problemId: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const key = `${problemId}:${useWindowSize()}`;
  const [, setMeasure] = useState(0);
  const current = decided?.key === key ? decided : null;
  useLayoutEffect(() => {
    if (current) return;
    const dialog = box.current?.closest("dialog");
    const content = box.current?.closest<HTMLElement>(".dialog-content");
    if (!dialog || !content) return;
    const again = () => flushSync(() => setMeasure((n) => n + 1));
    if (!dialog.open) {
      queueMicrotask(() => {
        if (dialog.open) again();
      });
      return;
    }
    // Not laid out (a test document): the problem stays shown.
    if (!content.clientHeight) return;
    if (content.querySelector(".choice-options:not([data-columns])")) {
      // ChoiceList sets their columns in a microtask once the sheet is open,
      // still in this task. Measured any later (a ResizeObserver's step),
      // the dock would already have been laid out under the unfolded
      // problem, and folding then moves it: a layout shift.
      const columns = new MutationObserver(() => {
        if (content.querySelector(".choice-options:not([data-columns])"))
          return;
        columns.disconnect();
        again();
      });
      columns.observe(content, {
        subtree: true,
        attributes: true,
        attributeFilter: ["data-columns"],
      });
      return () => columns.disconnect();
    }
    decided = { key, folded: content.scrollHeight > content.clientHeight + 1 };
    setMeasure((n) => n + 1);
  });
  return current?.folded ? (
    <details className="multi-select-question">
      <summary>Problem and diagram</summary>
      {children}
    </details>
  ) : (
    <div ref={box}>{children}</div>
  );
}
