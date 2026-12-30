import { create } from "zustand";
import type { AuthSession } from "../../auth";
import type { SignInMethod } from "./sign-in-methods";

/** A sign-in's failure as it came back (app/third-party-returns.ts
 * `signInReturn`): its code, and the provider when one sent it. */
export type AuthArrival = { error: string; provider?: string };

/** An account without a password, answered with the methods that work. */
export type MethodHint = {
  step: string;
  methods: SignInMethod[];
  externalOnly?: boolean;
  minHeight?: number;
};

/** Signed in, and the next screen on its way: the step being left, as it
 * looked. A password is never here, only how long it was. */
export type AuthLeaving = {
  codeFor: string | null;
  emailCode: string;
  code: string;
  backup: boolean;
  passwordLength: number;
  methodHint: MethodHint | null;
};
/** Signed in, but the next screen never came: the step is free again, and
 * its button goes on with this session instead of signing in twice. */
export type AuthStalled = {
  session: AuthSession;
  left: AuthLeaving;
  error: string;
};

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
  stalled: AuthStalled | null;
  leave: (leaving: AuthLeaving | null) => void;
  stall: (stalled: AuthStalled | null) => void;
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
  stalled: null,
  leave: (leaving) => set({ leaving, stalled: null }),
  stall: (stalled) => set({ leaving: null, stalled }),
  // Another address is another person: the session waiting isn't theirs.
  setEmail: (email) => set({ email, stalled: null }),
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
