import { measureAuth } from "../../lib/auth-measurement";
import { track as trackAuth, googleSignupContext } from "../../lib/analytics";
import { cleanArrival } from "../../lib/clean-arrival";
import { entryCapture } from "../../lib/openai-acquisition";
import {
  isPitchEntry,
  type PitchEntry,
} from "../../../parent-followup/contracts";
import styles from "./Auth.module.css";
import { FrameBrand, frameCard, PageFrame } from "../../ui/PageFrame";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/TextField";
import { Toast } from "../../ui/Toast";
import {
  useLocation,
  useMatch,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { authConfigOptions, sendTermsShown } from "../../lib/query";
import { useLoggedError } from "../../feedback";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  accountClient,
  passkeyAccountClient,
  preloadPasskeys,
} from "../../account-client";
import {
  accessSession,
  notifyAccountSessionChanged,
  type AuthSession,
} from "../../auth";
import {
  EmailDivider,
  ProviderButtons,
  isProvider,
  providerNames,
  type Provider,
} from "./ProviderButtons";
import { socialCopyFor, socialErrorMessage } from "./social-copy";
import { passkeysAvailable, signUpWithPasskey } from "./passkey";
import {
  lookUpSignInMethods,
  methodList,
  type SignInMethod,
} from "./sign-in-methods";
import { continuationSearch, continuationUrl } from "../../lib/funded-entry";
import { useInvitedEmail } from "../school/invited-email";
import { useAuthDraft, type AuthLeaving, type MethodHint } from "./draft";
import { authMove } from "../../app/auth-links";
import {
  arrivalLabels,
  chosenProgram,
  keepSignUpIntent,
  signUpIntent,
} from "../../lib/program-choice";
import { noteTermsShown } from "../../lib/terms-shown";
import {
  recordPendingIntent,
  recordSignupIntent,
  signupCampaign,
  signupRecord,
} from "./signup-intent";
import { LoadingScreen } from "../../ui/LoadingScreen";
import { useBrowserHandoff } from "./OpenInBrowser";
import { Form } from "../../ui/Form";
import { FieldError } from "../../ui/field-validation";
import { CleverLogInButton } from "../school/clever/CleverLogInButton";
import { VISIT_ANSWERS } from "../../../learning/visit-start";
import { FREE_LINE } from "../try/free-line";
import { KeepPitch } from "../try/KeepPitch";
import { visitPresence } from "../try/visit-store";

/** Signed in, how long the sign-up's own notes may hold the way (they go on
 * behind it), and how long the account may take to say where it opens. */
