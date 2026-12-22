import { create } from "zustand";

/** A sign-in's failure as it came back (app/third-party-returns.ts
 * `signInReturn`): its code, and the provider when one sent it. */
export type AuthArrival = { error: string; provider?: string };

/** Signed in, and the next screen on its way: the step being left. */
export type AuthLeaving = { codeFor: string | null };

/** The email typed on one sign-in screen, carried to the next (for example
 * from sign-up to sign-in when the address already has an account), and a
 * returned failure for the screen to show once. A session beginning starts
 * the whole tree again (app/providers.tsx), so what the screen it leaves must
 * still show is here too. Memory only: never stored or put in a URL. */
export const useAuthDraft = create<{
  email: string;
  notice: string;
  arrival: AuthArrival | null;
  leaving: AuthLeaving | null;
  leave: (leaving: AuthLeaving | null) => void;
  setEmail: (email: string) => void;
  carry: (email: string, notice: string) => void;
  takeNotice: () => string;
  arrive: (arrival: AuthArrival) => void;
  takeArrival: () => AuthArrival | null;
}>((set, get) => ({
  email: "",
  notice: "",
  arrival: null,
  leaving: null,
  leave: (leaving) => set({ leaving }),
  setEmail: (email) => set({ email }),
  carry: (email, notice) => set({ email, notice }),
  takeNotice: () => {
    const notice = get().notice;
    if (notice) set({ notice: "" });
    return notice;
  },
  arrive: (arrival) => set({ arrival }),
  takeArrival: () => {
    const arrival = get().arrival;
    if (arrival) set({ arrival: null });
    return arrival;
  },
}));
