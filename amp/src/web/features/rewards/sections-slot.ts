import { useSyncExternalStore } from "react";

/*
 * Settings → Rewards (RewardsSections), kept out of Settings' code and so out
 * of the app's entry, whose route lists name every chunk a screen needs
 * (scripts/check-bundle-budget.ts). Rewards are behind a flag: most classes
 * never have them. A Settings route's loader asks for the section's code
 * only where the class's experience read, which Settings makes anyway, says
 * rewards are open (app/settings-rewards.ts, then rewards/api.ts
 * `loadRewardClass`), so the page's first paint already has it: never an
 * empty place that fills a moment later and pushes the rows below down.
 */

type Sections = typeof import("./RewardsSections");

let loaded: Sections | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function loadRewardsSections(): Promise<void> {
  loading ??= import("./RewardsSections").then(
    (module) => {
      loaded = module;
      for (const listener of listeners) listener();
    },
    (error: unknown) => {
      loading = null;
      console.error("AMP: Settings → Rewards didn’t load", error);
    },
  );
  return loading;
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The sections, once their code is here; null before (and where rewards
 * aren't open, as they never load there). */
export function useRewardsSections(): Sections | null {
  return useSyncExternalStore(
    subscribe,
    () => loaded,
    () => null,
  );
}
