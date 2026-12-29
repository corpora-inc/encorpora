import { create } from "zustand";

/** Whose page a parent came to Ask AMP from, so its first questions are about
 * that child; everyone, from anywhere else. A file of its own: the bar, in
 * the app's entry, sets it, and the conversation loads with its screen. */
export const useAskAbout = create<{
  child: string | null;
  set: (child: string | null) => void;
}>()((set) => ({ child: null, set: (child) => set({ child }) }));
