import { useSyncExternalStore } from "react";

/*
 * Practice starting on this device from the screen on view: a child's
 * hand-over on its way (use-hand-over.ts), or the adult's own practice being
 * set up. Until practice replaces that screen, the screen asks nothing more
 * (features/workbooks/FirstWorkbook.tsx): the press is its last word, so
 * nothing is asked for another learner while the device changes hands.
 */
let starting = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/** Runs `start` as practice starting: from the press until practice has
 * replaced the screen, or the start failed. */
export async function startingPractice<T>(start: () => Promise<T>): Promise<T> {
  starting += 1;
  changed();
  try {
    return await start();
  } finally {
    starting -= 1;
    changed();
  }
}

/** Whether practice is starting on this device. */
export function usePracticeStarting(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => starting > 0,
  );
}
