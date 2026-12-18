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
 * Decided once per problem and window size, before paint: the sheet opens
 * in its dialog's own layout effect, after this one, and its options take
 * their columns (ChoiceList) as it opens; measured once they have them.
 */
export function ChoiceSheetContext({
  problemId,
  children,
}: {
  problemId: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const key = `${problemId}:${useWindowSize()}`;
  const [fold, setFold] = useState<{ key: string; folded: boolean } | null>(
    null,
  );
  const [, setMeasure] = useState(0);
  const current = fold?.key === key ? fold : null;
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
      // Their columns arrive from a ResizeObserver, still before paint.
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
    setFold({ key, folded: content.scrollHeight > content.clientHeight + 1 });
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