const NOTES_WAIT_MS = 5_000;
const OPEN_WAIT_MS = 15_000;
/** Whether `work` settled in time; a failure of its own passes through. */
async function settledWithin(ms: number, work: Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([work.then(() => true), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The sign-up code's length (server/sign-in-methods.ts SIGN_UP_CODE_LENGTH). */
const SIGN_UP_CODE_DIGITS = 6;
/** Why a Clever sign-in came back here (school/clever-auth.ts), said so the
 * person knows what to do next. Clever's button sits right below. */
const cleverArrivals: Record<string, string> = {
  clever_sign_in_failed: "Clever sign-in didn’t finish. Try again.",
  clever_sign_in_busy: "Clever sign-in is busy. Try again in a moment.",
  clever_sign_in_canceled: "Clever sign-in was canceled.",
  clever_student_not_rostered:
    "AMP can’t find your class yet. Ask your teacher.",
  clever_contact_unsupported:
    "Clever sign-in is for students and school staff.",
};

/** The fragment that marks a sign-in handed off from an in-app browser:
 * Google starts on arrival. A fragment never reaches the server or a log. */
const GOOGLE_START = "continue-with-google";
/** A fresh arrival by link, not Back, Forward or a reload. */
function arrivedByLink() {
  try {
    const [entry] = performance.getEntriesByType(
      "navigation",
    ) as PerformanceNavigationTiming[];
    return !entry || entry.type === "navigate";
  } catch (error) {
    console.warn("Navigation type unavailable; not starting Google", error);
    return false;
  }
}

type Step =
  "sign-in" | "create" | "forgot" | "reset" | "check-email" | "two-factor";
const titles: Record<Step, string> = {
  "sign-in": "Sign in",
  create: "Create your account",
  forgot: "Reset your password",
  reset: "Choose a new password",
  "check-email": "Check your email",
  "two-factor": "Enter your code",
};
/** Arriving from the pitch, account creation names what the parent chose.
 * Trying it free keeps the free-practice heading, "Try AMP free". */
const pitchCreate: Partial<
  Record<PitchEntry, { title: string; detail: string }>
> = {
  "pitch-workbook": {
    title: "Get your free workbook",
    detail:
      "Next, choose the learner’s birth year. The workbook starts at that level.",
  },
  "pitch-buy": {
    title: "Create your account to buy",
    detail:
      "Next, tell us who’s learning, then choose annual or monthly and pay securely with Stripe.",
  },
  "pitch-arcade": {
    title: "Grown-ups: create your free AMP account",
    detail:
      "Next, choose the learner’s birth year. Right answers in math earn play time, and you can change or turn that off any time.",
  },
};

/** Arriving from a finished visit's result (features/try), account
 * creation shows the answers it keeps (`KeepPitch`), not the offer to try
 * what was just tried. */
const keepCreateTitle = "Keep your starting point";

/** This screen's own address. The router names the next one while that screen
 * still loads, and a step read from it would change this screen's face on
 * its way out; the last address of its own route holds until it leaves. */
function useOwnLocation() {
  const location = useLocation();
  const here = useMatch({ strict: false, select: (match) => match.pathname });
  const [own, setOwn] = useState(location);
  if (own !== location && location.pathname === here) setOwn(location);
  return own;
}

/** Account sign-in with URL-backed steps and account-scoped session refresh. */
export function SignInScreen() {
  const routeLocation = useOwnLocation(),
    navigate = useNavigate(),
    router = useRouter();
  const params = new URLSearchParams(routeLocation.searchStr);
  const resetToken = params.get("token");
  const invalidReset =
    routeLocation.pathname === "/reset-password" &&
    (!resetToken || params.has("error"));
  // An expired or broken reset link asks for a new one in place, at the
  // link's own address.
  const step: Step = invalidReset
    ? "forgot"
    : (params.has("reset-password") && resetToken) ||
        routeLocation.pathname === "/reset-password"
      ? "reset"
      : routeLocation.pathname === "/sign-up" ||
          params.get("sign-in") === "create"
        ? "create"
        : ["forgot", "check-email", "two-factor"].includes(
              routeLocation.pathname.split("/")[2],
            )
          ? (routeLocation.pathname.split("/")[2] as Step)
          : "sign-in";
  // Each step is its own address, carrying the sign-in's continuation
  // (app/auth-links.ts).
  const setStep = (next: Step | "create-password") => {
    const here = routeLocation.search as Record<string, unknown>;
    void navigate(
      next === "create"
        ? authMove("sign-up", here)
        : next === "create-password"
          ? authMove("sign-up", here, { method: "password" })
          : next === "reset"
            ? authMove("reset", here, { token: resetToken ?? undefined })
            : authMove(next, here),
    );
  };
  // The sign-in methods: loaded with the route; a failed load is this
  // screen's own retry, never a dead end (`ConfigRetry`).
  const configQuery = useQuery(authConfigOptions);
  const config = configQuery.data ?? null;
  const accounts = config?.mode === "accounts";
  // In an in-app browser (Facebook, Instagram, TikTok…), Google refuses to
  // sign in, so "Continue with Google" opens the same sign-in in the phone's
  // browser in one tap. Every other method works in place.
  const handoff = useBrowserHandoff();
  const inApp = !!handoff.inApp;
  const providers = accounts ? config.providers.filter(isProvider) : [];
  const passwords = config ? (accounts ? config.passwords : true) : false;
  // Passkey-first sign-up wherever this browser and deployment support it;
  // a password is the secondary choice (`?method=password`).
  const passkeyCreate =
    step === "create" &&
    accounts &&
    !inApp &&
    !!config?.passkeySignup &&
    passkeysAvailable();
  const passkeyMethod = passkeyCreate && params.get("method") !== "password";
  // Sign-in offers a passkey: its client loads with this screen, not at boot.
  const offersPasskey = step === "sign-in" && !inApp;
  useEffect(() => {
    if (offersPasskey) preloadPasskeys();
  }, [offersPasskey]);
  const copy = socialCopyFor(document.documentElement.lang);
  // A failed sign-in, back from its provider or our server: shown once
  // (app/third-party-returns.ts `signInReturn` kept it and cleaned the
  // address). A step's own address (`/sign-in/forgot`) may still name one.
  const [arrival] = useState(() => useAuthDraft.getState().arrival);
  const arrivalCode = arrival?.error ?? params.get("error");
  const errorProvider = arrival ? arrival.provider : params.get("provider");
  const [pending, setPending] = useState<Provider | null>(null);
  const [handoffReady, setHandoffReady] = useState(false);
  const { email, setEmail, leaving, leave, stalled, stall } = useAuthDraft();
  // This step as it was when it signed in, whatever restarted the tree.
  const left = leaving ?? stalled?.left ?? null;
  const [password, setPassword] = useState("");
  const [code, setCode] = useState(left?.code ?? "");
  const [backup, setBackup] = useState(left?.backup ?? false);
  // A new email-and-password account's address, waiting for the code we
  // emailed to it: typed here, in this same browser, then signed in.
  const [codeFor, setCodeFor] = useState(left?.codeFor ?? null);
  const [emailCode, setEmailCode] = useState(left?.emailCode ?? "");
  const [working, setBusy] = useState(false);
  // Signed in and on the way: busy until the next screen takes its place.
  const busy = working || !!leaving;
  // An account without a password, answered in place of the password form
  // (at the form's height, so nothing moves) with the methods that work.
  const [methodHint, setMethodHint] = useState<MethodHint | null>(
    left?.methodHint ?? null,
  );
  const hinted = methodHint?.step === step ? methodHint : null;
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState(
    invalidReset || arrivalCode === "reset_link_invalid"
      ? "That password reset link expired or is invalid. Request a new link."
      : arrivalCode && Object.hasOwn(cleverArrivals, arrivalCode)
        ? cleverArrivals[arrivalCode]
        : arrivalCode === "link_failed"
          ? "That login could not be linked. Sign in again, then try linking it from Security."
          : arrivalCode && isProvider(errorProvider)
            ? socialErrorMessage(
                copy,
                arrivalCode,
                providerNames[errorProvider],
              )
            : arrivalCode
              ? "That sign-in did not complete. Try again."
              : "",
  );
  useLoggedError(error);
  // A failure that belongs to one field shows in that field's line only
  // (ui/field-validation.ts FieldError), never also as the toast.
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  useLoggedError(fieldError?.message ?? "");
  // A notice carried from another screen (an email that already has an
  // account) shows once, on arrival.
  const [notice, setNotice] = useState(() => useAuthDraft.getState().notice);
  useEffect(() => {
    useAuthDraft.getState().takeNotice();
    useAuthDraft.getState().takeArrival();
  }, []);
  function go(next: Step | "create-password") {
    setStep(next);
    setError("");
    setFieldError(null);
    setNotice("");
    setMethodHint(null);
  }
  // Where this sign-in continues (the sign-in gate's way back, on the
  // address) and why this tab signs up (the arrival store: the pitch's Try
  // it free or Buy, a partner's link; never on the address). A sign-in on
  // its way somewhere else (a school, an invitation) isn't a pitch sign-up.
  const carry = continuationSearch(routeLocation.search);
  useInvitedEmail(carry.return === "school-invite");
  // Read once: signing in clears it while this screen still shows.
  const [arrivedFor] = useState(signUpIntent);
  const intent =
    carry.return && carry.return !== "free-practice" ? {} : arrivedFor;
  const entry = carry.entry ?? intent.entry;
  // The funding program this visitor came through (lib/program-choice.ts),
  // or the one an older link names.
  const program = carry.program ?? chosenProgram() ?? undefined;
  const freeEntry = carry.return === "free-practice" || !!intent.free;
  const pitchEntry = isPitchEntry(entry) ? entry : undefined;
  // Every pitch path is a parent signup: the same screen and email line.
  const signupEntry = freeEntry || !!pitchEntry;
  const pitchCopy =
    step === "create" && pitchEntry ? pitchCreate[pitchEntry] : undefined;
  // This browser holds a finished visit, and the new account's first stop
  // keeps it (`/start/keep`): a sign-up headed somewhere else, or one that
  // named a workbook or a purchase, says that instead.
  const [visit] = useState(() => visitPresence());
  const visitDone = !!visit?.done;
  const keeping = step === "create" && visitDone && !carry.return && !pitchCopy;
  const buying = pitchEntry === "pitch-buy" && !freeEntry;
  // A school's setup or an invitation says that it goes on after this. Any
  // other place (a family, a class) just opens.
  const schoolEntry =
    carry.return === "school-invite" ||
    (carry.return === "school" && !!carry.next?.startsWith("/school/start"));
  // On the way to something made out to an email (an invitation, an
  // invoice's Billing), often before its holder has an account: creating
  // one is offered plainly.
  const newcomerLikely =
    carry.return === "school-invite" || carry.return === "billing";
  const parentEntry = signupEntry && step === "create";
  // Parents sent to sign in from /access get the parent signup layout:
  // "Continue with Google" in full on its own row.
  const parentLayout = parentEntry || carry.return === "access";
  const primaryProviders =
    parentLayout && providers.some((p) => p !== "github")
      ? providers.filter((p) => p !== "github")
      : providers;
  const additionalProviders = providers.filter(
    (p) => !primaryProviders.includes(p),
  );
  const followupEnabled = accounts && !!config?.parentFollowup;
  // A route arrival does not prove these controls rendered. This uses the
  // existing first-party batch and contains no field contents or URL values.
  useEffect(() => {
    let frame = 0,
      recorded = false;
    const ready = () => {
      if (recorded || document.visibilityState !== "visible") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (document.visibilityState !== "visible") return;
          recorded = true;
          trackAuth("auth_request", {
            attemptId: crypto.randomUUID(),
            stage: "screen",
            outcome: "succeeded",
          });
        });
      });
    };
    ready();
    document.addEventListener("visibilitychange", ready);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", ready);
    };
  }, [step]);
  // A successful redirect request is not a completed sign-in. Recover if an
  // in-app browser keeps this page open, or Back restores a pending form.
  useEffect(() => {
    if (!pending) return;
    let active = true,
      checking = false;
    const deadline = Date.now() + 15000;
    const recover = async (timedOut: boolean) => {
      if (!active || checking) return;
      checking = true;
      try {
        const session = await measureAuth("session", accessSession);
        if (!active) return;
        if (session) {
          await enter(session);
          return;
        }
        trackAuth("auth_failure", {
          method: "social",
          provider: pending,
          reason: "incomplete",
          ...(timedOut ? { category: "timeout" as const } : {}),
        });
        setError(
          `${providerNames[pending]} sign-in didn’t finish here. Try again or choose another option.`,
        );
      } catch (failure) {
        console.warn("A provider sign-in could not be checked", failure);
        if (active)
          setError(
            "Your sign-in could not be checked. Try again or choose another option.",
          );
      } finally {
        if (active) {
          setPending(null);
          setHandoffReady(false);
          setBusy(false);
        }
      }
    };
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) void recover(false);
    };
    const visible = () => {
      if (
        handoffReady &&
        document.visibilityState === "visible" &&
        Date.now() >= deadline
      )
        void recover(true);
    };
    const timer = handoffReady ? setTimeout(visible, 15000) : undefined;
    addEventListener("pageshow", restored);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      clearTimeout(timer);
      removeEventListener("pageshow", restored);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [pending, handoffReady]);
  // The sign-up intent, recorded on the way (never waited on for long,
  // never a reason to stop), whatever page sent the person here:
  // ./signup-intent.ts.
  async function prepareSignup() {
    if (!followupEnabled) return;
    const record = signupRecord({
      emailLine: signupEntry,
      creating: step === "create",
      back: carry.return,
    });
    if (!record) return;
    await recordSignupIntent(
      {
        ...record,
        ...(cleanArrival() ? { fromGames: true as const } : {}),
        analytics: googleSignupContext(),
        entry,
        program,
        // The ad's labels, from the continuation or the tab's arrival.
        campaign: signupCampaign({ ...arrivalLabels(), ...carry }),
      },
      entryCapture,
    );
  }
  const returnTo = continuationUrl(carry, "/");
  // A new account's own destination is its first question: the address a
  // confirmation link or a provider's sign-up returns to, never `/`.
  // `/` with its search (a funded program, a campaign): the destination
  // takes the search along.
  const [returnPath, returnSearch = ""] = returnTo.split("?");
  const toRoot = returnPath === "/";
  const firstRunTo = toRoot
    ? `/start${returnSearch ? `?${returnSearch}` : ""}`
    : returnTo;
  // A successful sign-in with a callback is sent there by the auth client
  // (a full load, a new entry). Going home, the app opens the account's own
  // destination itself instead (`continueAfterSignIn`), in one navigation.
  const signInReturn = toRoot ? {} : { callbackURL: returnTo };
  // Sign-in and sign-up resume the same account: its place, or the role
  // question when it has no place yet.
  const done = async () => {
    const session = await measureAuth("session", accessSession);
    if (!session) throw new Error("Sign-in didn’t finish. Please try again.");
    await enter(session, async () => {
      await Promise.all([recordPendingIntent(), sendTermsShown(session)]);
      // Signed in: why this tab signed up has been recorded.
      keepSignUpIntent(null);
    });
  };
  /** Publishes the session, which starts the tree again, and goes on: this
   * screen keeps its step and stays busy until the next takes its place. */
  async function enter(session: AuthSession, first?: () => Promise<void>) {
    const face: AuthLeaving = {
      codeFor,
      emailCode,
      code,
      backup,
      passwordLength: password.length || (left?.passwordLength ?? 0),
      methodHint,
    };
    leave(face);
    // Back, or any way elsewhere, is the person's own: it frees this step
    // and nothing takes them on afterwards. (The app itself only replaces.)
    let elsewhere = false;
    const stop = router.history.subscribe(({ action }) => {
      if (action.type === "REPLACE") return;
      stop();
      elsewhere = true;
      leave(null);
    });
    try {
      notifyAccountSessionChanged(session);
      if (first && !(await settledWithin(NOTES_WAIT_MS, first())))
        console.warn("The sign-up’s notes are slow; going on without waiting");
      let href = returnTo;
      const place = placeAfterSignIn(session).then((to) => {
        href = to;
      });
      const opens = await settledWithin(OPEN_WAIT_MS, place);
      if (elsewhere) return;
      if (!opens) throw new Error("The account didn’t open in time");
      await navigate({ href, replace: true });
      if (!elsewhere) leave(null);
      stop();
    } catch (failure) {
      console.error("Signed in, but the next screen didn’t open", failure);
      // Still listening: going elsewhere forgets this too.
      if (!elsewhere)
        stall({
          session,
          left: face,
          error:
            "You’re signed in, but AMP is slow to open. Check your connection and try again.",
        });
    }
  }
  async function placeAfterSignIn(session: AuthSession) {
    // Nothing asked for: straight to the account's place (or its first
    // question), its final address, never through `/`.
    return toRoot
      ? import("../home/destination")
          .then(({ homeDestination }) => homeDestination(session))
          .then((place) =>
            // A new account's first question keeps the search it came with.
            place === "/start" && returnSearch
              ? `${place}?${returnSearch}`
              : place,
          )
          .catch((error) => {
            console.warn("Your place didn’t load; opening home", error);
            return returnTo;
          })
      : returnTo;
  }
  async function run(
    work: () => Promise<void>,
    stage: "password" | "passkey" | null = "password",
  ) {
    setBusy(true);
    setError("");
    setFieldError(null);
    try {
      if (stage) await measureAuth(stage, work);
      else await work();
    } catch (failure) {
      console.warn("A sign-in step didn’t finish", failure);
      setPending(null);
      if (failure instanceof FieldError) {
        setFieldError(failure);
        return;
      }
      setError(
        failure instanceof TypeError
          ? "We couldn’t connect. Check your connection and try again."
          : failure instanceof Error
            ? failure.message
            : "That request didn’t finish. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  /** A password cannot work for an account that has none: show the methods
   * that will, in place of the form. False when there is nothing better to
   * offer than the ordinary path (no answer, a password exists, or no
   * account; at sign-in, no account is said plainly). */
  async function offerAccountMethods(address: string) {
    const methods = await lookUpSignInMethods(address);
    if (!methods) return false;
    if (!methods.length) {
      if (step === "sign-in")
        throw new Error(
          "No AMP account uses that email. Check it, or create an account.",
        );
      return false;
    }
    if (methods.includes("password")) return false;
    const usable = methods.filter((m) =>
      m === "passkey"
        ? !inApp && passkeysAvailable()
        : m !== "password" && providers.includes(m),
    );
    const externalOnly = inApp && !usable.length;
    if (!usable.length && !externalOnly) return false;
    setMethodHint({
      step,
      methods: externalOnly ? methods : usable,
      externalOnly,
      minHeight: formRef.current?.getBoundingClientRect().height,
    });
    return true;
  }
  const fail = (result: {
    error: { message?: string; code?: string; status?: number } | null;
  }) => {
    if (!result.error) return;
    const messages: Record<string, string> = {
      INVALID_EMAIL:
        "Enter a complete email address, such as name@example.com.",
      USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
        "If you already have an account, choose Sign in and use the method you used before.",
    };
    // Said under the field, where the next try is typed.
    if (result.error.code === "INVALID_EMAIL_OR_PASSWORD")
      throw new FieldError("password", "Wrong email or password.");
    throw new Error(
      result.error.status === 429
        ? "Too many attempts. Wait a minute, then try again."
        : (messages[result.error.code ?? ""] ??
            result.error.message ??
            "That request didn’t finish. Try again."),
    );
  };
  function showCode(address: string) {
    setEmailCode("");
    setCodeFor(address);
    setFieldError(null);
    setNotice("");
  }
  function confirmCode(event: FormEvent) {
    event.preventDefault();
    if (busy || pending || !codeFor) return;
    if (stalled) return void enter(stalled.session);
    void run(async () => {
      // The code endpoint by its path: the email-code client plugin would
      // add to the first load for this one call (check-bundle-budget).
      const result = await accountClient.$fetch<{ token: string | null }>(
        "/email-otp/verify-email",
        {
          method: "POST",
          body: { email: codeFor, otp: emailCode.replace(/\D/g, "") },
        },
      );
      const refused = result.error as
        (typeof result.error & { code?: string }) | null;
      if (refused)
        throw new FieldError(
          "code",
          refused.code === "OTP_EXPIRED"
            ? "That code expired. Send a new code and enter it here."
            : refused.code === "TOO_MANY_ATTEMPTS"
              ? "Too many tries with that code. Send a new code and enter it here."
              : refused.status === 429
                ? "Too many attempts. Wait a minute, then try again."
                : "That code doesn’t match. Check the latest email from AMP and try again.",
        );
      await done();
    });
  }
  /** A new code: signing in again with the password just typed proves it,
   * and the server mails a fresh code to an unconfirmed address. */
  function resendCode() {
    if (busy || pending || !codeFor) return;
    if (stalled) return void enter(stalled.session);
    void run(async () => {
      const result = await accountClient.signIn.email({
        ...signInReturn,
        email: codeFor,
        password,
      });
      if (result.error?.code === "EMAIL_NOT_VERIFIED") {
        setEmailCode("");
        setNotice(`A new code is on its way to ${codeFor}.`);
        return;
      }
      fail(result);
      await done();
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || pending) return;
    if (stalled) return void enter(stalled.session);
    void run(async () => {
      if (step === "sign-in") {
        await prepareSignup();
        const result = await accountClient.signIn.email({
          ...signInReturn,
          email: email.trim(),
          password,
        });
        // An unconfirmed account: the sign-in mailed a fresh code.
        if (result.error?.code === "EMAIL_NOT_VERIFIED")
          return showCode(email.trim());
        if (
          result.error?.code === "INVALID_EMAIL_OR_PASSWORD" &&
          (await offerAccountMethods(email.trim()))
        )
          return;
        fail(result);
        if (
          result.data &&
          "twoFactorRedirect" in result.data &&
          result.data.twoFactorRedirect
        )
          return go("two-factor");
        await done();
      } else if (step === "create") {
        if (await offerAccountMethods(email.trim())) return;
        await prepareSignup();
        const result = await accountClient.signUp.email({
          name: "",
          email: email.trim(),
          password,
          callbackURL: firstRunTo,
        });
        fail(result);
        // Where email must be confirmed first, no session is issued yet: the
        // code we emailed is typed here. A mailed school invitation already
        // confirmed this address, so sign in.
        if (result.data?.token) await done();
        else if (result.data?.user.emailVerified) {
          fail(
            await accountClient.signIn.email({
              ...signInReturn,
              email: email.trim(),
              password,
            }),
          );
          await done();
        } else showCode(email.trim());
      } else if (step === "forgot") {
        fail(
          await accountClient.requestPasswordReset({
            email: email.trim(),
            redirectTo: `/reset-password?${new URLSearchParams(carry as Record<string, string>)}`,
          }),
        );
        setNotice(
          "If an account uses that email, a reset link is on its way. It expires in one hour.",
        );
      } else if (step === "reset") {
        fail(
          await accountClient.resetPassword({
            newPassword: password,
            token: resetToken!,
          }),
        );
        history.replaceState({}, "", "/?sign-in");
        setPassword("");
        go("sign-in");
        setNotice("Password changed. Sign in with the new password.");
      } else if (step === "two-factor") {
        fail(
          backup
            ? await accountClient.twoFactor.verifyBackupCode({ code })
            : await accountClient.twoFactor.verifyTotp({ code }),
        );
        await done();
      }
    });
  }
  // The account, its passkey and the session are created together, then the
  // account owner sees confirmation and a clear next step.
  function createWithPasskey(event: FormEvent) {
    event.preventDefault();
    if (busy || pending) return;
    if (stalled) return void enter(stalled.session);
    const startedAt = performance.now();
    void run(async () => {
      await prepareSignup();
      const result = await signUpWithPasskey(
        email.trim(),
        freeEntry ? { program } : undefined,
        startedAt,
      );
      if (result.ok) return done();
      trackAuth("auth_failure", {
        method: "passkey",
        reason: result.code,
        ...result.diagnostics,
      });
      if (result.code === "exists") {
        useAuthDraft.getState().carry(email.trim(), result.message);
        go("sign-in");
        setNotice(result.message);
        return;
      }
      throw new Error(result.message);
    }, "passkey");
  }
  // The provider returns here on failure (with its code), to the guided first
  // run for a new account, or to where this sign-in was headed.
  const social = (provider: Provider) => {
    if (busy || pending) return;
    setPending(provider);
    setHandoffReady(false);
    setError("");
    void run(async () => {
      await prepareSignup();
      await measureAuth(
        "social",
        async () => {
          const result = await accountClient.signIn.social({
            provider,
            fetchOptions: { timeout: 15_000 },
            // A returning account comes back through `/?signed-in`, the one
            // handoff that opens its place (its destination isn't known
            // until the provider says who it is).
            callbackURL: toRoot
              ? `/?${new URLSearchParams([
                  ["signed-in", ""],
                  ...new URLSearchParams(returnSearch),
                ])}`
              : returnTo,
            newUserCallbackURL: firstRunTo,
            errorCallbackURL: `${step === "create" ? "/sign-up" : "/sign-in"}?${new URLSearchParams(
              {
                provider,
                ...carry,
              },
            )}`,
          });
          if (result.error) {
            trackAuth("auth_failure", { method: "social", reason: "failed" });
            setPending(null);
            throw new Error(
              socialErrorMessage(copy, "", providerNames[provider]),
            );
          }
          setHandoffReady(true);
        },
        provider,
      );
    }, null);
  };
  /** The sign-in this screen would start, opened in the real browser, where
   * it starts Google at once (`googleArrival`). It keeps the continuation. */
  const googleStart = () => {
    const start = new URL(
      step === "create" ? "/sign-up" : "/sign-in",
      location.origin,
    );
    start.search = `${new URLSearchParams(carry as Record<string, string>)}`;
    start.hash = GOOGLE_START;
    return start.href;
  };
  const choose = (provider: Provider) => {
    if (busy || pending) return;
    if (inApp && provider === "google" && handoff.open(googleStart())) return;
    social(provider);
  };
  // Arriving from that handoff starts Google once. Back or a reload to this
  // address shows the screen instead, so Back from Google never re-enters it.
  // The fragment and how this page was reached are read once; the methods
  // can arrive later (a retried configuration), and Google starts then.
  const [googleHandedOff] = useState(
    () => location.hash === `#${GOOGLE_START}` && arrivedByLink(),
  );
  const googleArrival =
    googleHandedOff &&
    !inApp &&
    providers.includes("google") &&
    (step === "sign-in" || step === "create");
  const arrivalStarted = useRef(false);
  useEffect(() => {
    // Starts an external sign-in on arrival; the provider's page replaces
    // this one by the auth client's redirect, never by the router.
    if (!googleArrival || arrivalStarted.current) return;
    arrivalStarted.current = true;
    social("google");
  }, [googleArrival]);
  const signInWithPasskey = () =>
    void run(async () => {
      await prepareSignup();
      const result = await (await passkeyAccountClient()).signIn.passkey();
      // The prompt was closed, or this device has no passkey for AMP: the
      // browser does not say which.
      const code =
        result.error && "code" in result.error ? result.error.code : "";
      if (/^(AUTH_CANCELLED|ERROR_)/.test(code ?? ""))
        throw new Error(
          "No passkey was used. Try again, or sign in another way.",
        );
      fail(result);
      await done();
    });
  const showProviders = step === "sign-in" || step === "create";
  const showsTerms = !!config && showProviders;
  useEffect(() => {
    if (showsTerms) noteTermsShown();
  }, [showsTerms]);
  // The sign-in methods didn't load (a dropped connection, a blocker): a
  // working screen that says so and tries again, never a dead end.
  if (!config)
    return configQuery.isError ? (
      <ConfigRetry
        retrying={configQuery.isFetching}
        retry={() => void configQuery.refetch()}
      />
    ) : (
      <LoadingScreen />
    );
  // The funding program this visitor came through, under either offer.
  const fundingLine = program && (
    <p className={styles.funding}>
      Approved{" "}
      {
        {
          "ar-efa": "Arkansas EFA",
          "az-esa": "Arizona ESA",
          "nh-efa": "New Hampshire EFA",
        }[program]
      }{" "}
      vendor.
    </p>
  );
  return (
    <PageFrame className={styles.authFrame}>
      <section
        className={`card welcome account-sign-in ${frameCard} ${styles.frame}`}
      >
        <FrameBrand />
        {/* The screen's one title: level 1 to a screen reader, styled as
            the card's heading. */}
        <h2 aria-level={1}>
          {pitchCopy
            ? pitchCopy.title
            : keeping
              ? keepCreateTitle
              : parentEntry
                ? "Try AMP free"
                : titles[step]}
        </h2>
        {/* Not over the emailed code: that step asks for one thing. */}
        {keeping && !codeFor && (
          <div className={styles.pitch}>
            <KeepPitch right={visit?.right ?? []} />
            {fundingLine}
          </div>
        )}
        {pitchCopy && (
          <div className={styles.pitch} data-pitch-signup={pitchEntry}>
            <p>{pitchCopy.detail}</p>
          </div>
        )}
        {schoolEntry && showProviders && (
          <div className={styles.pitch} data-school-signup>
            <p>
              {carry.return === "school-invite"
                ? "Your invitation continues right after this."
                : carry.next?.startsWith("/school/start/school")
                  ? "Setting up your school continues right after this."
                  : "Setting up your class continues right after this."}
            </p>
          </div>
        )}
        {carry.return === "research" && showProviders && (
          <div className={styles.pitch} data-research-signup>
            <p>
              Joining the study continues right after this.
              {/* Only a new account keeps them: signing in to one with a
                  place starts clean (features/home/destination.ts). */}
              {visitDone &&
                step === "create" &&
                ` Your ${VISIT_ANSWERS} answers come too.`}
            </p>
          </div>
        )}
        {carry.return === "family-approval" && showProviders && (
          <div className={styles.pitch} data-approval-signup>
            <p>Approving your child’s class continues right after this.</p>
          </div>
        )}
        {freeEntry && showProviders && !pitchCopy && !keeping && (
          <div className={styles.pitch} data-free-parent-signup>
            <p>{FREE_LINE}</p>
            {fundingLine}
          </div>
        )}
        {step === "sign-in" && providers.length > 0 && (
          <p className={styles.hint}>
            Choose the sign-in method you used to create your account.
          </p>
        )}
        {notice && (
          <p className="account-notice" role="status">
            {notice}
          </p>
        )}
        <Toast
          message={stalled?.error || error}
          title="That didn’t work"
          placement="top"
          takeFocus
          onDismiss={() => {
            if (stalled) stall({ ...stalled, error: "" });
            setError("");
          }}
        />
        {/* Students and school staff in a Clever district: always a way in
            from here, right under any Clever sign-in that didn't finish. */}
        {accounts && config.clever && step === "sign-in" && (
          <CleverLogInButton />
        )}
        {showProviders && (
          <ProviderButtons
            providers={primaryProviders}
            emphasizeFirst={parentLayout}
            copy={copy}
            busy={busy || !!pending}
            pending={pending}
            onSelect={choose}
          />
        )}
        {step === "sign-in" && !inApp && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy || !!pending}
            onClick={signInWithPasskey}
          >
            Sign in with a passkey
          </Button>
        )}
        {showProviders &&
          primaryProviders.length > 0 &&
          (passwords || passkeyCreate) && <EmailDivider copy={copy} />}
        {codeFor && showProviders ? (
          <Form
            className="account-form"
            onSubmit={confirmCode}
            data-email-code=""
            aria-label="Confirm your email"
          >
            <p className={styles.codeHint}>
              We sent a {SIGN_UP_CODE_DIGITS}-digit code to{" "}
              <strong>{codeFor}</strong>. Enter it here to finish. If that email
              already has an AMP account, we sent it how to sign in instead.
            </p>
            <TextField
              label="Code"
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern={`[0-9 ]{${SIGN_UP_CODE_DIGITS},${SIGN_UP_CODE_DIGITS + 2}}`}
              messages={{
                pattern: `Enter the ${SIGN_UP_CODE_DIGITS} digits from the email.`,
              }}
              maxLength={SIGN_UP_CODE_DIGITS + 2}
              value={emailCode}
              error={
                fieldError?.field === "code" ? fieldError.message : undefined
              }
              onChange={(e) => {
                setEmailCode(e.target.value);
                setFieldError(null);
              }}
            />
            <Button
              variant="primary"
              type="submit"
              disabled={busy || !!pending}
              aria-busy={busy}
            >
              Continue
            </Button>
            <div className={styles.codeActions}>
              <Button
                type="button"
                variant="quiet"
                disabled={busy || !!pending}
                onClick={resendCode}
              >
                Send a new code
              </Button>
              <Button
                type="button"
                variant="quiet"
                disabled={busy || !!pending}
                onClick={() => setCodeFor(null)}
              >
                Use a different email
              </Button>
            </div>
          </Form>
        ) : hinted ? (
          <div
            className={styles.methodHint}
            data-method-hint
            style={{ minHeight: hinted.minHeight }}
          >
            <div className={styles.emailHeader}>
              <span className={styles.hintEmail}>{email.trim()}</span>
              <button
                type="button"
                className={styles.inlineLink}
                aria-label="Use a different email"
                disabled={busy || !!pending}
                onClick={() => setMethodHint(null)}
              >
                Change
              </button>
            </div>
            <p role="status">
              This email signs in with {methodList(hinted.methods)}.
              {hinted.externalOnly &&
                !handoff.available &&
                " Open this page in your browser to continue."}
            </p>
            {hinted.externalOnly && handoff.available && (
              <Button
                type="button"
                variant="primary"
                onClick={() => handoff.open(location.href)}
              >
                {handoff.inApp?.platform === "ios"
                  ? "Continue in Safari"
                  : "Continue in your browser"}
              </Button>
            )}
            <ProviderButtons
              providers={
                hinted.externalOnly ? [] : hinted.methods.filter(isProvider)
              }
              copy={copy}
              busy={busy || !!pending}
              pending={pending}
              onSelect={choose}
            />
            {!inApp && hinted.methods.includes("passkey") && (
              <Button
                type="button"
                variant="primary"
                disabled={busy || !!pending}
                onClick={signInWithPasskey}
              >
                Sign in with a passkey
              </Button>
            )}
          </div>
        ) : passkeyMethod ? (
          <Form
            ref={formRef}
            className="account-form"
            onSubmit={createWithPasskey}
          >
            <TextField
              label="Email"
              action={
                passwords && (
                  <button
                    type="button"
                    className={styles.inlineLink}
                    disabled={busy || !!pending}
                    onClick={() => go("create-password")}
                  >
                    Use a password instead
                  </button>
                )
              }
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button
              variant={
                parentEntry && primaryProviders.length ? "secondary" : "primary"
              }
              type="submit"
              disabled={busy || !!pending}
              aria-busy={busy}
            >
              Create account with a passkey
            </Button>
            <small className={styles.hint}>No password to remember.</small>
          </Form>
        ) : step === "check-email" ? (
          <div className={styles.emailHelp} data-check-email>
            <p>
              {`${email.trim() ? `We sent an email to ${email.trim()}.` : "We sent you an email."} A new address gets a confirmation link; an existing account gets the way to sign in. Check your spam folder too.`}
            </p>
            <ProviderButtons
              providers={providers}
              emphasizeFirst={providers.length > 2}
              copy={copy}
              busy={busy || !!pending}
              pending={pending}
              onSelect={choose}
            />
          </div>
        ) : (
          (passwords || !showProviders) && (
            <Form ref={formRef} className="account-form" onSubmit={submit}>
              {step !== "reset" && step !== "two-factor" && (
                <TextField
                  label="Email"
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}
              {(step === "sign-in" ||
                step === "create" ||
                step === "reset") && (
                // The rule describes the field and isn't part of its name,
                // which stays "Password".
                <TextField
                  label={step === "reset" ? "New password" : "Password"}
                  hint={
                    step !== "sign-in" ? "At least 10 characters." : undefined
                  }
                  // Signed in, it looks as it was typed; the password
                  // itself isn't kept to fill it with.
                  required={!left}
                  placeholder={"•".repeat(left?.passwordLength ?? 0)}
                  data-typed={left ? "" : undefined}
                  type="password"
                  minLength={step === "sign-in" ? 1 : 10}
                  autoComplete={
                    step === "sign-in" ? "current-password" : "new-password"
                  }
                  value={password}
                  error={
                    fieldError?.field === "password"
                      ? fieldError.message
                      : undefined
                  }
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFieldError(null);
                  }}
                />
              )}
              {step === "two-factor" && (
                <TextField
                  label={
                    backup ? "Backup code" : "Code from your authenticator app"
                  }
                  required
                  autoComplete="one-time-code"
                  inputMode={backup ? "text" : "numeric"}
                  value={code}
                  onChange={(e) => setCode(e.target.value.trim())}
                />
              )}
              <Button
                // A parent's sign-up leads with their provider; email is
                // the quieter way in beside it.
                variant={
                  parentEntry && primaryProviders.length
                    ? "secondary"
                    : "primary"
                }
                type="submit"
                disabled={busy || !!pending}
                aria-busy={busy}
              >
                {
                  {
                    "sign-in": "Sign in",
                    create: "Create account",
                    forgot: "Send reset link",
                    reset: "Change password",
                    "two-factor": "Verify",
                    "check-email": "",
                  }[step]
                }
              </Button>
            </Form>
          )
        )}
        {handoff.hint}
        <div className="account-links">
          {step === "sign-in" && passwords && (
            <>
              <button
                className="text-button"
                disabled={busy || !!pending}
                onClick={() => go("forgot")}
              >
                Forgot password?
              </button>
              {!newcomerLikely && (
                <button
                  className="text-button"
                  disabled={busy || !!pending}
                  onClick={() => go("create")}
                >
                  Create an account
                </button>
              )}
            </>
          )}
          {step === "sign-in" && passwords && newcomerLikely && (
            // An invitee (or an invoice's parent) who has no account yet
            // finds the way in plainly, as the sign-up screen offers the
            // way back.
            <p className={`${styles.hint} ${styles.switchAccount}`}>
              New to AMP?{" "}
              <button
                className={styles.inlineLink}
                disabled={busy || !!pending}
                onClick={() => go("create")}
              >
                Create an account
              </button>
            </p>
          )}
          {step === "create" && (
            <>
              {passkeyCreate && passwords && !passkeyMethod && (
                <button
                  className="text-button"
                  disabled={busy || !!pending}
                  onClick={() =>
                    go(passkeyMethod ? "create-password" : "create")
                  }
                >
                  {passkeyMethod
                    ? "Use a password instead"
                    : "Use a passkey instead"}
                </button>
              )}
            </>
          )}
          {step === "create" && (
            <p className={`${styles.hint} ${styles.switchAccount}`}>
              Already have an account?{" "}
              <button
                className={styles.inlineLink}
                disabled={busy || !!pending}
                onClick={() => go("sign-in")}
              >
                Sign in
              </button>
            </p>
          )}
          {additionalProviders.length > 0 && (
            <details className={styles.moreMethods}>
              <summary>More sign-in options</summary>
              <ProviderButtons
                providers={additionalProviders}
                copy={copy}
                busy={busy || !!pending}
                pending={pending}
                onSelect={choose}
              />
            </details>
          )}
          {step === "two-factor" && (
            <button
              className="text-button"
              onClick={() => {
                setBackup(!backup);
                setCode("");
              }}
            >
              {backup ? "Use the authenticator app" : "Use a backup code"}
            </button>
          )}
          {(step === "forgot" || step === "check-email") && (
            <button className="text-button" onClick={() => go("sign-in")}>
              Back to sign in
            </button>
          )}
        </div>
        {signupEntry && showProviders && followupEnabled && (
          <p className={styles.fineprint} data-signup-email-notice>
            We’ll email you about AMP. Unsubscribe anytime.
          </p>
        )}
        {/* Either screen can open an account (a provider's button does on
            both), and an account opens under the terms it showed
            (docs/data-use.md; lib/terms-shown.ts carries them). */}
        {showProviders && (
          <p className={styles.fineprint} data-signup-terms>
            By creating an account, you agree to the{" "}
            <a href="https://corpora.inc/legal/terms/">Terms</a> and{" "}
            <a href="https://corpora.inc/legal/privacy/">Privacy notice</a>.
          </p>
        )}
      </section>
    </PageFrame>
  );
}

/** The sign-in screen when its methods didn't load: what happened, and one
 * action that tries again. Same frame as the screen it stands in for. */
function ConfigRetry({
  retrying,
  retry,
}: {
  retrying: boolean;
  retry: () => void;
}) {
  return (
    <PageFrame className={styles.authFrame}>
      <section
        className={`card welcome account-sign-in ${frameCard} ${styles.frame}`}
        data-auth-config-failed=""
      >
        <FrameBrand />
        <h2 aria-level={1}>Sign-in didn’t load</h2>
        <p role="alert">
          We couldn’t reach AMP to show the ways to sign in. Check your
          connection, then try again.
        </p>
        <Button
          variant="primary"
          type="button"
          disabled={retrying}
          aria-busy={retrying}
          onClick={retry}
        >
          Try again
        </Button>
      </section>
    </PageFrame>
  );
}
