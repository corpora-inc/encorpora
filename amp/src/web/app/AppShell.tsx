import { InAppFrame } from "../ui/app-frame";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import {
  Component,
  Fragment,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import type { SignedInMe } from "../../account/contracts";
import { nativeRuntime } from "../native-runtime";
import { meOptions } from "../lib/query";
import { forSession, useSessionOrNull } from "../lib/session";
import { useCurrentLearner } from "../learner-store";
import { practicePath } from "../features/spaces/identity";
import { useShellSlots } from "../lib/shell-slots";
import { usePlaceMenu } from "../features/navigation/place-menu-slot";
import { useHomeHref } from "../lib/home-place";
import { usePlaces } from "../features/navigation/use-places";
import type { SpaceDescriptor } from "../features/spaces/resolve";
import {
  blockedBy,
  holdFrame,
  nextHeld,
  sessionIdentity,
  type Held,
} from "../features/spaces/hold";
import { useSettledMatch, useSpace } from "../features/spaces/useSpace";
import { DemoMark } from "../features/school/demo/DemoMark";
import { DemoSetupAction } from "../features/school/demo/DemoSetupAction";
import {
  ProfileBackAction,
  ProfileMark,
} from "../features/profiles/ProfileBar";
import { SessionMark } from "../features/navigation/SessionMark";
import {
  useClassSessionAction,
  type ClassSessionActionProps,
} from "../features/school/classes/session-action-slot";
import { FamilyReturn } from "../features/family/FamilyReturn";
import { InsightsEntry } from "../features/family/insights/BarEntry";
import { Tabs, tabOf } from "../ui/Tabs";
import { Toast } from "../ui/Toast";
import { Button, buttonClass } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { RootLink } from "../nav/root";
import { AppLogo } from "../ui/AppLogo";
import { PlaceName } from "../ui/PlaceName";
import bar from "../ui/AppBar.module.css";
import styles from "./AppShell.module.css";
import { secondParentChild } from "../features/second-parent/api";
import { LookHost } from "../features/practice/LookHost";
import { logAhead } from "../lib/ahead";
import { PLAY_PATH } from "../ui/PlayGlyph";

const loadDrawer = () => import("../features/navigation/ShellDrawer");
const ShellDrawer = lazy(loadDrawer);
/** The screens a group's tabs lead to, fetched once the frame is up, so a
 * tab opens without a wait. */
const preloadScreens = () =>
  Promise.all([
    loadDrawer(),
    import("./LegacyApp"),
    import("../features/pathways/PathwaysScreen"),
    import("../features/inventory/InventoryScreen"),
  ]).catch((error) => logAhead("Screens did not load ahead", error));

/**
 * The one frame around every signed-in app screen, mounted once at the root:
 * the bar (the logo, the group's tabs, one action) and the one drawer. Going
 * between screens never remounts either, so the logo and the tabs hold their
 * place and the drawer keeps its state.
 *
 * The frame follows the screen that is rendered, not the URL being loaded: a
 * route still loading (or redirecting elsewhere) keeps the frame it had, so
 * nothing in the bar flashes for a screen that never shows. The children sit
 * at one position in the tree whether or not a frame is shown, so a screen
 * that moves in or out of the frame (the pitch at `/` to the app) never
 * remounts because of it.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const session = useSessionOrNull();
  const match = useSettledMatch();
  // The space of the screen on view (features/spaces): its bar, tabs,
  // actions, drawer and words all come from this one description.
  const resolved = useSpace(nativeRuntime ? null : match);
  // A signed-in student's own screens (practice, their record, standings)
  // wear the look they chose; an adult's places never do, and signing the
  // student out takes it away (features/practice/look.ts).
  const student = resolved?.space === "student" ? resolved.learner : null;
  // The same place asked again for the same account keeps its frame while
  // it answers (features/spaces/hold.ts).
  const held = useRef<Held>(null);
  const identity = sessionIdentity(session ?? undefined);
  const steady = holdFrame(held.current, resolved, identity);
  const refusedHere =
    !!steady && "status" in steady && steady.status === "unavailable";
  held.current = refusedHere
    ? null
    : (nextHeld(steady, identity) ?? held.current);
  if (!identity || (held.current && held.current.session !== identity))
    held.current = null;
  const space = session && steady?.bar ? steady : null;
  // A place this person can no longer open, or one that didn't load, shows
  // that in place of the screen: nothing of it renders or asks the server.
  const blocked = session ? blockedBy(resolved) : null;
  const setDrawerOpen = useShellSlots((state) => state.setDrawerOpen);
  // Going to another screen closes the drawer as the navigation starts (a
  // link inside it, Back). A drawer opened after that, while the new screen
  // still loads, stays open when it arrives: closing it on arrival took the
  // menu away from under the person who had just opened it.
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe("onBeforeNavigate", ({ pathChanged }) => {
        if (pathChanged) setDrawerOpen(false);
      }),
    [router, setDrawerOpen],
  );
  const framed = useRef(false);
  if (space) framed.current = true;
  useEffect(() => {
    if (space) void preloadScreens();
  }, [!!space]);
  return (
    <div
      className={space ? styles.frame : styles.bare}
      data-app-frame={space?.space}
      data-tabs={space?.bar === "tabs" ? "" : undefined}
      data-compact-tabs={
        space?.bar === "tabs" && space.tabs.length <= 3 ? "" : undefined
      }
    >
      {session && student && (
        <LookHost
          scope={{
            identity: session.accountId,
            learnerId: student.id,
            token: session.token,
          }}
        />
      )}
      {space && <ShellBar space={space} triggerRef={triggerRef} />}
      <div
        className={space ? styles.content : styles.bare}
        data-shell-content={space ? "" : undefined}
      >
        <InAppFrame.Provider value={!!space}>
          {blocked ? (
            <SpaceBlocked failed={blocked === "failed"} space={resolved} />
          ) : (
            children
          )}
        </InAppFrame.Provider>
      </div>
      {framed.current && (
        <DrawerRecovery>
          <Suspense fallback={null}>
            <ShellDrawer space={space} triggerRef={triggerRef} />
          </Suspense>
        </DrawerRecovery>
      )}
    </div>
  );
}

function ShellBar({
  triggerRef,
  space,
}: {
  space: SpaceDescriptor;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const open = useShellSlots((state) => state.drawerOpen);
  const setDrawerOpen = useShellSlots((state) => state.setDrawerOpen);
  const setTools = useShellSlots((state) => state.setTools);
  const me = useAccount();
  // Prepare every place before opening the menu: a later answer must not
  // insert places under the pointer. The logo keeps its fixed box.
  const { loading: placesLoading } = usePlaces(me);
  const [pending, setPending] = useState<string | null>(null);
  const key = `${space.space}:${space.place ?? ""}`;
  const opening = pending === key;
  useEffect(() => {
    if (pending && (!opening || !placesLoading)) {
      setPending(null);
      if (opening) setDrawerOpen(true);
    }
  }, [pending, opening, placesLoading, setDrawerOpen]);
  const practice = space.bar === "practice";
  // The market's screens: the bar's end is the market's own, the time left
  // and the one way back to practice (features/market/session.tsx), never
  // a second way out beside it.
  const market = space.bar === "market";
  const setMarketEnd = useShellSlots((state) => state.setMarketEnd);
  // A school session names itself at the end of every bar but a problem's
  // and the market's (features/navigation/SessionMark.tsx): a problem's bar
  // holds only the problem's tools, and the market's its own end.
  const sessionMark =
    practice || market ? null : <SessionMark named={space.label ?? null} />;
  const actions = market ? [] : space.actions;
  const demo =
    (space.space === "classroom" || space.space === "school") && space.org.demo;
  const PlaceMenu = usePlaceMenu();
  const tabs =
    space.bar === "tabs" ? (
      <Tabs
        label={space.words.tabs}
        items={space.tabs}
        // The tab that holds the open view; a screen of another row (a
        // child's workbooks under Overview) keeps its row's first marked.
        active={(tabOf(space.tabs, space.active) ?? space.tabs[0])?.id ?? null}
      />
    ) : null;
  return (
    <header
      className={bar.bar}
      data-tabs={tabs ? "" : undefined}
      data-compact-tabs={tabs && space.tabs.length <= 3 ? "" : undefined}
      data-app-bar={space.space}
      data-space={space.space}
      data-bar={space.bar ?? undefined}
    >
      <div className={bar.logoCell}>
        <AppLogo
          ref={triggerRef}
          aria-label={open ? "Close AMP menu" : "Open AMP menu"}
          aria-expanded={open}
          aria-haspopup="dialog"
          title="AMP menu"
          data-navigation-trigger
          aria-busy={opening || undefined}
          onClick={() => {
            if (opening) setPending(null);
            else if (!open && placesLoading) setPending(key);
            else setDrawerOpen(!open);
          }}
        />
        {space.label &&
          !practice &&
          (PlaceMenu && (space.above.length || space.space === "school") ? (
            <PlaceMenu space={space} />
          ) : (
            <PlaceName name={space.label} short={space.shortLabel} />
          ))}
        {demo && <DemoMark />}
        {practice && <ProfileMark />}
      </div>
      {tabs && <div className={bar.tabsCell}>{tabs}</div>}
      {/* A screen's own tools (practice's topic and calculator) portal here. */}
      <div
        className={bar.tools}
        ref={practice ? setTools : undefined}
        data-shell-tools={practice ? "" : undefined}
      />
      <div className={bar.action}>
        {market ? (
          <div
            className={bar.marketEnd}
            ref={setMarketEnd}
            data-market-end=""
          />
        ) : null}
        {actions.map((action) => {
          switch (action) {
            case "demo-setup":
              return (
                <DemoSetupAction
                  key={action}
                  school={
                    space.space === "school" || space.space === "classroom"
                      ? !space.org.lone
                      : false
                  }
                />
              );
            case "start-class":
              return space.space === "classroom" ? (
                <ClassAction
                  key={action}
                  org={space.org.id}
                  classId={space.class.id}
                  // Today's own control (and its board) start class there.
                  today={space.active === "today"}
                />
              ) : null;
            case "practice":
              return (
                <ProgressAction
                  key={action}
                  own={space.space === "me"}
                  me={me}
                />
              );
            case "sign-out":
              return (
                sessionMark && <Fragment key={action}>{sessionMark}</Fragment>
              );
            case "profile-back":
              return <ProfileBackAction key={action} />;
            case "family-back":
              return <FamilyReturn key={action} />;
            case "ask":
              return space.space === "family" && space.family.id ? (
                <InsightsEntry key={action} family={space.family.id} />
              ) : null;
          }
        })}
        {!space.actions.includes("sign-out") && sessionMark}
      </div>
    </header>
  );
}

