import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AskMoment } from "./rule";
import { localDay } from "./rule";

/*
 * The asks' client state, one owner (docs/architecture/web-app.md): which
 * ask this device was told "Not now" for, and on which day, keyed by
 * account. A dismissed ask doesn't come back the same day on this device
 * (localStorage; nothing here is sent anywhere). Also, in memory only, how
 * Plans was last opened, for its one measurement.
 */

export type PlansFrom = "menu" | "ask" | "settings" | "pause";
/** What "Not now" sets aside: a moment's plan ask, or the school ask. */
export type AskKey = AskMoment | "school";

type AskState = {
  /** account → moment → the local day it was dismissed. */
  dismissed: Record<string, Partial<Record<AskKey, string>>>;
  dismiss: (account: string, ask: AskKey, day?: string) => void;
  /** How Plans is being opened (memory only). */
  plansFrom: PlansFrom;
  openingPlans: (from: PlansFrom) => void;
};

const storage = createJSONStorage(() => ({
  getItem: (name: string) => {
    try {
      return localStorage.getItem(name);
    } catch (error) {
      console.warn("The asks this device set aside weren't restored", error);
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    try {
      localStorage.setItem(name, value);
    } catch (error) {
      console.warn("An ask set aside lasts for this page only", error);
    }
  },
  removeItem: (name: string) => {
    try {
      localStorage.removeItem(name);
    } catch (error) {
      console.warn("The asks set aside weren't cleared", error);
    }
  },
}));

export const useAskStore = create<AskState>()(
  persist(
    (set) => ({
      dismissed: {},
      dismiss: (account, ask, day = localDay()) =>
        set((state) => ({
          dismissed: {
            ...state.dismissed,
            [account]: { ...state.dismissed[account], [ask]: day },
          },
        })),
      plansFrom: "menu",
      openingPlans: (from) => set({ plansFrom: from }),
    }),
    {
      name: "amp.asks",
      storage,
      version: 1,
      // Only the days asks were set aside are kept; how Plans opened is
      // this page's.
      partialize: (state) => ({ dismissed: state.dismissed }),
    },
  ),
);

/** This ask was set aside today on this device. */
export function useDismissedToday(account: string, ask: AskKey) {
  return useAskStore((state) => state.dismissed[account]?.[ask] === localDay());
}
