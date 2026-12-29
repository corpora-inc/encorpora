import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useLearningView } from "../../lib/learning-view";
import { selectLearner } from "../../learner-store";
import { useLearnerChoice } from "../spaces/learner-choice";
import { useShellSlots } from "../../lib/shell-slots";
import { FeedbackPreferences } from "../practice/FeedbackPreferences";
import { ChoicePicker, Listbox, type ListboxOption } from "../../ui/Listbox";
import { PlaceSwitcher, usePlaces } from "./PlaceSwitcher";
import type { SpaceDescriptor } from "../spaces/resolve";
import { menuLearner } from "./menu-learner";
import { useLocationMatch, useSpace } from "../spaces/useSpace";
import { useSettingsHref } from "../spaces/settings-hub";
import { trialAccount } from "../ask/rule";
import { payAddress } from "../pay/address";
import { openingPay } from "../pay/opened-from";
import { planSheetHref } from "../pay/paths";
import { childPath } from "../spaces/identity";
import { childFamily } from "../spaces/learner-urls";
import { clearInitialConsentChallenge } from "../../consent-entry";
import {
  clearOwnedPurchaseReturn,
  clearPurchaseReturn,
} from "../../purchase-return";
import styles from "./Navigation.module.css";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { ProfilePlace } from "../profiles/ProfileBar";
import {
  handedReturnName,
  handedReturnPath,
  handedStudentDevice,
} from "../../lib/student-device";
import { closesBack, closeTo } from "../../lib/return-to";
import { logAhead } from "../../lib/ahead";

type Icon =
  | "child"
  | "learn"
  | "level"
  | "workbooks"
  | "class"
  | "settings"
  | "plans"
  | "out"
  | "school"
  | "standings"
  | "someone";
function NavIcon({ kind }: { kind: Icon }) {
  const paths: Record<Icon, string> = {
    learn: "m9 5 10 7-10 7V5Z",
    // One person: a child of the family.
    child:
      "M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6.5 9a6.5 6.5 0 0 1 13 0",
    level: "M5 19h14M7 15v-3m5 3V8m5 7V4",
    // A person and an arrow: practicing as someone else.
    someone:
      "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.5 19c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5M16 8h5m-2-2 2 2-2 2",
    // An open book: a workbook, practice on paper.
    workbooks:
      "M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5V5.5ZM12 6v13.5",
    class:
      "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9a6 6 0 0 1 12 0m1-9a3 3 0 1 0 0-6m2 15a5 5 0 0 0-3.5-4.8",
    settings:
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
    plans:
      "M4 9h16v4H4V9Zm1 4h14v7H5v-7Zm7-4v11M12 9c-1.5-3-5-3.5-5-1.5S10 9 12 9Zm0 0c1.5-3 5-3.5 5-1.5S14 9 12 9Z",
    out: "M10 4H5v16h5m4-13 5 5-5 5m-5-5h10",
    school: "M3 10l9-5 9 5-9 5-9-5Zm4 3v5c3 2 7 2 10 0v-5",
    standings: "M4 20v-6h5v6M9 20V8h6v12M15 20v-9h5v9M3 20h18",
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[kind]} />
    </svg>
  );
}

/**
 * The drawer, from the space on screen (features/spaces): first the space's
 * own destinations (and, in a family, which child), then the place switcher,
 * then the account. A student's identity appears once above navigation;
 * `DrawerFooter` holds Sign out. It never shows another space's learners or destinations.
 * Everything here comes from data the screen behind it already loaded, so
 * it opens complete.
 */