/** A class's Start class (#2465): its code comes with the class's route;
 * until it is here the bar holds the action's place, unseen. */
function ClassAction(props: ClassSessionActionProps) {
  const Action = useClassSessionAction();
  if (Action) return <Action {...props} />;
  return (
    <span
      className={bar.actionLink}
      aria-hidden="true"
      data-class-action=""
      style={{ visibility: "hidden" }}
    >
      <span className={bar.actionLabel}>Start class</span>
    </span>
  );
}

/** This account's `/me`, once loaded, and never another account's. A
 * screen without account context (public information, sign-in) never asks
 * for it (lib/account-page.ts). */
function useAccount(): SignedInMe | null {
  const session = useSessionOrNull();
  const me = useQuery(forSession(session, meOptions)).data;
  return me?.signedIn && me.account.id === session?.accountId ? me : null;
}

/** In place of a screen this person can't open, or one that didn't load:
 * what happened and the one way on. */
function SpaceBlocked({
  failed,
  space,
}: {
  failed: boolean;
  space: SpaceDescriptor | null;
}) {
  // A school this account last worked at on this device, refused whole: the
  // school ended their access. Any other address says only that it is closed.
  const home = useHomeHref();
  const ended =
    !failed &&
    (space?.space === "school" || space?.space === "classroom") &&
    space.org.name === null &&
    !!home?.startsWith(`/school/${space.org.id}`);
  const queries = useQueryClient();
  // A read that failed is said here and logged once, never in silence.
  useEffect(() => {
    if (failed)
      console.error(
        "The screen's account or place didn't load",
        queries
          .getQueryCache()
          .findAll({ type: "active" })
          .filter((query) => query.state.status === "error")
          .map((query) => ({
            key: query.queryKey,
            error: String(query.state.error),
          })),
      );
  }, [failed, queries]);
  return (
    <main className={styles.blocked} data-space-blocked>
      <EmptyState
        title={
          failed
            ? "This didn’t load"
            : ended
              ? "Your access to this school has ended"
              : "This isn’t available to your account"
        }
        action={
          failed ? (
            <Button
              variant="primary"
              onClick={() => void queries.refetchQueries({ type: "active" })}
            >
              Try again
            </Button>
          ) : (
            <RootLink className={buttonClass("primary")}>
              Go to your places
            </RootLink>
          )
        }
      >
        {failed ? (
          // Said as it happens, beside its one recovery.
          <span role="alert">
            AMP couldn’t be reached. Try again in a moment.
          </span>
        ) : ended ? (
          "The school ended it. To come back, ask one of its admins to invite this account again."
        ) : (
          "If someone sent you this link, ask them to share it with this account."
        )}
      </EmptyState>
    </main>
  );
}

