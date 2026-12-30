import { create } from "zustand";

/** Whose page a parent came to Ask AMP from, so its first questions are about
 * that child; everyone, from anywhere else. And the ready questions already
 * sent from this tab, so the next one is another. A file of its own: the bar,
 * in the app's entry, sets it, and the conversation loads with its screen. */
export const useAskAbout = create<{
  child: string | null;
  set: (child: string | null) => void;
  sent: readonly string[];
  send: (question: string) => void;
}>()((set) => ({
  child: null,
  set: (child) => set({ child }),
  sent: [],
  send: (question) => set(({ sent }) => ({ sent: [...sent, question] })),
}));