export default function DrawerContents({
  close,
  practiceControls,
  space: given,
}: {
  close: () => void;
  practiceControls?: ReactNode;
  /** The app frame's space, when the drawer belongs to it. */
  space?: SpaceDescriptor | null;
}) {
  const view = useLearningView({ records: false });
  const navigate = useNavigate();
  const location = useLocation();
  const setDrawerSettings = useShellSlots((state) => state.setDrawerSettings);
  const setDrawerActions = useShellSlots((state) => state.setDrawerActions);
  // Outside the app frame (sign-in cards, a student's standings), the
  // drawer reads the space of the address itself.
  const address = useLocationMatch();
  const here = useSpace(given ? null : address);
  const space = given ?? here;
  const { account } = view;
  const student = account?.account.kind === "student";
  const { groups, more } = usePlaces(account);
  // Where the account's settings are (features/spaces/settings-hub.ts).
  const settings = useSettingsHref();
  // Opening the drawer is the intent: each item's screen (its code and
  // data) loads now, so the one a tap chooses renders whole, at once.
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    for (const link of navRef.current?.querySelectorAll("a[href]") ?? []) {
      const href = link.getAttribute("href")!;
      void router.preloadRoute({ href } as never).catch((error: unknown) => {
        logAhead(
          "A drawer item's screen did not preload",
          error,
          "error",
          href,
        );
      });
    }
  }, [router]);
  // The class or school on screen is the place switcher's row: said once.
  const destinations = (space?.destinations ?? []).filter(
    (destination) =>
      !(
        groups.length &&
        ((space?.space === "classroom" && destination.id === "class") ||
          (space?.space === "school" && destination.id === "school"))
      ),
  );
  const nav = (
    href: string,
    title: string,
    kind: Icon,
    {
      detail,
      current = false,
      onOpen,
    }: {
      detail?: string;
      current?: boolean;
      /** Before the drawer closes and the item opens. */
      onOpen?: () => void;
    } = {},
  ) => (
    <Link
      key={href}
      className={styles.navLink}
      to="/$"
      params={{ _splat: href.replace(/^\//, "") }}
      // A destination's own address, with nothing of this screen's.
      search={{}}
      // The space decides the one current item; the router's own prefix
      // match would mark /me current on /me/profiles.
      activeOptions={{ exact: true, includeSearch: false }}
      activeProps={{}}
      aria-label={detail ? `${title}, ${detail}` : title}
      aria-current={current ? "page" : undefined}
      onClick={() => {
        onOpen?.();
        close();
      }}
    >
      <NavIcon kind={kind} />
      <span className={styles.navText}>
        <span>{title}</span>
        {detail && <small>{detail}</small>}
      </span>
    </Link>
  );
  // "Choose your plan" for the account, and whether it is open now.
  const sheet =
    account && !student && trialAccount(account)
      ? planSheetHref(account, location.pathname, settings)
      : null;
  const choosing = payAddress(location.pathname)?.view.kind === "choose";
  const kind = space?.space ?? null;
  // One rule for every learner chooser (learner-choice.ts). A family's
  // screens choose their child in place (their pages, Pathways), so the
  // drawer adds no second chooser there.
  const choice = useLearnerChoice();
  const chosen =
    space?.space === "family" || space?.space === "student"
      ? space.learner
      : null;
  function chooseLearner(id: string) {
    selectLearner(id);
    const at = location.pathname;
    // A child's screens are at their own address, in their family: the
    // same tab for the new child, else their page.
    const family = view.account ? childFamily(view.account, id) : null;
    if (family) {
      const screen = at.endsWith("/pathways")
        ? "pathways"
        : at.endsWith("/inventory")
          ? "inventory"
          : "overview";
      void navigate({
        to: "/$",
        params: { _splat: childPath(family, id, screen).slice(1) },
      });
    }
    close();
  }
  const learnerChoices: ListboxOption[] = choice.learners.map((learner) => ({
    value: learner.id,
    label: learner.name,
  }));
  // A learner's settings, only where there is a learner whose they are.
  // This device's answer feedback is one quiet section at the foot, the
  // same switches for everyone (practice/FeedbackPreferences.tsx).
  // The learner whose menu this is, when the space names one.
  const { learning, learnerId: spaceLearner } = menuLearner(space);
  const family = kind === "family";
  return (
    <>
      {(view.error || view.identityError) && (
        <div className={styles.error} role="alert">
          {view.identityError
            ? "Your account didn’t load."
            : "Your learning details didn’t load."}{" "}
          <button onClick={view.retry}>Try again</button>
        </div>
      )}
      {/* Which child, in a family: only that family's own children. */}
      {space?.space === "me" && space.mode === "profile" ? (
        <section className={styles.switcher} aria-label="Who is practicing">
          <ProfilePlace onNavigate={close} />
        </section>
      ) : kind !== "family" && choice.canChoose ? (
        <section className={styles.switcher} aria-label="Who is practicing">
          {learnerChoices.length <= 6 ? (
            <div className={styles.learnerChoice}>
              <span className={styles.kicker}>
                {space!.words.learner === "child" ? "Child" : "Learner"}
              </span>
              <Listbox
                label="Current learner"
                className={styles.learnerList}
                options={learnerChoices}
                value={chosen?.id ?? null}
                onChange={chooseLearner}
              />
            </div>
          ) : (
            <ChoicePicker
              label="Current learner"
              placeholder="Choose a learner"
              options={learnerChoices}
              value={chosen?.id ?? null}
              onChange={chooseLearner}
            />
          )}
        </section>
      ) : chosen && kind === "student" ? (
        <section className={styles.switcher} aria-label="Who is practicing">
          <div className={styles.current} data-learner={chosen.id}>
            <span className={styles.kicker}>
              {kind === "student" ? "Signed in as" : "Child"}
            </span>
            <strong>{chosen.name}</strong>
            {/* A family has no class to name, and is where they are. */}
            {student && account?.school && !account.school.family && (
              <span className={styles.context}>
                {account.school.orgName}
                {account.school.className && ` · ${account.school.className}`}
              </span>
            )}
          </div>
        </section>
      ) : null}
      <nav
        ref={navRef}
        aria-label="AMP navigation"
        className={styles.navigation}
      >
        {destinations.map((destination, index, all) =>
          view.viewOnly && destination.id === "practice" ? null : (
            <Fragment key={destination.id}>
              {/* A family's children, as rows under their own heading. */}
              {destination.icon === "child" &&
                all[index - 1]?.icon !== "child" && (
                  <span
                    className={`${styles.kicker} ${styles.groupLabel}`}
                    data-drawer-kids=""
                  >
                    {all.filter((entry) => entry.icon === "child").length === 1
                      ? "Your child"
                      : "Your kids"}
                  </span>
                )}
              {nav(
                `/${destination.path}`,
                destination.label,
                destination.icon,
                {
                  detail: destination.detail,
                  current: destination.current,
                },
              )}
            </Fragment>
          ),
        )}
        {/* Before any place: the one way in. */}
        {!student &&
          !!account &&
          !groups.length &&
          !space?.destinations.length &&
          nav("/start", "Get started", "learn")}
      </nav>
      {/* What the screen can do that is not a place to go portals here
          (practice's raised hand while no session runs). */}
      <div
        ref={setDrawerActions}
        className={styles.actions}
        data-drawer-actions
      />
      {family && (
        // The screen's own settings (practice adjustments) portal here.
        <div ref={setDrawerSettings} data-drawer-settings />
      )}
      {learning && (
        <div className={styles.settings}>
          {practiceControls}
          {/* The screen's own settings (practice adjustments) portal here. */}
          <div ref={setDrawerSettings} data-drawer-settings />
        </div>
      )}
      {account && !student && groups.length > 0 && (
        <section className={styles.switcher} aria-label="Your places">
          <PlaceSwitcher
            me={account}
            current={space?.place ?? null}
            groups={groups}
            more={more}
            label={
              space?.space === "classroom"
                ? (space.class.name ?? undefined)
                : space?.space === "school"
                  ? (space.org.name ?? undefined)
                  : undefined
            }
            onNavigate={close}
          />
        </section>
      )}
      <nav aria-label="Account" className={styles.navigation}>
        {account?.availableAccessGrant &&
          !student &&
          nav("/access", "Your gift of AMP", "plans", {
            detail: `${account.availableAccessGrant.months === 12 ? "A year" : "A month"} of access is ready`,
          })}
        {/* Plans, while the account is on its free trial: "Choose your
            plan" over this screen when it holds overlays, else over the
            settings hub (features/pay/paths.ts). */}
        {sheet &&
          nav(sheet, "Plans", "plans", {
            current: choosing,
            onOpen: () => openingPay("menu"),
          })}
        {/* The account's settings, one entry: a family's parent's are
            their family's Settings (its hub), anyone else's the one
            /account page. Sign-in & security is an overlay there. */}
        {view.session.data &&
          !student &&
          nav(
            settings,
            settings === "/account" ? "Account" : "Settings",
            "settings",
            {
              current:
                location.pathname === settings ||
                (location.pathname.startsWith(`${settings}/`) && !choosing),
            },
          )}
      </nav>
      <div className={styles.settings}>
        {!learning && !family && (
          <div ref={setDrawerSettings} data-drawer-settings />
        )}
        <FeedbackPreferences learning={learning} learnerId={spaceLearner} />
      </div>
    </>
  );
}

/** Sign out ends the drawer's list and scrolls with it. The student's
 * identity is shown above navigation, and named in this action's tooltip;
 * a school-signed-in adult's is shown just above it. */
export function DrawerFooter({ close }: { close: () => void }) {
  const router = useRouter();
  const view = useLearningView({ records: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A learner's Sign out asks first (founder, 2026-12-18); an adult's never.
  const [asking, setAsking] = useState(false);
  const session = view.session.data;
  if (!session)
    return view.session.isPending || view.session.error ? null : (
      <section className={styles.footer} aria-label="Current account">
        <div className={styles.authLinks}>
          <Link to="/sign-in" onClick={close}>
            Sign in
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/sign-up" onClick={close}>
            Create account
          </Link>
        </div>
      </section>
    );
  const account = view.account;
  const student = account?.account.kind === "student";
  // A child on a shared device sees whose session this is. An adult's
  // address never shows here: screen recordings of the menu stay clean, and
  // Account holds it.
  const name = student ? (account?.learners[0]?.name ?? "") : "";
  // Staff signed in through their school (Clever) share school computers, so
  // they see whose session this is: their roster name and school.
  const schoolAdult =
    account?.account.kind === "provider" ? account.account.displayName : null;
  const schools = [
    ...new Set((account?.staffOf ?? []).map((place) => place.orgName)),
  ].join(" · ");
  // A handed device goes back to the place it was handed from, by name.
  const label =
    student && handedStudentDevice()
      ? `Back to ${handedReturnName() ?? "family"}`
      : "Sign out";
  const leave = () => {
    clearInitialConsentChallenge();
    clearOwnedPurchaseReturn();
    clearPurchaseReturn();
    // A handed device going back to the very screen it was handed
    // from, the entry before this one: Back to it, as the browser's
    // Back does. The parent is where they were on that screen (its
    // scroll, what was open), never at its top after a fresh load
    // (QA 2026-11-23), and the move hands the device back on its
    // way (lib/family-practice-history.ts). From anywhere else,
    // the sign-out below opens the screen afresh.
    if (student && handedStudentDevice()) {
      const from = handedReturnPath();
      if (closesBack(router.history.location, from, from)) {
        close();
        closeTo(router, from, from);
        return;
      }
    }
    setBusy(true);
    setError("");
    void import("../../auth")
      .then(({ signOut }) => signOut())
      .then(close)
      .catch((failure) => {
        console.error("Sign out did not finish", failure);
        setError("Sign out did not finish. Try again.");
        setAsking(false);
      })
      .finally(() => setBusy(false));
  };
  return (
    <section
      className={styles.footer}
      aria-label="Current account"
      data-signed-in
    >
      {schoolAdult && (
        <div className={styles.current} data-signed-in-as="">
          <span className={styles.kicker}>Signed in as</span>
          <strong>{schoolAdult}</strong>
          {schools && <span className={styles.context}>{schools}</span>}
        </div>
      )}
      <div className={styles.signOut}>
        <button
          aria-label={label === "Sign out" && name ? `Sign out ${name}` : label}
          title={label === "Sign out" && name ? `Sign out ${name}` : label}
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={() => {
            // A student on a device is asked before their sign-in ends; a
            // handed device's "Back to …" and an adult's Sign out are not.
            if (student && !handedStudentDevice()) setAsking(true);
            else leave();
          }}
        >
          <NavIcon kind="out" />
          <span>{label}</span>
        </button>
        <p role={error ? "alert" : undefined}>{error}</p>
      </div>
      <Dialog
        aboveNavigation
        open={asking}
        title="Sign out?"
        onOpenChange={(next) => {
          if (!busy) setAsking(next);
        }}
      >
        <div className={styles.confirm} data-sign-out-question="">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setAsking(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            aria-busy={busy || undefined}
            disabled={busy}
            onClick={leave}
          >
            Sign out
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
