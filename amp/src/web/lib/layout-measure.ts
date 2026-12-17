import { useEffect, useState } from "react";

const windowSize = () => `${innerWidth}x${innerHeight}`;

/** The window's size as "WxH", kept current while `active`: a key for
 * layouts measured once per window size. */
export function useWindowSize(active = true): string {
  const [size, setSize] = useState(windowSize);
  useEffect(() => {
    if (!active) return;
    const resized = () => setSize(windowSize());
    addEventListener("resize", resized);
    return () => removeEventListener("resize", resized);
  }, [active]);
  return size;
}

/** An element's top and bottom margins, in pixels. */
export function verticalMargins(element: Element): number {
  const style = getComputedStyle(element);
  return (
    (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0)
  );
}

/** An element's height with its top and bottom margins. */
export function outerHeight(element: Element): number {
  return element.getBoundingClientRect().height + verticalMargins(element);
}
