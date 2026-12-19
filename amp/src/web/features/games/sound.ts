import { useCallback, useSyncExternalStore } from "react";
import { useFeedbackPreferences } from "../practice/feedback-preferences";

/**
 * A game's sound, per learner on this device: AMP's own sound setting
 * (an answer's sound, features/practice/feedback-preferences.ts) until the
 * game bar's button says otherwise for this learner; then that, remembered
 * here. A storage this device refuses (private browsing) keeps the choice
 * for the page's life.
 */
const KEY = "amp.arcade.sound.";
const kept = new Map<string, boolean>();
const listeners = new Set<() => void>();

function read(learnerId: string): boolean | null {
  if (kept.has(learnerId)) return kept.get(learnerId)!;
  try {
    const value = localStorage.getItem(KEY + learnerId);
    return value === "on" ? true : value === "off" ? false : null;
  } catch (error) {
    console.warn("A game's sound choice could not be read", error);
    return null;
  }
}

function write(learnerId: string, on: boolean) {
  kept.set(learnerId, on);
  try {
    localStorage.setItem(KEY + learnerId, on ? "on" : "off");
  } catch (error) {
    console.warn("A game's sound choice is kept for this page only", error);
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useGameSound(learnerId: string) {
  const amp = useFeedbackPreferences((state) => state.sound);
  const chosen = useSyncExternalStore(
    subscribe,
    () => read(learnerId),
    () => null,
  );
  const on = chosen ?? amp;
  const set = useCallback(
    (next: boolean) => write(learnerId, next),
    [learnerId],
  );
  return { on, set };
}
