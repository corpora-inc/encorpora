import { useCallback, useEffect, useState } from "react";

/** Copies `text`, and says whether the clipboard took it. A refusal is
 * logged with `what` was being copied; the screen offers it by hand. */
export async function copyText(text: string, what: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (failure) {
    console.warn(`The clipboard refused ${what}`, failure);
    return false;
  }
}

/** How long a control says "Copied" before it offers the copy again. */
const COPIED_MS = 2400;

/** `copyText` for a control that says what happened in place: "copied" for
 * a moment, "refused" until the next try. */
export function useCopy(what: string) {
  // A new object each time, so a second copy holds its word in full.
  const [last, setLast] = useState<{ done: "copied" | "refused" } | null>(null);
  useEffect(() => {
    if (last?.done !== "copied") return;
    const timer = setTimeout(() => setLast(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [last]);
  const copy = useCallback(
    async (text: string) => {
      const took = await copyText(text, what);
      setLast({ done: took ? "copied" : "refused" });
      return took;
    },
    [what],
  );
  return { copy, done: last?.done ?? null };
}
