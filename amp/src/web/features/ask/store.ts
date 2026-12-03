import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AskMoment } from "./rule";
import { localDay } from "./rule";

/*
 * The asks' client state, one owner (docs/architecture/web-app.md): which
 * ask this device was told "Not now" for, and on which day, keyed by
 * account (localStorage; nothing here is sent anywhere). A checkpoint's ask
 * (the first result's and 20 … 90) stays set aside on this device until the
 * next checkpoint, which is a different ask; the workbook's and the school's
 * come back the next day. Also, in memory only, how Plans was last opened,
 * for its one measurement.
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

/** Whether a "Not now" set on `day` still holds: a checkpoint's until the
 * next checkpoint (another ask), the others for that day. */
export const stillSetAside = (ask: AskKey, day: string | undefined) =>
  !!day && (ask === "workbook" || ask === "school" ? day === localDay() : true);

/** This ask is set aside on this device. */
export function useDismissed(account: string, ask: AskKey) {
  return useAskStore((state) =>
    stillSetAside(ask, state.dismissed[account]?.[ask]),
  );
}