/** One way to practice from every Progress tab, decided from the account
 * already loaded: it holds its place, unlabelled, until that is known. */
function ProgressAction({
  own,
  me,
}: {
  /** The adult's own practice, rather than a child's. */
  own: boolean;
  me: SignedInMe | null;
}) {
  const learnerId = useCurrentLearner();
  // A day-0 hero on the screen is its one Practice; the bar's holds its place.
  const hero = useShellSlots((state) => state.heroAction);
  const target = practiceTarget(own, me, learnerId);
  if (target === undefined || (hero && target))
    return (
      <span
        className={bar.actionLink}
        aria-hidden="true"
        style={{ visibility: "hidden" } as CSSProperties}
      >
        <span className={bar.actionLabel}>Practice</span>
      </span>
    );
  if (!target) return null;
  return (
    <Link
      to="/$"
      params={{ _splat: target.path.slice(1) }}
      className={bar.actionLink}
      aria-label={target.label}
      data-shell-action
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        {!target.path.startsWith("/practice/") ? (
          <path
            d="M3 8h9M8.5 4.5 12 8l-3.5 3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path d={PLAY_PATH} />
        )}
      </svg>
      <span className={bar.actionLabel}>{target.label}</span>
    </Link>
  );
}

/** Where practice is for this context: `undefined` while the account loads,
 * `null` when there is no next step from here. */
