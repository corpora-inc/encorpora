import { useState } from "react";

/**
 * What decides a screen's layout, as it was when the parent opened it: what
 * comes in while it is open fills what is there, and what it adds (another
 * layout, a new section above the rest) waits for their next visit, or for
 * `reopen`, so nothing they are reading moves.
 *
 * `settled`: `now` was just read, not a copy kept from before. Until then
 * `now` itself is used.
 */
export function useOpening<T>(
  key: string,
  settled: boolean,
  now: T,
): T & { reopen: () => void } {
  const [opened, setOpened] = useState<{ key: string; value: T } | null>(null);
  if (settled && opened?.key !== key) setOpened({ key, value: now });
  const value = opened?.key === key ? opened.value : now;
  return { ...value, reopen: () => setOpened(null) };
}