function practiceTarget(
  own: boolean,
  me: SignedInMe | null,
  learnerId: string | null,
): { path: string; label: string } | null | undefined {
  if (!me) return undefined;
  // Practice, where the one pause shows once the free problems are used.
  if (own)
    return me.adultPractice?.learner
      ? { path: practicePath(me.adultPractice.learner.id), label: "Practice" }
      : null;
  // A second parent's family's child practices from its class.
  if (secondParentChild(me, learnerId)) return null;
  const learners = me.family.learners.filter(
    (learner) => !learner.adult && !learner.deletedAt,
  );
  const learner =
    learners.find((entry) => entry.id === learnerId) ?? learners[0];
  if (learner && learner.learningAllowed !== false)
    return { path: practicePath(learner.id), label: "Practice" };
  // An adult with no child, before this device has chosen a learner (a
  // shared lesson link): their own practice, never "Get started" again.
  if (!learner && me.adultPractice?.learner)
    return {
      path: practicePath(me.adultPractice.learner.id),
      label: "Practice",
    };
  if (me.account.kind === "student") return null;
  return learner ? null : { path: "/start", label: "Get started" };
}

/** A drawer that fails to load leaves the screen and its bar working, and
 * the menu button says why it cannot open. */
class DrawerRecovery extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error("The menu could not be loaded", error.name);
  }
  render() {
    return this.state.failed ? <MenuUnavailable /> : this.props.children;
  }
}
function MenuUnavailable() {
  const open = useShellSlots((state) => state.drawerOpen);
  const setOpen = useShellSlots((state) => state.setDrawerOpen);
  return (
    <Toast
      message={
        open ? "The menu didn’t load. Reload the page to try again." : ""
      }
      onDismiss={() => setOpen(false)}
    />
  );
}
